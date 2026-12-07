package lk.azantime.clock;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

/** Lets the web layer add its own audio and bind it to a notification channel. */
@CapacitorPlugin(name = "SoundBridge")
public class SoundBridge extends Plugin {

    @PluginMethod
    public void pick(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("audio/*")
                .putExtra(Intent.EXTRA_MIME_TYPES, new String[] {
                        "audio/mpeg", "audio/ogg", "audio/wav", "audio/x-wav",
                        "audio/mp4", "audio/aac", "audio/*" });
        startActivityForResult(call, i, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK
                || result.getData() == null
                || result.getData().getData() == null) {
            call.resolve(new JSObject().put("cancelled", true));
            return;
        }
        try {
            Uri uri = result.getData().getData();
            JSONObject added = SoundStore.add(getContext(), uri);
            JSObject ret = JSObject.fromJSONObject(added);
            ret.put("cancelled", false);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getMessage() == null ? "Could not add that file" : e.getMessage());
        }
    }

    @PluginMethod
    public void list(PluginCall call) {
        try {
            JSONArray a = SoundStore.list(getContext());
            JSObject ret = new JSObject();
            ret.put("sounds", JSArray.from(a));
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not read your audio list");
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        String id = call.getString("id");
        if (id == null) { call.reject("id is required"); return; }
        call.resolve(new JSObject().put("removed", SoundStore.remove(getContext(), id)));
    }

    /** Create the channel for one (kind, sound) pair and hand back its id. */
    @PluginMethod
    public void ensureChannel(PluginCall call) {
        String kind = call.getString("kind", "a");
        String soundId = call.getString("soundId", "silent");
        boolean vibrate = Boolean.TRUE.equals(call.getBoolean("vibrate", true));
        String id = SoundStore.ensureChannel(getContext(), kind, soundId, vibrate);
        call.resolve(new JSObject().put("channelId", id));
    }
}
