// i18n.js: English by default, Filipino as an option in Settings.
// The app's source text is Filipino; EN maps each Filipino phrase to its English one.
// Every piece of text on screen goes through t('…'), and text with live values
// (route names, metres) through t('… {0} …', value).
import EN from './lang-en.js';

const KEY = 'sakai.lang';

export function lang() { return localStorage.getItem(KEY) === 'fil' ? 'fil' : 'en'; }
export function setLang(l) {
  if (l === lang()) return;
  localStorage.setItem(KEY, l === 'fil' ? 'fil' : 'en');
  location.reload();   // simplest way to re-render every screen (and every module) in the new language
}
export const speechLang = () => (lang() === 'fil' ? 'fil-PH' : 'en-PH');

const fill = (s, args) => s.replace(/\{(\d)\}/g, (m, i) => (args[i] ?? ''));

/** Translate one phrase. Filipino mode returns it as written. Text with no entry is returned unchanged. */
export function t(fil, ...args) {
  const s = lang() === 'fil' ? fil : (EN[fil] ?? EN[fil.trim()] ?? fil);
  return args.length ? fill(s, args) : s;
}

/** Called once at start: the page language and title. */
export function start() {
  document.documentElement.lang = lang() === 'fil' ? 'fil' : 'en';
  document.title = t(document.title);
}
