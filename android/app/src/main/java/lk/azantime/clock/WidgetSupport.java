package lk.azantime.clock;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.Calendar;
import java.util.Locale;

/**
 * Shared plumbing for the home-screen widgets: the bundled ACJU timetable, the
 * settings snapshot the web app hands us, and the alarm that redraws the widget
 * the moment a prayer passes.
 */
public final class WidgetSupport {

    public static final String PREFS = "azan_widget";
    public static final String KEY_STATE = "state";
    public static final String ACTION_TICK = "lk.azantime.clock.WIDGET_TICK";

    public static final String[] NAMES = { "Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha" };

    private static JSONObject timetable;   // parsed once, then reused

    private WidgetSupport() {}

    /* ----------------------------------------------------------- settings -- */

    public static final class Prefs {
        public String zone = "01";
        public boolean clock24 = false;
        public int[] offsets = new int[6];
        public int accent = Color.parseColor("#1F9D76");
        public boolean hanafi = false;
    }

    public static Prefs prefs(Context ctx) {
        Prefs p = new Prefs();
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String raw = sp.getString(KEY_STATE, null);
            if (raw == null) return p;
            JSONObject o = new JSONObject(raw);
            p.zone = o.optString("zone", "01");
            p.clock24 = o.optBoolean("clock24", false);
            JSONArray off = o.optJSONArray("offsets");
            if (off != null) {
                for (int i = 0; i < 6 && i < off.length(); i++) p.offsets[i] = off.optInt(i, 0);
            }
            String accent = o.optString("accent", "");
            if (accent.startsWith("#")) p.accent = Color.parseColor(accent);
            p.hanafi = "hanafi".equals(o.optString("asrMethod", "shafii"));
        } catch (Exception ignored) {
            // a malformed snapshot just means we fall back to the defaults above
        }
        return p;
    }

    /* ---------------------------------------------------------- timetable -- */

    private static JSONObject timetable(Context ctx) throws Exception {
        if (timetable != null) return timetable;
        InputStream in = ctx.getAssets().open("prayer-times.json");
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        in.close();
        timetable = new JSONObject(out.toString("UTF-8"));
        return timetable;
    }

    private static JSONObject zone(Context ctx, String id) throws Exception {
        JSONArray zones = timetable(ctx).getJSONArray("zones");
        for (int i = 0; i < zones.length(); i++) {
            JSONObject z = zones.getJSONObject(i);
            if (z.getString("id").equals(id)) return z;
        }
        return zones.getJSONObject(0);
    }

    public static String zoneName(Context ctx, String id) {
        try {
            String full = zone(ctx, id).getString("name");
            String first = full.split(",")[0].trim();
            // Must stay in lockstep with shortZone() in src/main.js: an
            // end-anchored "strip DISTRICT" breaks on zone 03, whose first
            // segment is "MULLAITIVU DISTRICT (EXCEPT NALLUR)" - it doesn't
            // end in "DISTRICT", it ends in ")". Strip the word itself plus
            // any parenthetical qualifier instead.
            String stripped = first.replaceAll("(?i)\\bDISTRICT\\b", "")
                    .replaceAll("\\([^)]*\\)", "")
                    .replaceAll("\\s+", " ")
                    .trim();
            return titleCase(stripped);
        } catch (Exception e) {
            return "Sri Lanka";
        }
    }

    private static String titleCase(String s) {
        StringBuilder b = new StringBuilder(s.toLowerCase(Locale.US));
        boolean up = true;
        for (int i = 0; i < b.length(); i++) {
            char c = b.charAt(i);
            if (up && Character.isLetter(c)) { b.setCharAt(i, Character.toUpperCase(c)); up = false; }
            else if (!Character.isLetter(c)) up = true;
        }
        return b.toString();
    }

    /** The six times for a date, in minutes after midnight, with the Hanafi Asr
     *  adjustment and the user's per-prayer adjustments applied. */
    public static int[] times(Context ctx, Prefs p, Calendar day) {
        int[] t = new int[6];
        try {
            String key = String.format(Locale.US, "%02d-%02d",
                    day.get(Calendar.MONTH) + 1, day.get(Calendar.DAY_OF_MONTH));
            JSONObject days = zone(ctx, p.zone).getJSONObject("days");
            JSONArray a = days.optJSONArray(key);
            if (a == null) a = days.getJSONArray("01-01");
            for (int i = 0; i < 6; i++) t[i] = a.getInt(i) + p.offsets[i];
            if (p.hanafi) t[3] += GeoMath.hanafiAsrDeltaMinutes(p.zone, day);
        } catch (Exception e) {
            for (int i = 0; i < 6; i++) t[i] = 0;
        }
        return t;
    }

    /** Index of the next prayer today, or -1 when the day's prayers are done. */
    public static int nextIndex(int[] times, int nowMins) {
        for (int i = 0; i < times.length; i++) if (times[i] > nowMins) return i;
        return -1;
    }

    /** Index of the prayer period we are inside, or -1 before Fajr. */
    public static int currentIndex(int[] times, int nowMins) {
        int cur = -1;
        for (int i = 0; i < times.length; i++) if (nowMins >= times[i]) cur = i;
        return cur;
    }

    public static String fmt(int mins, boolean clock24) {
        int m = ((mins % 1440) + 1440) % 1440;
        int h = m / 60, mm = m % 60;
        if (clock24) return String.format(Locale.US, "%02d:%02d", h, mm);
        String ap = h < 12 ? "AM" : "PM";
        int h12 = h % 12; if (h12 == 0) h12 = 12;
        return String.format(Locale.US, "%d:%02d %s", h12, mm, ap);
    }

    public static String until(int minsLeft) {
        if (minsLeft < 1) return "now";
        int h = minsLeft / 60, m = minsLeft % 60;
        if (h == 0) return "in " + m + " min";
        if (m == 0) return "in " + h + "h";
        return "in " + h + "h " + m + "m";
    }

    /* ------------------------------------------------------------- alarms -- */

    /**
     * Redraw when the next prayer arrives (or at midnight, whichever comes first)
     * so the highlight and countdown never go stale.
     */
    public static void scheduleTick(Context ctx) {
        try {
            Calendar now = Calendar.getInstance();
            int nowMins = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
            Prefs p = prefs(ctx);
            int[] t = times(ctx, p, now);

            Calendar at = (Calendar) now.clone();
            at.set(Calendar.SECOND, 5);
            at.set(Calendar.MILLISECOND, 0);

            int next = nextIndex(t, nowMins);
            if (next >= 0) {
                at.set(Calendar.HOUR_OF_DAY, t[next] / 60);
                at.set(Calendar.MINUTE, t[next] % 60);
            } else {
                at.add(Calendar.DAY_OF_YEAR, 1);
                at.set(Calendar.HOUR_OF_DAY, 0);
                at.set(Calendar.MINUTE, 0);
            }
            if (at.getTimeInMillis() <= System.currentTimeMillis()) {
                at.setTimeInMillis(System.currentTimeMillis() + 60_000L);
            }

            Intent i = new Intent(ctx, NextPrayerWidget.class).setAction(ACTION_TICK);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getBroadcast(ctx, 4242, i, flags);

            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            // Exact and waking, because a widget still naming a prayer that has
            // already passed is the one thing it must never do. Six firings a
            // day, and the app already holds USE_EXACT_ALARM.
            try {
                am.setExact(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), pi);
            } catch (SecurityException denied) {
                am.set(AlarmManager.RTC, at.getTimeInMillis(), pi);
            }
        } catch (Exception ignored) {
        }
    }

    /** Ask both widget types to redraw right now. */
    public static void refreshAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        boolean anyPlaced = false;
        for (Class<?> cls : new Class<?>[] { NextPrayerWidget.class, TodayTimesWidget.class }) {
            ComponentName cn = new ComponentName(ctx, cls);
            int[] ids = mgr.getAppWidgetIds(cn);
            if (ids.length == 0) continue;
            anyPlaced = true;
            Intent i = new Intent(ctx, cls)
                    .setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
            ctx.sendBroadcast(i);
        }
        // Each broadcast above re-enters that provider's onUpdate(), which
        // already calls scheduleTick() itself at the end - calling it again
        // here too would parse the timetable and re-arm the alarm twice per
        // tick. Only call it directly when there was nothing to broadcast to
        // (no widget placed yet), since nothing else will.
        if (!anyPlaced) scheduleTick(ctx);
    }

    public static PendingIntent openApp(Context ctx) {
        Intent i = new Intent(ctx, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(ctx, 0, i, flags);
    }

    public static boolean isNight(Context ctx) {
        int mode = ctx.getResources().getConfiguration().uiMode
                & android.content.res.Configuration.UI_MODE_NIGHT_MASK;
        return mode == android.content.res.Configuration.UI_MODE_NIGHT_YES;
    }

    public static boolean atLeastS() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S;
    }
}
