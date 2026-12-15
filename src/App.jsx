// App.jsx: screens, navigation and wiring. The AI pipeline lives in lib/scanner.js,
// on-board help in lib/ride.js, outputs in lib/feedback.js.
import { useCallback, useEffect, useRef, useState } from 'react';
import * as auth from './lib/auth.js';
import * as fb from './lib/feedback.js';
import * as scanner from './lib/scanner.js';
import * as tilt from './lib/tilt.js';
import * as rideLib from './lib/ride.js';
import * as safety from './lib/safety.js';
import * as notify from './lib/notify.js';
import * as voice from './lib/voice.js';
import * as activity from './lib/activity.js';
import * as theme from './lib/theme.js';
import { titleCase, VEHICLE } from './lib/phrases.js';
import { t } from './lib/i18n.js';
import { useStore, useTheme } from './hooks/useStores.js';
import { Sidebar, Topbar, BottomTabs } from './components/Shell.jsx';
import AlertCard from './components/AlertCard.jsx';
import LiveRegion from './components/LiveRegion.jsx';
import Pocket from './components/Pocket.jsx';
import { restart } from './components/FormBits.jsx';
import { SignupScreen, LoginScreen, RecoveryScreen, ForgotScreen } from './screens/AuthScreens.jsx';
import SetupScreen from './screens/SetupScreen.jsx';
import HomeScreen from './screens/HomeScreen.jsx';
import ScanScreen from './screens/ScanScreen.jsx';
import RideScreen from './screens/RideScreen.jsx';
import TripsScreen from './screens/TripsScreen.jsx';
import ActivityScreen from './screens/ActivityScreen.jsx';
import SettingsScreen from './screens/SettingsScreen.jsx';
import HelpScreen from './screens/HelpScreen.jsx';
import TermsScreen from './screens/TermsScreen.jsx';
import DemoBar from './components/DemoBar.jsx';
import * as demo from './lib/demo.js';
import * as store from './lib/storage.js';

const SCREENS = ['signup', 'login', 'forgot', 'recovery', 'setup', 'home', 'help', 'scan', 'ride', 'trips', 'activity', 'settings', 'terms'];
const AUTH_SCREENS = ['signup', 'login', 'forgot', 'recovery'];
const NEED_LABEL = { blind: 'Bulag', low: 'Malabo ang paningin', none: '' };

/**
 * Which screen to show for a #hash. Not logged in: Sign up or Log in. A recovery code waiting to be
 * saved comes first. Then the setup wizard until it is done. Otherwise the screen asked for.
 */
function resolveScreen(raw, onboarded) {
  const name = SCREENS.includes(raw) ? raw : 'home';
  const authScreen = ['signup', 'login', 'forgot'].includes(name);
  if (!auth.current()) return authScreen ? name : (auth.hasAccounts() ? 'login' : 'signup');
  if (sessionStorage.getItem('sakai.pendingCode')) return 'recovery';
  if (!onboarded) return 'setup';
  if (authScreen || name === 'recovery') return 'home';
  return name;
}

export default function App() {
  const s = useStore();
  const { dark } = useTheme();
  const [route, setRoute] = useState(() => window.location.hash.slice(1));
  const [nav, setNav] = useState(0);              // counts navigations, so showing the same screen again still resets it
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [pocket, setPocket] = useState(false);
  const [simulate, setSimulate] = useState(false);
  const [ride, setRide] = useState({ trip: null, view: { dest: '', status: '', bar: 0, pos: null, coords: null } });

  // Shared with screens that are not always mounted (see ScanScreen and TripsScreen).
  const scanBridge = useRef({ api: null, pendingToggle: false, hint: null });
  const tripsBridge = useRef({ pendingOpen: null });
  const rideRun = useRef({ start: null, mailed: false });
  const simulateRef = useRef(simulate);
  simulateRef.current = simulate;
  const menuRef = useRef(null);
  const firstLinkRef = useRef(null);
  const shownNav = useRef(0);

  const screen = resolveScreen(route, s.onboarded);

  // ---------------- navigation ----------------
  useEffect(() => {
    const onHash = () => { setRoute(window.location.hash.slice(1)); setNav((n) => n + 1); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((name) => {
    if (window.location.hash === `#${name}`) setNav((n) => n + 1); else window.location.hash = name;
  }, []);

  useEffect(() => {
    document.body.classList.toggle('is-setup', screen === 'setup');
    document.body.classList.toggle('is-auth', AUTH_SCREENS.includes(screen));
  }, [screen]);

  // Each time a screen is shown (not on first load): close the menu, go to the top, move focus to its heading.
  useEffect(() => {
    if (shownNav.current === nav) return;
    shownNav.current = nav;
    setDrawerOpen(false);
    window.scrollTo(0, 0);
    document.getElementById(`h-${screen}`)?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav]);

  // ---------------- side menu ----------------
  function openDrawer() { setDrawerOpen(true); firstLinkRef.current?.focus(); }
  function closeDrawer() { setDrawerOpen(false); }
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { setDrawerOpen(false); fb.hideCard(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  function toggleDark() {
    const d = !theme.isDark();
    theme.setTheme(d ? 'dark' : 'light');
    fb.say(d ? 'Dark mode.' : 'Light mode.');
  }

  function lost() {
    closeDrawer();
    activity.log('lost', 'Naliligaw ako', 'Ipinadala ang lokasyon');
    const trip = rideLib.current();
    notify.emailFamily('lost', trip);
    fb.say('Kinukuha ang lokasyon mo para ipadala sa pamilya.', { priority: true, force: true });
    // Automatic SMS when the server has a gateway; otherwise open the phone's SMS app.
    notify.smsFamily('lost', trip).then((r) => {
      if (r === 'off') safety.imLost();
      else fb.say(r === 'sent' ? 'Na-text na ang pamilya mo kung nasaan ka.' : 'Ite-text ang pamilya pagbalik ng internet.', { force: true });
    });
  }

  // ---------------- ride (keeps running on every screen) ----------------
  function beginRide(trip) {
    fb.unlockAudio();
    rideRun.current = { start: null, mailed: false };
    notify.alertFamily('board', trip);
    const drop = titleCase(trip.dropOff || trip.route);
    setRide({ trip, view: { dest: t('Papuntang {0}', drop), status: t('Kinukuha ang GPS…'), bar: 0, pos: null, coords: null } });
    rideLib.startRide(trip, {
      simulate: simulateRef.current,
      onUpdateCb: (u) => {
        if (u.route) { setRide((r) => ({ ...r, view: { ...r.view, coords: u.route.coords } })); return; }
        if (u.meters == null) { setRide((r) => ({ ...r, view: { ...r.view, status: t(u.text) } })); return; }
        const run = rideRun.current;
        if (run.start == null) run.start = u.meters;
        const status = u.meters > 1000 ? t('{0} km pa', (u.meters / 1000).toFixed(1)) : u.meters > 50 ? t('{0} metro pa', u.meters) : t('Nandito na');
        const bar = Math.min(100, Math.round(100 * (1 - u.meters / Math.max(run.start, 1))));
        setRide((r) => ({ ...r, view: { ...r.view, status, bar, pos: u.pos, simulated: !!u.simulated } }));
        if (u.meters <= 50) {
          activity.log('arrive', t('Nakarating sa {0}', drop), u.simulated ? 'Demo' : '');
          if (!run.mailed) { run.mailed = true; notify.alertFamily('arrive', trip); }
        }
      },
    });
    activity.log('ride', t('Sumakay papuntang {0}', drop), `${VEHICLE[trip.vehicle]} ${titleCase(trip.route)}`);
    rideLib.listenShake(true);
  }
  function endRide() {
    rideLib.endRide(); rideLib.listenShake(false);
    setRide((r) => ({ ...r, trip: null }));
  }
  function paraButton() { rideLib.paraPo(); activity.log('para', 'PARA PO', 'Pinindot ang PARA PO'); }
  function openPocket() {
    setPocket(true);
    fb.say('Pocket mode. Mag-vibrate ang telepono bago ang babaan. I-double tap para sa Para po. Pindutin nang matagal para lumabas.', { priority: true, force: true });
  }

  // ---------------- voice commands ----------------
  async function onVoice() {
    fb.unlockAudio();
    if (!voice.supported) { fb.say('Walang voice command sa browser na ito. Subukan ang Chrome.', { force: true }); return; }
    try {
      setVoiceOn(true);
      fb.stopSpeaking();
      const cmd = voice.parseCommand(await voice.listenOnce());
      if (!cmd) { fb.say('Hindi ko naintindihan. Sabihin: hanap, sakay, para, tulong, o biyahe.', { force: true }); return; }
      runCommand(cmd.action);
    } catch { fb.say('Hindi gumana ang mikropono.', { force: true }); } finally { setVoiceOn(false); }
  }
  function stopScan() {
    if (scanBridge.current.api) scanBridge.current.api.stop(); else { scanner.stop(); tilt.stop(); }
  }
  function runCommand(action) {
    switch (action) {
      case 'scan':
        // Same as pressing the camera button on the Find screen.
        if (scanBridge.current.api) scanBridge.current.api.toggle(); else scanBridge.current.pendingToggle = true;
        go('scan');
        break;
      case 'stop': stopScan(); fb.say('Itinigil.'); break;
      case 'ride': go('ride'); fb.say('Saan ka bababa? Pumili sa listahan.', { force: true }); break;
      case 'home': go('home'); break;
      case 'para': rideLib.paraPo(); break;
      case 'lost': lost(); break;
      case 'trips': go('trips'); break;
      case 'settings': go('settings'); break;
      case 'repeat': { const last = fb.lastSaid(); if (last) fb.say(last, { force: true, dedupeMs: 0 }); break; }
      default: break;
    }
  }

  // ---------------- dashboard actions ----------------
  const homeActions = {
    scan: (trip) => {
      scanBridge.current.hint = trip ? t('Hinahanap: {0}. Pindutin ang Simulan.', titleCase(trip.route)) : null;
      go('scan');
    },
    ride: (trip) => { go('ride'); beginRide(trip); },
    addTrip: (dropOff) => { tripsBridge.current.pendingOpen = { dropOff: dropOff || '' }; go('trips'); },
  };

  // ---------------- guided demo (lib/demo.js) ----------------
  function demoStep(n) {
    const trips = store.get().trips;
    const trip = trips.find((x) => x.id === demo.DEMO_TRIP_ID) || trips[0];
    fb.unlockAudio();
    if (n === 1) {                       // the camera finds the DAU jeepney (sample photo, real OCR)
      scanBridge.current.pendingSample = demo.DEMO_SAMPLE;
      go('scan');
    } else if (n === 2) {                // board it, with GPS simulated along the real road
      stopScan();
      setSimulate(true); simulateRef.current = true;
      go('ride'); beginRide(trip);
    } else if (n === 3) {
      go('ride'); paraButton();
    } else if (n === 4) {
      go('activity');
    } else if (n === 5) {
      endRide(); go('home');
    }
  }

  const name = s.name || auth.currentName() || t('Kaibigan');
  const needs = [t(NEED_LABEL[s.needs.seeing] || ''), s.needs.moving && t('Paggalaw'), s.needs.memory && t('Memorya')].filter(Boolean).join(' · ');

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        {t('Laktawan papunta sa nilalaman')}
      </a>

      <div className="shell">
        <Sidebar ref={firstLinkRef} screen={screen} open={drawerOpen} name={name} needs={needs} dark={dark}
          onToggleDark={toggleDark} onClose={() => { closeDrawer(); menuRef.current?.focus(); }}
          onLost={lost} onLogout={() => { auth.logOut(); restart('login'); }} />
        {drawerOpen && <div className="scrim" onClick={closeDrawer} />}

        <div className="content">
          <Topbar ref={menuRef} drawerOpen={drawerOpen} onMenu={openDrawer} />
          <main id="main" tabIndex={-1}>
            {screen === 'signup' && <SignupScreen />}
            {screen === 'login' && <LoginScreen />}
            {screen === 'recovery' && <RecoveryScreen go={go} onboarded={s.onboarded} />}
            {screen === 'forgot' && <ForgotScreen />}
            {screen === 'setup' && <SetupScreen go={go} />}
            {/* The dashboard stays mounted (hidden) so its map is only made once. */}
            <HomeScreen active={screen === 'home'} actions={homeActions} onVoice={onVoice} voiceListening={voiceOn} />
            {screen === 'scan' && <ScanScreen go={go} bridge={scanBridge.current} onBoard={(trip) => { go('ride'); beginRide(trip); }} />}
            {screen === 'ride' && (
              <RideScreen ride={ride} simulate={simulate} setSimulate={setSimulate} onPick={beginRide}
                onPara={paraButton} onDoubleTap={() => rideLib.paraPo()} onEnd={endRide}
                onSms={async () => {
                  const trip = rideLib.current(); if (!trip) return;
                  const r = await notify.smsFamily('update', trip);
                  if (r === 'off') safety.tellFamily(trip);
                  else fb.say(r === 'sent' ? 'Na-text na ang pamilya.' : 'Ite-text ang pamilya pagbalik ng internet.', { force: true });
                }} onPocket={openPocket} />
            )}
            {screen === 'trips' && <TripsScreen bridge={tripsBridge.current} />}
            {screen === 'activity' && <ActivityScreen />}
            {screen === 'settings' && <SettingsScreen go={go} />}
            {screen === 'help' && <HelpScreen go={go} />}
            {screen === 'terms' && <TermsScreen />}
          </main>
        </div>
      </div>

      <BottomTabs screen={screen} />
      <AlertCard />
      {pocket && <Pocket onPara={() => rideLib.paraPo()} onClose={() => setPocket(false)} />}
      <LiveRegion />
      {demo.isDemo() && !AUTH_SCREENS.includes(screen) && <DemoBar onStep={demoStep} />}
    </>
  );
}
