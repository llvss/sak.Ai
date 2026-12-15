// RouteMap.jsx: a small map with the road route from `from` to `to`, and a live "you" dot.
// Used on the Find screen (a sign's route) and the Ride screen (live GPS).
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { fetchRoute } from '../lib/routing.js';
import { t } from '../lib/i18n.js';

const pinHtml = (fill) => `<svg viewBox="0 0 32 42" width="34" height="44" aria-hidden="true">
  <path d="M16 41 C16 41 2 25.5 2 15 A14 14 0 0 1 30 15 C30 25.5 16 41 16 41 Z" fill="${fill}" stroke="#fff" stroke-width="2"/>
  <circle cx="16" cy="15" r="5.5" fill="#fff"/></svg>`;
const destIcon = () => L.divIcon({ className: 'pin stop-pin', html: pinHtml('#CE1126'), iconSize: [34, 44], iconAnchor: [17, 43] });
const meIcon = () => L.divIcon({ className: 'pin me-dot', html: '<span class="me-dot-in"></span>', iconSize: [22, 22], iconAnchor: [11, 11] });

/**
 * from, to: { lat, lng } (from may be null while GPS is found). me: live position or null.
 * coords: an already known route line (skips the fetch). onRoute(route) is called once a route is known.
 */
export default function RouteMap({ from, to, me, coords, onRoute, label, follow = false }) {
  const el = useRef(null);
  const map = useRef(null);
  const layers = useRef({ line: null, dest: null, me: null, acc: null });
  const onRouteRef = useRef(onRoute);
  onRouteRef.current = onRoute;

  useEffect(() => {
    const m = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([to.lat, to.lng], 14);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = null; layers.current = { line: null, dest: null, me: null, acc: null }; };
  }, []);

  // destination pin and road line
  const fromKey = from ? `${from.lat.toFixed(4)},${from.lng.toFixed(4)}` : '';
  useEffect(() => {
    const m = map.current; if (!m) return undefined;
    const L_ = layers.current;
    if (L_.dest) L_.dest.setLatLng([to.lat, to.lng]); else L_.dest = L.marker([to.lat, to.lng], { icon: destIcon(), keyboard: false, title: label || '' }).addTo(m);
    let gone = false;
    const draw = (line) => {
      if (gone || !map.current) return;
      if (L_.line) L_.line.remove();
      L_.line = L.layerGroup([
        L.polyline(line, { color: '#FFFFFF', weight: 10, opacity: 0.95 }),
        L.polyline(line, { color: '#0038A8', weight: 5 }),
      ]).addTo(m);
      m.fitBounds(L.latLngBounds(line).pad(0.2));
    };
    if (coords && coords.length) draw(coords);
    else if (from) fetchRoute(from, to).then((r) => { draw(r.coords); onRouteRef.current?.(r); });
    else m.setView([to.lat, to.lng], 15);
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [to.lat, to.lng, fromKey, coords]);

  // live position
  useEffect(() => {
    const m = map.current; if (!m || !me) return;
    const L_ = layers.current;
    if (L_.me) L_.me.setLatLng([me.lat, me.lng]); else L_.me = L.marker([me.lat, me.lng], { icon: meIcon(), keyboard: false, zIndexOffset: 1000, title: t('Ikaw') }).addTo(m);
    if (me.acc) {
      if (L_.acc) L_.acc.setLatLng([me.lat, me.lng]).setRadius(me.acc);
      else L_.acc = L.circle([me.lat, me.lng], { radius: me.acc, color: '#0038A8', weight: 1, fillOpacity: 0.08 }).addTo(m);
    }
    if (follow) m.panTo([me.lat, me.lng], { animate: true });
  }, [me, follow]);

  return <div ref={el} className="route-map" role="img" aria-label={label || t('Mapa ng ruta')} />;
}
