import { useRef } from 'react';
import * as fb from '../lib/feedback.js';
import { t } from '../lib/i18n.js';

/** Pocket mode: a dark screen. Double tap anywhere = PARA PO; press and hold to leave. */
export default function Pocket({ onPara, onClose }) {
  const lastTap = useRef(0);
  const pressTimer = useRef(null);
  function down() {
    const now = Date.now();
    if (now - lastTap.current < 400) { onPara(); lastTap.current = 0; } else lastTap.current = now;
    pressTimer.current = setTimeout(() => { onClose(); fb.say('Lumabas sa pocket mode.', { force: true }); }, 1200);
  }
  const up = () => clearTimeout(pressTimer.current);
  return (
    <div className="pocket" onPointerDown={down} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}>
      <p>{t('Pocket mode. I-double tap kahit saan para sa')} <b>PARA PO</b>{t('. Pindutin nang matagal para lumabas.')}</p>
    </div>
  );
}
