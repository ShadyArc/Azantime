package lk.azantime.clock;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Lets the web layer hand the home-screen widgets a snapshot of the settings
 * they need (zone, clock format, per-prayer adjustments, accent) and ask them
 * to redraw. Widgets cannot read the WebView's localStorage, so this is the
 * only channel between the two.
 */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridge extends Plugin {

    @PluginMethod
    public void sync(PluginCall call) {
        String state = call.getString("state");
        Context ctx = getContext();
        if (state != null) {
            SharedPreferences sp = ctx.getSharedPreferences(WidgetSupport.PREFS, Context.MODE_PRIVATE);
            sp.edit().putString(WidgetSupport.KEY_STATE, state).apply();
        }
        WidgetSupport.refreshAll(ctx);

        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }
}
