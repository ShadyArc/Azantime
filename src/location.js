import { Geolocation } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';
import { settings, save } from './core.js';
import { nearestZone, qiblaBearing, greatCircleKm } from './geo.js';

const isNative = () => Capacitor.isNativePlatform();

async function locationPermission(ask) {
  if (!isNative()) return 'granted';   // browser dev path uses navigator.geolocation, prompted by the browser itself
  try {
    let p = await Geolocation.checkPermissions();
    if (p.location !== 'granted' && p.coarseLocation !== 'granted' && ask) {
      p = await Geolocation.requestPermissions();
    }
    return (p.location === 'granted' || p.coarseLocation === 'granted') ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

function currentPosition() {
  if (isNative()) {
    return Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000 })
      .then(p => ({ lat: p.coords.latitude, lon: p.coords.longitude, at: Date.now() }));
  }
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('Location is not available here')); return; }
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, at: Date.now() }),
      e => reject(new Error(e.message || 'Could not get your location')),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  });
}

/** Get a fresh fix, remember it in settings, and return it. Throws a
 *  friendly message on permission denial or a GPS timeout. */
export async function locate() {
  if (await locationPermission(true) !== 'granted') {
    throw new Error('Location permission was not granted');
  }
  const pos = await currentPosition();
  settings.lastLocation = pos;
  save();
  return pos;
}

/** Locate, then pick the nearest of the 13 ACJU zones to that fix. This is a
 *  nearest-of-13 match against approximate district coordinates, not a
 *  precise per-coordinate lookup — no such source exists for these zones. */
export async function detectZone() {
  const pos = await locate();
  const { id, km } = nearestZone(pos.lat, pos.lon);
  return { zoneId: id, km, pos };
}

export function qiblaFrom(lat, lon) {
  return { bearing: qiblaBearing(lat, lon), km: Math.round(greatCircleKm(lat, lon)) };
}
