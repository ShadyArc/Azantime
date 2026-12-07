package lk.azantime.clock;

import java.util.Calendar;
import java.util.HashMap;
import java.util.Map;

/**
 * Java mirror of src/geo.js. The widgets read the timetable and settings
 * natively and never touch the WebView, so the Hanafi Asr delta has to be
 * computable here too, or the widget would show a stale Asr time whenever
 * that method is selected. Keep this in lockstep with geo.js — same formula,
 * same zone coordinates, same numeric validation.
 */
final class GeoMath {

    private GeoMath() {}

    private static final Map<String, Double> ZONE_LAT = new HashMap<>();
    static {
        ZONE_LAT.put("01", 6.9271);   // Colombo
        ZONE_LAT.put("02", 9.6615);   // Jaffna
        ZONE_LAT.put("03", 8.7514);   // Vavuniya
        ZONE_LAT.put("04", 8.0362);   // Puttalam
        ZONE_LAT.put("05", 8.3114);   // Anuradhapura
        ZONE_LAT.put("06", 7.4863);   // Kurunegala
        ZONE_LAT.put("07", 7.2906);   // Kandy
        ZONE_LAT.put("08", 7.7170);   // Batticaloa
        ZONE_LAT.put("09", 8.5874);   // Trincomalee
        ZONE_LAT.put("10", 6.9934);   // Badulla
        ZONE_LAT.put("11", 6.6828);   // Ratnapura
        ZONE_LAT.put("12", 6.0535);   // Galle
        ZONE_LAT.put("13", 6.1246);   // Hambantota
    }

    private static double solarDeclinationDeg(Calendar day) {
        int dayOfYear = day.get(Calendar.DAY_OF_YEAR);
        return 23.45 * Math.sin(Math.toRadians(360.0 / 365 * (284 + dayOfYear)));
    }

    private static double asrHourAngleDeg(double latDeg, double decDeg, double shadowFactor) {
        double lat = Math.toRadians(latDeg), dec = Math.toRadians(decDeg);
        double altitude = Math.atan(1 / (shadowFactor + Math.tan(Math.abs(lat - dec))));
        double cosH = (Math.sin(altitude) - Math.sin(lat) * Math.sin(dec))
                / (Math.cos(lat) * Math.cos(dec));
        cosH = Math.max(-1, Math.min(1, cosH));
        return Math.toDegrees(Math.acos(cosH));
    }

    /** Minutes to add to the published (Shafi'i-shadow) Asr time to get the
     *  Hanafi-shadow Asr time. See geo.js:hanafiAsrDeltaMinutes for the
     *  reasoning and the numeric validation against the bundled data. */
    static int hanafiAsrDeltaMinutes(String zoneId, Calendar day) {
        Double lat = ZONE_LAT.get(zoneId);
        if (lat == null) return 0;
        double dec = solarDeclinationDeg(day);
        double hShafii = asrHourAngleDeg(lat, dec, 1);
        double hHanafi = asrHourAngleDeg(lat, dec, 2);
        return (int) Math.round((hHanafi - hShafii) * 4);
    }
}
