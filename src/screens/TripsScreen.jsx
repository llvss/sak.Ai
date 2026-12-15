// TripsScreen.jsx: saved routes. Add, edit (with voice input and GPS) and delete.
import { useEffect, useRef, useState } from 'react';
import * as store from '../lib/storage.js';
import * as fb from '../lib/feedback.js';
import { currentPosition } from '../lib/geo.js';
import { suggestPlace } from '../lib/matcher.js';
import { titleCase, VEHICLE } from '../lib/phrases.js';
import { addSamples, shrinkPhoto } from '../lib/trips.js';
import { t } from '../lib/i18n.js';
import { useStore } from '../hooks/useStores.js';
import Icon from '../components/Icon.jsx';
import ShapeMark from '../components/ShapeMark.jsx';
import { MicButton } from '../components/FormBits.jsx';

const EMPTY = { vehicle: 'jeepney', route: '', via: '', bodyNumber: '', dropOff: '', coords: '' };

/** bridge.pendingOpen: App asks for the form to open (with a drop-off typed on the dashboard). */
export default function TripsScreen({ bridge }) {
  const s = useStore();
  const [form, setForm] = useState(null);          // null = closed, otherwise the fields being edited
  const [editingId, setEditingId] = useState(null);
  const [formKey, setFormKey] = useState(0);        // a new key empties the photo picker
  const pendingPhoto = useRef(null);
  const pendingDelete = useRef(null);
  const addRef = useRef(null);
  const routeRef = useRef(null);
  const viaRef = useRef(null);
  const dropRef = useRef(null);

  function openForm(trip = null, dropOff = '') {
    setEditingId(trip ? trip.id : null);
    pendingPhoto.current = null;
    setFormKey((k) => k + 1);
    setForm(trip ? {
      vehicle: trip.vehicle, route: trip.route, via: trip.via || '', bodyNumber: trip.bodyNumber || '',
      dropOff: trip.dropOff || '', coords: trip.lat != null ? `${trip.lat}, ${trip.lng}` : '',
    } : { ...EMPTY, dropOff });
  }

  useEffect(() => {
    if (bridge.pendingOpen) { const { dropOff } = bridge.pendingOpen; bridge.pendingOpen = null; openForm(null, dropOff); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Focus the first field each time the form opens.
  useEffect(() => { if (form) routeRef.current?.focus(); }, [formKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  // Deleting a route asks once: a second tap within 4 s confirms.
  function confirmDelete(id) {
    const p = pendingDelete.current;
    if (p && p.id === id && Date.now() - p.at < 4000) { pendingDelete.current = null; return true; }
    pendingDelete.current = { id, at: Date.now() };
    fb.say('Pindutin ulit ang burahin para sigurado.', { priority: true, force: true });
    return false;
  }
  function remove(trip) {
    if (!confirmDelete(trip.id)) return;
    store.removeTrip(trip.id);
    fb.say('Binura.');
  }

  function close() { setForm(null); setTimeout(() => addRef.current?.focus()); }

  function onSubmit(e) {
    e.preventDefault();
    const m = form.coords.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    const data = {
      vehicle: form.vehicle,
      route: suggestPlace(form.route),
      via: form.via.trim() ? suggestPlace(form.via) : '',
      bodyNumber: form.bodyNumber.replace(/\D/g, ''),
      dropOff: form.dropOff.trim(),
      lat: m ? parseFloat(m[1]) : null, lng: m ? parseFloat(m[2]) : null,
    };
    if (pendingPhoto.current) data.landmarkPhoto = pendingPhoto.current;
    if (editingId) store.updateTrip(editingId, data); else store.addTrip(data);
    close();
    fb.say(t('Na-save ang biyahe: {0}.', titleCase(data.route)), { priority: true });
  }

  async function useHere() {
    try {
      const p = await currentPosition();
      setForm((f) => ({ ...f, coords: `${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}` }));
      fb.say('Nakuha ang lokasyon.');
    } catch { fb.say('Hindi makuha ang lokasyon. Buksan ang Location.', { priority: true }); }
  }

  const mic = { prompt: 'Magsalita na.', delay: 700 };

  return (
    <section id="screen-trips" className="screen narrow" aria-labelledby="h-trips">
      <h1 id="h-trips" tabIndex={-1}>{t('Mga ruta')}</h1>
      <ul className="trip-list">
        {s.trips.length ? s.trips.map((trip) => (
          <li key={trip.id}>
            <ShapeMark trip={trip} size={48} />
            <div className="info">
              <div className="route"><span className="signboard">{titleCase(trip.route)}</span></div>
              <div className="meta">{VEHICLE[trip.vehicle]}{trip.via ? ` · via ${titleCase(trip.via)}` : ''}{trip.bodyNumber ? ` · no. ${trip.bodyNumber}` : ''}</div>
              <div className="meta">{t('Babaan:')} {trip.dropOff || t('wala pa')}{trip.lat != null ? '' : t(' · walang GPS')}</div>
            </div>
            <div className="actions">
              <button type="button" className="round-btn" aria-label={t('Baguhin {0}', trip.route)} onClick={() => openForm(trip)}><Icon name="pencil" size={22} /></button>
              <button type="button" className="round-btn" aria-label={t('Burahin {0}', trip.route)} onClick={() => remove(trip)}><Icon name="trash-2" size={22} /></button>
            </div>
          </li>
        )) : <li className="empty">{t('Wala pang ruta.')}</li>}
      </ul>
      <button type="button" ref={addRef} className="btn btn-primary btn-lg" onClick={() => openForm()}><Icon name="plus" /><span>{t('Magdagdag ng ruta')}</span></button>
      <button type="button" className="btn btn-quiet" onClick={() => addSamples()}>{t('Idagdag ang mga halimbawang ruta')}</button>

      {form && (
        <form key={formKey} className={`panel trip-form${form.vehicle === 'tricycle' ? ' is-tricycle' : ''}`} onSubmit={onSubmit}>
          <h2>{t(editingId ? 'Baguhin ang ruta' : 'Bagong ruta')}</h2>
          <fieldset className="choices inline">
            <legend>{t('Sasakyan')}</legend>
            <label className="choice"><input type="radio" name="vehicle" value="jeepney" checked={form.vehicle === 'jeepney'} onChange={set('vehicle')} /><span className="choice-text"><b>{t('Dyip')}</b></span></label>
            <label className="choice"><input type="radio" name="vehicle" value="tricycle" checked={form.vehicle === 'tricycle'} onChange={set('vehicle')} /><span className="choice-text"><b>{t('Traysikel')}</b></span></label>
          </fieldset>
          <label className="field">{t('Nakasulat sa karatula')}
            <span className="with-mic"><input ref={routeRef} name="route" required autoComplete="off" placeholder={t('hal. DAU o MABIGA TODA')} value={form.route} onChange={set('route')} />
              <MicButton targetRef={routeRef} label="Sabihin ang ruta" {...mic} transform={suggestPlace} onHeard={(v) => setForm((f) => ({ ...f, route: v }))} /></span>
          </label>
          <label className="field">{t('Dadaan sa (via), kung mahalaga')}
            <span className="with-mic"><input ref={viaRef} name="via" autoComplete="off" placeholder={t('hal. ESPAÑA')} value={form.via} onChange={set('via')} />
              <MicButton targetRef={viaRef} label="Sabihin ang via" {...mic} transform={suggestPlace} onHeard={(v) => setForm((f) => ({ ...f, via: v }))} /></span>
          </label>
          <label className="field tricycle-only">{t('Body number ng traysikel')}
            <input name="bodyNumber" inputMode="numeric" autoComplete="off" value={form.bodyNumber} onChange={set('bodyNumber')} />
          </label>
          <label className="field">{t('Saan bababa')}
            <span className="with-mic"><input ref={dropRef} name="dropOff" autoComplete="off" placeholder={t('hal. SM North EDSA')} value={form.dropOff} onChange={set('dropOff')} />
              <MicButton targetRef={dropRef} label="Sabihin ang babaan" {...mic} onHeard={(v) => setForm((f) => ({ ...f, dropOff: v }))} /></span>
          </label>
          <label className="field">{t('Lokasyon ng babaan (lat, lng)')}
            <input name="coords" autoComplete="off" placeholder="14.6566, 121.0300" value={form.coords} onChange={set('coords')} />
          </label>
          <button type="button" className="btn btn-outline" onClick={useHere}><Icon name="locate-fixed" /><span>{t('Gamitin ang lokasyon ko ngayon')}</span></button>
          <label className="field">{t('Larawan ng palatandaan (para sa pamilya)')}
            <input name="photo" type="file" accept="image/*"
              onChange={(e) => { const file = e.target.files[0]; if (file) shrinkPhoto(file).then((d) => { pendingPhoto.current = d; }); }} />
          </label>
          <div className="btn-row">
            <button type="submit" className="btn btn-primary">{t('I-save')}</button>
            <button type="button" className="btn btn-outline" onClick={close}>{t('Kanselahin')}</button>
          </div>
        </form>
      )}
    </section>
  );
}
