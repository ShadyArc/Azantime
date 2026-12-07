package lk.azantime.clock;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.text.format.DateFormat;
import android.widget.RemoteViews;

import java.util.Calendar;

/** Wide widget: all six times for today, with the current period highlighted. */
public class TodayTimesWidget extends AppWidgetProvider {

    private static final int[] NAME_IDS = {
            R.id.w_n0, R.id.w_n1, R.id.w_n2, R.id.w_n3, R.id.w_n4, R.id.w_n5 };
    private static final int[] TIME_IDS = {
            R.id.w_t0, R.id.w_t1, R.id.w_t2, R.id.w_t3, R.id.w_t4, R.id.w_t5 };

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
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_today);
        WidgetSupport.Prefs p = WidgetSupport.prefs(ctx);

        Calendar now = Calendar.getInstance();
        int nowMins = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        int[] t = WidgetSupport.times(ctx, p, now);
        int cur = WidgetSupport.currentIndex(t, nowMins);

        int dim = WidgetSupport.isNight(ctx) ? Color.parseColor("#8FA39E") : Color.parseColor("#6B7B76");
        int ink = WidgetSupport.isNight(ctx) ? Color.parseColor("#EAF2EF") : Color.parseColor("#101816");

        v.setTextViewText(R.id.w_date, DateFormat.format("EEEE, d MMM", now).toString());
        v.setTextViewText(R.id.w_zone, WidgetSupport.zoneName(ctx, p.zone));

        for (int i = 0; i < 6; i++) {
            boolean on = i == cur;
            v.setTextViewText(NAME_IDS[i], WidgetSupport.NAMES[i].toUpperCase());
            v.setTextViewText(TIME_IDS[i], WidgetSupport.fmt(t[i], p.clock24));
            v.setTextColor(NAME_IDS[i], on ? p.accent : dim);
            v.setTextColor(TIME_IDS[i], on ? p.accent : ink);
        }

        v.setOnClickPendingIntent(R.id.w_root, WidgetSupport.openApp(ctx));
        return v;
    }
}
