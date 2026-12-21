/**
 * The overview for a manager (goal G-22.3): one sentence for all open cases, a few counts, and
 * a wall of small clocks, worst first. Each clock opens its case. The numbers come from
 * src/core/overview.ts; nothing new is stored.
 */
import { formatDuration, formatDurationLong } from '../../../src/core/duration';
import { overview } from '../../../src/core/overview';
import type { CaseSummary } from '../../../src/resolvers/types';
import { MiniDial } from './Dial';

const STATE_WORDS = { late: 'Past 24 hours', inTime: 'Within 24 hours', waiting: 'No clock yet' } as const;

export function Overview({ cases, now, onOpen }: { cases: CaseSummary[]; now: number; onOpen: (id: string) => void }) {
  const o = overview(cases, now);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  return (
    <div className="overview">
      <section className="ov-stage" aria-labelledby="ov-title">
        <p className="ov-kicker">All open cases · {plural(o.products, 'product', 'products')}</p>
        {o.totalSilenceMs > 0 ? (
          <>
            <h1 id="ov-title"><span className="ov-big">{formatDurationLong(o.totalSilenceMs)}</span> between the evidence and “we know”</h1>
            <p className="ov-line">
              Evidence suggests it, added up over {plural(o.open, 'open case', 'open cases')}.
              {o.longest && o.longest.state === 'late' && o.rows.filter((r) => r.silenceMs !== undefined).length > 1 && <> The longest: <strong>{o.longest.cveId}</strong> in {o.longest.productName}, {formatDurationLong(o.longest.silenceMs!)}.</>}
            </p>
          </>
        ) : (
          <h1 id="ov-title">No clock has started yet across {plural(o.open, 'open case', 'open cases')}.</h1>
        )}
        <dl className="ov-counts">
          <div className="ov-count ov-late"><dt>Past 24 hours</dt><dd>{o.late}</dd></div>
          <div className="ov-count ov-in"><dt>Within 24 hours</dt><dd>{o.inTime}</dd></div>
          <div className="ov-count"><dt>No clock yet</dt><dd>{o.waiting}</dd></div>
          <div className="ov-count ov-told"><dt>Issues FirstSeen opened</dt><dd>{o.told}</dd></div>
        </dl>
      </section>

      <section className="card ov-wall-card" aria-label="Every open case">
        <h2>Every open case, worst first</h2>
        <p className="muted small">One lap is 24 hours; red is time after it. Click a clock to open the case.</p>
        <ul className="ov-wall">
          {o.rows.map((r) => (
            <li key={r.id}>
              <button type="button" className={`ov-tile ov-tile-${r.state}`} onClick={() => onOpen(r.id)}>
                <MiniDial elapsedMs={r.silenceMs} />
                <span className="ov-tile-time">{r.silenceMs === undefined ? '—' : formatDuration(r.silenceMs)}</span>
                <span className="ov-tile-cve">{r.cveId}</span>
                <span className="ov-tile-sub">{r.productName}</span>
                <span className="ov-tile-state">{r.said ? (r.state === 'late' ? 'Said after 24 hours' : 'Said within 24 hours') : STATE_WORDS[r.state]}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
