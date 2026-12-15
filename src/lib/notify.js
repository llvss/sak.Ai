// notify.js: automatic email to the commuter's emergency contact.
// Uses FormSubmit (formsubmit.co), a free form-to-email relay that needs no account and
// no API key. The first email to a new address is a one-time "Activate" email: the
// contact clicks it once to agree to receive SakAi alerts. If the phone is offline the
// email waits in a queue and is sent when the connection comes back.
import * as store from './storage.js';
import * as activity from './activity.js';
import { currentPosition } from './geo.js';
import { titleCase } from './phrases.js';
import { t, lang } from './i18n.js';
import { currentName } from './auth.js';

const QKEY = 'sakai.mailq.v1';
const ENDPOINT = (email) => `https://formsubmit.co/ajax/${encodeURIComponent(email)}`;

export const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s).trim());

export function contact() {
  const s = store.get();
  return { name: s.emergencyName || '', email: s.emergencyEmail || '', phone: s.familyNumber || '' };
}
export function enabled() { const s = store.get(); return s.autoEmail !== false && isEmail(s.emergencyEmail); }

function queue() { try { return JSON.parse(localStorage.getItem(QKEY)) || []; } catch { return []; } }
function saveQueue(q) { localStorage.setItem(QKEY, JSON.stringify(q.slice(-20))); }

async function post(item) {
  const res = await fetch(ENDPOINT(item.to), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(item.fields),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json().catch(() => ({}));
  if (j.success === 'false' || j.success === false) throw new Error(j.message || 'not sent');
  return j;
}

export async function flush() {
  if (!navigator.onLine) return;
  const q = queue(); if (!q.length) return;
  const left = [];
  for (const item of q) { try { await post(item); } catch { left.push(item); } }
  saveQueue(left);
}
window.addEventListener('online', flush);

async function where() {
  try {
    const p = await currentPosition(10000);
    return { link: `https://maps.google.com/?q=${p.lat.toFixed(6)},${p.lng.toFixed(6)}`, ok: true };
  } catch { return { link: t('(hindi makuha ang lokasyon)'), ok: false }; }
}

function stamp() {
  return new Date().toLocaleString(lang() === 'fil' ? 'fil-PH' : 'en-PH', { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * kind: 'board' | 'arrive' | 'lost' | 'test'
 * trip: { vehicle, route, bodyNumber, dropOff } (optional for lost/test)
 * Returns 'sent' | 'queued' | 'off'.
 */
export async function emailFamily(kind, trip = null) {
  const s = store.get();
  if (kind !== 'test' && !enabled()) return 'off';
  if (!isEmail(s.emergencyEmail)) return 'off';
  const who = s.name || currentName() || t('Ang commuter');
  const loc = await where();
  const veh = trip ? `${t(trip.vehicle === 'tricycle' ? 'Traysikel' : 'Dyip')} ${titleCase(trip.route)}${trip.bodyNumber ? `, ${t('body no.')} ${trip.bodyNumber}` : ''}` : t('(wala pang sasakyan)');
  const dest = trip ? titleCase(trip.dropOff || trip.route) : t('(hindi alam)');
  const subjects = {
    board: t('{0} ay nakasakay na papuntang {1}', who, dest),
    arrive: t('{0} ay nakarating na sa {1}', who, dest),
    lost: t('KAILANGAN NG TULONG: Naliligaw si {0}', who),
    test: t('Alerto ng SakAi para kay {0}', who),
  };
  const intro = {
    board: t('Nakasakay na si {0}.', who),
    arrive: t('Nakarating na si {0}.', who),
    lost: t('Pinindot ni {0} ang "Naliligaw ako". Pakitawagan agad.', who),
    test: t('Ikaw ang emergency contact ni {0} sa SakAi. Magpapadala kami ng email kapag sumakay siya, kapag nakarating siya, at kapag naligaw siya.', who),
  };
  const fields = {
    _subject: `SakAi: ${subjects[kind]}`,
    _template: 'box',
    _captcha: 'false',
    [t('Mensahe')]: intro[kind],
    [t('Nasaan')]: loc.link,
    [t('Sasakyan')]: veh,
    [t('Papunta sa')]: dest,
    [t('Oras')]: stamp(),
  };
  if (s.familyNumber && kind === 'lost') fields[t('Tandaan')] = t('Tumawag o mag-text kay {0}.', who);
  const item = { to: s.emergencyEmail.trim(), fields, at: Date.now() };
  const label = { board: t('Na-email ang pamilya: nakasakay'), arrive: t('Na-email ang pamilya: nakarating'), lost: t('Na-email ang pamilya: naliligaw'), test: t('Test email sa pamilya') }[kind];
  try {
    if (!navigator.onLine) throw new Error('offline');
    await post(item);
    activity.log('family', label, s.emergencyEmail);
    return 'sent';
  } catch {
    saveQueue([...queue(), item]);
    activity.log('family', label, t('Ipapadala kapag may internet'));
    return 'queued';
  }
}

// ---------------- automatic SMS (through the server's SMS gateway, api/sms.js) ----------------
const SMS_QKEY = 'sakai.smsq.v1';
let smsReady = null;   // Promise<boolean>: is a gateway set up on the server?
export function smsAvailable() {
  if (!smsReady) {
    smsReady = fetch('/api/sms').then((r) => (r.ok ? r.json() : { enabled: false })).then((j) => !!j.enabled).catch(() => false);
  }
  return smsReady;
}
function smsQueue() { try { return JSON.parse(localStorage.getItem(SMS_QKEY)) || []; } catch { return []; } }
function saveSmsQueue(q) { localStorage.setItem(SMS_QKEY, JSON.stringify(q.slice(-10))); }

async function postSms(item) {
  const res = await fetch('/api/sms', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`);
}

export async function flushSms() {
  if (!navigator.onLine) return;
  const q = smsQueue(); if (!q.length) return;
  const left = [];
  for (const item of q) { try { await postSms(item); } catch { left.push(item); } }
  saveSmsQueue(left);
}
window.addEventListener('online', flushSms);

/**
 * Text the emergency contact automatically. kind: 'board' | 'arrive' | 'lost' | 'test' | 'update'.
 * Returns 'sent' | 'queued' | 'off' (no number, turned off, or no gateway on the server).
 */
export async function smsFamily(kind, trip = null) {
  const s = store.get();
  const to = (s.familyNumber || '').trim();
  if (!to || (kind !== 'test' && s.autoSms === false)) return 'off';
  if (!(await smsAvailable())) return 'off';
  const who = s.name || currentName() || t('Ang commuter');
  const loc = await where();
  const veh = trip ? `${t(trip.vehicle === 'tricycle' ? 'Traysikel' : 'Dyip')} ${titleCase(trip.route)}${trip.bodyNumber ? ` #${trip.bodyNumber}` : ''}` : '';
  const dest = trip ? titleCase(trip.dropOff || trip.route) : '';
  const text = {
    board: t('SakAi: Nakasakay na si {0} sa {1} papuntang {2}. Lokasyon: {3}', who, veh, dest, loc.link),
    update: t('SakAi: Nakasakay na si {0} sa {1} papuntang {2}. Lokasyon: {3}', who, veh, dest, loc.link),
    arrive: t('SakAi: Nakarating na si {0} sa {1}. Lokasyon: {2}', who, dest, loc.link),
    lost: t('SakAi ALERTO: Naliligaw si {0}. Pakitawagan agad. Lokasyon: {1}', who, loc.link),
    test: t('SakAi: Ikaw ang emergency contact ni {0}. Makakatanggap ka ng text kapag sumakay, nakarating o naligaw siya.', who),
  }[kind];
  const item = { to, message: text };
  const label = { board: t('Na-text ang pamilya: nakasakay'), update: t('Na-text ang pamilya: nakasakay'), arrive: t('Na-text ang pamilya: nakarating'), lost: t('Na-text ang pamilya: naliligaw'), test: t('Test SMS sa pamilya') }[kind];
  try {
    if (!navigator.onLine) throw new Error('offline');
    await postSms(item);
    activity.log('family', label, to);
    return 'sent';
  } catch {
    saveSmsQueue([...smsQueue(), item]);
    activity.log('family', label, t('Ipapadala kapag may internet'));
    return 'queued';
  }
}

/** Email and SMS together: what the app calls on board, arrive and lost. */
export function alertFamily(kind, trip = null) {
  return Promise.all([emailFamily(kind, trip), smsFamily(kind, trip)]);
}
