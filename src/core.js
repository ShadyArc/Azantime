import DATA from '../data/prayer-times.json';
import SOUND_FILES from './sounds.json';
import { hanafiAsrDeltaMinutes } from './geo.js';

/* ------------------------------------------------------------------ data -- */

export const ZONES = DATA.zones.map(z => ({
  id: z.id,
  name: titleCase(z.name),
  days: z.days
}));

function titleCase(s) {
  return s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
}

export const PRAYERS = [
  { key: 'fajr',    idx: 0, name: 'Fajr',    arabic: 'الفجر',   note: 'Dawn' },
  { key: 'sunrise', idx: 1, name: 'Sunrise', arabic: 'الشروق',  note: 'Shuruq — no prayer', isSunrise: true },
  { key: 'dhuhr',   idx: 2, name: 'Dhuhr',   arabic: 'الظهر',   note: 'Midday' },
  { key: 'asr',     idx: 3, name: 'Asr',     arabic: 'العصر',   note: 'Afternoon' },
  { key: 'maghrib', idx: 4, name: 'Maghrib', arabic: 'المغرب',  note: 'Sunset' },
  { key: 'isha',    idx: 5, name: 'Isha',    arabic: 'العشاء',  note: 'Night' }
];

/* ---------------------------------------------------------------- sounds -- */

const ORDER = ['adhan_1', 'adhan_2', 'call_tone', 'chime', 'bell', 'marimba', 'beep'];

const PRETTY = {
  adhan_1:   ['Adhan I', 'Full call to prayer, 2:34 — CC0'],
  adhan_2:   ['Adhan II', 'Full call to prayer, 3:07 — CC BY, ejaz215'],
  call_tone: ['Call Tone', 'Long solemn tone, 11s'],
  chime:     ['Chime', 'Gentle rising bells, 5s'],
  bell:      ['Bell', 'Single warm bell, 4s'],
  marimba:   ['Marimba', 'Soft mallet triplet, 3s'],
  beep:      ['Beep', 'Polite double tone, 2s']
};

const BUNDLED = SOUND_FILES.slice().sort((a, b) => {
  const ia = ORDER.indexOf(a.replace(/\.[^.]+$/, '')), ib = ORDER.indexOf(b.replace(/\.[^.]+$/, ''));
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
}).map(f => {
  const id = f.replace(/\.[^.]+$/, '');
  const p = PRETTY[id];
  return {
    id,
    file: f,
    src: `sounds/${f}`,
    name: p ? p[0] : titleCase(id.replace(/[_-]+/g, ' ')),
    desc: p ? p[1] : 'Bundled audio'
  };
});

const TAIL = [
  { id: 'default', file: null, src: null, name: 'Device default', desc: 'Your phone’s notification sound' },
  { id: 'silent',  file: null, src: null, name: 'Silent', desc: 'Banner only, no sound' }
];

/** Rebuilt whenever the user adds or removes their own audio; importers see the
 *  new value because ES module bindings are live. */
export let SOUNDS = [...BUNDLED, ...TAIL];
let CUSTOM = [];   // internal bookkeeping only - nothing outside this module needs it

export function setCustomSounds(list) {
  CUSTOM = (list || []).map(c => ({
    id: c.id,
    file: null,          // not a bundled resource; the native side holds the URI
    src: c.src || null,  // a WebView-readable URL for previewing
    custom: true,
    name: c.name || 'Your audio',
    desc: 'Your own audio'
  }));
  SOUNDS = [...BUNDLED, ...CUSTOM, ...TAIL];
}

export const soundById = id =>
  SOUNDS.find(s => s.id === id) || SOUNDS.find(s => s.id === 'default');

const ACCENTS = {
  emerald: ['#1f9d76', '#06231b'],
  azure:   ['#2f7fd8', '#0a1e36'],
  violet:  ['#8268e2', '#1c1233'],   // desaturated from #7a5af0 (~83% sat, read as neon) to ~68%, matching the other five
  amber:   ['#d1852a', '#2d1b06'],
  rose:    ['#d94f6e', '#320d17'],
  slate:   ['#5a7186', '#111a22']
};
export const ACCENT_KEYS = Object.keys(ACCENTS);
export const accentHex = k => (ACCENTS[k] || ACCENTS.emerald)[0];

/** The slice of settings the home-screen widgets need. Kept small on purpose:
 *  widgets re-read this on every redraw. */
export function widgetState() {
  return {
    zone: settings.zone,
    clock24: settings.clock24,
    offsets: PRAYERS.map(p => settings.prayers[p.key].offset | 0),
    accent: accentHex(settings.accent),
    asrMethod: settings.asrMethod
  };
}

/* -------------------------------------------------------------- settings -- */

const KEY = 'azan.settings.v1';

function defaultPrayer(p) {
  return {
    azan: !p.isSunrise,
    sound: 'adhan_1',
    offset: 0,
    pre: !p.isSunrise,
    preMins: 10,
    preSound: 'chime'
  };
}

export function defaults() {
  const prayers = {};
  PRAYERS.forEach(p => { prayers[p.key] = defaultPrayer(p); });
  prayers.sunrise.sound = 'marimba';
  prayers.sunrise.preSound = 'marimba';
  return {
    zone: '01',
    asrMethod: 'shafii',
    lastLocation: null,
    theme: 'auto',
    accent: 'emerald',
    clock24: false,
    showSeconds: true,
    showHijri: true,
    hijriOffset: 0,
    vibrate: true,
    playInApp: true,
    scheduleDays: 7,
    prayers
  };
}

function deepMerge(base, over) {
  if (over === null || typeof over !== 'object' || Array.isArray(over)) return base;
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const k of Object.keys(over)) {
    out[k] = k in base && base[k] && typeof base[k] === 'object'
      ? deepMerge(base[k], over[k])
      : over[k];
  }
  return out;
}

export let settings = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? deepMerge(defaults(), JSON.parse(raw)) : defaults();
  } catch {
    return defaults();
  }
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ }
}

export function resetSettings() {
  settings = defaults();
  save();
}

export function applyTheme() {
  const dark = settings.theme === 'dark' ||
    (settings.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const [accent, deep] = ACCENTS[settings.accent] || ACCENTS.emerald;
  const r = document.documentElement;
  r.dataset.theme = dark ? 'dark' : 'light';
  r.style.setProperty('--accent', accent);
  r.style.setProperty('--accent-deep', deep);
  r.style.setProperty('--accent-soft', accent + (dark ? '2e' : '1f'));
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = dark ? '#0b1210' : '#f4f6f5';
}

/* ----------------------------------------------------------------- times -- */

export const zoneById = id => ZONES.find(z => z.id === id) || ZONES[0];

export const dayKey = d =>
  String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

/** Base ACJU times for a date, in minutes after midnight — the published
 *  Shafi'i-shadow values, unmodified. */
export function rawTimes(zoneId, date) {
  const z = zoneById(zoneId);
  return z.days[dayKey(date)] || z.days['01-01'];
}

/** rawTimes with the Hanafi Asr adjustment applied, if that method is
 *  selected. Everything downstream (Today, Month, notifications, widgets)
 *  should read Asr through this, not through rawTimes directly. */
export function methodTimes(zoneId, date) {
  const t = rawTimes(zoneId, date).slice();
  if (settings.asrMethod === 'hanafi') {
    t[3] += hanafiAsrDeltaMinutes(zoneId, date);
  }
  return t;
}

/** methodTimes with the user's per-prayer manual adjustment applied. */
export function timesFor(zoneId, date) {
  const base = methodTimes(zoneId, date);
  return PRAYERS.map(p => base[p.idx] + (settings.prayers[p.key].offset | 0));
}

export function fmtTime(mins) {
  let m = ((mins % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0');
  if (settings.clock24) return String(h).padStart(2, '0') + ':' + mm;
  const ap = h < 12 ? 'AM' : 'PM';
  return (h % 12 || 12) + ':' + mm + ' ' + ap;
}

export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  x.setHours(0, 0, 0, 0);
  return x;
};

/** The next upcoming prayer, searching today then tomorrow. */
export function nextPrayer(now = new Date()) {
  const nowMins = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const today = timesFor(settings.zone, now);
  for (let i = 0; i < PRAYERS.length; i++) {
    if (today[i] > nowMins) {
      return { prayer: PRAYERS[i], at: today[i], date: now, prevAt: i ? today[i - 1] : null, tomorrow: false };
    }
  }
  const tmr = addDays(now, 1);
  return {
    prayer: PRAYERS[0],
    at: timesFor(settings.zone, tmr)[0] + 1440,
    date: tmr,
    prevAt: today[PRAYERS.length - 1],
    tomorrow: true
  };
}

/** Index of the prayer period we are currently inside (0..5), or -1 before Fajr. */
export function currentIndex(now = new Date()) {
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const t = timesFor(settings.zone, now);
  let cur = -1;
  for (let i = 0; i < t.length; i++) if (nowMins >= t[i]) cur = i;
  return cur;
}

export function hijriString(date) {
  try {
    const d = addDays(date, settings.hijriOffset | 0);
    return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn',
      { day: 'numeric', month: 'long', year: 'numeric' })
      .format(d)
      .replace(/\s*AH$/, '') + ' AH';
  } catch {
    return '';
  }
}
