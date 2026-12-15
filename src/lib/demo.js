// demo.js: a one-tap guided demo for presentations. It opens a separate "demo" profile on this
// phone (sample routes, setup already done, no emails or texts to anyone) and a presenter bar
// walks through: dashboard → camera finds a jeepney and reads its sign → boarding → GPS
// warning before the drop-off → PARA PO → family alerts. Real accounts are not touched.
import { SAMPLE_TRIPS } from './trips.js';
const restart = (hash) => { window.location.hash = hash; window.location.reload(); };

const SESSION = 'sakai.session.v1';
const DEMO = 'demo';
const STEP = 'sakai.demo.step';

export const isDemo = () => localStorage.getItem(SESSION) === DEMO;
export const getStep = () => Number(sessionStorage.getItem(STEP) || 0);
export const setStep = (n) => sessionStorage.setItem(STEP, String(n));

/** Fresh demo profile every time, so each presentation starts the same way. */
export function startDemo() {
  const trips = SAMPLE_TRIPS.map((t, i) => ({ via: '', bodyNumber: '', ...t, id: `demo-${i}`, mark: i }));
  localStorage.setItem(`sakai.v1.${DEMO}`, JSON.stringify({
    onboarded: true, name: 'Maria', needs: { seeing: 'low', moving: false, memory: false },
    emergencyName: 'Ate Liza', familyNumber: '', emergencyEmail: '',
    autoEmail: false, autoSms: false,          // never message a real person during a demo
    trips, sampleTripsAdded: true, samplesV2: true,
  }));
  localStorage.removeItem(`sakai.activity.v1.${DEMO}`);
  localStorage.setItem(SESSION, DEMO);
  setStep(0);
  restart('home');
}

export function exitDemo() {
  localStorage.removeItem(`sakai.v1.${DEMO}`);
  localStorage.removeItem(`sakai.activity.v1.${DEMO}`);
  localStorage.removeItem(SESSION);
  sessionStorage.removeItem(STEP);
  restart('login');
}

/** The DAU jeepney: its sample photo and saved route are used for the walkthrough. */
export const DEMO_SAMPLE = 0;
export const DEMO_TRIP_ID = 'demo-0';

/** Presenter steps: what the audience should notice, and the button that runs the next one. */
export const STEPS = [
  { title: 'Meet Maria', text: 'Maria has low vision and rides jeepneys in Angeles. Her saved routes are on the map, each with its own colour and shape.', next: 'Find her jeepney' },
  { title: 'The camera finds the jeepney', text: 'On-device AI spots the vehicle, says if it is approaching, stopped or leaving, and reads the route sign: "DAU". No video leaves the phone.', next: 'Board the jeepney' },
  { title: 'On board', text: 'SakAi says the drop-off and suggests sitting near the driver. GPS follows the real road and warns her 1–2 stops before Dau Terminal with voice and a strong vibration.', next: 'Say PARA PO' },
  { title: 'PARA PO', text: 'If Maria cannot call out, one button, a double tap, or a shake says "PARA PO" loudly for her.', next: 'Show the trip log' },
  { title: 'Family stays informed', text: 'Every sighting, boarding and arrival is logged. In real use her emergency contact gets an automatic text and email with a map link.', next: 'Finish' },
  { title: 'That is SakAi', text: 'Free, no account needed, and all AI runs on the phone. Exit the demo to go back to the log-in screen.', next: null },
];
