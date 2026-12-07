package lk.azantime.clock;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import java.util.Calendar;

/** Compact widget: the next prayer, its time, and how long is left. */
public class NextPrayerWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
        WidgetSupport.scheduleTick(ctx);
    }

    @Override
    public void onEnabled(Context ctx) {
        WidgetSupport.scheduleTick(ctx);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        String a = intent.getAction();
        if (WidgetSupport.ACTION_TICK.equals(a)
                || Intent.ACTION_TIME_CHANGED.equals(a)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(a)
                || Intent.ACTION_DATE_CHANGED.equals(a)
                || Intent.ACTION_BOOT_COMPLETED.equals(a)
                || "android.intent.action.MY_PACKAGE_REPLACED".equals(a)) {
            WidgetSupport.refreshAll(ctx);
        }
    }

    static RemoteViews build(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_next);
        WidgetSupport.Prefs p = WidgetSupport.prefs(ctx);

        Calendar now = Calendar.getInstance();
        int nowMins = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        int[] today = WidgetSupport.times(ctx, p, now);

        int idx = WidgetSupport.nextIndex(today, nowMins);
        int at;
        boolean tomorrow = false;
        if (idx >= 0) {
            at = today[idx];
        } else {
            Calendar tmr = (Calendar) now.clone();
            tmr.add(Calendar.DAY_OF_YEAR, 1);
            idx = 0;
            at = WidgetSupport.times(ctx, p, tmr)[0] + 1440;
            tomorrow = true;
        }

        v.setTextViewText(R.id.w_label, tomorrow ? "TOMORROW" : "NEXT PRAYER");
        v.setTextViewText(R.id.w_name, WidgetSupport.NAMES[idx]);
        v.setTextViewText(R.id.w_time, WidgetSupport.fmt(at, p.clock24));
        v.setTextViewText(R.id.w_sub,
                WidgetSupport.until(at - nowMins) + " · " + WidgetSupport.zoneName(ctx, p.zone));
        v.setTextColor(R.id.w_name, p.accent);
        v.setOnClickPendingIntent(R.id.w_root, WidgetSupport.openApp(ctx));
        return v;
    }
}
