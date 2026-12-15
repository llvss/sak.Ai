// startup.js: things that happen once when the app opens, outside React.
import * as store from './lib/storage.js';
import * as fb from './lib/feedback.js';
import * as scanner from './lib/scanner.js';
import * as tracker from './lib/tracker.js';
import * as notify from './lib/notify.js';
import * as power from './lib/power.js';
import * as auth from './lib/auth.js';
import { t, start as startI18n } from './lib/i18n.js';
import { migrateSamples } from './lib/trips.js';

export function startup() {
  startI18n();
  const splashText = document.querySelector('#splash .sr-only');
  if (splashText) splashText.textContent = t('Naglo-load ang SakAi');

  // Emails to the emergency contact that waited for internet.
  notify.flush();
  notify.flushSms();

  // Older installs had Metro Manila sample routes; the demo now uses Angeles and Mabalacat.
  if (auth.current()) migrateSamples();

  power.watchBattery((low) => {
    if (low) fb.say('Mahina ang baterya. Mas mabagal ang paghahanap para makatipid.', { force: true });
  });

  if (!auth.current()) fb.say('Maligayang pagdating sa SakAi. Mag-log in o gumawa ng account.', { force: true });

  // Offline support. Only in the built app: in development it would serve stale files.
  if (import.meta.env.PROD && 'serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('SW', e));
  }

  window.sakai = { store, fb, scanner };   // for debugging in the browser console
  window.sakai_tracks = () => tracker.all();

  // ---------- loading animation ----------
  // The rendered logo-to-vehicles loop plays while the app starts.
  // With reduce motion on, the video stays paused on the still logo.
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const splash = document.getElementById('splash');
  const video = splash?.querySelector('video');
  if (video && !calm) video.play().catch(() => {});
  const hideSplash = () => {
    if (!splash || splash.classList.contains('done')) return;
    splash.classList.add('done');
    setTimeout(() => { splash.hidden = true; video?.pause(); }, 350);
  };
  setTimeout(hideSplash, Math.max(0, 1600 - performance.now()));
}
