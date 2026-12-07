"""Wires app-level Android bits that `cap sync` does not manage:
sound resources, app name, exact-alarm permissions and a boot receiver."""
import os, re, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAIN = os.path.join(ROOT, "android", "app", "src", "main")
RES = os.path.join(MAIN, "res")

# --- notification sounds: Android reads them from res/raw ---------------------
raw = os.path.join(RES, "raw")
os.makedirs(raw, exist_ok=True)
for f in sorted(os.listdir(os.path.join(ROOT, "public", "sounds"))):
    safe = re.sub(r"[^a-z0-9_.]", "_", f.lower())
    if not re.match(r"^[a-z]", safe):
        safe = "s_" + safe
    shutil.copy(os.path.join(ROOT, "public", "sounds", f), os.path.join(raw, safe))
print("raw sounds:", sorted(os.listdir(raw)))

# --- app name -----------------------------------------------------------------
sp = os.path.join(RES, "values", "strings.xml")
s = open(sp, encoding="utf-8").read()
s = re.sub(r'(<string name="(app_name|title_activity_main)">)[^<]*(</string>)',
           r'\1Azan Time\3', s)
open(sp, "w", encoding="utf-8").write(s)

# --- permissions --------------------------------------------------------------
mp = os.path.join(MAIN, "AndroidManifest.xml")
m = open(mp, encoding="utf-8").read()
perms = [
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.SCHEDULE_EXACT_ALARM",
    "android.permission.USE_EXACT_ALARM",
    "android.permission.RECEIVE_BOOT_COMPLETED",
    "android.permission.VIBRATE",
    "android.permission.WAKE_LOCK",
    "android.permission.ACCESS_COARSE_LOCATION",
    "android.permission.ACCESS_FINE_LOCATION",
]
add = "".join(f'\n    <uses-permission android:name="{p}" />'
              for p in perms if f'android:name="{p}"' not in m)
if add:
    m = m.replace("</manifest>", add + "\n\n</manifest>")

# keep the splash/status bar honest and stop rotation from re-laying the clock out
if "android:screenOrientation" not in m:
    m = m.replace('android:launchMode="singleTask"',
                  'android:launchMode="singleTask"\n            android:screenOrientation="portrait"')

# --- home-screen widgets ------------------------------------------------------
# Exported, because BOOT_COMPLETED and TIME_SET are implicit system broadcasts
# that never reach a receiver locked to our own UID.
WIDGETS = [("NextPrayerWidget", "widget_next_info"), ("TodayTimesWidget", "widget_today_info")]
receivers = ""
for cls, info in WIDGETS:
    if f'android:name=".{cls}"' in m:
        continue
    receivers += f"""
        <receiver
            android:name=".{cls}"
            android:exported="true">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="lk.azantime.clock.WIDGET_TICK" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
                <action android:name="android.intent.action.DATE_CHANGED" />
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/{info}" />
        </receiver>
"""
if receivers:
    m = m.replace("    </application>", receivers + "    </application>")

open(mp, "w", encoding="utf-8").write(m)
print("manifest permissions + widget receivers ok")

# --- FileProvider must expose the user's own audio ----------------------------
# The notification manager reads the sound through a content:// URI, so the
# directory we copy uploads into has to be declared here.
fp = os.path.join(RES, "xml", "file_paths.xml")
f = open(fp, encoding="utf-8").read()
if 'name="sounds"' not in f:
    f = f.replace("</paths>", '    <files-path name="sounds" path="sounds/" />\n</paths>')
    open(fp, "w", encoding="utf-8").write(f)
    print("file_paths: sounds/ exposed")
else:
    print("file_paths: already exposes sounds/")

# --- the widgets read the timetable straight from assets ----------------------
assets = os.path.join(MAIN, "assets")
os.makedirs(assets, exist_ok=True)
shutil.copy(os.path.join(ROOT, "data", "prayer-times.json"),
            os.path.join(assets, "prayer-times.json"))
print("timetable copied to native assets")

# --- release signing ----------------------------------------------------------
gp = os.path.join(ROOT, "android", "app", "build.gradle")
g = open(gp, encoding="utf-8").read()
if "signingConfigs" not in g:
    g = g.replace("""    buildTypes {
        release {""", """    signingConfigs {
        release {
            def props = new Properties()
            def f = rootProject.file("keystore.properties")
            if (f.exists()) {
                f.withInputStream { props.load(it) }
                storeFile file(props['storeFile'])
                storePassword props['storePassword']
                keyAlias props['keyAlias']
                keyPassword props['keyPassword']
            }
        }
    }
    buildTypes {
        release {
            signingConfig rootProject.file("keystore.properties").exists() ? signingConfigs.release : signingConfigs.debug""")
    open(gp, "w", encoding="utf-8").write(g)
    print("release signing config added")
else:
    print("signing config already present")
