import { useEffect, useRef, useState } from 'react';
import type { Clock } from '../../../src/core/clocks';
import { deadlineBars, msSince, passedCount, type DeadlineBar } from '../../../src/core/deadlines';
import { nextStep } from '../../../src/core/nextStep';
import type { CaseDetail } from '../../../src/resolvers/types';
import { setCorrectiveDate, setSubmitted, startAwareness } from './api';
import { formatDuration, formatRemaining, formatUtc } from './format';
import { InfoIcon } from './Icons';
import { Timeline } from './Timeline';
import { useReplay, type Replay } from './useReplay';
import { useNow, useWrite, type WriteProps } from './useWrite';

const STATE_LABEL: Record<DeadlineBar['state'], string> = { passed: 'Passed', 'due-soon': 'Due soon', open: 'Open', pending: 'Not set', submitted: 'Submitted' };

const PART: Record<string, string> = { internalMention: 'somebody writing it down', affects: 'that it affects the product', exploited: 'that attackers are using it' };

/**
 * The top of a case (goals G-12.1 and G-16.1), in the order a newcomer needs it: the answer in
 * one sentence, the two dates, how it happened, the one thing to do now. Replaying the timeline
 * also runs the number in the headline. Everything else is one click away.
 */
export function Hero(props: WriteProps & { onGo: (tab: 'evidence' | 'packet') => void; onOpen: (evidenceId: string) => void }) {
  const { detail, viewer, onGo, onOpen } = props;
  const { clocks, case: c } = detail;
  const { busy, run } = useWrite(props);
  const now = useNow();
  const replay = useReplay(detail, now);
  const [date, setDate] = useState(c.correctiveAvailableAt?.slice(0, 10) ?? '');
  useEffect(() => setDate(c.correctiveAvailableAt?.slice(0, 10) ?? ''), [c.correctiveAvailableAt]);
  const [open, setOpen] = useState(false);
  const dateInput = useRef<HTMLInputElement>(null);
  const step = nextStep({ arguable: clocks.arguable, started: clocks.started, missing: clocks.missing, unreviewed: detail.unreviewed, submissions: detail.submissions }, now);

  const start = () => run(() => startAwareness(detail.id));
  const startTitle = viewer.isAdmin ? 'Records now as the moment awareness was confirmed. This cannot be undone.' : 'Only a Jira administrator can start the clock';

  return (
    <section className="card hero" aria-label="Two clocks" data-tour="story">
      <div className={replay.past ? 'headline headline-replay' : clocks.arguable ? 'headline' : 'headline headline-quiet'}>
        {replay.past ? <ReplayBlock replay={replay} /> : <GapBlock detail={detail} now={now} />}
      </div>

      <div className="story" data-tour="clocks">
        <Moment
          kind="arguable"
          title="Could have known" name="arguable clock"
          clock={!replay.past || replay.past.arguableAt ? clocks.arguable : undefined}
          none={replay.past ? 'Not yet' : 'Not enough proof yet'}
          tip={clocks.arguable
            ? `The latest of three things: somebody wrote the flaw down, it affects the product, attackers are using it. Here the last one was ${PART[clocks.decidedBy ?? '']}.`
            : `Still missing: ${clocks.missing.map((m) => PART[m]).join(', ')}.`}
        />
        <Moment
          kind="started"
          title="Someone said so" name="started clock"
          clock={!replay.past || replay.past.started ? clocks.started : undefined}
          none={replay.past ? 'Not yet' : 'Nobody has yet'}
          tip="A person confirmed awareness in FirstSeen."
        />
      </div>

      <Timeline detail={detail} replay={replay} onOpen={onOpen} />

      <div className="next" aria-label="What to do now">
        <div className="next-text">
          <h3>What to do now: {step.title}</h3>
          <p>
            {step.detail}
            {step.dueAt && <> Counting from the {clocks.arguable ? 'evidence' : 'started clock'}, it {step.passed ? 'was' : 'is'} due {formatUtc(step.dueAt)}.</>}
          </p>
        </div>
        <div className="next-actions">
          {step.id === 'review' && <button type="button" className="btn btn-primary btn-large" onClick={() => onGo('evidence')}>See the proof</button>}
          {(step.id === 'ew24' || step.id === 'notif72' || step.id === 'final14' || step.id === 'done') && (
            <button type="button" className="btn btn-primary btn-large" onClick={() => onGo('packet')}>Open the draft report</button>
          )}
          {step.id === 'fix-date' && (
            <button type="button" className="btn btn-primary btn-large" onClick={() => { setOpen(true); setTimeout(() => dateInput.current?.focus(), 0); }}>Enter the date</button>
          )}
          {!c.startedAt && (
            <button type="button" className={step.id === 'start' ? 'btn btn-primary btn-large' : 'btn'} disabled={busy || !viewer.isAdmin} onClick={start} title={startTitle}>
              Start awareness clock
            </button>
          )}
        </div>
      </div>

      <details className="more" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>All deadlines <span className="muted">{deadlineSummary(detail, now)}</span></summary>
        <Deadlines detail={detail} now={now} canMark={viewer.isAdmin && !busy} onMark={(stage, submitted) => run(() => setSubmitted(detail.id, stage, submitted))} />
        <div className="corrective">
          <label htmlFor="corrective">Date your fix became available</label>
          <input ref={dateInput} id="corrective" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={!viewer.isAdmin || busy} />
          <button className="btn btn-small" disabled={!viewer.isAdmin || busy || !date || date === c.correctiveAvailableAt?.slice(0, 10)} onClick={() => run(() => setCorrectiveDate(detail.id, date))}>Save</button>
          {c.correctiveAvailableAt && <button className="btn btn-small" disabled={!viewer.isAdmin || busy} onClick={() => run(() => setCorrectiveDate(detail.id, null))}>Clear</button>}
          <span className="tip" title="Starts the 14-day final report deadline (shown as the start of that day, UTC)."><InfoIcon /></span>
        </div>
      </details>

      <details className="more">
        <summary>What do these words mean?</summary>
        <dl className="words">
          <dt>CVE</dt><dd>The public ID number of one security flaw.</dd>
          <dt>Actively exploited</dt><dd>Attackers are already using the flaw.</dd>
          <dt>CRA</dt><dd>The EU Cyber Resilience Act. Its Article 14 sets the three reports.</dd>
          <dt>Arguable clock</dt><dd>When the evidence suggests you could have known. Someone else may read it differently.</dd>
          <dt>Started clock</dt><dd>When a person in your team said “we know”.</dd>
        </dl>
      </details>
    </section>
  );
}

function Moment({ kind, title, name, clock, none, tip }: { kind: 'arguable' | 'started'; title: string; name: string; clock?: Clock; none: string; tip: string }) {
  return (
    <div className={`moment moment-${kind}`}>
      <h3>{title} <span className="moment-name">the “{name}”</span> <span className="tip" title={tip}><InfoIcon /></span></h3>
      <p className={clock ? 'clock-time' : 'clock-time muted'}>{clock ? `${clock.approximate ? 'on or before ' : ''}${formatUtc(clock.at)}` : none}</p>
    </div>
  );
}

/** One line for the closed "All deadlines" row, so nothing urgent hides behind it. */
function deadlineSummary(detail: CaseDetail, now: number): string {
  const clock = detail.clocks.arguable ?? detail.clocks.started;
  if (!clock) return 'none yet';
  const bars = deadlineBars(clock, now, detail.submissions);
  const passed = passedCount(bars);
  const next = bars.find((b) => (b.state === 'open' || b.state === 'due-soon') && b.remainingMs !== undefined);
  return [passed > 0 && `${passed} passed`, next && `${next.label.toLowerCase()} ${formatRemaining(next.remainingMs!)}`].filter(Boolean).join(' · ') || 'nothing running';
}

/** The headline: one number and one plain sentence that stays "evidence suggests". */
function GapBlock({ detail, now }: { detail: CaseDetail; now: number }) {
  const { clocks } = detail;
  const show = (number: string, text: React.ReactNode, tone = '') => (
    <div className="gap-block" role="status">
      <div className={`gap-number ${tone}`}>{number}</div>
      <p className="gap-text">{text}{clocks.arguable?.approximate && ' The time is approximate: a source gives the date only.'}</p>
    </div>
  );
  if (clocks.gapMs !== undefined && clocks.arguable) {
    return clocks.gapMs <= 0
      ? show(formatDuration(-clocks.gapMs), 'Your team said so this long before the evidence alone would suggest. That is good.', 'gap-none')
      : show(formatDuration(clocks.gapMs), 'Evidence suggests you could have known this much earlier than anyone said so.');
  }
  // Nobody has started the clock: the story is how long the evidence has been there.
  const waiting = clocks.arguable ? msSince(clocks.arguable.at, now) : undefined;
  if (waiting !== undefined) {
    // Inside the first 24 hours the useful number is what is left, not how long it has been.
    const left = 24 * 3_600_000 - waiting;
    return left > 0
      ? show(formatDuration(left), 'left for the 24-hour early warning, counting from when the evidence suggests you could have known.')
      : show(formatDuration(waiting), 'have gone by since the evidence suggests you could have known.');
  }
  return clocks.arguable
    ? show('Pending', 'Start the awareness clock to measure the gap.', 'gap-none gap-pending')
    : show('No clock yet', 'There is not enough evidence yet to say when you could have known.', 'gap-none gap-pending');
}

/** The headline while a replay runs: the same number, at the moment the replay stands on. */
function ReplayBlock({ replay: { past, elapsedMs, t } }: { replay: Replay }) {
  const s = past!;
  const names = { internalMention: 'anyone writing it down', affects: 'a link to our product', exploited: 'a sign of attacks' };
  const left = s.earlyWarningLeftMs;
  const text = left === undefined
    ? `Not enough evidence yet. Still missing: ${s.missing.map((m) => names[m]).join(', ')}.`
    : s.started ? 'A person says “we know”. The evidence had been there this long.'
    : left >= 0 ? `The evidence is complete. ${formatDuration(left)} left to send the early warning.`
    : 'The 24 hours are over, and nobody has said so yet.';
  return (
    <div className="gap-block">
      <div className={left === undefined ? 'gap-number gap-none' : left >= 0 ? 'gap-number gap-soon' : 'gap-number'}>{elapsedMs === undefined ? '0h' : formatDuration(elapsedMs)}</div>
      <p className="gap-text"><strong>{formatUtc(new Date(t).toISOString())}</strong> {text}</p>
    </div>
  );
}

/** The three reports, each counted from both clocks. */
function Deadlines({ detail, now, canMark, onMark }: { detail: CaseDetail; now: number; canMark: boolean; onMark: Mark }) {
  const { arguable, started } = detail.clocks;
  const columns = [
    { key: 'arguable', head: 'Counting from the evidence', bars: arguable && deadlineBars(arguable, now, detail.submissions) },
    { key: 'started', head: 'Counting from “we know”', bars: started && deadlineBars(started, now, detail.submissions) },
  ];
  const names = columns[0]!.bars ?? columns[1]!.bars;
  if (!names) return <p className="muted small">The deadlines appear once a clock starts.</p>;
  return (
    <ul className="dl">
      {names.map((row, i) => (
        <li key={row.stage} className="dl-row">
          <strong>{row.label}</strong>
          {columns.map(({ key, head, bars }) => {
            const b = bars?.[i];
            // The toggle sits once per report: by the evidence clock when there is one.
            const mark = key === (arguable ? 'arguable' : 'started');
            return (
              <div key={key} className="dl-cell">
                <span className="dl-head">{head}</span>
                {!b ? <span className="muted">not running</span> : (
                  <>
                    <span className={`state-pill state-${b.state}`}>{STATE_LABEL[b.state]}</span>{' '}
                    <span className="deadline-meta">
                      {b.dueAt && b.remainingMs !== undefined ? <>{formatUtc(b.dueAt)} · {formatRemaining(b.remainingMs)}</> : <>14 days after a fix is available</>}
                      {b.submission && <> · marked submitted {formatUtc(b.submission.at)}</>}
                    </span>
                    {mark && (b.state !== 'pending' || b.submission) && (
                      <button type="button" className="link-btn mark-btn" disabled={!canMark} onClick={() => onMark(b.stage, !b.submission)}
                        title={b.submission ? 'Undo: show this deadline as not submitted again' : 'Record that you sent this report outside FirstSeen. FirstSeen sends nothing and cannot check it.'}>
                        {b.submission ? 'Undo' : 'Mark as submitted'}
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </li>
      ))}
    </ul>
  );
}

type Mark = (stage: DeadlineBar['stage'], submitted: boolean) => void;
