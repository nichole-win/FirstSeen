import { useEffect, useState } from 'react';
import type { Clock } from '../../../src/core/clocks';
import { deadlineBars, type DeadlineBar } from '../../../src/core/deadlines';
import type { CaseDetail } from '../../../src/resolvers/types';
import { setCorrectiveDate, startAwareness } from './api';
import { formatDuration, formatRemaining, formatUtc } from './format';
import { Bar, InfoIcon } from './Icons';
import { useNow, useWrite, type WriteProps } from './useWrite';

const STATE_LABEL: Record<DeadlineBar['state'], string> = { passed: 'Passed', 'due-soon': 'Due soon', open: 'Open', pending: 'Not set' };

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
      <div className="hero-grid">
        <div className="gap-col">
          <GapBlock detail={detail} />
        <div className="corrective">
          <label htmlFor="corrective">Corrective measure available</label>
          <input id="corrective" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={!viewer.isAdmin || busy} />
          <button className="btn btn-small" disabled={!viewer.isAdmin || busy || !date || date === c.correctiveAvailableAt?.slice(0, 10)} onClick={() => run(() => setCorrectiveDate(detail.id, date))}>Save</button>
          {c.correctiveAvailableAt && <button className="btn btn-small" disabled={!viewer.isAdmin || busy} onClick={() => run(() => setCorrectiveDate(detail.id, null))}>Clear</button>}
          <span className="tip" title="Starts the 14-day final report deadline (shown as the start of that day, UTC)."><InfoIcon /></span>
        </div>
        </div>
        <ClockColumn
          title="Arguable clock"
          tip={clocks.arguable
            ? `The latest of internal mention, affects and exploited (here: ${PART[clocks.decidedBy ?? '']?.replace(/^an? /, '')}).`
            : `Not started yet. Still missing: ${clocks.missing.map((m) => PART[m]).join(', ')}.`}
          clock={clocks.arguable}
          now={now}
        />
        <ClockColumn
          title="Started clock"
          tip="A person confirmed awareness in FirstSeen."
          clock={clocks.started}
          now={now}
          action={!c.startedAt && (
            <button className="btn btn-primary" disabled={busy || !viewer.isAdmin} onClick={() => run(() => startAwareness(detail.id))}
              title={viewer.isAdmin ? 'Records now as the moment awareness was confirmed. This cannot be undone.' : 'Only a Jira administrator can start the clock'}>
              Start awareness clock
            </button>
          )}
        />
      </div>
    </section>
  );
}

/** The headline: how much earlier the arguable clock started, in words that stay "evidence suggests". */
function GapBlock({ detail }: { detail: CaseDetail }) {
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

function ClockColumn({ title, tip, clock, now, action }: { title: string; tip: string; clock?: Clock; now: number; action?: React.ReactNode }) {
  return (
    <div className="clock">
      <h3>{title} <span className="tip" title={tip}><InfoIcon /></span></h3>
      {clock ? (
        <>
          <p className="clock-time">{clock.approximate ? 'on or before ' : ''}{formatUtc(clock.at)}</p>
          <ul className="deadline-list">
            {deadlineBars(clock, now).map((b) => (
              <li key={b.stage} className={`deadline state-${b.state}`}>
                <div className="deadline-head">
                  <span>{b.label}</span>
                  <span className={`state-pill state-${b.state}`}>{STATE_LABEL[b.state]}</span>
                </div>
                <Bar fraction={b.elapsed} className={`state-${b.state}`} />
                <div className="deadline-meta">
                  {b.dueAt && b.remainingMs !== undefined ? <>{formatUtc(b.dueAt)} · {formatRemaining(b.remainingMs)}</> : <>14 days after a fix is available</>}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="clock-time muted">not started</p>
      )}
      {action}
    </div>
  );
}
