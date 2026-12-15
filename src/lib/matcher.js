// matcher.js: turns messy OCR text into a saved route, or admits it is unsure.

// Signboard place names (lib/places.js), used to autocorrect voice and text input and to
// recognise signs that are not saved as a route.
import { PLACES } from './places.js';
export const KNOWN_PLACES = Object.keys(PLACES);

// Letters OCR often confuses on hand-painted signs.
const CONFUSIONS = { '0': 'O', '1': 'I', '|': 'I', '!': 'I', '5': 'S', '8': 'B', '6': 'G', '2': 'Z', '4': 'A', '7': 'T', '$': 'S', '€': 'E' };

/** Uppercase, strip accents, keep letters only (digits kept when keepDigits). */
export function normalize(text, keepDigits = false) {
  let t = (text || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (!keepDigits) t = t.replace(/[0-9|!$€]/g, (c) => CONFUSIONS[c] || c);
  return t.replace(keepDigits ? /[^A-Z0-9]/g : /[^A-Z]/g, '');
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/**
 * Best similarity (0..1) of `needle` against any window of `hay`.
 * Lets "XXCUBA0YY" match "CUBAO" even when OCR adds junk around it.
 */
export function windowSimilarity(needle, hay) {
  if (!needle || !hay) return 0;
  if (hay.includes(needle)) return 1;
  let best = 0;
  for (let len = Math.max(1, needle.length - 1); len <= needle.length + 1; len++) {
    if (len > hay.length) { best = Math.max(best, 1 - levenshtein(needle, hay) / needle.length); continue; }
    for (let i = 0; i + len <= hay.length; i++) {
      const d = levenshtein(needle, hay.slice(i, i + len));
      best = Math.max(best, 1 - d / Math.max(needle.length, len));
      if (best === 1) return 1;
    }
  }
  return Math.max(0, best);
}

export const MATCH = 0.8;      // confident match
export const MAYBE = 0.62;     // probably, but say "hindi sigurado"

/**
 * Compare one OCR reading against the saved trips.
 * Returns { trip, score, viaOk, numberOk } for the best trip, or null.
 */
export function matchTrips(ocrText, trips) {
  const hay = normalize(ocrText);
  const hayDigits = normalize(ocrText, true);
  let best = null;
  for (const trip of trips) {
    const needle = normalize(trip.route);
    if (needle.length < 3) continue;
    const score = windowSimilarity(needle, hay);
    if (!best || score > best.score) {
      const via = normalize(trip.via);
      const viaOk = via ? windowSimilarity(via, hay) >= MATCH : null;
      const num = (trip.bodyNumber || '').replace(/\D/g, '');
      const numberOk = num ? hayDigits.includes(num) : null;
      best = { trip, score, viaOk, numberOk };
    }
  }
  return best && best.score >= MAYBE ? best : null;
}

/** Rough Filipino-English sound key, so "kyapo" finds QUIAPO and "kubaw" finds CUBAO. */
function soundKey(s) {
  return normalize(s).replace(/QU/g, 'K').replace(/C(?=[AOU])/g, 'K').replace(/CK/g, 'K')
    .replace(/[YI]/g, 'I').replace(/AW$/, 'AO').replace(/PH/g, 'F').replace(/V/g, 'B').replace(/(.)\1+/g, '$1');
}

/** Snap typed or spoken text to a known place name when it is close. */
export function suggestPlace(input) {
  const n = soundKey(input);
  if (!n) return '';
  let best = { name: input.trim().toUpperCase(), score: 0 };
  for (const name of KNOWN_PLACES) {
    const k = soundKey(name);
    const s = 1 - levenshtein(n, k) / Math.max(n.length, k.length);
    if (s > best.score) best = { name, score: s };
  }
  return best.score >= 0.7 ? best.name : input.trim().toUpperCase();
}

/**
 * Place names painted on a sign that is not one of the saved routes, e.g.
 * "HOLY ANGEL | via NEPO" -> { places: ['HOLY ANGEL', 'NEPO'], route: 'HOLY ANGEL', via: 'NEPO' }.
 * The route is the first place read outside the "via" part. Returns null when no place is read.
 */
export function readPlaces(ocrText) {
  const raw = String(ocrText || '').toUpperCase();
  const viaAt = raw.search(/\bVIA\b/);
  const parts = viaAt >= 0 ? [raw.slice(0, viaAt), raw.slice(viaAt + 3)] : [raw, ''];
  const find = (text) => {
    const hay = normalize(text);
    const hits = [];
    for (const name of KNOWN_PLACES) {
      const needle = normalize(name);
      if (needle.length < 3) continue;
      // short names (DAU, NEPO) must be read exactly; longer ones may have one wrong letter
      const need = needle.length <= 4 ? 1 : MATCH + 0.05;
      const sc = windowSimilarity(needle, hay);
      if (sc >= need) hits.push({ name, sc, at: hay.indexOf(needle) });
    }
    // a longer name wins over one it contains (MABIGA TODA over MABIGA)
    return hits.filter((h) => !hits.some((o) => o !== h && o.name.length > h.name.length && o.name.includes(h.name)))
      .sort((a, b) => b.sc - a.sc || a.at - b.at).map((h) => h.name);
  };
  const main = find(parts[0]);
  const via = find(parts[1]);
  if (!main.length && !via.length) return null;
  return { route: main[0] || via[0], via: main.length ? (via[0] || '') : '', places: [...new Set([...main, ...via])] };
}
