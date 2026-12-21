import { useEffect, useRef, useState } from 'react';
import { deadlineBars, msSince, passedCount, type DeadlineBar } from '../../../src/core/deadlines';
import { nextStep } from '../../../src/core/nextStep';
import type { CaseDetail } from '../../../src/resolvers/types';
import { createIssue, openLink, setCorrectiveDate, setSubmitted, startAwareness, undoAwareness } from './api';
import { formatRemaining, formatUtc } from './format';
import { formatDurationLong } from '../../../src/core/duration';
import { dialWords, MAX_LAPS, windings } from '../../../src/core/windings';
import { CopyButton } from './Copy';
import { InfoIcon } from './Icons';
import { Dial } from './Dial';
import { EndingIssue, otherEnding } from './InTime';
import { Timeline } from './Timeline';
import { STEPS, useReplay, type Replay } from './useReplay';
import { useNow, useWrite, type WriteProps } from './useWrite';

const STATE_LABEL: Record<DeadlineBar['state'], string> = { passed: 'Passed', 'due-soon': 'Due soon', open: 'Open', pending: 'Not set', submitted: 'Submitted' };

/**
 * The top of a case (goals G-12.1, G-16.1 and G-19.1), in the order a newcomer needs it: the
 * answer as one sentence and one clock, how it happened, the one thing to do now. Replaying the
 * timeline also runs the number and the clock. Everything else is one click away.
 */
export function Hero(props: WriteProps & { onGo: (tab: 'evidence' | 'packet') => void; onOpen: (evidenceId: string) => void }) {
  const { detail, viewer, onGo, onOpen } = props;
  const { clocks, case: c } = detail;
  const { busy, run } = useWrite(props);
  const now = useNow();
  const replay = useReplay(detail, now);
  const [date, setDate] = useState(c.correctiveAvailableAt?.slice(0, 10) ?? '');
  useEffect(() => setDate(c.correctiveAvailableAt?.slice(0, 10) ?? ''), [c.correctiveAvailableAt]);
  // "With FirstSeen watching": the same case, had somebody been told in time.
  const ending = otherEnding(detail, now);
  const [chosen, setWatched] = useState(false);
  const replaying = replay.past !== undefined;
  useEffect(() => { if (replaying) setWatched(false); }, [replaying]);
  const watched = chosen && !replaying && ending !== undefined;
  const [open, setOpen] = useState(false);
  const dateInput = useRef<HTMLInputElement>(null);
  const step = nextStep({ arguable: clocks.arguable, started: clocks.started, missing: clocks.missing, unreviewed: detail.unreviewed, submissions: detail.submissions }, now);

  const start = () => run(() => startAwareness(detail.id));
  const startTitle = viewer.isAdmin ? 'Records now as the moment awareness was confirmed. This cannot be undone.' : 'Only a Jira administrator can start the clock';

  return (
    <section className="card hero" aria-label="Two clocks" data-tour="story">
      <div className="stage">
        <div className={replaying ? 'stage-text headline-replay' : 'stage-text headline'}>
          {replaying ? <ReplayBlock replay={replay} /> : watched ? <EndingBlock within={ending.within} lateBy={ending.lateBy} /> : <GapBlock detail={detail} now={now} />}
          {ending && (
            <div className="switch" role="group" aria-label="Two endings" data-tour="in-time">
              <button type="button" aria-pressed={!watched} onClick={() => setWatched(false)}>What happened</button>
              <button type="button" aria-pressed={watched} onClick={() => { replay.seek(STEPS); setWatched(true); }}>With FirstSeen watching</button>
            </div>
          )}
        </div>
        <CaseDial detail={detail} now={now} replay={replay} watched={watched} within={ending?.within} />
      </div>

      <Timeline detail={detail} now={now} replay={replay} told={watched ? ending?.within : undefined} onOpen={onOpen} />
      {watched && <EndingIssue ending={ending} onSetup={viewer.isAdmin ? props.onSetup : undefined} />}

      <div className="next" aria-label="What to do now">
        <div className="next-text">
          <h3>Next: {step.title}</h3>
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
          {step.id === 'raise' && props.sample && <CopyButton label="Copy text for an issue" text={`${detail.cveId} may affect ${detail.productName}. Evidence suggests it is being actively exploited. Please assess it now and write down what you find.`} />}
          {/* One issue per case: create it, or go to it. Anyone may: Jira checks their permission. */}
          {!props.sample && (detail.alertIssue
            ? <button type="button" className="btn" onClick={() => openLink(`/browse/${detail.alertIssue}`)}>Open {detail.alertIssue}</button>
            : step.id !== 'wait' && step.id !== 'done' && (
              <button type="button" className={step.id === 'raise' ? 'btn btn-primary btn-large' : 'btn'} disabled={busy} title="Creates one Jira issue, as you, with the deadline on it." onClick={() => run(() => createIssue(detail.id))}>Create Jira issue</button>
            ))}
          {/* Someone who cannot press it only needs to see it when it is the next step. */}
          {!c.startedAt && (viewer.isAdmin || step.id === 'start') && (
            <button type="button" className={step.id === 'start' ? 'btn btn-primary btn-large' : 'btn'} disabled={busy || !viewer.isAdmin} onClick={start} title={startTitle}>
              Start awareness clock
            </button>
          )}
        </div>
      </div>

      <div className="mores">
      <details className="more" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>All deadlines <span className="muted">{deadlineSummary(detail, now)}</span></summary>
        <Deadlines detail={detail} now={now} canMark={viewer.isAdmin && !busy} onMark={(stage, submitted) => run(() => setSubmitted(detail.id, stage, submitted))} />
        <StartedRow detail={detail} canUndo={viewer.isAdmin && !busy && !props.sample} onUndo={() => run(() => undoAwareness(detail.id))} />
        <div className="corrective">
          <label htmlFor="corrective">Date your fix became available</label>
          <input ref={dateInput} id="corrective" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={!viewer.isAdmin || busy} />
          <button className="btn btn-small" disabled={!viewer.isAdmin || busy || !date || date === c.correctiveAvailableAt?.slice(0, 10)} onClick={() => run(() => setCorrectiveDate(detail.id, date))}>Save</button>
          {c.correctiveAvailableAt && <button className="btn btn-small" disabled={!viewer.isAdmin || busy} onClick={() => run(() => setCorrectiveDate(detail.id, null))}>Clear</button>}
          <span className="tip" title="Starts the 14-day final report deadline (shown as the start of that day, UTC)."><InfoIcon /></span>
        </div>
      </details>

      <details className="more">
        <summary>Words explained</summary>
        <dl className="words">
          <dt>CVE</dt><dd>The public ID number of one security flaw.</dd>
          <dt>Actively exploited</dt><dd>Attackers are already using the flaw.</dd>
          <dt>CRA</dt><dd>The EU Cyber Resilience Act. Its Article 14 sets the three reports.</dd>
          <dt>Arguable clock</dt><dd>When the evidence suggests you could have known. It starts once the flaw is written down, in your product and being attacked. Someone else may read it differently.</dd>
          <dt>Started clock</dt><dd>When a person in your team said “we know”.</dd>
        </dl>
      </details>
      </div>
    </section>
  );
}

/**
 * When the clock was started, with an undo for a mistaken press or a rehearsal (G-21.2). Undoing
 * asks once more, inline (no browser dialog), and every undo stays listed under it.
 */
function StartedRow({ detail, canUndo, onUndo }: { detail: CaseDetail; canUndo: boolean; onUndo: () => void }) {
  const [asking, setAsking] = useState(false);
  const { startedAt, undoneStarts = [] } = detail.case;
  useEffect(() => setAsking(false), [startedAt]);
  if (!startedAt && !undoneStarts.length) return null;
  return (
    <div className="started-row">
      {startedAt ? (
        <p>
          <strong>Clock started</strong> {formatUtc(startedAt)}{' '}
          {canUndo && !asking && <button type="button" className="link-btn" onClick={() => setAsking(true)}>Undo</button>}
        </p>
      ) : <p className="muted">The clock is not started.</p>}
      {asking && (
        <div className="started-ask" role="group" aria-label="Undo the start">
          <span>Undo the start? The case goes back to “nobody has said so”. The undo stays on record here and in the audit file.</span>
          <button type="button" className="btn btn-small" onClick={onUndo}>Yes, undo it</button>
          <button type="button" className="btn btn-small" onClick={() => setAsking(false)}>Keep it</button>
        </div>
      )}
      {undoneStarts.length > 0 && (
        <ul className="started-log muted small">
          {undoneStarts.map((u) => <li key={u.at}>Started {formatUtc(u.startedAt)}, undone {formatUtc(u.at)} by an administrator</li>)}
        </ul>
      )}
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

/** The headline is one sentence around one huge number. It always stays "evidence suggests". */
function Headline({ before, number, after, tone = '' }: { before?: React.ReactNode; number: string; after: React.ReactNode; tone?: string }) {
  return (
    <p className="big">
      {before && <span className="big-line">{before}</span>}
      <strong className={`big-number ${tone}`}>{number}</strong>
      <span className="big-line">{after}</span>
    </p>
  );
}

/** The clock beside the headline. It reads the same replay, so the two never disagree. */
function CaseDial({ detail, now, replay, watched, within }: { detail: CaseDetail; now: number; replay: Replay; watched: boolean; within?: 'minutes' | 'day' }) {
  const { arguable, gapMs, missing } = detail.clocks;
  const total = !arguable ? undefined : gapMs !== undefined ? Math.max(gapMs, 0) : msSince(arguable.at, now) ?? 0;
  const elapsed = replay.past ? replay.elapsedMs : total;
  const found = 3 - (replay.past ? replay.past.missing : missing).length;
  const early = !replay.past && gapMs !== undefined && gapMs <= 0;
  const saved = watched || early;
  const capped = !saved && total !== undefined && windings(total).capped;
  return (
    <figure className="stage-dial">
      <Dial elapsedMs={elapsed} longestMs={total} found={found} live={!!replay.past} saved={saved}
        words={saved ? early ? { value: 'In time', label: 'said first' } : within === 'day' ? { value: 'Told', label: 'within a day' } : { value: 'In time', label: 'almost 24h' } : !replay.past && gapMs !== undefined ? dialWords(gapMs, true) : undefined}
        label={elapsed === undefined ? `No clock yet: ${found} of 3 kinds of evidence found.` : saved ? 'Told in time, instead of after the 24 hours.' : `${formatDurationLong(elapsed)} on a clock where one lap is 24 hours.`} />
      <figcaption>One lap is 24 hours{capped && `. Only the first ${MAX_LAPS} laps are drawn`}</figcaption>
    </figure>
  );
}

/** The headline of the other ending. */
function EndingBlock({ within, lateBy }: { within: 'minutes' | 'day'; lateBy: string }) {
  return within === 'minutes'
    ? <Headline before="You would have had" number="almost 24 hours" after={`to report it, because a Jira issue opens minutes after the evidence lines up. Not ${lateBy} late.`} tone="good" />
    : <Headline before="You would have been told" number="within a day" after={`of the public listing, by a Jira issue. Not ${lateBy} late.`} tone="good" />;
}

function GapBlock({ detail, now }: { detail: CaseDetail; now: number }) {
  const { arguable } = detail.clocks;
  const { gapMs } = detail.clocks;
  const about = arguable?.approximate ? ' The time is approximate: a source gives the date only.' : '';
  if (gapMs !== undefined && arguable) {
    return gapMs <= 0
      ? <Headline before="Your team said so" number={formatDurationLong(gapMs)} after={`before the evidence alone would suggest. That is good.${about}`} tone="calm" />
      : <Headline before="Evidence suggests you could have known" number={formatDurationLong(gapMs)} after={`before anyone said so.${about}`} />;
  }
  if (!arguable) return <Headline number="No clock yet" after="There is not enough evidence to say when you could have known." tone="calm" />;
  // Nobody has started the clock. Inside the first 24 hours the useful number is what is left.
  const waiting = msSince(arguable.at, now) ?? 0;
  const left = 24 * 3_600_000 - waiting;
  return left > 0
    ? <Headline before="You have" number={formatDurationLong(left)} after={`left for the early warning, counting from the evidence.${about}`} tone="soon" />
    : <Headline before="Evidence suggests you could have known for" number={formatDurationLong(waiting)} after={`Nobody has said so yet.${about}`} />;
}

/** The headline while a replay runs: the same number, at the moment the replay stands on. */
function ReplayBlock({ replay: { past, elapsedMs, t } }: { replay: Replay }) {
  const s = past!;
  const names = { internalMention: 'anyone writing it down', affects: 'a link to the product', exploited: 'a sign of attacks' };
  const left = s.earlyWarningLeftMs;
  const when = formatUtc(new Date(t).toISOString());
  if (left === undefined) return <Headline before={when} number="Not yet" after={`Still missing: ${s.missing.map((m) => names[m]).join(', ')}.`} tone="calm" />;
  // While it runs the number changes many times a second, so it keeps to whole hours.
  const number = formatDurationLong(Math.floor(elapsedMs! / 3_600_000) * 3_600_000).replace('0 min', '0 hours');
  const after = s.started ? 'Someone says “we know”. The evidence had been there this long.'
    : left >= 0 ? 'since the evidence was complete. The 24 hours are running.'
    : 'since the evidence was complete. The 24 hours are over.';
  return <Headline before={when} number={number} after={after} tone={left >= 0 ? 'soon' : ''} />;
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
