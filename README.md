# Azan Time

An offline prayer-time and azan reminder app for Sri Lanka, built on the published
**ACJU** (All Ceylon Jamiyyathul Ulama) timetables. All 13 zones × 366 days are bundled
inside the app, so it never needs the internet.

**The APK is at [`out/AzanTime-1.3.0.apk`](out/AzanTime-1.3.0.apk)** — copy it to your phone and tap it.

---

## What it does

- **Today** — next prayer with a live countdown, today's six times, and a badge on each
  row showing exactly how it will alert you.
- **Month** — the whole month's table for your zone, today highlighted.
- **Settings** — per-prayer control over everything:

| Setting | Range |
|---|---|
| Alert at azan time | on / off, per prayer |
| Alert sound | Call Tone, Chime, Bell, Marimba, Beep, device default, silent |
| Early reminder | on / off, **1–120 minutes** before (default 10) |
| Reminder sound | any of the above, chosen separately |
| Adjust time | ±30 min per prayer, to match your local masjid |
| Zone | any of the 13 ACJU zones, or auto-detected from your location |
| Asr method | Shafi'i (ACJU's published default) or Hanafi |
| Theme | auto / light / dark, six accent colours |
| Clock | 12- or 24-hour, countdown seconds on/off |
| Hijri date | on/off, ±3 day adjustment |
| Vibrate, in-app playback, days scheduled ahead | — |

Alerts are real Android notifications backed by exact alarms, so they fire with the app
closed. The app re-arms a rolling window (7 days by default) every time you open it.

- **Month** has a **Calendar / List** toggle. Calendar is a real month grid — tap any date
  to see its six times below, independent of which month you're browsing. List is the
  original scrolling table, for anyone who preferred it.
- **Qibla** — a compass screen pointing at the Kaaba. Rotate your phone flat and the marker
  tracks true north via the device's magnetometer, showing the bearing and distance to
  Makkah. Falls back to your zone's approximate coordinates until you grant location access.

## Alert volume: alarm stream, not notification/ringer

Azan and reminder sounds play on Android's **alarm** volume, the same slider a wake-up
alarm uses — not the ringer or media volume. This also means they bypass Do Not Disturb,
the same way an alarm clock does, which is the right behaviour for a prayer reminder. Muting
your ringer for calls, or turning media down to avoid distractions, no longer silences the
azan.

This is set on the notification channel itself (`AudioAttributes.USAGE_ALARM`), which
Android freezes at channel creation — so this fix ships as a channel-schema bump (`v2_…`)
that forces fresh channels on upgrade rather than silently leaving existing installs on the
old notification-volume channels. The old channels get deleted automatically so they don't
clutter Settings → Apps → Azan Time → Notifications.

## Asr method: Shafi'i or Hanafi

Settings → Location. ACJU's published times use the Shafi'i (Maliki/Hanbali) shadow
convention; Hanafi Asr — shadow length 2× rather than 1× — is typically 50–75 minutes
later, and Sri Lanka has both traditions.

The app doesn't recompute Asr from scratch, which would drift a few minutes from ACJU's own
value (their margins, atmospheric refraction, rounding). It anchors on ACJU's own Dhuhr (as
solar noon) and Asr (as the Shafi'i reference) and adds only the *incremental* solar-geometry
delta between a shadow factor of 1 and 2 — an approach that cancels almost all of that error,
since both the Shafi'i and Hanafi hour angles share it. Verified against the bundled data
across four zones and five dates spanning the year: the recomputed Shafi'i angle lands within
0–3 minutes of ACJU's own published value, and the Hanafi delta falls in the expected
51–74 minute range. The same formula runs twice — once in `src/geo.js` for the app, once in
`GeoMath.java` for the widgets, which read the timetable natively and never touch the
WebView.

## Location: auto-detect and Qibla

Settings → Location → **Auto-detect** gets a GPS fix and matches it to the nearest of the
13 ACJU zones by great-circle distance to each zone's approximate district-town coordinate.
That's the honest scope of it — Sri Lanka's official prayer times only exist for these 13
zones, so this picks the nearest one rather than computing anything per-coordinate.

The **Qibla** tab uses the same fix (or your zone's coordinate as a fallback) to compute the
great-circle bearing to the Kaaba (21.4225°N, 39.8262°E) and rotates a compass dial against
the device's live heading. The heading comes from the browser's `deviceorientationabsolute`
event, using the standard `360 − alpha` conversion to a clockwise compass bearing — this is
the one piece of this build that genuinely needs on-device verification, since orientation
event behaviour is a known messy corner across Android WebView versions and I have no
hardware to test it on. The numeric bearing and distance are computed from solid geo math
regardless of whether the compass rotates correctly, so the feature stays useful even if the
needle's sign is off on some device — and the app tells you to calibrate (move it in a
figure-8) if it looks wrong.

Neither feature phones anywhere: the fix comes from the phone's GPS/network location, the
nearest-zone match and the Qibla bearing are both computed on-device, and nothing is sent
over a network.

## Home-screen widgets

Two widgets, both tappable to open the app. Long-press the home screen → **Widgets** →
**Azan Time**.

- **Next prayer** (2×2) — the next prayer, its time, and how long is left
  (`in 2h 35m · Colombo`). After Isha it rolls over to tomorrow's Fajr.
- **Today's times** (4×2, resizable) — all six times in a row with the current period
  highlighted, plus the date and zone.

They follow the app: zone, 12/24-hour clock, your per-prayer time adjustments, and your
accent colour. Light and dark follow the system theme, not the app's own theme setting —
Android renders widgets with the launcher's palette, and fighting that looks wrong on the
home screen.

**How they stay current.** The widget sets one exact alarm for the next prayer moment, so the
highlight flips the instant a prayer arrives rather than up to half an hour later. Android's
own 30-minute refresh is the backstop. They also redraw on boot, on a timezone or clock
change, and whenever you change a setting in the app.

Widgets cannot read the app's `localStorage`, so `WidgetBridge` (a small Capacitor plugin in
`android/app/src/main/java/lk/azantime/clock/`) copies the handful of settings they need into
`SharedPreferences` on every settings change. The timetable itself is read straight from
`assets/prayer-times.json`, so a widget works before you have ever opened the app — it just
shows Colombo (zone 01) until you pick your zone.

## Installing on Android

1. Copy `out/AzanTime-1.3.0.apk` to the phone.
2. Tap it. Android will ask you to allow installs from this source — allow it.
3. On first launch, **allow notifications**.
4. On Android 12+, also allow **Alarms & reminders**:
   Settings → Apps → Azan Time → Alarms & reminders → allow.
   Without this Android may delay alerts by several minutes.
5. If your phone has aggressive battery saving (Xiaomi, Oppo, Vivo, Samsung), set Azan Time
   to **unrestricted / no battery optimisation**, or Android will silently drop the alarms.
6. **Check your alarm volume** — since alerts now play on that stream (see below), the ringer
   switch and media volume no longer control them. Turn the alarm volume up separately.
7. If you used **Auto-detect** or **Qibla**, allow the location permission when prompted.
   Coarse location is enough for both.

## Sounds

Bundled, and selectable per prayer for both the azan and the early reminder:

| Sound | Length | Licence |
|---|---|---|
| Adhan I *(default azan)* | 2:34 | CC0 1.0 — Adam-synagda |
| Adhan II | 3:07 | CC BY 3.0 — ejaz215 |
| Call Tone, Chime, Bell, Marimba, Beep | 2–11s | synthesised for this app by `tools/gen_sounds.py` |
| Device default / Silent | — | — |

Both recordings come from [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Adhan)
([Adhan I](https://commons.wikimedia.org/wiki/File:Beautiful_adhan.ogg),
[Adhan II](https://commons.wikimedia.org/wiki/File:33937_ejaz215_call-to-prayer-from-the-prophet-s-mo.ogg)).
CC BY requires credit, so the attribution is shown in the app's About section, not only here.
They are named neutrally because the source pages do not say where either was recorded — no
claim is made about the muezzin or the masjid.

### Adding your own audio

In any prayer's sound list, tap **Add your own audio…**. The system file picker opens, and the
file you choose is *copied into the app* — MP3, OGG, WAV or M4A, up to 12 MB. It then appears
in the list for every prayer, and a trash icon next to it removes it.

The copy matters. Android freezes a notification channel's sound when the channel is created,
and a document held only by a picker permission can become unreadable later, which turns the
alert silent with no warning. Owning the file avoids that. The system reads it through the
app's `FileProvider`, with an explicit read grant to `com.android.systemui` — without that
grant the channel plays nothing. A second, defensive grant goes to the `android` package
name too, in case some OEM skin resolves the sound through a different system component;
that one is unconfirmed on real hardware, so it's kept rather than assumed unnecessary.

This is Android-only. iOS requires notification sounds to ship inside the app bundle, so audio
added at runtime cannot be used there.

### A caveat on length

Android is designed around short notification sounds and can cut one off after roughly 30
seconds; how much you hear varies by manufacturer. The **full** recording always plays inside
the app when it is open at prayer time ("Play in the app" in Settings). If you want the
complete azan to play with the app closed and screen off, that needs a foreground playback
service rather than a notification sound — a bigger change, not in this build.

## Rebuilding

The toolchain lives **outside** this folder at `C:\azan-toolchain` (JDK 21 + Android SDK 35);
nothing was installed system-wide and no `PATH` was modified.

```bash
npm run apk
```

That runs the web build, `cap sync`, the native wiring, and `gradlew assembleRelease`.
The APK lands in `out/`. To iterate on the UI alone without Gradle:

```bash
npm run dev
```

### Signing

`android/azan-release.jks` signs the release. The password lives in
`android/keystore.properties`, which — like the `.jks` itself — is `.gitignore`'d and never
committed; do not paste it back into this file or anywhere else that gets shared or pushed
publicly, even in a private repo. **Keep both files** — Android will refuse to update an
installed app if a later APK is signed with a different key. Change the password with
`keytool -storepasswd` if you plan to publish.

## iOS

The app is Capacitor, so the same code runs on iOS, but the platform must be added on a Mac
with Xcode — Apple's toolchain does not run on Windows:

```bash
npx cap add ios && npx cap sync ios && npx cap open ios
```

Then set a signing team in Xcode and run. Notification sounds need to be added to the Xcode
project as bundle resources (the `.wav` files in `public/sounds/`), and iOS caps notification
sounds at 30 seconds too.

## How the data was built

`tools/scrape.py` downloads all 156 monthly PDFs from https://www.acju.lk/prayer-times/,
extracts the daily rows, and writes `data/prayer-times.json` (13 zones × 366 days × 6 times,
stored as minutes after midnight). Two quirks in the source are handled:

- Some months print dates as `Jun-1`, others as `1-Jun`.
- ACJU's Kurunegala PDFs are internally mislabelled `Zone: 05`, so the filename decides the
  zone, not the field inside the PDF.

Re-run it any time ACJU publishes a new year:

```bash
python tools/scrape.py
```

## Layout

```
src/core.js      data, settings, time maths, theming, Hanafi Asr wiring
src/geo.js       zone coordinates, Qibla bearing, Hanafi Asr solar-geometry delta
src/location.js  geolocation permission + fix, nearest-zone matching
src/notify.js    notification channels, scheduling, sound preview, widget sync
src/main.js      all four screens and the event handling
android/app/src/main/java/lk/azantime/clock/
                 WidgetSupport   timetable + prefs + redraw alarm
                 GeoMath         Java mirror of geo.js's Hanafi Asr delta, for the widgets
                 NextPrayerWidget / TodayTimesWidget
                 WidgetBridge    the web -> widget settings channel
                 SoundStore / SoundBridge   custom audio storage, alarm-stream channels
tools/           scraper, sound + icon generators, native wiring
data/            prayer-times.json and the cached source PDFs
out/             the built APK
```

Times are ACJU's published values, reproduced as-is. The app applies only the adjustment you
set yourself. Per ACJU's note, **sahar ends two minutes before Fajr**.

## Design

The typeface is [Outfit](https://fonts.google.com/specimen/Outfit) (SIL Open Font License),
self-hosted under `public/fonts/` in four static weights (400/500/600/700) — bundled, not
loaded from Google Fonts, so it doesn't depend on the network the rest of the app is built to
avoid. Cards carry no border; elevation comes from a shadow tinted to match the background
hue (not flat black) plus a hairline top sheen, rather than the generic "border + shadow +
white box" card look. Every tap target — rows, calendar cells, buttons, switches, tabs, sheet
options — has its own pressed-state feedback, since a touch interface has no hover to fall
back on. The violet accent was toned down from the original pick, which read as slightly
neon; the other five were already in a calmer range.

## Version history

- **1.3.0** — a full audit pass plus a visual redesign.
  **Fixed**: a real XSS hole — a custom audio file's display name reached the page unescaped
  in two places, so a filename like `<img src=x onerror=...>` would execute in the WebView,
  which has access to the app's own native plugins; every sound-name/description interpolation
  is now escaped. Zone 03's short name ("Mullaitivu") was silently failing to shorten in both
  the app and the widgets, because the stripping regex assumed every zone's name ends in
  "District" — zone 03's doesn't, it ends in a parenthetical. Opening a second prayer's
  settings accordion used to silently close whichever one was already open, the next time
  anything else on the screen re-rendered. Removing a custom sound left its notification
  channel behind forever instead of deleting it. A stale sound reference could make the app
  and the notification scheduler disagree about which channel to use. The release keystore's
  password was published in this README in plaintext — removed; the file itself was always
  gitignored, but the password shouldn't have been sitting next to it in the one document
  meant to be shared. Several smaller correctness and cleanup fixes are in the commit history.
  **Redesigned**: see Design, above.
- **1.2.0** — azan and reminder sounds now play on the alarm volume stream instead of
  notification/ringer, and bypass Do Not Disturb like a wake-up alarm does. Month gained a
  real calendar grid (tap a date to see its times), alongside the original table as a List
  view. Added a Hanafi/Shafi'i Asr method toggle, computed as a solar-geometry delta on top
  of ACJU's own Asr time and verified against the bundled data. Added location auto-detect
  (nearest of the 13 zones) and a Qibla compass tab. The compass's live heading is the one
  piece of this release untested on real hardware.
- **1.1.0** — bundled two freely-licensed adhan recordings (Adhan I is now the default azan
  sound) and added "Add your own audio…": a native file picker that copies an MP3/OGG/WAV/M4A
  into the app and binds it to its own notification channel via `FileProvider`.
- **1.0.2** — fixed the Settings screen failing to open (a missing import meant
  `accentHex` was undefined and the whole screen threw). Fixed the wide widget showing
  "Problem loading widget": its divider was a plain `<View>`, which `RemoteViews` refuses
  to inflate — it is a `FrameLayout` now. A render error can no longer blank a screen; it
  shows what broke and leaves the tab bar working.
- **1.0.1** — added the two home-screen widgets.
- **1.0** — first build.
