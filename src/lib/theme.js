// theme.js: auto / light / dark. Kept outside the account data so it applies before log in too.
// index.html applies the saved choice before the first paint.
const KEY = 'sakai.theme';
const listeners = new Set();
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

export function getTheme() { try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; } }

export function setTheme(t) {
  try { localStorage.setItem(KEY, t); } catch { /* private mode */ }
  apply(t);
  listeners.forEach((fn) => fn());
}

export function isDark() {
  const t = getTheme();
  return t === 'dark' || (t === 'auto' && darkQuery.matches);
}

function apply(t) {
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
}

/** Calls fn when the theme or the phone's dark-mode setting changes. */
export function subscribe(fn) {
  listeners.add(fn);
  darkQuery.addEventListener?.('change', fn);
  return () => { listeners.delete(fn); darkQuery.removeEventListener?.('change', fn); };
}

apply(getTheme());
