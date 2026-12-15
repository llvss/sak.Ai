import { useEffect, useState } from 'react';
import * as fb from '../lib/feedback.js';

/** What TalkBack / VoiceOver reads when the commuter uses a screen reader instead of SakAi's voice. */
export default function LiveRegion() {
  const [text, setText] = useState('');
  useEffect(() => fb.subscribeLive(setText), []);
  return <div className="sr-only" aria-live="assertive">{text}</div>;
}
