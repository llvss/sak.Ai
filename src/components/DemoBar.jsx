// DemoBar.jsx: the presenter bar shown during the guided demo (lib/demo.js).
// Captions say what the audience should notice; "Next" runs the next step.
import { useState } from 'react';
import * as demo from '../lib/demo.js';
import Icon from './Icon.jsx';

export default function DemoBar({ onStep }) {
  const [step, setStepState] = useState(demo.getStep);
  const [hidden, setHidden] = useState(false);
  const s = demo.STEPS[step];

  function next() {
    const n = step + 1;
    demo.setStep(n);
    setStepState(n);
    onStep(n);
  }

  if (hidden) {
    return <button type="button" className="demo-peek" onClick={() => setHidden(false)}>Demo {step + 1}/{demo.STEPS.length}</button>;
  }
  return (
    <aside className="demo-bar" aria-label="Guided demo">
      <div className="demo-head">
        <span className="demo-chip">DEMO {step + 1}/{demo.STEPS.length}</span>
        <button type="button" className="demo-x" onClick={() => setHidden(true)} aria-label="Hide demo captions">–</button>
      </div>
      <h2>{s.title}</h2>
      <p>{s.text}</p>
      <div className="demo-actions">
        {s.next && <button type="button" className="btn btn-primary" onClick={next}><span>{s.next}</span><Icon name="arrow-right" /></button>}
        <button type="button" className="btn btn-quiet" onClick={demo.exitDemo}>Exit demo</button>
      </div>
    </aside>
  );
}
