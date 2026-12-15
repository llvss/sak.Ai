// routing.js: road routes from the free OSRM demo server (no API key).
// Offline, a straight line is used so the map and the GPS demo still work.
import { metersBetween } from './geo.js';

/** from, to: { lat, lng }. Returns { coords: [[lat,lng],...], meters, seconds, road }. */
export async function fetchRoute(from, to) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 6000);
    const j = await (await fetch(url, { signal: ctrl.signal })).json();
    clearTimeout(timer);
    const r = j.routes && j.routes[0];
    if (r) return { coords: r.geometry.coordinates.map(([x, y]) => [y, x]), meters: r.distance, seconds: r.duration, road: true };
  } catch { /* offline: straight line */ }
  const meters = metersBetween(from, to);
  return { coords: [[from.lat, from.lng], [to.lat, to.lng]], meters, seconds: meters / 6, road: false };
}

/** A point `back` metres before the end of a polyline (used to start the GPS demo on the road). */
export function pointBefore(coords, back) {
  let left = back;
  for (let i = coords.length - 1; i > 0; i--) {
    const a = { lat: coords[i][0], lng: coords[i][1] }, b = { lat: coords[i - 1][0], lng: coords[i - 1][1] };
    const d = metersBetween(a, b);
    if (d >= left) { const k = left / d; return { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k, index: i - 1 }; }
    left -= d;
  }
  return { lat: coords[0][0], lng: coords[0][1], index: 0 };
}

/** Walk along a polyline: returns a function step(metres) -> { lat, lng, done }. */
export function walker(coords) {
  let i = 0, along = 0;
  return (meters) => {
    along += meters;
    while (i < coords.length - 1) {
      const a = { lat: coords[i][0], lng: coords[i][1] }, b = { lat: coords[i + 1][0], lng: coords[i + 1][1] };
      const d = metersBetween(a, b);
      if (along <= d) { const k = d ? along / d : 1; return { lat: a.lat + (b.lat - a.lat) * k, lng: a.lng + (b.lng - a.lng) * k, done: false }; }
      along -= d; i++;
    }
    const last = coords[coords.length - 1];
    return { lat: last[0], lng: last[1], done: true };
  };
}

export function formatTrip(meters, seconds) {
  const km = meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
  const min = Math.max(1, Math.round(seconds / 60));
  return { km, min };
}

/**
 * GPS demo: a ride along the real road to `target`. It starts on the road a couple of km away
 * (from `from` when given, e.g. the commuter's real position nearby) and takes about a minute.
 * Calls onRoute(route) once, then onPos({lat,lng,acc,simulated}) every second. Returns stop().
 */
export function simulateRoad(target, onPos, { from = null, onRoute = () => {} } = {}) {
  let timer = null, stopped = false;
  (async () => {
    // default start: about 2.5 km north-east of the drop-off, snapped to the road by the router
    const origin = from || { lat: target.lat + 0.016, lng: target.lng + 0.016 };
    const route = await fetchRoute(origin, target);
    if (stopped) return;
    onRoute(route);
    const step = walker(route.coords);
    const speed = Math.max(12, route.meters / 70);   // metres per second: the demo ride lasts ~70 s
    const tick = () => {
      const p = step(speed);
      onPos({ lat: p.lat, lng: p.lng, acc: 8, simulated: true });
      if (p.done) { clearInterval(timer); timer = null; }
    };
    tick();
    timer = setInterval(tick, 1000);
  })();
  return () => { stopped = true; if (timer) clearInterval(timer); };
}
