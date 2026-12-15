// RideScreen.jsx: on board. Pick the drop-off, then the GPS meter, PARA PO and family SMS.
// The ride itself (GPS, warnings) is run by App with lib/ride.js, so it keeps going on other screens.
import { useStore } from '../hooks/useStores.js';
import { titleCase, VEHICLE } from '../lib/phrases.js';
import { t } from '../lib/i18n.js';
import Icon from '../components/Icon.jsx';
import ShapeMark from '../components/ShapeMark.jsx';
import { Stripe } from '../components/Brand.jsx';
import RouteMap from '../components/RouteMap.jsx';

export default function RideScreen({ ride, simulate, setSimulate, onPick, onPara, onDoubleTap, onEnd, onSms, onPocket }) {
  const s = useStore();
  const { trip, view } = ride;
  return (
    // A double tap anywhere on this screen (not on a control) also says PARA PO.
    <section id="screen-ride" className="screen narrow" aria-labelledby="h-ride"
      onDoubleClick={(e) => { if (!e.target.closest('button, a, input') && trip) onDoubleTap(); }}>
      <h1 id="h-ride" tabIndex={-1}>{t('Nakasakay')}</h1>
      {!trip ? (
        <div className="ride-pick">
          <p className="lead">{t('Saan ka bababa?')}</p>
          <div className="trip-buttons">
            {s.trips.length ? s.trips.map((x) => (
              <button type="button" key={x.id} onClick={() => onPick(x)}>
                <ShapeMark trip={x} size={48} />
                <span>{titleCase(x.dropOff || x.route)}<small>{VEHICLE[x.vehicle]} {titleCase(x.route)}</small></span>
              </button>
            )) : <p className="empty">{t('Wala pang ruta. Magdagdag sa')} <a href="#trips">{t('Mga ruta')}</a>.</p>}
          </div>
          <label className="switch"><input type="checkbox" checked={simulate} onChange={(e) => setSimulate(e.target.checked)} />
            <span>{t('Demo: gayahin ang GPS habang umaandar')}</span></label>
        </div>
      ) : (
        <div className="ride-active">
          <div className="ride-meter">
            <Stripe className="meter-stripe" />
            <div className="ride-dest">{view.dest}</div>
            <div className="ride-distance" role="status" aria-live="polite">{view.status}</div>
            <div className="ride-bar"><span style={{ width: `${view.bar}%` }} /></div>
          </div>
          {trip.lat != null && (
            <>
              <RouteMap to={{ lat: trip.lat, lng: trip.lng }} me={view.pos} coords={view.coords} follow
                label={t('Live na mapa ng biyahe papuntang {0}', titleCase(trip.dropOff || trip.route))} />
              <p className="gps-line">{view.pos
                ? (view.simulated ? t('Demo GPS: gumagalaw sa totoong kalsada.') : t('Live GPS · ±{0} m', Math.round(view.pos.acc || 0)))
                : t('Hinahanap ang GPS mo…')}</p>
            </>
          )}
          <button type="button" className="btn btn-para" onClick={onPara}><Icon name="hand" size={44} /><span>PARA PO</span></button>
          <div className="btn-row">
            {/* Pocket mode is a visual control: only offered to commuters who said they can see.
                Blind and low-vision commuters use double-tap / shake for PARA PO instead. */}
            {s.needs.seeing === 'none' && <button type="button" className="btn btn-outline" onClick={onPocket}><Icon name="moon" /><span>Pocket mode</span></button>}
            <button type="button" className="btn btn-outline" onClick={onSms}><Icon name="message-square" /><span>{t('I-text ang pamilya')}</span></button>
          </div>
          <button type="button" className="btn btn-quiet" onClick={onEnd}><Icon name="flag" /><span>{t('Tapusin ang biyahe')}</span></button>
          {trip.landmarkPhoto && <img className="landmark" src={trip.landmarkPhoto} alt={t('Palatandaan ng babaan: {0}', trip.dropOff)} />}
        </div>
      )}
    </section>
  );
}
