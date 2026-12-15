// places.js: signboard place names SakAi knows, with where they are, so a sign that was
// never saved as a route can still be shown on the map. Angeles and Mabalacat (Pampanga)
// first, then common Metro Manila signs. Other names are looked up on OpenStreetMap.
export const PLACES = {
  // ---- Angeles City / Mabalacat City / Clark, Pampanga ----
  'DAU': [15.1782, 120.5892],                 // Dau / Mabalacat City bus terminal
  'DAU TODA': [15.1761, 120.5887],
  'MABALACAT': [15.2236, 120.5717],           // Poblacion
  'MABIGA': [15.2133, 120.5799],
  'MABIGA TODA': [15.2133, 120.5799],
  'SM CLARK': [15.1688, 120.5802],
  'MAIN GATE': [15.1659, 120.5759],           // Clark main gate
  'CLARK': [15.1859, 120.5465],
  'BALIBAGO': [15.1698, 120.5838],
  'HOLY ANGEL': [15.1325, 120.5902],          // Holy Angel University
  'NEPO': [15.1353, 120.5868],                // Nepo Mart / Nepo Center
  'ANGELES': [15.1348, 120.5907],
  'MARQUEE': [15.1637, 120.6102],             // Marquee Mall
  'PULUNG MARAGUL': [15.1618, 120.6077],
  'CITY HALL': [15.1655, 120.6080],           // Angeles City Hall
  'SAPANG BATO': [15.1695, 120.5123],
  'MABALACAT CITY HALL': [15.2441, 120.5644],
  // ---- Metro Manila ----
  'ALABANG': [14.4231, 121.0410], 'AYALA': [14.5492, 121.0279], 'BACLARAN': [14.5333, 120.9983],
  'CUBAO': [14.6195, 121.0537], 'DIVISORIA': [14.6006, 120.9719], 'FAIRVIEW': [14.7346, 121.0598],
  'GUADALUPE': [14.5670, 121.0457], 'LAWTON': [14.5946, 120.9817], 'MONUMENTO': [14.6543, 120.9839],
  'NOVALICHES': [14.7186, 121.0420], 'PASIG': [14.5764, 121.0851], 'QUIAPO': [14.5990, 120.9840],
  'RECTO': [14.6033, 120.9830], 'SM NORTH': [14.6566, 121.0302], 'TAFT': [14.5600, 120.9960],
};

export const HOME_CENTER = [15.165, 120.585];   // Angeles–Mabalacat, where the demo routes are

/** Coordinates for a place name: the built-in list first, then OpenStreetMap (needs internet). */
export async function locatePlace(name) {
  const key = String(name || '').toUpperCase().trim();
  if (PLACES[key]) return { lat: PLACES[key][0], lng: PLACES[key][1], name: key };
  try {
    const ctrl = new AbortController(); setTimeout(() => ctrl.abort(), 6000);
    const q = encodeURIComponent(`${name}, Pampanga, Philippines`);
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ph&q=${q}`, { signal: ctrl.signal });
    const j = (await r.json())[0];
    if (j) return { lat: +j.lat, lng: +j.lon, name: key };
  } catch { /* offline */ }
  return null;
}
