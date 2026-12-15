// SetupScreen.jsx: a step-by-step wizard, one question per screen, read aloud.
import { useEffect, useRef, useState } from 'react';
import * as store from '../lib/storage.js';
import * as auth from '../lib/auth.js';
import * as fb from '../lib/feedback.js';
import * as notify from '../lib/notify.js';
import { addSamples } from '../lib/trips.js';
import { t } from '../lib/i18n.js';
import Icon from '../components/Icon.jsx';
import { LogoMark } from '../components/Brand.jsx';

const STEPS = 4;
const QUESTIONS = ['Ano ang pangalan mo?', 'Paano ang paningin mo? Bulag, malabo ang paningin, o nakakakita?',
  'May iba ka pang pangangailangan? Paggalaw o memorya. Puwedeng wala.',
  'Sino ang emergency contact mo? Ilagay ang pangalan, email at numero nila.'];

const SEEING = [
  { value: 'blind', label: 'Bulag', note: 'Hindi nakakakita' },
  { value: 'low', label: 'Malabo ang paningin', note: 'Low o residual vision' },
  { value: 'none', label: 'Nakakakita', note: 'Ibang pangangailangan' },
];

export default function SetupScreen({ go }) {
  // Starts from what is saved, so "Change my needs" in Settings shows the current answers.
  const [initial] = useState(() => store.get());
  const [step, setStep] = useState(1);
  const [name, setName] = useState(initial.name || auth.currentName());
  const [seeing, setSeeing] = useState(initial.needs.seeing);
  const [moving, setMoving] = useState(initial.needs.moving);
  const [memory, setMemory] = useState(initial.needs.memory);
  const [ecName, setEcName] = useState(initial.emergencyName);
  const [ecEmail, setEcEmail] = useState(initial.emergencyEmail);
  const [ecPhone, setEcPhone] = useState(initial.familyNumber);
  const [pickError, setPickError] = useState('');
  const [ecError, setEcError] = useState('');
  const [skipOk, setSkipOk] = useState(false);

  const stepRef = useRef(null);
  const ecEmailRef = useRef(null);
  const speakNext = useRef(false);
  const shownStep = useRef(step);

  // Each new step (not the first one shown): focus its first answer and read the question aloud.
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    const el = stepRef.current;
    const first = el && (el.querySelector('input:checked') || el.querySelector('input'));
    if (first) first.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    if (speakNext.current) fb.say(`${t('Hakbang {0} ng {1}', step, STEPS)}. ${t(QUESTIONS[step - 1])}`, { priority: true });
  }, [step]);

  function showStep(n) {
    speakNext.current = true;
    setStep(Math.max(1, Math.min(STEPS, n)));
  }

  function next() {
    fb.unlockAudio();
    if (step === 2 && !seeing) {
      const msg = t('Pumili ng isa.');
      setPickError(msg); fb.say(msg, { priority: true, force: true }); return;
    }
    setPickError('');
    showStep(step + 1);
  }

  function finish() {
    fb.unlockAudio();
    const email = ecEmail.trim();
    if (email && !notify.isEmail(email)) {
      const msg = 'Mukhang mali ang email ng contact. Pakitingnan ulit.';
      setEcError(msg); fb.say(msg, { priority: true, force: true }); ecEmailRef.current?.focus(); return;
    }
    if (!email && !skipOk) {
      // Asked once; a second tap on Start goes on without an emergency contact.
      setSkipOk(true);
      const msg = 'Wala pang email ng emergency contact. Ilagay ito para ma-abisuhan ang pamilya mo, o pindutin ulit ang Simulan para mamaya na lang.';
      setEcError(msg); fb.say(msg, { priority: true, force: true }); ecEmailRef.current?.focus(); return;
    }
    const hadEmail = store.get().emergencyEmail;
    store.update({ emergencyName: ecName.trim(), emergencyEmail: email, familyNumber: ecPhone.trim() });

    const needs = { seeing: seeing || 'blind', moving, memory };
    // Sensible starting outputs for these needs; every one can be changed in Settings.
    const outputs = {
      speech: needs.seeing !== 'none' || needs.memory,
      vibration: true,
      sound: needs.seeing !== 'none',
      cards: needs.seeing !== 'blind',
    };
    store.update({ needs, outputs, onboarded: true, name: name.trim(),
      earlyWarnMeters: needs.moving || needs.memory ? 900 : 600 });
    if (!store.get().sampleTripsAdded && !store.get().trips.length) addSamples(false);
    fb.say('Handa na. Sabihin o i-type kung saan ka papunta.', { priority: true, force: true });
    go('home');
    // The first email to a new address asks the contact to confirm once (activation).
    if (email && email !== hadEmail) notify.emailFamily('test');
  }

  return (
    <section id="screen-setup" className="screen narrow" aria-labelledby="h-setup">
      <div className="wiz-head">
        <p className="wiz-count">{t('Hakbang {0} ng {1}', step, STEPS)}</p>
        <div className="wiz-bar" aria-hidden="true"><span style={{ width: `${(step / STEPS) * 100}%` }} /></div>
      </div>

      <div ref={stepRef} className="wiz-step" key={step} data-step={step}>
        {step === 1 && (
          <>
            <span className="hero-mark" aria-hidden="true"><LogoMark /></span>
            <h1 id="h-setup" tabIndex={-1}>{t('Maligayang pagdating sa SakAi')}</h1>
            <p className="lead">{t('Kasama mo sa pagsakay ng dyip at traysikel. Lahat ng AI ay tumatakbo sa telepono mo. Walang account at libre.')}</p>
            <label className="field field-lg">{t('Ano ang pangalan mo?')}
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" placeholder={t('hal. Lola Nena')}
                enterKeyHint="next" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); next(); } }} />
            </label>
          </>
        )}

        {step === 2 && (
          <>
            <fieldset className="choices">
              <legend>{t('Paano ang paningin mo?')}</legend>
              {SEEING.map((o) => (
                <label className="choice" key={o.value}>
                  <input type="radio" name="seeing" value={o.value} checked={seeing === o.value}
                    onChange={() => { setSeeing(o.value); setPickError(''); }} />
                  <span className="choice-text"><b>{t(o.label)}</b><small>{t(o.note)}</small></span>
                </label>
              ))}
            </fieldset>
            {pickError && <p className="form-error" role="alert">{pickError}</p>}
          </>
        )}

        {step === 3 && (
          <fieldset className="choices">
            <legend>{t('Iba pang pangangailangan')}</legend>
            <p className="hint">{t('Puwedeng piliin ang lahat ng tugma, o wala.')}</p>
            <label className="choice"><input type="checkbox" name="moving" checked={moving} onChange={(e) => setMoving(e.target.checked)} />
              <span className="choice-text"><b>{t('Paggalaw')}</b><small>{t('Mabagal o hirap sumakay')}</small></span></label>
            <label className="choice"><input type="checkbox" name="memory" checked={memory} onChange={(e) => setMemory(e.target.checked)} />
              <span className="choice-text"><b>{t('Memorya')}</b><small>{t('Kailangan ng gabay sa daan')}</small></span></label>
          </fieldset>
        )}

        {step === 4 && (
          <fieldset className="choices contact-set">
            <legend>{t('Sino ang emergency contact mo?')}</legend>
            <p className="hint" id="setup-ec-help">{t('Awtomatiko naming i-email ang contact mo kung nasaan ka, anong sasakyan ang sinakyan mo, at saan ka papunta.')}</p>
            <label className="field">{t('Pangalan ng contact')}
              <input value={ecName} onChange={(e) => setEcName(e.target.value)} autoComplete="off" placeholder={t('hal. Ana (anak)')} />
            </label>
            <label className="field">{t('Email ng contact')}
              <input ref={ecEmailRef} value={ecEmail} onChange={(e) => setEcEmail(e.target.value)} type="email" inputMode="email" autoComplete="off"
                placeholder={t('pangalan@email.com')} aria-describedby="setup-ec-help" />
            </label>
            <label className="field">{t('Numero ng contact')}
              <input value={ecPhone} onChange={(e) => setEcPhone(e.target.value)} type="tel" autoComplete="off" placeholder="09xx xxx xxxx" />
            </label>
            {ecError && <p className="form-error" role="alert">{t(ecError)}</p>}
          </fieldset>
        )}
      </div>

      <div className="wiz-nav">
        {step > 1 && <button type="button" className="btn btn-outline btn-lg" onClick={() => showStep(step - 1)}><Icon name="arrow-left" /><span>{t('Bumalik')}</span></button>}
        {step < STEPS
          ? <button type="button" className="btn btn-primary btn-lg" onClick={next}><span>{t('Susunod')}</span><Icon name="arrow-right" /></button>
          : <button type="button" className="btn btn-primary btn-lg" onClick={finish}>{t('Simulan')}</button>}
      </div>
      <p className="hint">{t('Puwedeng palitan ito anumang oras sa Settings.')}</p>
    </section>
  );
}
