/**
 * A short guided tour (goal G-10.1). It points at real parts of the screen: each step may press
 * a case tab or the replay button, then outlines its target. The card stays in one corner, so
 * nothing has to be positioned from JavaScript (Custom UI blocks inline styles).
 */
import { useEffect, useState } from 'react';

interface Step {
  title: string;
  text: string;
  /** `data-tour` value of the part to outline. */
  target: string;
  /** `data-tour` values to press first, in order. */
  press?: string[];
}

const STEPS: Step[] = [
  { target: 'headline', title: 'The gap', text: 'The evidence was there 3 days and 4 hours before anyone started the clock. That stretch is what an auditor can ask about.' },
  { target: 'clocks', title: 'Two clocks', text: 'Left: from when the evidence suggests you could have known. Right: from when a person said “we know”. Both run the 24 h, 72 h and final report deadlines.' },
  { target: 'panel', title: 'Every date has a source', press: ['tab-evidence'], text: 'Each item links to the page version, comment or public feed it came from. A person accepts or rejects it, and the clock moves to match.' },
  { target: 'panel', title: 'The report, drafted', press: ['tab-packet'], text: 'The CRA Art. 14 fields are filled from the same evidence. What FirstSeen cannot know is marked for you to fill in.' },
  { target: 'panel', title: 'Watch it happen', press: ['tab-timeline', 'replay'], text: 'The replay rebuilds the week: each piece of evidence arrives, the arguable clock starts, and the 24 hours run out.' },
];

const find = (name: string) => document.querySelector<HTMLElement>(`[data-tour="${name}"]`);

export function Tour({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const step = STEPS[i]!;

  useEffect(() => {
    let marked: HTMLElement | null = null;
    const timers: ReturnType<typeof setTimeout>[] = [];
    // One press per tick, so React has drawn a tab before the button inside it is looked up.
    (step.press ?? []).forEach((name, n) => timers.push(setTimeout(() => find(name)?.click(), n * 60)));
    timers.push(setTimeout(() => {
      marked = find(step.target);
      marked?.classList.add('tour-lit');
      // The first step never scrolls: the introduction above it must stay readable.
      if (i > 0) marked?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, (step.press?.length ?? 0) * 60 + 20));
    return () => {
      timers.forEach(clearTimeout);
      marked?.classList.remove('tour-lit');
    };
  }, [step, i]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <aside className="tour-card" role="dialog" aria-label="Guided tour" aria-live="polite">
      <div className="tour-top">
        <span className="tour-count">{i + 1} of {STEPS.length}</span>
        <button type="button" className="icon-btn" aria-label="Close tour" title="Close tour" onClick={onClose}>×</button>
      </div>
      <h3>{step.title}</h3>
      <p>{step.text}</p>
      <div className="tour-buttons">
        {i > 0 && <button type="button" className="btn" onClick={() => setI(i - 1)}>Back</button>}
        <button type="button" className="btn btn-primary push-right" onClick={() => (i === STEPS.length - 1 ? onClose() : setI(i + 1))}>
          {i === STEPS.length - 1 ? 'Done' : 'Next'}
        </button>
      </div>
    </aside>
  );
}
