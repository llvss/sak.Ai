import { useEffect, useState } from 'react';
import * as fb from '../lib/feedback.js';
import { t } from '../lib/i18n.js';
import { Shape } from './ShapeMark.jsx';

/** The full-screen high-contrast card. feedback.showCard() decides what it says. */
export default function AlertCard() {
  const [card, setCard] = useState(null);
  useEffect(() => fb.subscribeCard(setCard), []);
  if (!card) return null;
  const { mark } = card;
  return (
    // aria-hidden: the same message is spoken (or sent to the screen reader), so it is never read twice.
    <div className={`alert-card kind-${card.kind}`} aria-hidden="true" onClick={fb.hideCard}
      style={{ '--mark': mark ? mark.color : '#FCD116' }}>
      <div className="alert-shape">{mark && <Shape shape={mark.shape} color={mark.color} size={140} />}</div>
      <div className="alert-title">{card.title}</div>
      <div className="alert-detail">{card.detail}</div>
      {card.quote && <span className="q">{card.quote}</span>}
      <div className="alert-hint">{t('Pindutin para isara · Tap to close')}</div>
    </div>
  );
}
