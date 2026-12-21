/**
 * "Get started" (goal G-22.1): four steps across the top of the page, so a newcomer always sees
 * what to do next. Each step ticks itself from what the site really holds (see
 * src/core/gettingStarted.ts); only "seen the sample" and "closed the list" live in this browser.
 */
import { useState } from 'react';
import type { StartPlan, StepId } from '../../../src/core/gettingStarted';
import { CopyButton } from './Copy';
import { CheckIcon } from './Icons';

/** Browser storage can be blocked inside Jira's iframe: then the list simply forgets. */
export const remember = {
  get: (key: string): boolean => {
    try { return window.localStorage.getItem(`firstseen.${key}`) === '1'; } catch { return false; }
  },
  set: (key: string, on: boolean) => {
    try { if (on) window.localStorage.setItem(`firstseen.${key}`, '1'); else window.localStorage.removeItem(`firstseen.${key}`); } catch { /* not stored */ }
  },
};

/** Scroll to a card on the Setup page by its label, and mark it for a moment. */
function showCard(label: string) {
  const card = document.querySelector<HTMLElement>(`section[aria-label="${label}"]`);
  if (!card) return;
  card.closest('details')?.setAttribute('open', '');
  card.scrollIntoView({ block: 'center', behavior: 'smooth' });
  card.classList.add('tour-lit');
  window.setTimeout(() => card.classList.remove('tour-lit'), 2400);
}

const TITLE: Record<StepId, string> = {
  sample: 'See what it does',
  data: 'Try it on this site',
  alerts: 'Turn on alerts',
  live: 'Watch it react',
};

export interface StartActions {
  openSample: () => void;
  goSetup: () => void;
  /** Read the case list again (after writing the comment). */
  check: () => Promise<void> | void;
  close: () => void;
}

export function Start({ plan, isAdmin, inSetup, actions }: { plan: StartPlan; isAdmin: boolean; inSetup: boolean; actions: StartActions }) {
  const [checking, setChecking] = useState(false);
  const next = plan.next;
  if (!next) return null;

  const check = async () => {
    setChecking(true);
    try { await actions.check(); } finally { setChecking(false); }
  };

  // One sentence and at most one button for the step that is next.
  let body: React.ReactNode;
  if (next === 'sample') {
    body = (
      <>
        <p>A made-up case shows the whole idea in two minutes. Nothing is stored.</p>
        <button type="button" className="btn btn-primary" onClick={actions.openSample}>Open the sample</button>
      </>
    );
  } else if (next === 'data' || next === 'alerts') {
    const text = next === 'data'
      ? 'One press creates a small demo, labelled “safe to delete”, and scans it into real cases.'
      : 'FirstSeen then opens a Jira issue with the 24-hour deadline on it, by itself, when the evidence lines up.';
    body = (
      <>
        <p>{text}{!isAdmin && ' A Jira administrator does this in Setup & scan.'}</p>
        {isAdmin && (inSetup
          ? <button type="button" className="btn" onClick={() => showCard(next === 'data' ? 'Try it on this site' : 'Alerts')}>Show me</button>
          : <button type="button" className="btn btn-primary" onClick={actions.goSetup}>Go to Setup &amp; scan</button>)}
      </>
    );
  } else if (plan.live) {
    body = (
      <>
        <p>
          <strong>{plan.live.cveId}</strong> is in {plan.live.productName} and under attack, but nobody has written about it.
          Add this comment to any issue in <strong>{plan.live.projectKey}</strong>, then come back:
        </p>
        <div className="start-comment">
          <code>{plan.live.comment}</code>
          <CopyButton text={plan.live.comment} label="Copy" />
        </div>
        <button type="button" className="btn btn-primary" disabled={checking} onClick={check}>{checking ? 'Checking…' : 'I wrote it, check now'}</button>
        <span className="muted small">The issue usually appears within a minute.</span>
      </>
    );
  } else {
    body = <p>When the evidence for a case lines up, FirstSeen opens the Jira issue by itself. Nothing is waiting for that right now.</p>;
  }

  return (
    <section className="card start" aria-label="Get started">
      <div className="start-top">
        <h2>Get started <span className="start-count">{plan.doneCount} of {plan.steps.length}</span></h2>
        <button type="button" className="icon-btn" aria-label="Close Get started" title="Close (it stays under Get started at the top)" onClick={actions.close}>×</button>
      </div>
      <ol className="start-steps">
        {plan.steps.map((s, i) => (
          <li key={s.id} className={s.done ? 'start-step done' : s.id === next ? 'start-step now' : 'start-step'} aria-current={s.id === next ? 'step' : undefined}>
            <span className="start-mark" aria-hidden="true">{s.done ? <CheckIcon /> : i + 1}</span>
            <span>{TITLE[s.id]}<span className="offscreen">{s.done ? ' (done)' : s.id === next ? ' (next)' : ''}</span></span>
          </li>
        ))}
      </ol>
      <div className="start-body" aria-live="polite">{body}</div>
    </section>
  );
}
