import { App } from '@capacitor/app';
import {
  ZONES, PRAYERS, SOUNDS, ACCENT_KEYS, settings, save, resetSettings, applyTheme,
  zoneById, timesFor, methodTimes, fmtTime, addDays, nextPrayer, currentIndex,
  hijriString, soundById, accentHex
} from './core.js';
import {
  isNative, ensurePermission, permissionState, reschedule, pendingCount,
  preview, stopPreview, playFor, plan, syncWidgets,
  loadCustomSounds, addCustomSound, removeCustomSound
} from './notify.js';
import { ZONE_COORDS } from './geo.js';
import { locate, detectZone, qiblaFrom } from './location.js';

/* -------------------------------------------------------------- svg bits -- */

const svg = (d, extra = '') =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
        stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;

const ICON = {
  fajr:    svg('<path d="M12 3v3M5.6 8.6 7.7 10.7M18.4 8.6l-2.1 2.1M3 17h18M8 17a4 4 0 0 1 8 0"/><path d="M3 21h18"/>'),
  sunrise: svg('<circle cx="12" cy="13" r="4"/><path d="M12 3v3M4.9 6.9 7 9M19.1 6.9 17 9M2 17h20M5 21h14"/>'),
  dhuhr:   svg('<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.6M12 19.4V22M2 12h2.6M19.4 12H22M4.9 4.9l1.9 1.9M17.2 17.2l1.9 1.9M19.1 4.9l-1.9 1.9M6.8 17.2l-1.9 1.9"/>'),
  asr:     svg('<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.6M2 12h2.6M19.4 12H22M4.9 4.9l1.9 1.9M17.2 17.2l1.9 1.9"/>'),
  maghrib: svg('<path d="M12 16V3M8.5 6.5 12 3l3.5 3.5" transform="rotate(180 12 9.5)"/><circle cx="12" cy="15" r="0"/><path d="M2 17h20M5 21h14M7 13a5 5 0 0 1 10 0"/>'),
  isha:    svg('<path d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1Z"/><path d="M17 4.2l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5Z"/>'),
  today:   svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/><circle cx="12" cy="15.5" r="1.6" fill="currentColor" stroke="none"/>'),
  month:   svg('<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2.5v3M16 2.5v3M8 13h3M13 13h3M8 17h3M13 17h3"/>'),
  gear:    svg('<circle cx="12" cy="12" r="3.2"/><path d="M19.4 14.4a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.56V21a2 2 0 1 1-4 0v-.11a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1H3a2 2 0 1 1 0-4h.11a1.7 1.7 0 0 0 1.56-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34H9a1.7 1.7 0 0 0 1-1.56V3a2 2 0 1 1 4 0v.11a1.7 1.7 0 0 0 1 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87V9a1.7 1.7 0 0 0 1.56 1H21a2 2 0 1 1 0 4h-.11a1.7 1.7 0 0 0-1.49 1.4Z"/>'),
  pin:     svg('<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>'),
  chev:    svg('<path d="m9 5 7 7-7 7"/>'),
  left:    svg('<path d="m15 5-7 7 7 7"/>'),
  right:   svg('<path d="m9 5 7 7-7 7"/>'),
  tick:    svg('<path d="m5 13 4 4L19 7"/>', 'stroke-width="2.4"'),
  play:    svg('<path d="M7 4.5v15l12-7.5Z" fill="currentColor" stroke="none"/>'),
  trash:   svg('<path d="M4 7h16M10 7V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v2M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/>'),
  upload:  svg('<path d="M12 16V4M8 8l4-4 4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>'),
  alert:   svg('<path d="M12 3a6 6 0 0 0-6 6v3.5L4.5 16h15L18 12.5V9a6 6 0 0 0-6-6Z"/><path d="M10 19a2 2 0 0 0 4 0"/>'),
  target:  svg('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
  qibla:   svg('<path d="M12 2 14.7 9.3 22 12 14.7 14.7 12 22 9.3 14.7 2 12 9.3 9.3Z"/>')
};

/* ---------------------------------------------------------------- helpers -- */

let view = 'today';
let monthCursor = new Date();
let selectedDate = new Date();
let selectedDateTouched = false;   // once the user taps a date, stop silently following "today"
let monthMode = 'calendar';   // 'calendar' | 'list', session-only like the rest of these
let openPrayers = new Set();   // which prayer accordions are open - a Set so more than one can stay open across a re-render
let sheet = null;

const $ = sel => document.querySelector(sel);
// End-anchored "strip District" breaks on zones like 03 whose first segment
// is "Mullaitivu District (Except Nallur)" - it doesn't end in "District", it
// ends in ")". Strip the word itself plus any parenthetical qualifier instead.
const shortZone = () => zoneById(settings.zone).name.split(',')[0]
  .replace(/\bDistrict\b/, '').replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function toast(msg) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2400);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

function commit(opts = {}) {
  save();
  applyTheme();
  render();
  syncWidgets();
  if (opts.resched !== false) queueReschedule();
}

let reschedTimer = null;
function queueReschedule() {
  clearTimeout(reschedTimer);
  reschedTimer = setTimeout(() => reschedule().catch(() => {}), 900);
}

/* ------------------------------------------------------------------ views -- */

function heroHTML() {
  const n = nextPrayer();
  return `
  <div class="hero" id="hero">
    <div class="lbl">${n.tomorrow ? 'Tomorrow · Next prayer' : 'Next prayer'}</div>
    <p class="name">${n.prayer.name}</p>
    <div class="at">${fmtTime(n.at)} · ${esc(shortZone())}</div>
    <div class="cd"><b id="cd">--:--</b><i>remaining</i></div>
    <div class="bar"><i id="cdbar" style="width:0%"></i></div>
  </div>`;
}

function tickHero() {
  const cd = $('#cd');
  if (!cd) return;
  const now = new Date();
  const n = nextPrayer(now);
  const nowMins = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  let left = n.at - nowMins;
  if (left < 0) left += 1440;

  const h = Math.floor(left / 60);
  const m = Math.floor(left % 60);
  const s = Math.floor((left * 60) % 60);
  cd.textContent = settings.showSeconds
    ? (h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
         : `${m}:${String(s).padStart(2, '0')}`)
    : (h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`);

  const bar = $('#cdbar');
  if (bar && n.prevAt != null) {
    const span = n.at - n.prevAt;
    bar.style.width = span > 0 ? Math.max(0, Math.min(100, (1 - left / span) * 100)) + '%' : '0%';
  }
  if (Math.floor(left * 60) <= 0) setTimeout(render, 1200);
}

function todayHTML() {
  const now = new Date();
  const t = timesFor(settings.zone, now);
  const cur = currentIndex(now);
  const dateStr = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });

  const rows = PRAYERS.map((p, i) => {
    const c = settings.prayers[p.key];
    const flags = [
      `<span class="flag ${c.azan ? 'on' : ''}">${c.azan ? esc(soundById(c.sound).name) : 'no alert'}</span>`,
      c.pre && c.preMins > 0 ? `<span class="flag on">${c.preMins}m early</span>` : '',
      c.offset ? `<span class="flag">${c.offset > 0 ? '+' : ''}${c.offset} min</span>` : ''
    ].join('');
    const isNow = i === cur;
    return `
    <button class="row ${isNow ? 'now' : ''} ${p.isSunrise ? 'muted' : ''}" data-goto-prayer="${p.key}">
      <span class="ico">${ICON[p.key]}</span>
      <span class="t">
        <b>${p.name}</b>
        <span class="flags">${flags}</span>
      </span>
      <span class="v">${fmtTime(t[i])}</span>
    </button>`;
  }).join('');

  return `
  <div class="screen" id="screen">
    <div class="topbar">
      <div>
        <h1>${dateStr}</h1>
        <p class="sub">${settings.showHijri ? esc(hijriString(now)) : 'ACJU prayer times'}</p>
      </div>
      <button class="zonepill" data-open="zone">${ICON.pin}<span>${esc(shortZone())}</span></button>
    </div>
    ${heroHTML()}
    <div class="sect">
      <h2>Today’s times</h2>
      <div class="card">${rows}</div>
    </div>
    <p class="note">Times published by All Ceylon Jamiyyathul Ulama (ACJU) for
      ${esc(zoneById(settings.zone).name)}. Tap any prayer to change its alert.</p>
  </div>`;
}

const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function calendarGridHTML() {
  const y = monthCursor.getFullYear(), m = monthCursor.getMonth();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const firstDow = new Date(y, m, 1).getDay();
  const today = new Date();

  let cells = '';
  for (let i = 0; i < firstDow; i++) cells += '<i class="cal-cell cal-pad"></i>';
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(y, m, d);
    const cls = [sameDay(date, today) && 'cal-today', sameDay(date, selectedDate) && 'cal-sel']
      .filter(Boolean).join(' ');
    cells += `<button class="cal-cell ${cls}" data-pickdate="${y}-${m}-${d}">${d}</button>`;
  }
  const trailing = (7 - ((firstDow + daysInMonth) % 7)) % 7;
  for (let i = 0; i < trailing; i++) cells += '<i class="cal-cell cal-pad"></i>';

  return `
  <div class="card cal-wrap">
    <div class="cal-dow">${WEEKDAYS.map(w => `<span>${w}</span>`).join('')}</div>
    <div class="cal-grid">${cells}</div>
  </div>`;
}

function dayDetailHTML() {
  const t = timesFor(settings.zone, selectedDate);
  const isToday = sameDay(selectedDate, new Date());
  const cur = isToday ? currentIndex(new Date()) : -1;
  const dateStr = selectedDate.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  const rows = PRAYERS.map((p, i) => `
    <div class="row static ${i === cur ? 'now' : ''} ${p.isSunrise ? 'muted' : ''}">
      <span class="ico">${ICON[p.key]}</span>
      <span class="t"><b>${p.name}</b></span>
      <span class="v">${fmtTime(t[i])}</span>
    </div>`).join('');

  return `
  <div class="sect">
    <h2>${esc(dateStr)}${isToday ? ' · Today' : ''}</h2>
    <div class="card">${rows}</div>
  </div>`;
}

function listTableHTML() {
  const y = monthCursor.getFullYear(), m = monthCursor.getMonth();
  const days = new Date(y, m + 1, 0).getDate();
  const today = new Date();
  const isThis = today.getFullYear() === y && today.getMonth() === m;

  let body = '';
  for (let d = 1; d <= days; d++) {
    const date = new Date(y, m, d);
    const t = methodTimes(settings.zone, date)
      .map((v, i) => v + (settings.prayers[PRAYERS[i].key].offset | 0));
    const isToday = isThis && today.getDate() === d;
    body += `<tr class="${isToday ? 'today' : ''}" ${isToday ? 'id="todayrow"' : ''}>
      <td>${d} ${date.toLocaleDateString(undefined, { weekday: 'short' })}</td>
      ${t.map(v => `<td>${fmtTime(v)}</td>`).join('')}</tr>`;
  }

  return `
  <div class="card tblwrap">
    <table>
      <thead><tr><th>Date</th>${PRAYERS.map(p => `<th>${p.name}</th>`).join('')}</tr></thead>
      <tbody>${body}</tbody>
    </table>
  </div>`;
}

function monthHTML() {
  // Until the user taps a specific date, "selected" silently tracks today -
  // otherwise a long-lived session open past midnight would keep the detail
  // panel showing yesterday with no "Today" label.
  if (!selectedDateTouched) selectedDate = new Date();
  const y = monthCursor.getFullYear(), m = monthCursor.getMonth();
  const modeSeg = [['calendar', 'Calendar'], ['list', 'List']].map(([v, l]) =>
    `<button data-monthmode="${v}" aria-pressed="${monthMode === v}">${l}</button>`).join('');

  return `
  <div class="screen" id="screen">
    <div class="topbar">
      <div>
        <h1>${MONTHS[m]} ${y}</h1>
        <p class="sub">${esc(zoneById(settings.zone).name)}</p>
      </div>
      <button class="zonepill" data-open="zone">${ICON.pin}<span>${esc(shortZone())}</span></button>
    </div>
    <div class="monthnav">
      <button class="btn icon" data-month="-1">${ICON.left}</button>
      <span class="seg">${modeSeg}</span>
      <button class="btn icon" data-month="1">${ICON.right}</button>
    </div>
    ${monthMode === 'calendar' ? calendarGridHTML() + dayDetailHTML() : listTableHTML()}
    <p class="note">${monthMode === 'calendar'
      ? 'Tap any date to see its six times for that day.'
      : 'Manual adjustments and your Asr method are included in this table.'}</p>
  </div>`;
}

function fieldSwitch(label, sub, action, on) {
  return `<div class="field">
    <span class="fl"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span>
    <button class="sw" role="switch" aria-checked="${on}" data-toggle="${action}"></button>
  </div>`;
}

function stepper(action, value, unit) {
  return `<span class="stepper">
    <button data-step="${action}:-1">−</button>
    <b>${value >= 0 && unit === 'min' ? (value > 0 ? '+' : '') : ''}${value} ${unit}</b>
    <button data-step="${action}:1">+</button>
  </span>`;
}

function prayerAccordion(p) {
  const c = settings.prayers[p.key];
  const open = openPrayers.has(p.key);
  return `
  <details class="acc" ${open ? 'open' : ''} data-acc="${p.key}">
    <summary>
      <span class="ico">${ICON[p.key]}</span>
      <span class="t"><b>${p.name}</b>
        <small>${c.azan ? esc(soundById(c.sound).name) : 'No alert'}${c.pre && c.preMins ? ` · ${c.preMins} min early` : ''}</small>
      </span>
      <span class="chev">${ICON.chev}</span>
    </summary>
    <div class="accbody">
      ${fieldSwitch(p.isSunrise ? 'Alert at sunrise' : 'Alert at azan time',
        p.isSunrise ? 'Shuruq is not a prayer time' : 'Fires exactly at the prayer time',
        `p:${p.key}:azan`, c.azan)}
      <div class="field">
        <span class="fl"><b>Sound</b><small>${esc(soundById(c.sound).desc)}</small></span>
        <button class="btn" data-sound="${p.key}:sound">${esc(soundById(c.sound).name)}</button>
      </div>
      ${fieldSwitch('Early reminder', 'A heads-up before the time', `p:${p.key}:pre`, c.pre)}
      ${c.pre ? `
      <div class="field">
        <span class="fl"><b>Remind me</b><small>Before ${p.name}</small></span>
        ${stepper(`p:${p.key}:preMins`, c.preMins, 'min')}
      </div>
      <div class="field">
        <span class="fl"><b>Reminder sound</b><small>${esc(soundById(c.preSound).desc)}</small></span>
        <button class="btn" data-sound="${p.key}:preSound">${esc(soundById(c.preSound).name)}</button>
      </div>` : ''}
      <div class="field">
        <span class="fl"><b>Adjust time</b><small>Shift ${p.name} to match your masjid</small></span>
        ${stepper(`p:${p.key}:offset`, c.offset, 'min')}
      </div>
    </div>
  </details>`;
}

let permState = 'granted';
let pendingN = 0;

function settingsHTML() {
  const themeSeg = ['auto', 'light', 'dark'].map(v =>
    `<button data-set="theme:${v}" aria-pressed="${settings.theme === v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('');
  const clockSeg = [['12', false], ['24', true]].map(([l, v]) =>
    `<button data-set="clock24:${v}" aria-pressed="${settings.clock24 === v}">${l}-hour</button>`).join('');
  const asrSeg = [['shafii', "Shafi'i"], ['hanafi', 'Hanafi']].map(([v, l]) =>
    `<button data-set="asrMethod:${v}" aria-pressed="${settings.asrMethod === v}">${l}</button>`).join('');
  const swatches = ACCENT_KEYS.map(k =>
    `<button class="swatch" style="background:${accentHex(k)}" aria-pressed="${settings.accent === k}"
       aria-label="${k}" data-set="accent:${k}"></button>`).join('');

  const warn = isNative() && permState !== 'granted' ? `
    <div class="warn">
      <span>${ICON.alert}</span>
      <span class="grow">Notifications are turned off, so alerts cannot fire. Allow them to get azan reminders.</span>
      <button class="btn primary" data-act="perm">Allow</button>
    </div>` : '';

  return `
  <div class="screen" id="screen">
    <div class="topbar"><div><h1>Settings</h1><p class="sub">Everything about this app is yours to change</p></div></div>
    ${warn}

    <div class="sect">
      <h2>Location</h2>
      <div class="card">
        <button class="row" data-open="zone">
          <span class="ico">${ICON.pin}</span>
          <span class="t"><b>${esc(zoneById(settings.zone).name)}</b><small>ACJU zone ${settings.zone} — tap to change</small></span>
          <span class="chev">${ICON.chev}</span>
        </button>
        ${isNative() ? `
        <button class="row" data-act="detect" id="detectRow">
          <span class="ico">${ICON.target}</span>
          <span class="t"><b>Auto-detect</b><small>Uses your phone's location to pick the nearest of the 13 zones</small></span>
          <span class="chev">${ICON.chev}</span>
        </button>` : ''}
        <div class="accbody pad">
          <div class="field">
            <span class="fl"><b>Asr calculation</b><small>Shafi'i is ACJU's published default; Hanafi is later</small></span>
            <span class="seg">${asrSeg}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="sect">
      <h2>Alerts for each prayer</h2>
      <div class="card">${PRAYERS.map(prayerAccordion).join('')}</div>
    </div>

    <div class="sect">
      <h2>Sound &amp; behaviour</h2>
      <div class="card"><div class="accbody pad">
        ${fieldSwitch('Vibrate', 'Vibrate along with the alert sound', 'vibrate', settings.vibrate)}
        ${fieldSwitch('Play in the app', 'Play the full sound when the app is open at prayer time', 'playInApp', settings.playInApp)}
        <div class="field">
          <span class="fl"><b>Schedule ahead</b><small>${pendingN} alerts queued right now</small></span>
          ${stepper('scheduleDays', settings.scheduleDays, 'days')}
        </div>
        <button class="btn block" data-act="resched">Rebuild the alert schedule</button>
      </div></div>
    </div>

    <div class="sect">
      <h2>Appearance</h2>
      <div class="card"><div class="accbody pad">
        <div class="field"><span class="fl"><b>Theme</b><small>Auto follows your phone</small></span><span class="seg">${themeSeg}</span></div>
        <div class="field"><span class="fl"><b>Colour</b><small>Accent used across the app</small></span></div>
        <div class="swatches">${swatches}</div>
        <div class="field"><span class="fl"><b>Clock</b></span><span class="seg">${clockSeg}</span></div>
        ${fieldSwitch('Countdown seconds', 'Show seconds in the countdown', 'showSeconds', settings.showSeconds)}
        ${fieldSwitch('Hijri date', 'Show the Islamic date on the home screen', 'showHijri', settings.showHijri)}
        ${settings.showHijri ? `<div class="field">
          <span class="fl"><b>Hijri adjustment</b><small>Match your local moon sighting</small></span>
          ${stepper('hijriOffset', settings.hijriOffset, 'days')}
        </div>` : ''}
      </div></div>
    </div>

    <div class="sect">
      <h2>About</h2>
      <div class="card"><div class="accbody pad">
        <p class="note flush">Prayer times are the published ACJU timetables for all 13 Sri Lankan
        zones, bundled inside the app — no internet needed. Source:
        acju.lk/prayer-times. Sahar ends two minutes before Fajr, per the ACJU note.</p>
        <p class="note flush">Audio credits — <b>Adhan I</b>: Adam-synagda, dedicated to the
        public domain (CC0 1.0). <b>Adhan II</b>: ejaz215, licensed CC BY 3.0. Both from
        Wikimedia Commons. The alert tones are synthesised for this app.</p>
        <button class="btn block" data-act="reset">Reset everything to defaults</button>
      </div></div>
    </div>
  </div>`;
}


function tabbarHTML() {
  const tab = (id, label, icon) =>
    `<button data-view="${id}" ${view === id ? 'aria-current="page"' : ''}>${icon}<span>${label}</span></button>`;
  return `<nav class="tabbar">
    ${tab('today', 'Today', ICON.today)}
    ${tab('month', 'Month', ICON.month)}
    ${tab('qibla', 'Qibla', ICON.qibla)}
    ${tab('settings', 'Settings', ICON.gear)}
  </nav>`;
}

/* ------------------------------------------------------------------ qibla -- */

function polar(cx, cy, r, bearingDeg) {
  const rad = bearingDeg * Math.PI / 180;
  return { x: cx + r * Math.sin(rad), y: cy - r * Math.cos(rad) };
}

function qiblaSVG(bearing) {
  const cx = 110, cy = 110, R = 92;
  const kaaba = polar(cx, cy, R - 16, bearing);
  const ticks = [0, 90, 180, 270].map((a, i) => {
    const p = polar(cx, cy, R - 18, a);
    return `<text x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" text-anchor="middle" dominant-baseline="central"
      font-size="13" font-weight="800" fill="${a === 0 ? 'var(--accent)' : 'var(--ink-3)'}">${['N', 'E', 'S', 'W'][i]}</text>`;
  }).join('');
  return `
  <svg class="qibla-svg" viewBox="0 0 220 220" width="220" height="220">
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="var(--line)" stroke-width="1.5"/>
    <circle cx="${cx}" cy="${cy}" r="3" fill="var(--ink-3)"/>
    <g id="qibla-dial">
      ${ticks}
      <line x1="${cx}" y1="${cy}" x2="${kaaba.x.toFixed(1)}" y2="${kaaba.y.toFixed(1)}"
        stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>
      <circle cx="${kaaba.x.toFixed(1)}" cy="${kaaba.y.toFixed(1)}" r="12" fill="var(--accent)"/>
      <text x="${kaaba.x.toFixed(1)}" y="${kaaba.y.toFixed(1)}" text-anchor="middle" dominant-baseline="central"
        font-size="13">🕋</text>
    </g>
    <polygon points="${cx - 7},16 ${cx + 7},16 ${cx},2" fill="var(--ink)"/>
  </svg>`;
}

function qiblaLocation() {
  const loc = settings.lastLocation;
  // Guard against a corrupted/hand-edited settings blob: every other numeric
  // setting is clamped on read, this one wasn't - an invalid value here
  // would silently draw a NaN° compass instead of falling back cleanly.
  if (loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lon)) return { ...loc, approx: false };
  const c = ZONE_COORDS[settings.zone];
  return c ? { lat: c.lat, lon: c.lon, approx: true } : null;
}

function qiblaHTML() {
  const loc = qiblaLocation();
  const q = loc ? qiblaFrom(loc.lat, loc.lon) : null;

  return `
  <div class="screen" id="screen">
    <div class="topbar">
      <div><h1>Qibla</h1><p class="sub">Direction to the Kaaba, Makkah</p></div>
    </div>
    <div class="card qibla-card">
      ${q ? qiblaSVG(q.bearing) : '<p class="note">No location available yet.</p>'}
      ${q ? `
      <div class="qibla-info">
        <b class="qibla-heading" id="qibla-heading-label">${Math.round(q.bearing)}°</b>
        <p class="note qibla-sub">from true North · ${q.km.toLocaleString()} km to Makkah</p>
      </div>` : ''}
      ${loc && loc.approx ? `<p class="note qibla-note">Using ${esc(shortZone())}’s
        approximate location.${isNative() ? ' Tap below for your exact position.' : ''}</p>` : ''}
      ${isNative() ? `<button class="btn primary block" data-act="qibla-locate">
        ${ICON.target}<span>${loc && !loc.approx ? 'Update my location' : 'Use my exact location'}</span></button>`
        : '<p class="note flush">Exact location needs the Android app.</p>'}
    </div>
    <p class="note">Hold your phone flat and turn until the 🕋 marker lines up with the pointer
      at the top. If it drifts, calibrate your compass by moving your phone in a slow figure-8.</p>
  </div>`;
}

let compassActive = false;
let compassHandler = null;
let lastCompassPaint = 0;

function updateCompassVisual(heading) {
  const now = performance.now();
  if (now - lastCompassPaint < 90) return;
  lastCompassPaint = now;
  const dial = document.getElementById('qibla-dial');
  if (dial) dial.setAttribute('transform', `rotate(${(-heading).toFixed(1)} 110 110)`);
}

function startCompass() {
  if (compassActive) return;
  compassActive = true;
  compassHandler = e => {
    // deviceorientationabsolute's alpha is measured from true north on Android;
    // 360-alpha converts it into a clockwise compass heading. Plain
    // deviceorientation (no absolute flag) is a best-effort fallback where
    // that isn't guaranteed - unverified on real hardware, see README.
    let h = null;
    if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
    else if (typeof e.alpha === 'number') h = 360 - e.alpha;
    if (h == null) return;
    updateCompassVisual(((h % 360) + 360) % 360);
  };
  addEventListener('deviceorientationabsolute', compassHandler);
  addEventListener('deviceorientation', compassHandler);
  // iOS 13+ only delivers orientation events after the user grants motion access.
  const DOE = window.DeviceOrientationEvent;
  if (DOE && typeof DOE.requestPermission === 'function') {
    DOE.requestPermission().catch(() => {});
  }
}

function stopCompass() {
  if (!compassActive) return;
  compassActive = false;
  removeEventListener('deviceorientationabsolute', compassHandler);
  removeEventListener('deviceorientation', compassHandler);
  compassHandler = null;
}

/* ----------------------------------------------------------------- sheets -- */

function openSheet(title, items, onPick, withPreview, footer) {
  closeSheet();
  const bd = document.createElement('div');
  bd.className = 'sheet-bd';
  const el = document.createElement('div');
  el.className = 'sheet';
  el.innerHTML = `<h3>${esc(title)}</h3><div class="list">${items.map((it, i) => `
    <button class="opt" data-i="${i}" aria-selected="${!!it.selected}">
      <span class="ot"><b>${esc(it.name)}</b>${it.desc ? `<small>${esc(it.desc)}</small>` : ''}</span>
      ${it.custom ? `<span class="play danger" data-del="${esc(it.id)}" title="Remove">${ICON.trash}</span>` : ''}
      ${withPreview && it.previewable !== false ? `<span class="play" data-prev="${i}">${ICON.play}</span>` : ''}
      <span class="tick">${ICON.tick}</span>
    </button>`).join('')}
    ${footer || ''}</div>`;

  el.addEventListener('click', async e => {
    const del = e.target.closest('[data-del]');
    if (del) {
      e.stopPropagation();
      const id = del.dataset.del;
      stopPreview();
      await removeCustomSound(id);
      commit();
      closeSheet();
      toast('Audio removed');
      return;
    }
    const add = e.target.closest('[data-addsound]');
    if (add) {
      e.stopPropagation();
      stopPreview();
      add.disabled = true;
      try {
        const s = await addCustomSound();
        if (s) { onPick(s); closeSheet(); toast(`Added “${s.name}”`); }
        else { add.disabled = false; }
      } catch (err) {
        add.disabled = false;
        toast(err && err.message ? err.message : 'Could not add that file');
      }
      return;
    }
    const pv = e.target.closest('[data-prev]');
    if (pv) { e.stopPropagation(); preview(items[+pv.dataset.prev].id); return; }
    const opt = e.target.closest('.opt');
    if (!opt) return;
    onPick(items[+opt.dataset.i]);
    closeSheet();
  });
  bd.addEventListener('click', closeSheet);
  document.body.append(bd, el);
  sheet = [bd, el];

  const sel = el.querySelector('.opt[aria-selected="true"]');
  if (sel) sel.scrollIntoView({ block: 'center' });
}

function closeSheet() {
  stopPreview();
  if (sheet) { sheet.forEach(n => n.remove()); sheet = null; }
}

function zoneSheet() {
  openSheet('Choose your zone', ZONES.map(z => ({
    id: z.id, name: z.name, desc: 'Zone ' + z.id, selected: z.id === settings.zone
  })), z => { settings.zone = z.id; commit(); toast(z.name.split(',')[0] + ' selected'); }, false);
}

function soundSheet(prayerKey, field) {
  const cur = settings.prayers[prayerKey][field];
  openSheet(`${PRAYERS.find(p => p.key === prayerKey).name} — ${field === 'sound' ? 'azan sound' : 'reminder sound'}`,
    SOUNDS.map(s => ({ ...s, selected: s.id === cur, previewable: !!s.src })),
    s => { settings.prayers[prayerKey][field] = s.id; openPrayers.add(prayerKey); commit(); },
    true, addSoundFooter());
}

function addSoundFooter() {
  if (!isNative()) return '';
  return `<button class="opt" data-addsound="1">
    <span class="ot"><b>Add your own audio…</b><small>Pick an MP3, OGG, WAV or M4A from this phone</small></span>
    <span class="play">${ICON.upload}</span>
  </button>`;
}

/* --------------------------------------------------------------- rendering -- */

function render() {
  const prevScroll = $('#screen')?.scrollTop || 0;
  const same = $('#app')?.dataset.cur === view;
  $('#app').dataset.cur = view;
  let body;
  try {
    body = view === 'today' ? todayHTML()
         : view === 'month' ? monthHTML()
         : view === 'qibla' ? qiblaHTML()
         : settingsHTML();
  } catch (e) {
    // Never leave a blank screen: show what broke and keep the tab bar alive so
    // the other screens are still reachable.
    body = `<div class="screen" id="screen"><div class="warn">
      <span>${ICON.alert}</span>
      <span class="grow">This screen failed to draw.<br><b>${esc(e && e.message || e)}</b></span>
    </div></div>`;
  }
  $('#app').innerHTML = body + tabbarHTML();
  if (same) $('#screen').scrollTop = prevScroll;
  if (view === 'today') tickHero();
  if (view === 'month') $('#todayrow')?.scrollIntoView({ block: 'center' });
  if (view === 'qibla') startCompass(); else stopCompass();
}

/* ---------------------------------------------------------------- actions -- */

function stepValue(action, dir) {
  if (action.startsWith('p:')) {
    const [, key, field] = action.split(':');
    const c = settings.prayers[key];
    if (field === 'preMins') c.preMins = Math.max(1, Math.min(120, c.preMins + dir * (c.preMins >= 30 ? 5 : 1)));
    if (field === 'offset') c.offset = Math.max(-30, Math.min(30, c.offset + dir));
    openPrayers.add(key);
  } else if (action === 'scheduleDays') {
    settings.scheduleDays = Math.max(1, Math.min(30, settings.scheduleDays + dir));
  } else if (action === 'hijriOffset') {
    settings.hijriOffset = Math.max(-3, Math.min(3, settings.hijriOffset + dir));
  }
  commit();
}

document.addEventListener('click', async e => {
  const t = e.target;

  const acc = t.closest('details.acc > summary');
  if (acc) {
    const key = acc.parentElement.dataset.acc;
    // acc.parentElement.open still holds the PRE-click state here - the
    // click hasn't reached the native <details> toggle yet.
    if (acc.parentElement.open) openPrayers.delete(key); else openPrayers.add(key);
    return;
  }

  const tab = t.closest('.tabbar [data-view]');
  if (tab) { view = tab.dataset.view; render(); return; }

  const goto = t.closest('[data-goto-prayer]');
  if (goto) {
    view = 'settings'; openPrayers.add(goto.dataset.gotoPrayer); render();
    document.querySelector(`[data-acc="${goto.dataset.gotoPrayer}"]`)?.scrollIntoView({ block: 'center' });
    return;
  }

  if (t.closest('[data-open="zone"]')) { zoneSheet(); return; }

  const snd = t.closest('[data-sound]');
  if (snd) { const [k, f] = snd.dataset.sound.split(':'); soundSheet(k, f); return; }

  const mv = t.closest('[data-month]');
  if (mv) { monthCursor = new Date(monthCursor.getFullYear(), monthCursor.getMonth() + (+mv.dataset.month), 1); render(); return; }

  const mm = t.closest('[data-monthmode]');
  if (mm) { monthMode = mm.dataset.monthmode; render(); return; }

  const pd = t.closest('[data-pickdate]');
  if (pd) {
    const [y, mo, d] = pd.dataset.pickdate.split('-').map(Number);
    selectedDate = new Date(y, mo, d);
    selectedDateTouched = true;
    render();
    return;
  }

  const tg = t.closest('[data-toggle]');
  if (tg) {
    const a = tg.dataset.toggle;
    if (a.startsWith('p:')) {
      const [, key, field] = a.split(':');
      settings.prayers[key][field] = !settings.prayers[key][field];
      openPrayers.add(key);
    } else settings[a] = !settings[a];
    commit();
    return;
  }

  const st = t.closest('[data-step]');
  if (st) { const [a, d] = st.dataset.step.split(/:(?=-?\d+$)/); stepValue(a, +d); return; }

  const set = t.closest('[data-set]');
  if (set) {
    const [k, v] = set.dataset.set.split(':');
    settings[k] = v === 'true' ? true : v === 'false' ? false : v;
    // clock24 needs a reschedule because notification bodies bake in the
    // formatted time string; asrMethod needs one because it moves the
    // actual Asr alarm, not just its display.
    commit({ resched: k === 'clock24' || k === 'asrMethod' });
    return;
  }

  const act = t.closest('[data-act]');
  if (act) {
    if (act.dataset.act === 'perm') {
      permState = await ensurePermission(true);
      if (permState === 'granted') { const r = await reschedule(); toast(`${r.count} alerts scheduled`); }
      else toast('Enable notifications in Android settings');
      pendingN = await pendingCount(); render();
    }
    if (act.dataset.act === 'resched') {
      const r = await reschedule();
      pendingN = await pendingCount();
      toast(r.denied ? 'Allow notifications first' : `${r.count} alerts scheduled`);
      render();
    }
    if (act.dataset.act === 'reset') {
      resetSettings(); openPrayers.clear(); commit(); toast('Settings reset');
    }
    if (act.dataset.act === 'detect') {
      act.disabled = true;
      try {
        const { zoneId, km } = await detectZone();
        settings.zone = zoneId;
        commit();
        toast(`Detected ${zoneById(zoneId).name.split(',')[0]} · ${km} km away`);
      } catch (err) {
        toast(err && err.message ? err.message : 'Could not detect your location');
        act.disabled = false;
      }
    }
    if (act.dataset.act === 'qibla-locate') {
      act.disabled = true;
      try {
        await locate();
        render();
        toast('Location updated');
      } catch (err) {
        toast(err && err.message ? err.message : 'Could not get your location');
        act.disabled = false;
      }
    }
  }
});

/* ------------------------------------------------------------------- boot -- */

let lastFired = '';
function watchdog() {
  tickHero();
  const now = new Date();
  const t = timesFor(settings.zone, now);
  const mins = now.getHours() * 60 + now.getMinutes();
  PRAYERS.forEach((p, i) => {
    const stamp = `${now.toDateString()}|${p.key}`;
    if (mins === t[i] && now.getSeconds() < 3 && lastFired !== stamp && settings.prayers[p.key].azan) {
      lastFired = stamp;
      playFor(p.key);
      toast(p.isSunrise ? 'Sunrise' : `It's time for ${p.name}`);
    }
  });
}

async function boot() {
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (settings.theme === 'auto') { applyTheme(); }
  });

  // the user's own audio has to be in SOUNDS before anything names a sound
  await loadCustomSounds().catch(() => {});
  render();
  setInterval(watchdog, 1000);

  if (isNative()) {
    permState = await permissionState();
    if (permState === 'prompt') permState = await ensurePermission(true);
    await reschedule().catch(() => {});
    await syncWidgets();
    pendingN = await pendingCount();
    App.addListener('appStateChange', async ({ isActive }) => {
      if (!isActive) return;
      permState = await permissionState();
      await reschedule().catch(() => {});
      await syncWidgets();
      pendingN = await pendingCount();
      render();
    });
  } else {
    pendingN = plan().length;
  }
  if (view === 'settings') render();
}

boot();
