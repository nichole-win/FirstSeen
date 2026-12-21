import { useEffect, useState } from 'react';
import { formatDurationLong } from '../../../src/core/duration';
import { sampleDetail, sampleMoments } from '../../../src/resolvers/sample';
import { Dial } from './Dial';
import { shortDay } from './format';

const MOMENTS = sampleMoments();
const KNOWN_AT = Date.parse(MOMENTS[MOMENTS.length - 1]!.at);
const LONGEST = KNOWN_AT - Date.parse(MOMENTS[0]!.at);
const GAP = formatDurationLong(sampleDetail().gapMs!);

/**
 * The first thing a newcomer meets (goal G-17.1): one question instead of an explanation.
 * They pick a moment, then the replay shows what the evidence suggests. Answering (or skipping)
 * reveals the sample case underneath; nothing is stored.
 */
export function Opening({ onTour, extra, children }: { onTour: () => void; extra?: React.ReactNode; children: React.ReactNode }) {
  const [pick, setPick] = useState<number | 'skipped'>();
  const [look, setLook] = useState<number>();
  const answered = typeof pick === 'number' ? MOMENTS[pick] : undefined;

  // An answer starts the replay, so the reader sees why before reading anything else.
  useEffect(() => {
    if (!answered) return undefined;
    const timer = setTimeout(() => {
      document.querySelector<HTMLElement>('[data-tour="replay"]')?.click();
      // A phone has no room for the answer and the replay together: go to the replay.
      const target = window.innerWidth < 700 ? 'story' : 'opening';
      document.querySelector(`[data-tour="${target}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 500);
    return () => clearTimeout(timer);
  }, [answered]);

  if (pick === undefined) {
    // Pointing at a moment winds the clock to "we know", so the choice has a visible price.
    const price = look === undefined ? undefined : KNOWN_AT - Date.parse(MOMENTS[look]!.at);
    return (
      <section className="opening opening-ask" aria-labelledby="opening-title">
        <div>
          <h1 id="opening-title">When did the 24 hours start?</h1>
          <p>Attackers are using a flaw in a product you sell. EU law gives you 24 hours to report it, from the moment you know. Which moment is that?</p>
          <ol className="moments" onMouseLeave={() => setLook(undefined)}>
            {MOMENTS.map((m, i) => (
              <li key={m.at}><button type="button" onMouseEnter={() => setLook(i)} onFocus={() => setLook(i)} onBlur={() => setLook(undefined)} onClick={() => setPick(i)}><strong>{shortDay(m.at)}</strong><span>{m.text}</span></button></li>
            ))}
          </ol>
          <div className="opening-actions">
            <button type="button" className="opening-link" onClick={() => setPick('skipped')}>Skip to the app</button>
            {extra}
          </div>
        </div>
        <figure className="opening-dial">
          <Dial elapsedMs={price} longestMs={LONGEST} label="A clock where one lap is 24 hours." />
          <figcaption>
            {price === undefined ? 'One lap is 24 hours. Point at a moment to wind it.'
              : price === 0 ? 'If it started here, all 24 hours are still left.'
              : `If it started here, ${formatDurationLong(price)} had gone before anyone said “we know”.`}
          </figcaption>
        </figure>
      </section>
    );
  }
  const right = MOMENTS.find((m) => m.right)!;
  return (
    <>
      <section className="opening opening-done" data-tour="opening" aria-live="polite">
        <div className="opening-text">
          <h1>{answered ? `${answered.right ? 'Yes' : 'Evidence suggests'}: ${shortDay(right.at)}` : 'When did your 24 hours start?'}</h1>
          <p>
            {answered
              ? `By then it was written down, in your product and under attack. Waiting for “we know” loses ${GAP}.`
              : 'FirstSeen finds the moment your Jira and Confluence history suggests you could have known.'}
          </p>
        </div>
        <div className="opening-actions">
          <button type="button" className="btn btn-primary" onClick={onTour}>Show me around</button>
          <button type="button" className="opening-link" onClick={() => setPick(undefined)}>{answered ? 'Ask me again' : 'Try the question'}</button>
          {extra}
        </div>
      </section>
      {children}
    </>
  );
}
