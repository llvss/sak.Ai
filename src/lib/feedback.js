// feedback.js: every way SakAi talks to the commuter. Speech, vibration,
// per-route sounds, screen-reader announcements and full-screen cards.
// Each output can be switched on or off in Settings and they combine.
// The card, the screen-reader text and the "recently said" log are drawn by React
// components that subscribe here (AlertCard, LiveRegion, Settings).
import * as store from './storage.js';
import { ROUTE_MARKS } from './storage.js';
import { t as tr, lang, speechLang } from './i18n.js';

// ---------- speech ----------
// Voices differ a lot between phones. We rank every installed voice and use the best:
// right language first (Filipino, then Philippine English, then any English), then quality
// (neural "Natural"/"Online"/"Enhanced" voices sound far more human than the old compact ones).
let voice = null;
let allVoices = [];
const isFil = (v) => /^(fil|tl)([-_]|$)/i.test(v.lang);
const isEnPH = (v) => /^en[-_]PH/i.test(v.lang);
const isEn = (v) => /^en([-_]|$)/i.test(v.lang);

function quality(v) {
  const n = v.name;
  let q = 0;
  if (/natural|neural|online|enhanced|premium|wavenet/i.test(n)) q += 40;
  if (/google/i.test(n)) q += 20;                    // Chrome / Android network voices
  if (/blessica|angelo|rosa|james/i.test(n)) q += 15; // Microsoft's Philippine voices (Edge, Windows)
  if (/compact|espeak|robot|novelty|whisper|bad news|bells|trinoids|zarvox|albert|jester|organ|cellos|bubbles|boing|wobble|superstar|grandpa|grandma/i.test(n)) q -= 60;
  if (v.localService) q += 5;                        // works offline, a small plus
  return q;
}

function score(v) {
  const fil = lang() === 'fil';
  let s = quality(v);
  if (fil && isFil(v)) s += 300;
  if (isEnPH(v)) s += fil ? 200 : 250;               // a Filipino accent reads place names right
  else if (isEn(v)) s += fil ? 100 : 180;
  if (/en[-_](US|GB|AU)/i.test(v.lang)) s += 5;
  return s;
}

function pickVoice() {
  allVoices = speechSynthesis.getVoices();
  const chosen = store.get().voiceName;
  voice = (chosen && allVoices.find((v) => v.name === chosen))
    || [...allVoices].sort((a, b) => score(b) - score(a))[0] || null;
  voiceListeners.forEach((fn) => fn(listVoices()));
}

const voiceListeners = new Set();
/** Voices worth offering in Settings (Filipino and English), best first. */
export function listVoices() {
  return allVoices.filter((v) => isFil(v) || isEn(v)).sort((a, b) => score(b) - score(a))
    .map((v) => ({ name: v.name, lang: v.lang, best: v === voice }));
}
export function subscribeVoices(fn) { voiceListeners.add(fn); fn(listVoices()); return () => { voiceListeners.delete(fn); }; }
export function setVoice(name) { store.update({ voiceName: name }); pickVoice(); }

if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

// ---------- pronunciation ----------
// Synthetic voices misread abbreviations and local names. Fix them in the spoken text only
// (the screen and the "recently said" log keep the written form).
const SAY_AS = {
  en: [
    [/\b(\d+(?:\.\d+)?)\s?km\b/gi, '$1 kilometers'], [/\b1 kilometers\b/g, '1 kilometer'],
    [/\b(\d+)\s?m\b/g, '$1 meters'], [/\b1 meters\b/g, '1 meter'],
    [/\bmins?\b/gi, 'minutes'],
  ],
  fil: [
    [/\b(\d+(?:\.\d+)?)\s?km\b/gi, '$1 kilometro'], [/\b(\d+)\s?m\b/g, '$1 metro'],
    [/\bmins?\b/gi, 'minuto'],
  ],
  all: [
    [/\bSakAi\b/g, 'Sakay'],
    [/\bBlvd\.?/gi, 'Boulevard'], [/\bAve\.?(?=\s|$|,)/g, 'Avenue'], [/\bSt\.(?=\s|$|,)/g, 'Street'],
    [/\bBrgy\.?/gi, 'Barangay'], [/\bSto\.\s?/g, 'Santo '], [/\bSta\.\s?/g, 'Santa '],
    [/\bGen\.\s?/g, 'General '], [/\bMt\.\s?/g, 'Mount '],
    [/\b(SM|LRT|MRT|PNR|UP|UST|FEU|PUP|BGC|NAIA|MOA|QC|PUV|LTFRB)\b/g, (m) => m.split('').join(' ')],
    [/\b(\d{1,2}):(\d{2})\b/g, '$1 $2'],
  ],
  // Only for the phone's own voices: ElevenLabs already says these right.
  device: [[/\bEDSA\b/g, 'Edsa'], [/\bCubao\b/g, 'Kubaw'], [/\bQuiapo\b/g, 'Kyapo']],
};
export function pronounce(text, l = lang(), { cloud = false } = {}) {
  const rules = [...SAY_AS.all, ...SAY_AS[l === 'fil' ? 'fil' : 'en'], ...(cloud ? [] : SAY_AS.device)];
  for (const [re, to] of rules) text = text.replace(re, to);
  return text;
}

// ---------- ElevenLabs voice (online) ----------
// The server (api/tts.js) holds the API key. Each sentence is fetched once and kept in
// Cache Storage, so the same warning never costs credits twice and still plays offline.
// Anything that fails (offline, slow, no key, out of credits) falls back to the phone's voice.
const TTS_CACHE = 'sakai-tts-v1';
let cloudDown = false;            // set after the server says it is not set up, for this session
let cloudReady = null;           // null = not asked yet; then true/false from GET /api/tts
function checkCloud() {
  if (cloudReady !== null) return;
  cloudReady = false;            // until the server answers, the phone's voice is used
  fetch('/api/tts').then((r) => (r.ok ? r.json() : {})).then((j) => { cloudReady = !!j.enabled; }).catch(() => {});
}
let cloudPlayer = null;
let queue = [];
let playing = false;

async function cloudAudio(text) {
  const id = new Request('/tts-cache/' + lang() + '/' + encodeURIComponent(text));
  const cache = 'caches' in window ? await caches.open(TTS_CACHE) : null;
  const hit = cache && await cache.match(id);
  if (hit) return hit.blob();
  if (!navigator.onLine) throw new Error('offline');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch('/api/tts', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lang: lang() }), signal: ctrl.signal,
    });
    if (res.status === 503 || res.status === 404 || res.status === 502) cloudDown = true;
    if (!res.ok) throw new Error('tts ' + res.status);
    const blob = await res.blob();
    cache?.put(id, new Response(blob, { headers: { 'Content-Type': 'audio/mpeg' } }));
    return blob;
  } finally { clearTimeout(timer); }
}

let gen = 0;                      // bumped on every stop, so a late download never plays

function stopCloud() {
  gen++;
  queue = [];
  if (cloudPlayer) { cloudPlayer.pause(); cloudPlayer = null; }
  playing = false;
}

async function playNext() {
  if (playing || !queue.length) return;
  playing = true;
  const my = gen;
  const { text, rate, fallback } = queue.shift();
  let url = null;
  try {
    const blob = await cloudAudio(text);
    if (my !== gen) return;
    url = URL.createObjectURL(blob);
    const a = new Audio(url);
    cloudPlayer = a;
    a.playbackRate = Math.min(2, Math.max(0.5, rate));
    a.preservesPitch = true;
    await new Promise((resolve, reject) => { a.onended = resolve; a.onerror = reject; a.play().catch(reject); });
  } catch {
    if (my !== gen) return;
    speak(fallback, { rate });        // offline, slow or failed: the phone's voice says it instead
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
  if (my !== gen) return;
  cloudPlayer = null; playing = false;
  playNext();
}

function sayCloud(text, rate, interrupt) {
  if (interrupt) stopCloud();
  queue.push({ text: pronounce(text, lang(), { cloud: true }), rate, fallback: pronounce(text) });
  playNext();
}

const useCloud = (s) => { if (!s.cloudVoice) return false; checkCloud(); return cloudReady && !cloudDown; };

let lastSpoken = { text: '', at: 0 };

/**
 * Say something. `priority` interrupts whatever is being said.
 * Repeats of the same sentence within `dedupeMs` are dropped so the commuter is not flooded.
 */
export function say(text, { priority = false, dedupeMs = 4000, loud = false, force = false } = {}) {
  text = tr(text);
  const s = store.get();
  const now = Date.now();
  if (!force && text === lastSpoken.text && now - lastSpoken.at < dedupeMs) return;
  lastSpoken = { text, at: now };
  log(text);
  // Screen-reader users: let TalkBack / VoiceOver read it, so two voices never talk over each other.
  if (s.useScreenReader && !loud) { announce(text); return; }
  if (!s.outputs.speech && !force) return;
  const synth = 'speechSynthesis' in window;
  if (priority || loud) { if (synth) speechSynthesis.cancel(); stopCloud(); }
  // Urgent alerts use the phone's voice: it starts instantly and never waits on the network.
  if (useCloud(s) && !loud) { sayCloud(text, s.speechRate, priority); return; }
  if (!synth) return;
  speak(pronounce(text), { rate: loud ? 0.9 : s.speechRate, pitch: loud ? 1.05 : 1 });
}

// Speak sentence by sentence: shorter utterances get more natural intonation, and Chrome
// stops long ones after about 15 seconds.
function speak(text, { rate = 1, pitch = 1 } = {}) {
  if (!('speechSynthesis' in window)) return;
  if (!voice) pickVoice();
  const parts = text.split(/(?<=[.!?])\s+/);
  for (const part of parts) {
    if (!part.trim()) continue;
    const u = new SpeechSynthesisUtterance(part.trim());
    if (voice) { u.voice = voice; u.lang = voice.lang; } else { u.lang = speechLang(); }
    u.rate = rate; u.pitch = pitch; u.volume = 1;
    speechSynthesis.speak(u);
  }
  if (speechSynthesis.paused) speechSynthesis.resume();   // Chrome can get stuck paused after a tab switch
}

/** Settings: try the current voice. */
export function sampleVoice() {
  const line = tr('Kumusta! Ako si SakAi. Sasabihin ko kung aling jeep ang paparating at kung kailan bababa.');
  stopCloud();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (useCloud(store.get())) { sayCloud(line, store.get().speechRate, true); return; }
  if (!('speechSynthesis' in window)) return;
  speak(pronounce(tr('Kumusta! Ako si SakAi. Sasabihin ko kung aling jeep ang paparating at kung kailan bababa.')), { rate: store.get().speechRate });
}

export function stopSpeaking() { stopCloud(); if ('speechSynthesis' in window) speechSynthesis.cancel(); }

// ---------- screen-reader announcements (aria-live region, components/LiveRegion.jsx) ----------
const liveListeners = new Set();
export function subscribeLive(fn) { liveListeners.add(fn); return () => { liveListeners.delete(fn); }; }
function announce(text) {
  // Clear first, then set, so the screen reader also reads a sentence repeated twice in a row.
  liveListeners.forEach((fn) => fn(''));
  setTimeout(() => liveListeners.forEach((fn) => fn(text)), 30);
}

// ---------- vibration ----------
// Meaningful patterns: each route has its own rhythm, plus fixed patterns for events.
export const PATTERNS = {
  routes: [
    [200, 100, 200],                 // two short
    [600],                           // one long
    [100, 60, 100, 60, 100],         // three quick
    [500, 120, 150],                 // long-short
    [150, 120, 500],                 // short-long
    [300, 100, 300, 100, 300],       // three medium
  ],
  uncertain: [80, 80, 80],
  stopped: [400, 150, 400],
  dropOffSoon: [800, 200, 800, 200, 800],
  dropOffNow: [1000, 150, 1000, 150, 1000, 150, 1000],
  tick: [25],
  para: [1200],
};

export function vibrate(pattern) {
  if (!store.get().outputs.vibration) return false;
  if (!('vibrate' in navigator)) return false;   // iPhone Safari has no Vibration API: sounds cover it
  return navigator.vibrate(pattern);
}

// ---------- sounds (Web Audio, no files needed) ----------
let ctx = null;
function audio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function unlockAudio() { try { audio(); } catch { /* no audio */ } }

function tone(freq, start, dur, type = 'sine', gain = 0.35) {
  const a = audio();
  const o = a.createOscillator(); const g = a.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, a.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, a.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + start); o.stop(a.currentTime + start + dur + 0.05);
}

// A short melody per route so routes are recognisable by ear even without speech.
const MELODIES = [
  [523, 659, 784],          // up C-E-G
  [784, 659, 523],          // down
  [440, 440, 880],          // repeat then jump
  [392, 587, 392, 587],     // bounce
  [659, 523, 659],          // dip
  [330, 494, 659, 988],     // long climb
];

export function playSound(name, routeIndex = 0, { force = false } = {}) {
  if (!force && !store.get().outputs.sound) return;
  try {
    if (name === 'route') {
      MELODIES[routeIndex % MELODIES.length].forEach((f, i) => tone(f, i * 0.16, 0.18, 'triangle'));
    } else if (name === 'tick') {
      tone(1400, 0, 0.05, 'square', 0.15);
    } else if (name === 'uncertain') {
      tone(440, 0, 0.15, 'sine', 0.25); tone(415, 0.18, 0.25, 'sine', 0.25);
    } else if (name === 'warn') {
      [0, 0.3, 0.6].forEach((t) => tone(988, t, 0.22, 'square', 0.45));
    } else if (name === 'para') {
      [0, 0.25].forEach((t) => tone(1760, t, 0.2, 'square', 0.6));
    } else if (name === 'ok') {
      tone(660, 0, 0.1); tone(990, 0.12, 0.14);
    }
  } catch { /* audio blocked until first tap */ }
}

// ---------- full-screen high-contrast card (components/AlertCard.jsx) ----------
let card = null;
let cardTimer = null;
const cardListeners = new Set();
export function subscribeCard(fn) { cardListeners.add(fn); fn(card); return () => { cardListeners.delete(fn); }; }
function emitCard() { cardListeners.forEach((fn) => fn(card)); }

/** Show a full-screen card. kind: match | maybe | warn | info */
export function showCard({ title, detail = '', quote = '', markIndex = null, kind = 'match', ms = 6000, force = false }) {
  title = tr(title); detail = tr(detail); quote = tr(quote);
  if (!force && !store.get().outputs.cards) return;
  card = { title, detail, quote, mark: markIndex != null ? ROUTE_MARKS[markIndex] : null, kind, id: Date.now() };
  emitCard();
  clearTimeout(cardTimer);
  if (ms) cardTimer = setTimeout(hideCard, ms);
}
export function hideCard() {
  clearTimeout(cardTimer);
  if (!card) return;
  card = null;
  emitCard();
}

/** For HTML strings that are not drawn by React (Leaflet map markers). */
export function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- on-screen log of what was said (for sighted helpers and judges) ----------
// Shown in Settings > "Nasabi kamakailan", newest first. The voice command "ulitin" repeats the newest.
let said = [];
const logListeners = new Set();
export function subscribeLog(fn) { logListeners.add(fn); fn(said); return () => { logListeners.delete(fn); }; }
export function lastSaid() { return said[0] ? said[0].text : ''; }
let logSeq = 0;
function log(text) {
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  said = [{ id: ++logSeq, time, text }, ...said].slice(0, 30);
  logListeners.forEach((fn) => fn(said));
}

/** One call for a route event: speech + vibration + sound + card, whichever are on. */
export function routeAlert({ trip, index, text, cardTitle, cardDetail, cardQuote = '', kind = 'match', pattern }) {
  say(text, { priority: kind !== 'maybe' });
  vibrate(pattern || (kind === 'maybe' ? PATTERNS.uncertain : PATTERNS.routes[trip.mark % PATTERNS.routes.length]));
  playSound(kind === 'maybe' ? 'uncertain' : 'route', trip.mark);
  showCard({ title: cardTitle, detail: cardDetail, quote: cardQuote, markIndex: trip.mark, kind });
}
