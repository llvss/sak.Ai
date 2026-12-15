// ScanScreen.jsx: point the phone at the road. The AI pipeline itself lives in lib/scanner.js.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as store from '../lib/storage.js';
import * as fb from '../lib/feedback.js';
import * as scanner from '../lib/scanner.js';
import * as sources from '../lib/sources.js';
import * as tilt from '../lib/tilt.js';
import * as activity from '../lib/activity.js';
import * as power from '../lib/power.js';
import { currentPosition, metersBetween } from '../lib/geo.js';
import { locatePlace, HOME_CENTER } from '../lib/places.js';
import { formatTrip } from '../lib/routing.js';
import RouteMap from '../components/RouteMap.jsx';
import { titleCase, VEHICLE } from '../lib/phrases.js';
import { t } from '../lib/i18n.js';
import Icon from '../components/Icon.jsx';

// Testing far from Pampanga (or with GPS off)? The route is drawn from Angeles instead, marked "demo".
const DEMO_RANGE_M = 60000;
async function startPoint(to) {
  try {
    const p = await currentPosition(8000);
    if (metersBetween(p, to) < DEMO_RANGE_M) return { lat: p.lat, lng: p.lng, acc: p.acc, demo: false };
  } catch { /* no GPS */ }
  return { lat: HOME_CENTER[0], lng: HOME_CENTER[1], demo: true };
}

/** What a sign says and where it goes: map, distance, and Board / Save. */
function SignCard({ sign, onBoard }) {
  const [route, setRoute] = useState(null);
  const saved = sign.trip || store.get().trips.find((x) => x.route === sign.route);
  const tripFor = () => saved || {
    id: `sign-${sign.route}`, vehicle: sign.vehicle || 'jeepney', route: sign.route, via: sign.via || '',
    dropOff: titleCase(sign.route), lat: sign.to.lat, lng: sign.to.lng, mark: 0, bodyNumber: '',
  };
  function save() {
    store.addTrip({ vehicle: sign.vehicle || 'jeepney', route: sign.route, via: sign.via || '', dropOff: titleCase(sign.route), lat: sign.to.lat, lng: sign.to.lng });
    fb.say(t('Na-save ang ruta {0}.', titleCase(sign.route)), { priority: true });
  }
  const f = route && formatTrip(route.meters, route.seconds);
  return (
    <section className="panel sign-card" aria-labelledby="h-sign" aria-live="polite">
      <div className="sign-head">
        <h2 id="h-sign">{t('Nabasang karatula')}</h2>
        <b className="signboard">{titleCase(sign.route)}</b>
        {sign.via && <span>via {titleCase(sign.via)}</span>}
      </div>
      <RouteMap from={sign.from} to={sign.to} me={sign.from} label={t('Ruta papuntang {0}', titleCase(sign.route))}
        onRoute={(r) => { setRoute(r); const x = formatTrip(r.meters, r.seconds); fb.say(t('Papuntang {0}: {1}, mga {2} minuto.', titleCase(sign.route), x.km, x.min)); }} />
      <p className="sign-facts">{f ? t('{0} · mga {1} minuto', f.km, f.min) : t('Kinukuha ang ruta…')}</p>
      {sign.from.demo && <p className="gps-line">{t('Demo: mula sa Angeles ang ruta (malayo ka o walang GPS).')}</p>}
      <div className="btn-row">
        <button type="button" className="btn btn-ok btn-lg" onClick={() => onBoard(tripFor())}><Icon name="circle-check" /><span>{t('Sumakay na')}</span></button>
        {!saved && <button type="button" className="btn btn-outline btn-lg" onClick={save}><Icon name="plus" /><span>{t('I-save ang ruta')}</span></button>}
      </div>
    </section>
  );
}

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * bridge: a small object shared with App. App leaves a status hint ("Hinahanap: Cubao") and can ask
 * for the camera to be toggled (voice command "hanap"); this screen puts its stop/toggle in bridge.api.
 */
export default function ScanScreen({ go, bridge, onBoard }) {
  const [status, setStatus] = useState(() => bridge.hint || t('Itapat ang telepono sa kalsada, saka pindutin ang Simulan.'));
  const [loading, setLoading] = useState(false);
  const [caption, setCaption] = useState(t('Inihahanda ang AI…'));
  const [ocrText, setOcrText] = useState(t('Wala pa.'));
  const [scanning, setScanning] = useState(false);
  const [started, setStarted] = useState(false);
  const [dark, setDark] = useState(false);
  const [tiltText, setTiltText] = useState('');
  const [match, setMatch] = useState(null);
  const [sign, setSign] = useState(null);
  const signRef = useRef(null);

  const frameRef = useRef(null);
  const overlayRef = useRef(null);
  const viewerRef = useRef(null);
  const videoRef = useRef(null);
  const mounted = useRef(false);

  // Connect the pipeline to this screen's canvases; stop everything when leaving the screen.
  useEffect(() => {
    mounted.current = true;
    bridge.hint = null;
    scanner.init({
      canvasEl: frameRef.current, overlayEl: overlayRef.current,
      onEventCb(ev) {
        if (ev.type === 'status') { setStatus(t(ev.text)); setCaption(t(ev.text)); }
        if (ev.type === 'loading') setLoading(ev.on);
        if (ev.type === 'ocr') setOcrText(`${ev.text || t('(walang nabasa)')}${ev.match ? `  →  ${ev.match}` : ''}`);
        if (ev.type === 'match') {
          setMatch(ev);
          activity.log(ev.sure ? 'seen' : 'maybe', `${ev.sure ? t('Nakita') : t('Hindi sigurado')}: ${titleCase(ev.trip.route)}`,
            ev.sure ? t('{0} papuntang {1}', VEHICLE[ev.trip.vehicle], titleCase(ev.trip.dropOff || ev.trip.route)) : 'Nagtanong sa pinto');
          setStatus(`${ev.sure ? '' : t('Hindi sigurado: ')}${titleCase(ev.trip.route)} (${VEHICLE[ev.trip.vehicle]})`);
        }
        if (ev.type === 'paused') setScanning(false);
        if (ev.type === 'sign') showSign(ev);
      },
    });
    bridge.api = { toggle, stop: stopScan };
    if (bridge.pendingToggle) { bridge.pendingToggle = false; toggle(); }
    // Guided demo: play a sample sign as soon as the screen opens.
    if (bridge.pendingSample != null) {
      const sample = sources.SAMPLES[bridge.pendingSample];
      bridge.pendingSample = null;
      setTimeout(() => { if (mounted.current) runSample(sample); }, 300);
    }
    return () => {
      mounted.current = false;
      bridge.api = null;
      scanner.stop(); tilt.stop(); power.setManual(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The loading animation plays while the AI loads (it stays on the still logo with reduce motion on).
  useEffect(() => {
    if (loading && !calm) videoRef.current?.play().catch(() => {});
    else videoRef.current?.pause();
  }, [loading]);

  // A sign was read: find where it goes and show the route.
  async function showSign(ev) {
    const to = ev.trip && ev.trip.lat != null ? { lat: ev.trip.lat, lng: ev.trip.lng } : await locatePlace(ev.route);
    if (!mounted.current) return;
    if (!to) { setStatus(t('Nabasa: {0}, pero hindi makita sa mapa.', titleCase(ev.route))); return; }
    const from = await startPoint(to);
    if (!mounted.current) return;
    setSign({ ...ev, to, from, key: Date.now() });
    setTimeout(() => signRef.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }), 80);
  }

  async function startScan(src) {
    fb.unlockAudio();
    if (!store.get().trips.length) {
      src.stop();
      fb.say('Wala ka pang naka-save na biyahe. Magdagdag muna sa Biyahe.', { priority: true, force: true });
      go('trips'); return;
    }
    setMatch(null);
    setSign(null);
    setStarted(true);
    setScanning(true);
    await scanner.start(src);
  }

  function stopScan() {
    scanner.stop(); tilt.stop(); setScanning(false);
  }

  async function toggle() {
    if (scanner.isRunning()) { stopScan(); fb.say('Itinigil ang paghahanap.'); return; }
    fb.unlockAudio();
    await tilt.requestPermission();
    try {
      const cam = await sources.cameraSource();
      // Left the screen while the camera permission was being asked: let the camera go.
      if (!mounted.current) { cam.stop(); return; }
      tilt.start((text) => setTiltText(t(text)));
      await startScan(cam);
    } catch (e) {
      console.warn(e);
      setScanning(false);
      setStatus(t('Hindi mabuksan ang camera. Payagan ang camera, o gamitin ang Demo mode sa ibaba.'));
      fb.say('Hindi mabuksan ang camera. Payagan ang camera sa browser, o gamitin ang demo mode.', { priority: true });
    }
  }

  // Battery saver: a black screen over everything, and the scanner checks less often.
  function setSaver(on) {
    setDark(on);
    power.setManual(on);
    fb.say(on ? 'Battery saver. Itim ang screen, tuloy ang paghahanap. I-double tap para bumalik.' : 'Bukas na ang screen.', { priority: true });
  }
  const lastTap = useRef(0);
  function saverTap() {
    const now = Date.now();
    if (now - lastTap.current < 450) { lastTap.current = 0; setSaver(false); } else lastTap.current = now;
  }

  async function runSample(sample) {
    viewerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    await startScan(await sources.sampleSource(sample));
  }

  async function onUpload(e) {
    const input = e.currentTarget;
    const file = input.files[0]; if (!file) return;
    const src = file.type.startsWith('video') ? await sources.videoSource(file) : await sources.photoSource(file);
    input.value = '';
    await startScan(src);
  }

  return (
    <section id="screen-scan" className="screen narrow" aria-labelledby="h-scan">
      <h1 id="h-scan" tabIndex={-1}>{t('Hanapin ang sakay')}</h1>
      <p className="status" role="status" aria-live="polite">{status}</p>

      <div className="viewer" ref={viewerRef} aria-busy={loading}>
        <canvas ref={frameRef} aria-hidden="true" />
        <canvas ref={overlayRef} aria-hidden="true" />
        {!started && <div className="viewer-empty"><Icon name="scan-line" size={44} /><span>{t('Dito lalabas ang camera')}</span></div>}
        <div className="viewer-skel" hidden={!loading} aria-hidden="true">
          <video ref={videoRef} className="skel-video" muted playsInline loop preload="auto" poster="/media/loader-poster.jpg" aria-hidden="true">
            <source src="/media/loader.webm" type="video/webm" /><source src="/media/loader.mp4" type="video/mp4" />
          </video>
          <p className="skel-caption">{caption}</p>
          <div className="skel-progress"><span /></div>
        </div>
      </div>
      <p className="hint" aria-live="off">{tiltText}</p>

      <button type="button" className="btn btn-primary btn-lg" aria-pressed={scanning} onClick={toggle}>
        <Icon name="scan-line" /><span>{t(scanning ? 'Naghahanap… Itigil' : 'Simulan gamit ang camera')}</span>
      </button>
      {match && !(sign && sign.trip && sign.trip.id === match.trip.id) && (
        <button type="button" className="btn btn-ok btn-lg" onClick={() => { stopScan(); onBoard(match.trip); }}>
          <Icon name="circle-check" /><span>{t('Sumakay na sa {0}', titleCase(match.trip.route))}</span>
        </button>
      )}

      <button type="button" className="btn btn-outline" aria-pressed={dark} onClick={() => setSaver(true)}><Icon name="moon" /><span>{t('Battery saver (itim na screen)')}</span></button>

      <div ref={signRef} className="sign-anchor">{sign && <SignCard key={sign.key} sign={sign} onBoard={(trip) => { stopScan(); onBoard(trip); }} />}</div>

      {dark && createPortal(
        <div className="saver" role="button" tabIndex={0} aria-label={t('Battery saver. I-double tap para bumalik.')}
          onPointerDown={saverTap} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') setSaver(false); }}>
          <p>{t('Battery saver: tuloy ang paghahanap at ang mga babala.')}</p>
          <p><b>{t('I-double tap para bumalik.')}</b></p>
        </div>, document.body)}

      <section className="panel" aria-labelledby="h-demo">
        <h2 id="h-demo">Demo mode</h2>
        <p className="hint">{t('Subukan gamit ang mga larawan. Totoong AI ang nagbabasa ng karatula; ang galaw lang ng sasakyan ang ginaya.')}</p>
        <div className="sample-list">
          {sources.SAMPLES.map((sample) => (
            <button type="button" key={sample.file} onClick={() => runSample(sample)}>
              <img src={`/${sample.file}`} alt="" />{t(sample.label)}
            </button>
          ))}
        </div>
        <label className="btn btn-outline file-btn"><Icon name="image" /><span>{t('Mag-upload ng larawan o video')}</span>
          <input type="file" accept="image/*,video/*" onChange={onUpload} />
        </label>
      </section>

      <details className="panel">
        <summary>{t('Nabasa ng AI')}</summary>
        <p className="mono">{ocrText}</p>
      </details>
    </section>
  );
}
