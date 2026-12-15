// HelpScreen.jsx: "Contact us". The account lives only on this phone, so support is built in:
// change password, new recovery code, export / import, delete, FAQ, and a pre-filled email or SMS.
import { useRef, useState } from 'react';
import * as store from '../lib/storage.js';
import * as auth from '../lib/auth.js';
import * as fb from '../lib/feedback.js';
import { APP_VERSION, SUPPORT_EMAIL, SUPPORT_SMS } from '../lib/config.js';
import { t } from '../lib/i18n.js';
import Icon from '../components/Icon.jsx';
import { MicButton, ImportFileButton, restart } from '../components/FormBits.jsx';

const TOPICS = ['Account o password', 'Hindi mabasa ang karatula', 'GPS o babala sa babaan', 'Boses, tunog o vibrate', 'Iba pa'];

/** An error under a form, also said aloud. */
function useFormError() {
  const [error, setError] = useState('');
  const show = (msg) => { setError(msg); fb.say(msg, { priority: true, force: true }); };
  return [error, show, () => setError('')];
}

export default function HelpScreen({ go }) {
  const guest = auth.isGuest();
  const [cpError, showCpError, clearCpError] = useFormError();
  const [ncError, showNcError] = useFormError();
  const [delError, showDelError] = useFormError();
  const [topic, setTopic] = useState(TOPICS[0]);
  const msgRef = useRef(null);

  async function changePassword(e) {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      await auth.changePassword(form.elements.old.value, form.elements.next.value);
      form.reset(); clearCpError();
      fb.say('Napalitan na ang password.', { priority: true, force: true });
      fb.showCard({ title: 'Tapos na', detail: 'Napalitan na ang password.', kind: 'info', ms: 3000, force: true });
    } catch (err) { showCpError(err.message); }
  }

  async function newCode(e) {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      const code = await auth.newCode(form.elements.pw.value);
      form.reset(); sessionStorage.setItem('sakai.pendingCode', code); go('recovery');
    } catch (err) { showNcError(err.message); }
  }

  function exportAccount() {
    const data = auth.exportAccount();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sakai-account-${(data.email || 'guest').replace(/[^a-z0-9]+/gi, '-')}-${new Date().toLocaleDateString('en-CA')}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    fb.say('Na-save ang file. Ilipat ito sa bagong telepono.', { priority: true, force: true });
  }

  async function deleteAccount(e) {
    e.preventDefault();
    try {
      await auth.deleteAccount(e.currentTarget.elements.pw?.value || '');
      restart(auth.hasAccounts() ? 'login' : 'signup');
    } catch (err) { showDelError(err.message); }
  }

  function supportBody() {
    const s = store.get();
    return `${msgRef.current.value.trim() || '(isulat dito ang problema)'}\n\n---\nPara sa SakAi team (walang password dito):\nApp: SakAi ${APP_VERSION}\nAccount: ${auth.currentEmail() || 'walang account'}\nMga ruta: ${s.trips.length}\nDevice: ${navigator.userAgent}\nScreen: ${window.screen.width}x${window.screen.height}\nPetsa: ${new Date().toLocaleString('en-PH')}`;
  }
  function sendEmail(e) {
    e.preventDefault();
    const subject = `[SakAi] ${t(topic)}`;
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(supportBody())}`;
  }
  function sendSms() {
    const sep = /iPhone|iPad/.test(navigator.userAgent) ? '&' : '?';
    window.location.href = `sms:${SUPPORT_SMS}${sep}body=${encodeURIComponent(`[SakAi] ${t(topic)}: ${msgRef.current.value.trim()} (app ${APP_VERSION})`)}`;
  }

  return (
    <section id="screen-help" className="screen narrow" aria-labelledby="h-help">
      <h1 id="h-help" tabIndex={-1}>Contact us</h1>
      <p className="lead">{t('Nasa telepono mo lang ang account mo, kaya ikaw ang may hawak nito. Narito ang lahat ng kailangan mo.')}</p>

      <section className="panel" aria-labelledby="h-acct">
        <h2 id="h-acct">{t('Account mo')}</h2>
        <p className="hint">{guest
          ? t('Gumagamit ka nang walang account. Puwede mo pa ring i-export at i-import ang mga ruta mo.')
          : t('Naka-log in bilang {0} ({1}).', auth.currentName(), auth.currentEmail())}</p>
        {!guest && (
          <div>
            <details className="sub">
              <summary><Icon name="key-round" /><span>{t('Palitan ang password')}</span></summary>
              <form className="sub-form" noValidate onSubmit={changePassword}>
                <label className="field" htmlFor="cp-old">{t('Kasalukuyang password')}</label>
                <input id="cp-old" name="old" type="password" autoComplete="current-password" required />
                <label className="field" htmlFor="cp-new">{t('Bagong password')}</label>
                <input id="cp-new" name="next" type="password" autoComplete="new-password" required minLength={6} />
                <p className="form-error" role="alert">{t(cpError)}</p>
                <button type="submit" className="btn btn-primary">{t('I-save ang bagong password')}</button>
              </form>
            </details>
            <details className="sub">
              <summary><Icon name="shield-check" /><span>{t('Kumuha ng bagong recovery code')}</span></summary>
              <form className="sub-form" noValidate onSubmit={newCode}>
                <label className="field" htmlFor="nc-pw">Password</label>
                <input id="nc-pw" name="pw" type="password" autoComplete="current-password" required />
                <p className="form-error" role="alert">{t(ncError)}</p>
                <button type="submit" className="btn btn-primary">{t('Gumawa ng bagong code')}</button>
              </form>
            </details>
          </div>
        )}
        <button type="button" className="btn btn-outline" onClick={exportAccount}><Icon name="download" /><span>{t('I-export ang account')}</span></button>
        <ImportFileButton label="I-import mula sa file" />
        <details className="sub danger-zone">
          <summary><Icon name="trash-2" /><span>{t('Burahin ang account')}</span></summary>
          <form className="sub-form" noValidate onSubmit={deleteAccount}>
            <p><b>{t('Hindi na ito maibabalik.')}</b> {t('Mabubura ang account, mga ruta at activity sa teleponong ito.')}</p>
            {!guest && (
              <>
                <label className="field" htmlFor="del-pw">{t('I-type ang password para kumpirmahin')}</label>
                <input id="del-pw" name="pw" type="password" autoComplete="current-password" />
              </>
            )}
            <p className="form-error" role="alert">{t(delError)}</p>
            <button type="submit" className="btn btn-danger">{t('Burahin nang tuluyan')}</button>
          </form>
        </details>
      </section>

      <section className="panel" aria-labelledby="h-faq">
        <h2 id="h-faq">{t('Mga madalas itanong')}</h2>
        <details className="sub"><summary><span>{t('Nakalimutan ko ang password ko.')}</span></summary>
          <p>{t('Sa Log in, pindutin ang')} <b>{t('Nakalimutan ang password?')}</b> {t('at ilagay ang recovery code mo. Bibigyan ka rin ng bagong code.')}</p></details>
        <details className="sub"><summary><span>{t('Nawala ko ang recovery code.')}</span></summary>
          <p>{t('Kung naka-log in ka pa, kumuha ng bagong code dito sa Account mo. Kung hindi na, hindi namin ito mabubuksan dahil walang kopya sa server. Gumawa ng bagong account.')}</p></details>
        <details className="sub"><summary><span>{t('Bagong telepono ako. Paano ililipat ang account?')}</span></summary>
          <p>{t('Sa lumang telepono, pindutin ang')} <b>{t('I-export')}</b>{t('. Ipadala ang file sa sarili mo. Sa bagong telepono, buksan ang SakAi at pindutin ang')} <b>{t('Ilipat mula sa dating telepono')}</b>.</p></details>
        <details className="sub"><summary><span>{t('Nakikita ba ninyo ang mga biyahe ko?')}</span></summary>
          <p>{t('Hindi. Lahat ay nasa telepono mo lang. Walang video, larawan o lokasyon na ipinapadala sa amin.')}</p></details>
        <details className="sub"><summary><span>{t('Hindi nagsasalita ang app.')}</span></summary>
          <p>{t('Lakasan ang volume at tingnan kung naka-on ang')} <b>{t('Boses')}</b> {t('sa Settings. Kung gumagamit ka ng TalkBack o VoiceOver, i-on ang opsyon para dito sa Settings.')}</p></details>
      </section>

      <section className="panel" aria-labelledby="h-contact">
        <h2 id="h-contact">{t('Makipag-ugnayan sa amin')}</h2>
        <p className="hint">{t('Magbubukas ang email o SMS app mo na may nakasulat na mensahe. Hindi kasama ang password mo.')}</p>
        <form className="sub-form" noValidate onSubmit={sendEmail}>
          <label className="field" htmlFor="ct-topic">{t('Tungkol saan?')}</label>
          <select id="ct-topic" value={topic} onChange={(e) => setTopic(e.target.value)}>
            {TOPICS.map((x) => <option key={x} value={x}>{t(x)}</option>)}
          </select>
          <label className="field" htmlFor="ct-msg">{t('Ano ang nangyari?')}</label>
          <div className="with-mic"><textarea id="ct-msg" ref={msgRef} rows={4} />
            <MicButton targetRef={msgRef} className="round-btn mic-fill" label="Sabihin ang problema" /></div>
          <div className="btn-row">
            <button type="submit" className="btn btn-primary"><Icon name="mail" /><span>{t('Ipadala sa email')}</span></button>
            {SUPPORT_SMS && <button type="button" className="btn btn-outline" onClick={sendSms}><Icon name="message-square" /><span>{t('Ipadala sa SMS')}</span></button>}
          </div>
          <p className="hint">{`${t('Papunta sa:')} ${SUPPORT_EMAIL}${SUPPORT_SMS ? ` o ${SUPPORT_SMS}` : ''}`}</p>
        </form>
      </section>
    </section>
  );
}
