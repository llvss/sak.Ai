// SettingsScreen.jsx: language, alerts, emergency contact, theme, voice and personal settings.
import { useEffect, useRef, useState } from 'react';
import * as store from '../lib/storage.js';
import * as activity from '../lib/activity.js';
import * as fb from '../lib/feedback.js';
import * as notify from '../lib/notify.js';
import * as theme from '../lib/theme.js';
import { titleCase } from '../lib/phrases.js';
import { t, lang, setLang } from '../lib/i18n.js';
import { useStore, useTheme } from '../hooks/useStores.js';
import Icon from '../components/Icon.jsx';

const OUTPUTS = [
  { key: 'speech', icon: 'volume-2', label: 'Boses' },
  { key: 'vibration', icon: 'vibrate', label: 'Vibrate, iba-iba bawat ruta' },
  { key: 'sound', icon: 'music', label: 'Tunog, iba-iba bawat ruta' },
  { key: 'cards', icon: 'eye', label: 'Malaking card na may kulay at hugis' },
];

/**
 * A text box that saves when the commuter leaves it (like the browser's "change" event),
 * so a half-typed email is not checked or saved on every key press.
 */
function CommitInput({ initial, onCommit, inputRef, ...props }) {
  const [value, setValue] = useState(initial);
  const last = useRef(initial);
  return (
    <input {...props} ref={inputRef} value={value} onChange={(e) => setValue(e.target.value)}
      onBlur={() => { if (value !== last.current) { last.current = value; onCommit(value); } }} />
  );
}

export default function SettingsScreen({ go }) {
  const s = useStore();
  const { theme: chosenTheme } = useTheme();
  const [ecStatus, setEcStatus] = useState('');
  const [armed, setArmed] = useState(false);
  const [said, setSaid] = useState([]);
  const [rate, setRate] = useState(s.speechRate);
  const ecEmailRef = useRef(null);
  const rateRef = useRef(null);

  useEffect(() => fb.subscribeLog(setSaid), []);
  const [voices, setVoices] = useState([]);
  useEffect(() => fb.subscribeVoices(setVoices), []);

  // Speech rate is saved (and tried out) when the slider is let go, not on every step while dragging.
  useEffect(() => {
    const el = rateRef.current;
    const onChange = () => { store.update({ speechRate: +el.value }); fb.say('Ganito kabilis.', { dedupeMs: 0 }); };
    el.addEventListener('change', onChange);
    return () => el.removeEventListener('change', onChange);
  }, []);

  function setOutput(key, on) { store.update((st) => { st.outputs[key] = on; return st; }); }

  function commitEmail(raw) {
    const v = raw.trim();
    if (v && !notify.isEmail(v)) { setEcStatus(t('Mukhang mali ang email ng contact. Pakitingnan ulit.')); return; }
    store.update({ emergencyEmail: v }); setEcStatus(v ? t('Na-save.') : '');
  }

  async function testEmail() {
    const v = ecEmailRef.current.value.trim();
    if (!notify.isEmail(v)) { const msg = t('Ilagay muna ang email ng contact.'); setEcStatus(msg); fb.say(msg, { force: true }); return; }
    store.update({ emergencyEmail: v });
    setEcStatus(t('Nagpapadala…'));
    const r = await notify.emailFamily('test');
    const msg = t(r === 'sent'
      ? 'Naipadala. Kung ito ang unang email, kailangang pindutin ng contact ang "Activate" sa email nila nang isang beses.'
      : 'Walang internet. Ipapadala ito pagbalik ng internet.');
    setEcStatus(msg);
    fb.say(msg, { force: true });
  }

  const [smsOn, setSmsOn] = useState(null);
  useEffect(() => { notify.smsAvailable().then(setSmsOn); }, []);
  async function testSms() {
    if (!store.get().familyNumber.trim()) { const msg = t('Ilagay muna ang numero ng contact.'); setEcStatus(msg); fb.say(msg, { force: true }); return; }
    setEcStatus(t('Nagpapadala…'));
    const r = await notify.smsFamily('test');
    const msg = t(r === 'sent' ? 'Naipadala ang test SMS.' : r === 'queued' ? 'Hindi naipadala. Susubukan ulit pagbalik ng internet.' : 'Hindi pa naka-setup ang SMS sa server.');
    setEcStatus(msg);
    fb.say(msg, { force: true });
  }

  function testOutputs() {
    fb.unlockAudio();
    const trip = store.get().trips[0] || { mark: 0, route: 'DAU' };
    fb.routeAlert({ trip, text: t('{0}, nakahinto, sa kanan, mga 3 metro.', titleCase(trip.route)),
      cardTitle: titleCase(trip.route), cardDetail: 'nakahinto · sa kanan · mga 3 metro' });
  }

  function pickTheme(value) {
    theme.setTheme(value);
    fb.say(value === 'dark' ? 'Dark mode.' : value === 'light' ? 'Light mode.' : 'Sumusunod sa telepono.');
  }

  function resetAll() {
    if (!armed) { setArmed(true); fb.say('Pindutin ulit para burahin lahat.'); return; }
    store.reset(); activity.clear(); go('setup');
  }

  return (
    <section id="screen-settings" className="screen narrow" aria-labelledby="h-settings">
      <h1 id="h-settings" tabIndex={-1}>Settings</h1>

      <section className="panel">
        <h2 id="h-lang">Wika / Language</h2>
        <fieldset className="seg seg-2" aria-labelledby="h-lang" aria-describedby="lang-hint">
          <label className="choice"><input type="radio" name="lang" value="en" checked={lang() === 'en'} onChange={() => setLang('en')} /><span>English</span></label>
          <label className="choice"><input type="radio" name="lang" value="fil" checked={lang() === 'fil'} onChange={() => setLang('fil')} /><span>Filipino</span></label>
        </fieldset>
        <p className="hint" id="lang-hint">{t('Wika ng app at ng boses.')}</p>
      </section>

      <section className="panel">
        <h2>{t('Paano ka aalertuhin?')}</h2>
        <p className="hint">{t('Puwedeng pagsamahin.')}</p>
        {OUTPUTS.map((o) => (
          <label className="switch" key={o.key}>
            <input type="checkbox" checked={!!s.outputs[o.key]} onChange={(e) => setOutput(o.key, e.target.checked)} />
            <Icon name={o.icon} /><span>{t(o.label)}</span>
          </label>
        ))}
        <button type="button" className="btn btn-outline" onClick={testOutputs}><Icon name="play" /><span>{t('Subukan ang mga alerto')}</span></button>
      </section>

      <section className="panel" aria-labelledby="h-ec">
        <h2 id="h-ec">Emergency contact</h2>
        <p className="hint" id="opt-ec-help">{t('Awtomatiko naming i-email ang contact mo kung nasaan ka, anong sasakyan ang sinakyan mo, at saan ka papunta.')}</p>
        <label className="field">{t('Pangalan ng contact')}
          <CommitInput initial={s.emergencyName} onCommit={(v) => store.update({ emergencyName: v.trim() })} autoComplete="off" placeholder={t('hal. Ana (anak)')} />
        </label>
        <label className="field">{t('Email ng contact')}
          <CommitInput inputRef={ecEmailRef} initial={s.emergencyEmail} onCommit={commitEmail} type="email" inputMode="email" autoComplete="off"
            placeholder={t('pangalan@email.com')} aria-describedby="opt-ec-help" />
        </label>
        <label className="field">{t('Numero ng contact')}
          <CommitInput initial={s.familyNumber} onCommit={(v) => store.update({ familyNumber: v.trim() })} type="tel" autoComplete="off" placeholder="09xx xxx xxxx" />
        </label>
        <label className="switch"><input type="checkbox" checked={s.autoEmail !== false} onChange={(e) => store.update({ autoEmail: e.target.checked })} />
          <Icon name="mail" /><span>{t('Awtomatikong i-email kapag sumakay, nakarating o naligaw')}</span></label>
        <button type="button" className="btn btn-outline" onClick={testEmail}><Icon name="send" /><span>{t('Magpadala ng test email')}</span></button>
        <label className="switch"><input type="checkbox" checked={s.autoSms !== false} onChange={(e) => store.update({ autoSms: e.target.checked })} />
          <Icon name="message-square" /><span>{t('Awtomatikong i-text kapag sumakay, nakarating o naligaw')}</span></label>
        {smsOn === false && <p className="hint">{t('Hindi pa naka-setup ang SMS sa server (tingnan ang README). Bubuksan na lang ang SMS app ng telepono.')}</p>}
        <button type="button" className="btn btn-outline" onClick={testSms}><Icon name="send" /><span>{t('Magpadala ng test SMS')}</span></button>
        <p className="hint" role="status" aria-live="polite">{ecStatus}</p>
      </section>

      <section className="panel">
        <h2>{t('Itsura')}</h2>
        <fieldset className="seg" aria-describedby="theme-hint">
          <legend className="sr-only">{t('Kulay ng app')}</legend>
          {['auto', 'light', 'dark'].map((v) => (
            <label className="choice" key={v}>
              <input type="radio" name="theme" value={v} checked={chosenTheme === v} onChange={() => pickTheme(v)} />
              <span>{v === 'auto' ? 'Auto' : v === 'light' ? 'Light' : 'Dark'}</span>
            </label>
          ))}
        </fieldset>
        <p className="hint" id="theme-hint">{t('Auto: sumusunod sa setting ng telepono mo.')}</p>
      </section>

      <section className="panel">
        <h2>{t('Boses at babala')}</h2>
        <label className="switch"><input type="checkbox" checked={s.useScreenReader} onChange={(e) => store.update({ useScreenReader: e.target.checked })} />
          <span>{t('Gumagamit ako ng TalkBack o VoiceOver')}</span></label>
        <label className="switch"><input type="checkbox" checked={s.cloudVoice} onChange={(e) => store.update({ cloudVoice: e.target.checked })} />
          <span>{t('Mas natural na boses (ElevenLabs, kailangan ng internet)')}</span></label>
        {voices.length > 0 && (<>
          <label className="field">{t('Boses')}
            <select value={s.voiceName} onChange={(e) => { fb.setVoice(e.target.value); fb.sampleVoice(); }} aria-describedby="voice-hint">
              <option value="">{t('Awtomatiko (pinakamagandang boses)')}</option>
              {voices.map((v) => <option key={v.name} value={v.name}>{v.name} · {v.lang}</option>)}
            </select>
          </label>
          <p className="hint" id="voice-hint">{t('Mas natural ang mga boses na may (Natural) o (Online). Kailangan ng internet ang Online.')}</p>
          <button type="button" className="btn btn-outline" onClick={() => fb.sampleVoice()}>{t('Subukan ang boses')}</button>
        </>)}
        <label className="field">{t('Bilis ng boses')}
          <input ref={rateRef} type="range" min="0.6" max="1.6" step="0.1" value={rate} onChange={(e) => setRate(+e.target.value)} />
        </label>
        <label className="field">{t('Babala bago bumaba')}
          <select value={String(s.earlyWarnMeters)} onChange={(e) => store.update({ earlyWarnMeters: +e.target.value })}>
            <option value="400">{t('400 metro (mga 1 hintuan)')}</option>
            <option value="600">{t('600 metro (1 hanggang 2 hintuan)')}</option>
            <option value="900">{t('900 metro (mga 2 hintuan)')}</option>
          </select>
        </label>
      </section>

      <section className="panel">
        <h2>{t('Ikaw')}</h2>
        <label className="field">{t('Pangalan')}
          <CommitInput initial={s.name} onCommit={(v) => store.update({ name: v.trim() })} autoComplete="given-name" />
        </label>
        <button type="button" className="btn btn-outline" onClick={() => { store.update({ onboarded: false }); go('setup'); }}>{t('Baguhin ang mga pangangailangan')}</button>
        <button type="button" className="btn btn-danger-outline" onClick={resetAll}><Icon name="trash-2" /><span>{t(armed ? 'Pindutin ulit para burahin' : 'Burahin lahat ng data')}</span></button>
      </section>

      <details className="panel">
        <summary>{t('Nasabi kamakailan')}</summary>
        <ol className="mono said-log">{said.map((x) => <li key={x.id}>{x.time}  {x.text}</li>)}</ol>
      </details>
    </section>
  );
}
