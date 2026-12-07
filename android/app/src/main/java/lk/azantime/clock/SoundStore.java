package lk.azantime.clock;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Locale;
import java.util.UUID;

/**
 * Audio the user added themselves. Files are copied into our own storage rather
 * than kept as SAF references, because a notification channel outlives the
 * permission grant on a picked document and would fall back to silence.
 */
public final class SoundStore {

    private static final String PREFS = "azan_sounds";
    private static final String KEY = "custom";
    private static final String DIR = "sounds";
    private static final long MAX_BYTES = 12L * 1024 * 1024;

    private SoundStore() {}

    public static File dir(Context ctx) {
        File d = new File(ctx.getFilesDir(), DIR);
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private static SharedPreferences sp(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static JSONArray list(Context ctx) {
        try {
            return new JSONArray(sp(ctx).getString(KEY, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private static void save(Context ctx, JSONArray arr) {
        sp(ctx).edit().putString(KEY, arr.toString()).apply();
    }

    public static JSONObject find(Context ctx, String id) {
        JSONArray a = list(ctx);
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null && id.equals(o.optString("id"))) return o;
        }
        return null;
    }

    /** Copy a picked document into app storage and remember it. */
    public static JSONObject add(Context ctx, Uri src) throws Exception {
        String display = displayName(ctx, src);
        String ext = extension(display, ctx.getContentResolver().getType(src));
        String id = "u_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        File out = new File(dir(ctx), id + "." + ext);

        long copied = 0;
        try (InputStream in = ctx.getContentResolver().openInputStream(src);
             OutputStream os = new FileOutputStream(out)) {
            if (in == null) throw new IllegalStateException("Could not open that file");
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) {
                copied += n;
                if (copied > MAX_BYTES) {
                    out.delete();
                    throw new IllegalStateException("That file is larger than 12 MB");
                }
                os.write(buf, 0, n);
            }
        }
        if (copied == 0) {
            out.delete();
            throw new IllegalStateException("That file is empty");
        }

        JSONObject o = new JSONObject();
        o.put("id", id);
        o.put("name", stripExt(display));
        o.put("file", out.getName());
        o.put("path", out.getAbsolutePath());
        o.put("bytes", copied);

        JSONArray arr = list(ctx);
        arr.put(o);
        save(ctx, arr);
        return o;
    }

    public static boolean remove(Context ctx, String id) {
        JSONArray arr = list(ctx);
        JSONArray keep = new JSONArray();
        boolean hit = false;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null && id.equals(o.optString("id"))) {
                hit = true;
                new File(o.optString("path", "")).delete();
            } else if (o != null) {
                keep.put(o);
            }
        }
        if (hit) {
            save(ctx, keep);
            deleteChannelsForSound(ctx, id);
        }
        return hit;
    }

    /** Delete any notification channel bound to this sound id, in either kind
     *  (azan/reminder) or vibrate variant. Without this, repeatedly adding and
     *  removing custom audio leaves orphaned dead channels behind forever -
     *  ensureChannel() only ever creates, it has no matching per-sound delete,
     *  and migrateOldChannels() only cleans up the old pre-alarm-stream schema. */
    public static void deleteChannelsForSound(Context ctx, String soundId) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        String safe = soundId.replaceAll("[^a-zA-Z0-9_]", "_");
        String suffix = "_" + safe;
        try {
            for (NotificationChannel ch : nm.getNotificationChannels()) {
                String cid = ch.getId();
                if (cid.startsWith(SCHEMA + "_") && (cid.endsWith(suffix) || cid.endsWith(suffix + "_v"))) {
                    nm.deleteNotificationChannel(cid);
                }
            }
        } catch (Exception ignored) {
        }
    }

    /* ------------------------------------------------------------- sounds -- */

    /** A URI the notification manager can actually read. */
    public static Uri soundUri(Context ctx, String soundId) {
        if (soundId == null || soundId.isEmpty() || "silent".equals(soundId)) return null;
        if ("default".equals(soundId)) {
            return android.provider.Settings.System.DEFAULT_NOTIFICATION_URI;
        }
        if (soundId.startsWith("u_")) {
            JSONObject o = find(ctx, soundId);
            if (o == null) return null;
            File f = new File(o.optString("path", ""));
            if (!f.exists()) return null;
            Uri uri = FileProvider.getUriForFile(
                    ctx, ctx.getPackageName() + ".fileprovider", f);
            // The sound is rendered by the system process, not by us, so it needs
            // its own read grant - without this the channel plays nothing.
            for (String pkg : new String[] { "com.android.systemui", "android" }) {
                try {
                    ctx.grantUriPermission(pkg, uri,
                            android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } catch (Exception ignored) {
                }
            }
            return uri;
        }
        int res = ctx.getResources().getIdentifier(soundId, "raw", ctx.getPackageName());
        if (res == 0) return null;
        return Uri.parse("android.resource://" + ctx.getPackageName() + "/" + res);
    }

    /* Bumped because the audio stream a channel plays on (USAGE_ALARM vs.
       USAGE_NOTIFICATION_EVENT) is frozen into the channel at creation, same as
       the sound itself. A version prefix forces fresh channels on upgrade
       instead of silently keeping everyone on the old notification-volume
       channels; SCHEMA below deletes those old ones so they don't linger in
       Android's notification settings. */
    private static final String SCHEMA = "v2";

    /**
     * Create (or leave alone) a channel bound to this sound. Android freezes a
     * channel's sound and audio attributes at creation, so each (kind, sound,
     * vibrate) triple gets its own channel id and a changed setting means a new
     * channel rather than an edit that silently fails.
     */
    public static String ensureChannel(Context ctx, String kind, String soundId, boolean vibrate) {
        String safe = soundId == null ? "silent" : soundId.replaceAll("[^a-zA-Z0-9_]", "_");
        String channelId = SCHEMA + "_" + kind + "_" + safe + (vibrate ? "_v" : "");
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return channelId;

        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return channelId;
        migrateOldChannels(ctx, nm);
        if (nm.getNotificationChannel(channelId) != null) return channelId;

        boolean silent = "silent".equals(soundId);
        int importance = silent ? NotificationManager.IMPORTANCE_DEFAULT
                                : NotificationManager.IMPORTANCE_HIGH;
        String label = ("a".equals(kind) ? "Azan" : "Reminder") + " — " + prettyName(ctx, soundId);

        NotificationChannel ch = new NotificationChannel(channelId, label, importance);
        ch.setDescription("Prayer alerts using the " + prettyName(ctx, soundId)
                + " sound, played at your alarm volume");
        ch.enableVibration(vibrate);
        ch.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
        Uri uri = soundUri(ctx, soundId);
        if (uri != null) {
            // USAGE_ALARM, not USAGE_NOTIFICATION_EVENT: prayer alerts need to
            // follow the alarm volume slider, not the ringer/notification one -
            // the whole point being that muting the ringer for calls must not
            // also silence the azan. This also makes the alert ignore Do Not
            // Disturb, the same way a wake-up alarm does, which is the right
            // behaviour for a prayer reminder.
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .build();
            ch.setSound(uri, attrs);
        } else {
            ch.setSound(null, null);
        }
        nm.createNotificationChannel(ch);
        return channelId;
    }

    private static boolean migrated = false;

    /** Remove channels created before the alarm-stream fix, so Settings ->
     *  Notifications doesn't accumulate dead entries across upgrades. */
    private static void migrateOldChannels(Context ctx, NotificationManager nm) {
        if (migrated || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        migrated = true;
        try {
            for (NotificationChannel ch : nm.getNotificationChannels()) {
                String id = ch.getId();
                if ((id.startsWith("a_") || id.startsWith("r_")) && !id.startsWith(SCHEMA + "_")) {
                    nm.deleteNotificationChannel(id);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static String prettyName(Context ctx, String soundId) {
        if (soundId == null) return "Silent";
        if (soundId.startsWith("u_")) {
            JSONObject o = find(ctx, soundId);
            if (o != null) return o.optString("name", "Your audio");
            return "Your audio";
        }
        String s = soundId.replace('_', ' ');
        return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    /* ------------------------------------------------------------ helpers -- */

    private static String displayName(Context ctx, Uri uri) {
        try (Cursor c = ctx.getContentResolver()
                .query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null && !n.trim().isEmpty()) return n.trim();
            }
        } catch (Exception ignored) {
        }
        String last = uri.getLastPathSegment();
        return last == null ? "Audio" : last;
    }

    private static String stripExt(String name) {
        int i = name.lastIndexOf('.');
        String base = i > 0 ? name.substring(0, i) : name;
        base = base.replace('_', ' ').replace('-', ' ').trim();
        if (base.length() > 34) base = base.substring(0, 33).trim() + "…";
        return base.isEmpty() ? "Your audio" : base;
    }

    private static String extension(String display, String mime) {
        int i = display.lastIndexOf('.');
        if (i > 0 && i < display.length() - 1) {
            String e = display.substring(i + 1).toLowerCase(Locale.US).replaceAll("[^a-z0-9]", "");
            if (!e.isEmpty() && e.length() <= 5) return e;
        }
        if (mime != null) {
            if (mime.contains("mpeg") || mime.contains("mp3")) return "mp3";
            if (mime.contains("ogg")) return "ogg";
            if (mime.contains("wav")) return "wav";
            if (mime.contains("aac") || mime.contains("mp4")) return "m4a";
        }
        return "mp3";
    }
}
