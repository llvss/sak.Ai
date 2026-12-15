// trips.js: the sample routes (Angeles and Mabalacat, Pampanga) and small helpers for saved trips.
import * as store from './storage.js';
import * as fb from './feedback.js';

export const SAMPLE_TRIPS = [
  { vehicle: 'jeepney', route: 'DAU', via: 'MCARTHUR', dropOff: 'Dau Terminal, Mabalacat', lat: 15.1782, lng: 120.5892 },
  { vehicle: 'jeepney', route: 'SM CLARK', via: 'MAIN GATE', dropOff: 'SM City Clark', lat: 15.1688, lng: 120.5802 },
  { vehicle: 'jeepney', route: 'MABALACAT', via: 'MABIGA', dropOff: 'Mabalacat Public Market', lat: 15.2236, lng: 120.5717 },
  { vehicle: 'tricycle', route: 'MABIGA TODA', bodyNumber: '127', dropOff: 'Mabiga Elementary School', lat: 15.2133, lng: 120.5799 },
];
// The Metro Manila samples of earlier versions; swapped for the ones above once.
const OLD_SAMPLES = ['CUBAO', 'QUIAPO', 'SM NORTH', 'BAGBAG TODA'];

/** Run at start: replace the old Manila sample routes (if the commuter still has them) with Pampanga ones. */
export function migrateSamples() {
  const s = store.get();
  if (s.samplesV2 || !s.sampleTripsAdded) return;
  const old = s.trips.filter((x) => OLD_SAMPLES.includes(x.route));
  if (old.length) {
    old.forEach((x) => store.removeTrip(x.id));
    addSamples(false);
  }
  store.update({ samplesV2: true });
}

export function addSamples(announce = true) {
  for (const t of SAMPLE_TRIPS) if (!store.get().trips.some((x) => x.route === t.route)) store.addTrip(t);
  store.update({ sampleTripsAdded: true, samplesV2: true });
  if (announce) fb.say('Naidagdag ang mga halimbawang biyahe.');
}

/** A landmark photo, made small enough to keep in localStorage. */
export function shrinkPhoto(file, max = 640) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.7));
    };
    img.src = URL.createObjectURL(file);
  });
}
