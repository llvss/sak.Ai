// FormBits.jsx: small form controls shared by several screens.
import { forwardRef, useState } from 'react';
import * as fb from '../lib/feedback.js';
import * as voice from '../lib/voice.js';
import * as auth from '../lib/auth.js';
import { t } from '../lib/i18n.js';
import Icon from './Icon.jsx';

/** A password box with a show / hide button. */
export const PasswordInput = forwardRef(function PasswordInput({ id, ...props }, ref) {
  const [reveal, setReveal] = useState(false);
  return (
    <div className="pw-row">
      <input id={id} ref={ref} type={reveal ? 'text' : 'password'} {...props} />
      <button type="button" className="pw-eye" aria-pressed={reveal}
        aria-label={t(reveal ? 'Itago ang password' : 'Ipakita ang password')}
        onClick={() => setReveal((r) => !r)}>
        <Icon name={reveal ? 'eye-off' : 'eye'} />
      </button>
    </div>
  );
});

/**
 * Say it instead of typing it: listens once and puts what was heard in the box `targetRef` points to.
 * `prompt` (optional) is spoken first, then SakAi waits `delay` ms so it does not hear itself.
 * `transform` can change what was heard (e.g. snap it to a known place name).
 */
export function MicButton({ targetRef, label, prompt, delay = 0, transform = (s) => s, className = 'round-btn', onHeard }) {
  const [listening, setListening] = useState(false);
  async function listen() {
    try {
      setListening(true);
      if (prompt) {
        fb.say(prompt, { priority: true, force: true });
        await new Promise((r) => setTimeout(r, delay));
      }
      const alts = await voice.listenOnce();
      if (alts.length) {
        const value = transform(alts[0]);
        if (targetRef.current) targetRef.current.value = value;
        onHeard?.(value);
        fb.say(t('Narinig ko: {0}', value), { force: true });
      }
    } catch {
      fb.say('Hindi gumana ang voice input dito. I-type na lang.', { force: true });
    } finally { setListening(false); }
  }
  return (
    <button type="button" className={`${className}${listening ? ' listening' : ''}`} aria-label={t(label)} onClick={listen}>
      <Icon name="mic" />
    </button>
  );
}

/** "Move from your old phone" / "Import from a file": reads a SakAi account file, then restarts the app. */
export function ImportFileButton({ label }) {
  async function onChange(e) {
    const input = e.currentTarget;
    const file = input.files[0]; if (!file) return;
    try {
      const who = auth.importAccount(JSON.parse(await file.text()));
      fb.say(who === 'guest' ? 'Nailipat ang mga ruta.' : 'Nailipat ang account. Mag-log in gamit ang dati mong password.', { force: true });
      if (who !== 'guest') auth.logOut();
      restart(who === 'guest' ? 'home' : 'login');
    } catch (err) { fb.say(err.message || 'Hindi mabasa ang file.', { priority: true, force: true }); }
    input.value = '';
  }
  return (
    <label className="btn btn-outline file-btn"><Icon name="upload" /><span>{t(label)}</span>
      <input type="file" className="import-file" accept="application/json,.json" onChange={onChange} />
    </label>
  );
}

/**
 * Accounts change which data this phone loads (each account has its own storage key, chosen when the
 * modules load), so after sign up, log in, log out and import the app starts again on the given screen.
 */
export function restart(hash) { window.location.hash = hash; window.location.reload(); }
