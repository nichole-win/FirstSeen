import { useEffect, useState } from 'react';
import type { Clock } from '../../../src/core/clocks';
import { deadlineBars, msSince, type DeadlineBar } from '../../../src/core/deadlines';
import type { CaseDetail } from '../../../src/resolvers/types';
import { setCorrectiveDate, setSubmitted, startAwareness } from './api';
import { formatDuration, formatRemaining, formatUtc } from './format';
import { Bar, InfoIcon } from './Icons';
import { useNow, useWrite, type WriteProps } from './useWrite';

const STATE_LABEL: Record<DeadlineBar['state'], string> = { passed: 'Passed', 'due-soon': 'Due soon', open: 'Open', pending: 'Not set', submitted: 'Submitted' };

const PART: Record<string, string> = { internalMention: 'an internal mention', affects: 'that it affects the product', exploited: 'exploitation' };

/** The big gap number, the two clocks with a bar per deadline, and the corrective-measure date. */
export function Hero(props: WriteProps) {
  const { detail, viewer } = props;
  const { clocks, case: c } = detail;
  const { busy, run } = useWrite(props);
  const now = useNow();
  const [date, setDate] = useState(c.correctiveAvailableAt?.slice(0, 10) ?? '');
  useEffect(() => setDate(c.correctiveAvailableAt?.slice(0, 10) ?? ''), [c.correctiveAvailableAt]);

  return (
    <section className="card hero" aria-label="Two clocks">
      {/* The one thing to read first: a single number and what it means, full width. */}
      <div className="headline" data-tour="headline">
        <GapBlock detail={detail} now={now} />
        {!c.startedAt && (
          <button className="btn btn-primary btn-large" disabled={busy || !viewer.isAdmin} onClick={() => run(() => startAwareness(detail.id))}
            title={viewer.isAdmin ? 'Records now as the moment awareness was confirmed. This cannot be undone.' : 'Only a Jira administrator can start the clock'}>
            Start awareness clock
          </button>
        )}
      </div>
      <div className="hero-grid" data-tour="clocks">
        <ClockColumn
          title="Arguable clock"
          tip={clocks.arguable
            ? `The latest of internal mention, affects and exploited (here: ${PART[clocks.decidedBy ?? '']?.replace(/^an? /, '')}).`
            : `Not started yet. Still missing: ${clocks.missing.map((m) => PART[m]).join(', ')}.`}
          clock={clocks.arguable}
          now={now}
          detail={detail}
          canMark={viewer.isAdmin && !busy}
          onMark={(stage, submitted) => run(() => setSubmitted(detail.id, stage, submitted))}
        />
        <ClockColumn
          title="Started clock"
          tip="A person confirmed awareness in FirstSeen."
          clock={clocks.started}
          now={now}
          detail={detail}
        />
      </div>
      <div className="corrective">
        <label htmlFor="corrective">Corrective measure available</label>
        <input id="corrective" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={!viewer.isAdmin || busy} />
        <button className="btn btn-small" disabled={!viewer.isAdmin || busy || !date || date === c.correctiveAvailableAt?.slice(0, 10)} onClick={() => run(() => setCorrectiveDate(detail.id, date))}>Save</button>
        {c.correctiveAvailableAt && <button className="btn btn-small" disabled={!viewer.isAdmin || busy} onClick={() => run(() => setCorrectiveDate(detail.id, null))}>Clear</button>}
        <span className="tip" title="Starts the 14-day final report deadline (shown as the start of that day, UTC)."><InfoIcon /></span>
      </div>
    </section>
  );
}

/** The headline: how much earlier the arguable clock started, in words that stay "evidence suggests". */
function GapBlock({ detail, now }: { detail: CaseDetail; now: number }) {
  const { clocks } = detail;
  const approx = clocks.arguable?.approximate;
  if (clocks.gapMs !== undefined && clocks.arguable) {
    const later = clocks.gapMs <= 0;
    return (
      <div className="gap-block" role="status">
        <div className="gap-label">{later ? 'Started before the arguable clock by' : 'Gap'}</div>
        <div className={later ? 'gap-number gap-none' : 'gap-number'}>{later ? formatDuration(-clocks.gapMs) : formatDuration(clocks.gapMs)}</div>
        <p className="gap-text">
          {later
            ? 'The started clock began before the arguable clock.'
            : 'Evidence suggests the arguable clock started this long before the started clock.'}
          {approx && ' Approximate: a source gives the date only.'}
        </p>
      </div>
    );
  }
  // Nobody has started the clock: the story is how long the evidence has been there.
  const waiting = clocks.arguable ? msSince(clocks.arguable.at, now) : undefined;
  // Inside the first 24 hours the useful number is what is left, not how long it has been.
  const left = waiting === undefined ? 0 : 24 * 3_600_000 - waiting;
  if (clocks.arguable && waiting !== undefined && left > 0) {
    return (
      <div className="gap-block" role="status">
        <div className="gap-label">Awareness clock not started · left of the 24 h early warning</div>
        <div className="gap-number">{formatDuration(left)}</div>
        <p className="gap-text">
          Evidence suggests the arguable clock is running since {formatUtc(clocks.arguable.at)}.
          {clocks.arguable.approximate && ' Approximate: a source gives the date only.'}
        </p>
      </div>
    );
  }
  if (clocks.arguable && waiting !== undefined) {
    return (
      <div className="gap-block" role="status">
        <div className="gap-label">Awareness clock not started</div>
        <div className="gap-number">{formatDuration(waiting)}</div>
        <p className="gap-text">
          Evidence suggests the arguable clock started this long ago, on {formatUtc(clocks.arguable.at)}. Start the awareness clock to record the gap.
          {clocks.arguable.approximate && ' Approximate: a source gives the date only.'}
        </p>
      </div>
    );
  }
  return (
    <div className="gap-block" role="status">
      <div className="gap-label">Gap</div>
      <div className="gap-number gap-pending">{clocks.arguable ? 'Pending' : 'Not started'}</div>
      <p className="gap-text">
        {clocks.arguable
          ? `Evidence suggests the arguable clock started ${formatUtc(clocks.arguable.at)}. Start the awareness clock to measure the gap.`
          : 'There is not enough evidence yet to say when the arguable clock started.'}
      </p>
    </div>
  );
}

type Mark = (stage: DeadlineBar['stage'], submitted: boolean) => void;

/**
 * One clock: its time and three deadline bars. The "Mark as submitted" toggle is offered on
 * the arguable clock only (the prudent one); the pill shows on both, because a report sent is
 * sent whichever clock is used.
 */
function ClockColumn({ title, tip, clock, now, detail, canMark, onMark }: { title: string; tip: string; clock?: Clock; now: number; detail: CaseDetail; canMark?: boolean; onMark?: Mark }) {
  return (
    <div className="clock">
      <h3>{title} <span className="tip" title={tip}><InfoIcon /></span></h3>
      {clock ? (
        <>
          <p className="clock-time">{clock.approximate ? 'on or before ' : ''}{formatUtc(clock.at)}</p>
          <ul className="deadline-list">
            {deadlineBars(clock, now, detail.submissions).map((b) => (
              <li key={b.stage} className={`deadline state-${b.state}`}>
                <div className="deadline-head">
                  <span>{b.label}</span>
                  <span className={`state-pill state-${b.state}`}>{STATE_LABEL[b.state]}</span>
                </div>
                <Bar fraction={b.elapsed} className={`state-${b.state}`} />
                <div className="deadline-meta">
                  {b.dueAt && b.remainingMs !== undefined ? <>{formatUtc(b.dueAt)} · {formatRemaining(b.remainingMs)}</> : <>14 days after a fix is available</>}
                  {b.submission && <> · marked submitted {formatUtc(b.submission.at)}</>}
                  {onMark && (b.state !== 'pending' || b.submission) && (
                    <button className="btn btn-small mark-btn" disabled={!canMark} onClick={() => onMark(b.stage, !b.submission)}
                      title={b.submission ? 'Undo: show this deadline as not submitted again' : 'Record that you sent this report outside FirstSeen. FirstSeen sends nothing and cannot check it.'}>
                      {b.submission ? 'Undo' : 'Mark as submitted'}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="clock-time muted">not started</p>
      )}
    </div>
  );
}
