// HomeScreen.jsx: the dashboard. A free OpenStreetMap map (Leaflet, no API key),
// the "Saan ka papunta?" search, saved routes, and past activity.
// It stays mounted while other screens are shown, so the map is made only once.
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import * as store from '../lib/storage.js';
import * as fb from '../lib/feedback.js';
import * as voice from '../lib/voice.js';
import { currentPosition, metersBetween, watch } from '../lib/geo.js';
import { normalize, levenshtein } from '../lib/matcher.js';
import { HOME_CENTER } from '../lib/places.js';
import { titleCase, VEHICLE } from '../lib/phrases.js';
import { t } from '../lib/i18n.js';
import { useStore, useActivity } from '../hooks/useStores.js';
import Icon from '../components/Icon.jsx';
import ShapeMark from '../components/ShapeMark.jsx';
import ActivityList from '../components/ActivityList.jsx';
import { Stripe } from '../components/Brand.jsx';

const PIN = '#0038A8', PIN_SELECTED = '#CE1126', ROUTE_LINE = '#0038A8';

// ---------- search ----------
function score(q, trip) {
  const n = normalize(q);
  if (!n) return 1;
  const hay = [trip.dropOff, trip.route, trip.via].map((x) => normalize(x || ''));
  let best = 0;
  for (const h of hay) {
    if (!h) continue;
    if (h.includes(n)) best = Math.max(best, 1);
    else best = Math.max(best, 1 - levenshtein(n, h.slice(0, n.length + 1)) / Math.max(n.length, 1));
  }
  return best;
}
function results(q) {
  return store.get().trips.map((trip) => ({ trip, s: score(q, trip) })).filter((r) => r.s >= 0.6).sort((a, b) => b.s - a.s);
}

// ---------- map markers (Leaflet takes HTML strings) ----------
// The commuter's own marker: a map pin with their initial, so it never looks like a drop-off pin.
function meIcon() {
  const initial = fb.escapeHTML(((store.get().name || '').trim()[0] || '•').toUpperCase());
  const html = `<div class="me-pin">
    <svg viewBox="0 0 44 56" width="44" height="56" aria-hidden="true">
      <path d="M22 54 C22 54 4 34.5 4 21.5 A18 18 0 0 1 40 21.5 C40 34.5 22 54 22 54 Z" fill="#03195B" stroke="#FCD116" stroke-width="3"/>
      <circle cx="22" cy="21.5" r="11.5" fill="#fff"/>
    </svg><b>${initial}</b><span class="me-tag">${fb.escapeHTML(t('Ikaw'))}</span></div>`;
  return L.divIcon({ className: 'pin me', html, iconSize: [44, 56], iconAnchor: [22, 54] });
}
// Drop-off points: a plain map pin (same for every route; the label says which stop it is).
function stopIcon(selected) {
  const w = selected ? 40 : 32, h = Math.round(w * 1.3);
  const html = `<svg viewBox="0 0 32 42" width="${w}" height="${h}" aria-hidden="true">
    <path d="M16 41 C16 41 2 25.5 2 15 A14 14 0 0 1 30 15 C30 25.5 16 41 16 41 Z" fill="${selected ? PIN_SELECTED : PIN}" stroke="#fff" stroke-width="2"/>
    <circle cx="16" cy="15" r="5.5" fill="#fff"/></svg>`;
  return L.divIcon({ className: 'pin stop-pin', html, iconSize: [w, h], iconAnchor: [w / 2, h - 1] });
}

export default function HomeScreen({ active, actions, onVoice, voiceListening }) {
  const s = useStore();
  const trips = s.trips;
  const past = useActivity().slice(0, 5);

  const [selectedId, setSelectedId] = useState(null);
  const selected = trips.find((x) => x.id === selectedId) || null;
  const [query, setQuery] = useState('');
  const [resultsOpen, setResultsOpen] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [me, setMe] = useState(null);
  const [mapLoading, setMapLoading] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [full, setFull] = useState(false);

  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const meRef = useRef(null);
  const meMarkerRef = useRef(null);
  const routeLineRef = useRef(null);
  const pinsRef = useRef(new Map());
  const selectedIdRef = useRef(null);
  const selectedRef = useRef(null);
  selectedRef.current = selected;
  const selectByIdRef = useRef(null);

  // ---------- map ----------
  async function locate(announce) {
    try {
      const p = await currentPosition(8000);
      const pos = [p.lat, p.lng];
      meRef.current = pos; setMe(pos);
      const map = mapRef.current;
      if (map) {
        if (!meMarkerRef.current) meMarkerRef.current = L.marker(pos, { icon: meIcon(), title: t('Ikaw'), keyboard: false, zIndexOffset: 1000 }).addTo(map);
        else meMarkerRef.current.setLatLng(pos);
        if (announce) map.setView(pos, 15);
      }
      if (selectedRef.current) drawRoute(selectedRef.current);
    } catch {
      if (announce) fb.say('Hindi makuha ang lokasyon mo. Buksan ang Location.', { priority: true });
    }
  }

  /** Road route from the free OSRM demo server; a straight line if it is not reachable. */
  async function drawRoute(trip) {
    const map = mapRef.current;
    if (!map || trip.lat == null) return;
    if (routeLineRef.current) { routeLineRef.current.remove(); routeLineRef.current = null; }
    const dest = [trip.lat, trip.lng];
    const from = meRef.current;
    if (!from) { map.setView(dest, 15); return; }
    let coords = [from, dest];
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${dest[1]},${dest[0]}?overview=full&geometries=geojson`;
      const ctrl = new AbortController(); setTimeout(() => ctrl.abort(), 5000);
      const r = await fetch(url, { signal: ctrl.signal });
      const j = await r.json();
      if (j.routes && j.routes[0]) coords = j.routes[0].geometry.coordinates.map(([x, y]) => [y, x]);
    } catch { /* offline: straight line */ }
    if (selectedIdRef.current !== trip.id || mapRef.current !== map) return;   // another trip was picked meanwhile
    if (routeLineRef.current) routeLineRef.current.remove();
    routeLineRef.current = L.layerGroup([
      L.polyline(coords, { color: '#FFFFFF', weight: 11, opacity: 0.95 }),
      L.polyline(coords, { color: ROUTE_LINE, weight: 6, opacity: 1 }),
    ]).addTo(map);
    map.fitBounds(L.latLngBounds(coords).pad(0.25));
  }

  // Made the first time the dashboard is shown; resized each time it is shown again.
  useEffect(() => {
    if (!active) return undefined;
    if (mapRef.current) {
      const id = setTimeout(() => mapRef.current?.invalidateSize(), 50);
      return () => clearTimeout(id);
    }
    const map = L.map(mapEl.current, { zoomControl: false, attributionControl: true }).setView(HOME_CENTER, 13);
    mapRef.current = map;
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    // skeleton until the first tiles arrive (or give up after 8 s, e.g. offline)
    const done = () => setMapLoading(false);
    tiles.once('load', done); setTimeout(done, 8000);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    setMapReady(true);
    locate(false);
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Live GPS while the dashboard is shown: the "you" pin moves as you do.
  useEffect(() => {
    if (!active || !mapReady || !navigator.geolocation) return undefined;
    return watch((p) => {
      const pos = [p.lat, p.lng];
      meRef.current = pos; setMe(pos);
      const map = mapRef.current; if (!map) return;
      if (!meMarkerRef.current) meMarkerRef.current = L.marker(pos, { icon: meIcon(), title: t('Ikaw'), keyboard: false, zIndexOffset: 1000 }).addTo(map);
      else meMarkerRef.current.setLatLng(pos);
    });
  }, [active, mapReady]);

  useEffect(() => () => {
    mapRef.current?.remove();
    mapRef.current = null; meMarkerRef.current = null; routeLineRef.current = null;
    pinsRef.current.clear();
  }, []);

  // Drop-off pins, kept in step with the saved trips and the selection.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !active) return;
    const withGps = trips.filter((x) => x.lat != null);
    const pins = pinsRef.current;
    for (const [id, m] of pins) if (!withGps.some((x) => x.id === id)) { m.remove(); pins.delete(id); }
    for (const trip of withGps) {
      const icon = stopIcon(trip.id === selectedId);
      if (pins.has(trip.id)) pins.get(trip.id).setLatLng([trip.lat, trip.lng]).setIcon(icon);
      else {
        const label = `${titleCase(trip.dropOff || trip.route)} (${titleCase(trip.route)})`;
        pins.set(trip.id, L.marker([trip.lat, trip.lng], { icon, title: label, keyboard: false }).addTo(map)
          .on('click', () => selectByIdRef.current(trip.id)));
      }
    }
    if (!selectedId && withGps.length && !meRef.current) map.fitBounds(L.latLngBounds(withGps.map((x) => [x.lat, x.lng])).pad(0.2));
  }, [trips, selectedId, mapReady, active]);

  // A selected route that was deleted is let go.
  useEffect(() => {
    if (selectedId && !trips.some((x) => x.id === selectedId)) clearSelection();
  }, [trips, selectedId]);

  function toggleFull() {
    setFull((f) => !f);
    setTimeout(() => mapRef.current?.invalidateSize(), 60);
  }
  useEffect(() => {
    if (!full) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') toggleFull(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [full]);

  // ---------- selection ----------
  function select(trip) {
    if (!trip) return;
    selectedIdRef.current = trip.id;
    setSelectedId(trip.id);
    setResultsOpen(false);
    setQuery(titleCase(trip.dropOff || trip.route));
    fb.say(t('{0}. Sumakay sa {1} na {2}. Pindutin ang Hanapin kapag nasa kalsada ka na.',
      titleCase(trip.dropOff || trip.route), VEHICLE[trip.vehicle], titleCase(trip.route)), { priority: true });
    drawRoute(trip);
  }
  selectByIdRef.current = (id) => select(store.get().trips.find((x) => x.id === id));

  function clearSelection() {
    selectedIdRef.current = null;
    setSelectedId(null);
    if (routeLineRef.current) { routeLineRef.current.remove(); routeLineRef.current = null; }
  }

  // ---------- search ----------
  async function listen() {
    try {
      setMicOn(true);
      fb.say('Saan ka papunta?', { priority: true, force: true });
      await new Promise((r) => setTimeout(r, 900));
      const alts = await voice.listenOnce();
      if (!alts.length) return;
      setQuery(alts[0]);
      const r = results(alts[0])[0];
      if (r) select(r.trip);
      else { setResultsOpen(true); fb.say(t('Wala pang naka-save na ruta papuntang {0}. Idagdag ba?', alts[0]), { force: true }); }
    } catch { fb.say('Hindi gumana ang mikropono dito. I-type na lang.', { force: true }); } finally { setMicOn(false); }
  }

  const found = results(query);
  const q = query.trim();
  const showResults = resultsOpen && (found.length > 0 || !!q);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Magandang umaga' : hour < 18 ? 'Magandang hapon' : 'Magandang gabi';

  let distTxt = '';
  if (selected && me && selected.lat != null) {
    const d = metersBetween({ lat: me[0], lng: me[1] }, selected);
    distTxt = d > 1000 ? t('{0} km mula sa iyo', (d / 1000).toFixed(1)) : t('{0} m mula sa iyo', Math.round(d));
  }

  return (
    <section id="screen-home" className="screen" hidden={!active} aria-labelledby="h-home">
      <h1 id="h-home" className="greeting" tabIndex={-1}>{t(greeting)}, {s.name || t('Kaibigan')}</h1>

      <div className="dash">
        <div className="dash-main">
          <div className={`map-card${mapLoading ? ' is-loading' : ''}${full ? ' full' : ''}`}>
            <div className="map-skel" aria-hidden="true"><span className="skel skel-road" /><span className="skel skel-road r2" /><span className="skel skel-pin" /></div>
            <div ref={mapEl} className="map" role="img" aria-label={t('Mapa ng lokasyon mo at ng mga babaan')} />
            <button type="button" className="map-btn" aria-pressed={full} aria-label={t(full ? 'Paliitin ang mapa' : 'Palakihin ang mapa')} onClick={toggleFull}>
              <Icon name={full ? 'minimize-2' : 'maximize-2'} />
            </button>
            <button type="button" className="map-btn map-btn-2" aria-label={t('Ipakita ang lokasyon ko')} onClick={() => locate(true)}><Icon name="locate-fixed" /></button>

            <form className="search-card" role="search" onSubmit={(e) => { e.preventDefault(); const r = results(query)[0]; if (r) select(r.trip); }}>
              <label htmlFor="search-input" className="search-label">{t('Saan ka papunta?')}</label>
              <div className="search-row">
                <span className="search-icon" aria-hidden="true"><Icon name="search" /></span>
                <input id="search-input" type="search" autoComplete="off" placeholder={t('hal. Dau')} aria-describedby="search-help"
                  value={query} onChange={(e) => { setQuery(e.target.value); setResultsOpen(true); }} onFocus={() => setResultsOpen(true)} />
                <button type="button" className={`round-btn${micOn ? ' listening' : ''}`} aria-label={t('Sabihin kung saan ka papunta')} onClick={listen}><Icon name="mic" /></button>
                <button type="button" className="round-btn round-primary" aria-label={t('Hanapin ang sasakyan gamit ang camera')} onClick={() => actions.scan(selected)}><Icon name="scan-line" /></button>
              </div>
              <p id="search-help" className="sr-only">{t('Pumili sa mga ruta mong naka-save.')}</p>
              {showResults && (
                <ul className="search-results" role="listbox">
                  {found.slice(0, 4).map(({ trip }) => (
                    <li key={trip.id}>
                      <button type="button" onClick={() => select(trip)}>
                        <ShapeMark trip={trip} size={30} />
                        <span>{titleCase(trip.dropOff || trip.route)}
                          <small>{VEHICLE[trip.vehicle]} {titleCase(trip.route)}{trip.via ? ` via ${titleCase(trip.via)}` : ''}</small></span>
                      </button>
                    </li>
                  ))}
                  {q && (
                    <li><button type="button" onClick={() => actions.addTrip(query)}>
                      <Icon name="plus" /><span>{t('Magdagdag ng rutang papuntang “{0}”', q)}</span>
                    </button></li>
                  )}
                </ul>
              )}
            </form>
          </div>

          <div className="voice-row">
            <button type="button" className={`voice-btn${voiceListening ? ' listening' : ''}`} onClick={onVoice}
              aria-label={t('Utos sa boses. Sabihin: hanap, sakay, para, tulong o biyahe')}>
              <Icon name="mic" size={20} /><span>{t('Utos sa boses')}</span>
            </button>
          </div>

          {selected && (
            <div className="trip-panel" aria-live="polite">
              <Stripe className="panel-stripe" />
              <div className="trip-panel-head">
                <ShapeMark trip={selected} size={48} />
                <div>
                  <h2>{titleCase(selected.dropOff || selected.route)}</h2>
                  <p>{t('Sumakay sa {0} na', VEHICLE[selected.vehicle])} <b className="signboard sm">{titleCase(selected.route)}</b>
                    {selected.via ? ` via ${titleCase(selected.via)}` : ''}{selected.bodyNumber ? `, no. ${selected.bodyNumber}` : ''}{distTxt ? ` · ${distTxt}` : ''}</p>
                </div>
              </div>
              <div className="btn-row">
                <button type="button" className="btn btn-primary btn-lg" onClick={() => actions.scan(selected)}><Icon name="scan-line" /><span>{t('Hanapin ang {0}', VEHICLE[selected.vehicle])}</span></button>
                <button type="button" className="btn btn-outline btn-lg" onClick={() => actions.ride(selected)}><Icon name="navigation" /><span>{t('Nakasakay na')}</span></button>
              </div>
            </div>
          )}

          <div className="section-head">
            <h2>{t('Mga ruta')}</h2>
            <a className="add-btn" href="#trips" aria-label={t('Magdagdag ng ruta')} onClick={(e) => { e.preventDefault(); actions.addTrip(''); }}><Icon name="plus" /></a>
          </div>
          <div className="route-chips">
            {trips.length ? trips.map((trip) => (
              <button type="button" key={trip.id} className="route-chip" aria-pressed={selectedId === trip.id} onClick={() => select(trip)}>
                <ShapeMark trip={trip} size={36} />
                <span><span className="signboard">{titleCase(trip.route)}</span><small>{VEHICLE[trip.vehicle]} · {titleCase(trip.dropOff || '')}</small></span>
              </button>
            )) : <p className="empty">{t('Wala pang ruta. Pindutin ang + para magdagdag.')}</p>}
          </div>
        </div>

        <aside className="dash-side" aria-labelledby="h-past">
          <div className="section-head">
            <h2 id="h-past">Past activity</h2>
            <a className="text-link" href="#activity">{t('Lahat')}</a>
          </div>
          <ActivityList items={past} empty="Wala pang activity. Dito lalabas ang mga biyahe mo." />
        </aside>
      </div>
    </section>
  );
}
