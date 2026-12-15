// AuthScreens.jsx: Sign up, Log in, the recovery code and Forgot password.
// Accounts stay on this phone (lib/auth.js); nothing is sent to a server.
import { useRef, useState } from 'react';
import * as auth from '../lib/auth.js';
import * as fb from '../lib/feedback.js';
import { t } from '../lib/i18n.js';
import Icon from '../components/Icon.jsx';
import { startDemo } from '../lib/demo.js';
import { AuthBrand, Stripe } from '../components/Brand.jsx';
import { PasswordInput, MicButton, ImportFileButton, restart } from '../components/FormBits.jsx';

const PENDING = 'sakai.pendingCode';

/** Shows an error under the form and says it aloud. */
function useFormError() {
  const [error, setError] = useState('');
  const show = (msg) => { setError(msg); fb.say(msg, { priority: true, force: true }); };
  return [error, show];
}

function AuthCard({ name, children }) {
  return (
    <section id={`screen-${name}`} className="screen auth" aria-labelledby={`h-${name}`}>
      <div className="auth-card">
        <Stripe className="auth-stripe" />
        <AuthBrand />
        {children}
      </div>
    </section>
  );
}

function GuestButton() {
  return (
    <>
      <button type="button" className="btn btn-outline demo-start" onClick={startDemo}>
        <Icon name="eye" /><span>Try the guided demo</span>
      </button>
      <button type="button" className="btn btn-quiet guest-btn" onClick={() => { auth.continueAsGuest(); restart('home'); }}>
        {t('Gamitin nang walang account')}
      </button>
    </>
  );
}

export function SignupScreen() {
  const [error, showError] = useFormError();
  const nameRef = useRef(null);
  async function onSubmit(e) {
    e.preventDefault();
    const f = e.currentTarget.elements;
    try {
      const code = await auth.signUp({ name: f.name.value, email: f.email.value, password: f.password.value });
      sessionStorage.setItem(PENDING, code);
      restart('recovery');
    } catch (err) { showError(err.message); }
  }
  return (
    <AuthCard name="signup">
      <h1 id="h-signup" tabIndex={-1}>{t('Gumawa ng account')}</h1>
      <p className="hint">{t('Nasa telepono mo lang ang account. Walang ipinapadala sa internet.')}</p>
      <form className="auth-form" noValidate onSubmit={onSubmit}>
        <label className="field" htmlFor="su-name">{t('Pangalan')}</label>
        <div className="with-mic">
          <input id="su-name" name="name" ref={nameRef} autoComplete="name" required />
          <MicButton targetRef={nameRef} className="round-btn mic-fill" label="Sabihin ang pangalan mo" />
        </div>
        <label className="field" htmlFor="su-password">Password</label>
        <PasswordInput id="su-password" name="password" autoComplete="new-password" required minLength={6} aria-describedby="su-pw-hint" />
        <p id="su-pw-hint" className="hint">{t('6 na letra o numero man lang.')}</p>
        <label className="field" htmlFor="su-email">Email</label>
        <input id="su-email" name="email" type="email" inputMode="email" autoComplete="email" required />
        <p className="form-error" role="alert">{t(error)}</p>
        <button type="submit" className="btn btn-primary btn-lg">Sign up</button>
      </form>
      <p className="auth-switch">{t('May account na?')} <a href="#login">Log in</a></p>
      <GuestButton />
    </AuthCard>
  );
}

export function LoginScreen() {
  const [error, showError] = useFormError();
  async function onSubmit(e) {
    e.preventDefault();
    const f = e.currentTarget.elements;
    try {
      await auth.logIn({ email: f.email.value, password: f.password.value });
      restart('home');
    } catch (err) { showError(err.message); }
  }
  return (
    <AuthCard name="login">
      <h1 id="h-login" tabIndex={-1}>{t('Mag-log in')}</h1>
      <p className="hint">{t('Kasama mo sa pagsakay ng dyip at traysikel.')}</p>
      <form className="auth-form" noValidate onSubmit={onSubmit}>
        <label className="field" htmlFor="li-email">Email</label>
        <input id="li-email" name="email" type="email" inputMode="email" autoComplete="username" required />
        <label className="field" htmlFor="li-password">Password</label>
        <PasswordInput id="li-password" name="password" autoComplete="current-password" required />
        <p className="form-error" role="alert">{t(error)}</p>
        <a className="text-link forgot-link" href="#forgot">{t('Nakalimutan ang password?')}</a>
        <button type="submit" className="btn btn-primary btn-lg">Log in</button>
      </form>
      <p className="auth-switch">{t('Wala pang account?')} <a href="#signup">Sign up</a></p>
      <ImportFileButton label="Ilipat mula sa dating telepono" />
      <GuestButton />
    </AuthCard>
  );
}

/** Spelled out letter by letter so it is easy to write down while listening. */
function spellCode(code) { return code.split('').map((c) => (c === '-' ? '.' : c)).join(', '); }

/** Shown once after sign up, a password reset, or a new code. */
export function RecoveryScreen({ go, onboarded }) {
  const code = sessionStorage.getItem(PENDING) || '';
  function read() {
    fb.unlockAudio();
    fb.say(t('Ang recovery code mo ay: {0}. Uulitin ko: {0}.', spellCode(code)), { priority: true, force: true, dedupeMs: 0 });
  }
  async function copy() {
    try { await navigator.clipboard.writeText(code); fb.say('Nakopya ang code.', { force: true }); }
    catch { fb.say('Hindi makopya dito. Isulat na lang ang code.', { force: true }); }
  }
  async function sendToFamily() {
    const text = t('SakAi recovery code ni {0}: {1}. Pakitago po.', auth.currentName(), code);
    if (navigator.share) { try { await navigator.share({ text }); } catch { /* cancelled */ } }
    else window.location.href = `sms:?body=${encodeURIComponent(text)}`;
  }
  function done() { sessionStorage.removeItem(PENDING); go(onboarded ? 'home' : 'setup'); }
  return (
    <AuthCard name="recovery">
      <h1 id="h-recovery" tabIndex={-1}>{t('I-save ang recovery code mo')}</h1>
      <p>{t('Ito lang ang paraan para mabuksan ulit ang account kapag nakalimutan mo ang password. Hindi ito makikita ng SakAi team.')}</p>
      <p className="code-box mono" aria-live="polite">{code}</p>
      <div className="btn-row">
        <button type="button" className="btn btn-outline" onClick={read}><Icon name="volume-2" /><span>{t('Basahin nang malakas')}</span></button>
        <button type="button" className="btn btn-outline" onClick={copy}><Icon name="copy" /><span>{t('Kopyahin')}</span></button>
      </div>
      <button type="button" className="btn btn-outline" onClick={sendToFamily}><Icon name="message-square" /><span>{t('Ipadala sa pamilya')}</span></button>
      <p className="hint">{t('Isulat ito sa papel o ipatago sa pinagkakatiwalaang kapamilya.')}</p>
      <button type="button" className="btn btn-primary btn-lg" onClick={done}>{t('Naitago ko na')}</button>
    </AuthCard>
  );
}

export function ForgotScreen() {
  const [error, showError] = useFormError();
  async function onSubmit(e) {
    e.preventDefault();
    const f = e.currentTarget.elements;
    try {
      const code = await auth.recover({ email: f.email.value, code: f.code.value, password: f.password.value });
      sessionStorage.setItem(PENDING, code);
      restart('recovery');
    } catch (err) { showError(err.message); }
  }
  return (
    <AuthCard name="forgot">
      <h1 id="h-forgot" tabIndex={-1}>{t('Nakalimutan ang password')}</h1>
      <p className="hint">{t('Gamitin ang recovery code na nakuha mo noong nag-sign up ka.')}</p>
      <form className="auth-form" noValidate onSubmit={onSubmit}>
        <label className="field" htmlFor="fg-email">Email</label>
        <input id="fg-email" name="email" type="email" inputMode="email" autoComplete="username" required />
        <label className="field" htmlFor="fg-code">Recovery code</label>
        <input id="fg-code" name="code" className="mono" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX" required />
        <label className="field" htmlFor="fg-password">{t('Bagong password')}</label>
        <PasswordInput id="fg-password" name="password" autoComplete="new-password" required minLength={6} />
        <p className="form-error" role="alert">{t(error)}</p>
        <button type="submit" className="btn btn-primary btn-lg">{t('Palitan ang password')}</button>
      </form>
      <p className="auth-switch"><a href="#login">{t('Bumalik sa Log in')}</a></p>
      <p className="hint">{t('Nawala rin ang recovery code? Hindi namin mabubuksan ang account dahil nasa telepono mo lang ito. Gumawa ng bagong account, o ilipat ang account mula sa na-export mong file.')}</p>
    </AuthCard>
  );
}
