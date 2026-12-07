import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  PRAYERS, SOUNDS, settings, soundById, timesFor, fmtTime, addDays, zoneById,
  widgetState, setCustomSounds
} from './core.js';

const WidgetBridge = registerPlugin('WidgetBridge');
const SoundBridge = registerPlugin('SoundBridge');

export const isNative = () => Capacitor.isNativePlatform();
const isAndroid = () => Capacitor.getPlatform() === 'android';
const isIOS = () => Capacitor.getPlatform() === 'ios';

/* iOS can only play notification sounds that ship in the app bundle as
   .caf/.wav/.aiff and are under 30s, so the iOS build bundles a <id>.caf
   copy of every sound (ios-resources/sounds, adhans clipped to ~30s). */
const notifSound = s => {
  if (!s.file) return undefined;
  return isIOS() ? `${s.id}.caf` : s.file;
};

/* WKWebView can't decode Ogg Vorbis, so iOS previews/in-app playback use an
   AAC copy of the .ogg recordings (public/sounds-ios). */
const playableSrc = s => {
  if (!s.src) return null;
  if (isIOS() && s.file && /\.ogg$/i.test(s.file)) return `sounds-ios/${s.id}.m4a`;
  return s.src;
};

/** Hand the home-screen widgets the current settings and ask them to redraw.
 *  Widgets cannot see the WebView's localStorage, so this is the only channel. */
export async function syncWidgets() {
  if (!isNative()) return false;
  try {
    await WidgetBridge.sync({ state: JSON.stringify(widgetState()) });
    return true;
  } catch {
    return false;   // no widget placed, or an older build without the plugin
  }
}

/* ------------------------------------------------------- the user's audio -- */

/** Load the audio the user added, so it appears alongside the bundled sounds. */
export async function loadCustomSounds() {
  if (!isAndroid()) { setCustomSounds([]); return []; }
  try {
    const { sounds } = await SoundBridge.list();
    const mapped = (sounds || []).map(s => ({
      id: s.id,
      name: s.name,
      src: s.path ? Capacitor.convertFileSrc(s.path) : null
    }));
    setCustomSounds(mapped);
    return mapped;
  } catch {
    setCustomSounds([]);
    return [];
  }
}

/** Open the system file picker and copy the chosen audio into the app.
 *  Resolves to the new sound, or null when the user backed out. */
export async function addCustomSound() {
  if (!isAndroid()) throw new Error('Adding your own audio needs the Android app');
  const res = await SoundBridge.pick();
  if (!res || res.cancelled) return null;
  await loadCustomSounds();
  return soundById(res.id);
}

export async function removeCustomSound(id) {
  if (!isAndroid()) return false;
  try {
    await SoundBridge.remove({ id });
  } catch { /* already gone */ }
  // anything still pointing at it falls back to the default alert tone
  for (const p of PRAYERS) {
    const c = settings.prayers[p.key];
    if (c.sound === id) c.sound = 'adhan_1';
    if (c.preSound === id) c.preSound = 'chime';
  }
  await loadCustomSounds();
  return true;
}

/* --------------------------------------------------------------- channels -- */

/* Must match SoundStore.ensureChannel on the Java side (including SCHEMA),
   because the id is how the two halves agree on which channel a notification
   belongs to. */
const CHANNEL_SCHEMA = 'v2';
const channelId = (kind, soundId, vibrate) =>
  `${CHANNEL_SCHEMA}_${kind}_${String(soundId).replace(/[^a-zA-Z0-9_]/g, '_')}${vibrate ? '_v' : ''}`;

/** Create every channel the current settings can reach. Android freezes a
 *  channel's sound at creation, so one channel per (kind, sound) pair.
 *
 *  Keys are built from soundById(...).id, not the raw settings field: if a
 *  stored sound reference has gone stale (e.g. custom audio that existed on
 *  another device but wasn't restored here), soundById() already falls back
 *  to 'default' - make() below resolves the same way when it computes a
 *  notification's channelId, so the two have to agree on the same fallback
 *  or a notification can end up scheduled against a channel that was never
 *  created. */
async function ensureChannels() {
  if (!isAndroid()) return;
  const wanted = new Set();
  for (const p of PRAYERS) {
    const c = settings.prayers[p.key];
    if (c.azan) wanted.add('a|' + soundById(c.sound).id);
    if (c.pre) wanted.add('r|' + soundById(c.preSound).id);
  }
  await Promise.all([...wanted].map(async key => {
    const i = key.indexOf('|');
    try {
      await SoundBridge.ensureChannel({
        kind: key.slice(0, i),
        soundId: key.slice(i + 1),
        vibrate: settings.vibrate
      });
    } catch { /* an older build without the plugin: fall back below */ }
  }));
}

export async function ensurePermission(ask = true) {
  if (!isNative()) return 'granted';
  let p = await LocalNotifications.checkPermissions();
  if (p.display !== 'granted' && ask) p = await LocalNotifications.requestPermissions();
  return p.display;
}

export async function permissionState() {
  if (!isNative()) return 'granted';
  try { return (await LocalNotifications.checkPermissions()).display; } catch { return 'prompt'; }
}

/* -------------------------------------------------------------- schedule -- */

/* Notification ids are deterministic so a reschedule replaces the old alarm
   instead of stacking a duplicate:  day*100 + prayer*10 + kind. */
const DAY_MS = 86400000;
const dayNo = d => Math.floor(
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / DAY_MS) % 9000;
const notifId = (d, pIdx, kind) => dayNo(d) * 100 + pIdx * 10 + kind;

/** Everything the app would fire over the next `scheduleDays` days. */
export function plan(from = new Date()) {
  const out = [];
  const zone = zoneById(settings.zone).name;
  const days = Math.max(1, Math.min(30, settings.scheduleDays | 0));

  for (let d = 0; d < days; d++) {
    const date = addDays(from, d);
    const times = timesFor(settings.zone, date);

    PRAYERS.forEach((p, i) => {
      const cfg = settings.prayers[p.key];
      const at = times[i];

      if (cfg.pre && cfg.preMins > 0) {
        out.push(make(date, at - cfg.preMins, p, i, 1, cfg.preSound,
          `${p.name} in ${cfg.preMins} min`,
          `${p.name} at ${fmtTime(at)} · ${zone}`));
      }
      if (cfg.azan) {
        out.push(make(date, at, p, i, 0, cfg.sound,
          p.isSunrise ? 'Sunrise' : `It's time for ${p.name}`,
          p.isSunrise
            ? `Shuruq at ${fmtTime(at)} · ${zone}`
            : `${p.arabic} · ${fmtTime(at)} · ${zone}`));
      }
    });
  }

  const now = Date.now();
  return out.filter(n => n.schedule.at.getTime() > now + 5000)
            .sort((a, b) => a.schedule.at - b.schedule.at)
            .slice(0, 480);   // stay well under Android's alarm ceiling
}

function make(date, mins, p, i, kind, soundId, title, body) {
  const at = new Date(date);
  at.setHours(0, Math.round(mins), 0, 0);
  const s = soundById(soundId);
  return {
    id: notifId(date, i, kind),
    title,
    body,
    channelId: channelId(kind ? 'r' : 'a', s.id, settings.vibrate),
    // iOS names a bundled file directly; custom audio is Android-only because
    // iOS notification sounds have to ship inside the app bundle.
    sound: notifSound(s),
    smallIcon: 'ic_stat_azan',
    iconColor: '#1f9d76',
    ongoing: false,
    autoCancel: true,
    schedule: { at, allowWhileIdle: true }
  };
}

/** Cancel everything we own, then lay down a fresh window of alarms. */
export async function reschedule() {
  if (!isNative()) return { count: plan().length, native: false };
  await ensureChannels();
  if (await ensurePermission(false) !== 'granted') return { count: 0, native: true, denied: true };

  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map(n => ({ id: n.id }))
      });
    }
  } catch { /* nothing pending */ }

  const notifications = plan();
  for (let i = 0; i < notifications.length; i += 50) {
    await LocalNotifications.schedule({ notifications: notifications.slice(i, i + 50) });
  }
  return { count: notifications.length, native: true };
}

export async function pendingCount() {
  if (!isNative()) return plan().length;
  try { return (await LocalNotifications.getPending()).notifications.length; } catch { return 0; }
}

/* ------------------------------------------------------------ previewing -- */

let audio = null;
let audioId = null;

export function stopPreview() {
  if (audio) { audio.pause(); audio.currentTime = 0; }
  audio = null;
  audioId = null;
}

export function preview(soundId) {
  const s = soundById(soundId);
  const wasPlaying = audioId === s.id;
  stopPreview();
  if (wasPlaying) return false;          // tapping play again stops it

  if (!s.src) {
    if (settings.vibrate && navigator.vibrate) navigator.vibrate([160, 90, 160]);
    return false;
  }
  audio = new Audio(playableSrc(s));
  audioId = s.id;
  audio.volume = 1;
  audio.onended = () => { if (audioId === s.id) { audio = null; audioId = null; } };
  audio.play().catch(() => {});
  return true;
}

/** Fired in-app when a prayer moment passes while the app is on screen.
 *  This is the full recording, not the clipped notification sound. */
export function playFor(prayerKey) {
  if (!settings.playInApp) return;
  preview(settings.prayers[prayerKey].sound);
  if (settings.vibrate && navigator.vibrate) navigator.vibrate([320, 140, 320]);
}
