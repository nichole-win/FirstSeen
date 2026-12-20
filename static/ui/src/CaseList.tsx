import { useMemo, useState } from 'react';
import { deadlineBars, passedCount } from '../../../src/core/deadlines';
import { orderCases } from '../../../src/core/pickCase';
import type { CaseSummary } from '../../../src/resolvers/types';
import { formatDuration } from './format';

/** The evidence ladder in plain words. */
const RUNG: Record<string, string> = { MENTIONED: 'Written down', AFFECTS_PRODUCT: 'In our product', EXPLOITED: 'Being attacked', ASSESSED: 'Reviewed' };

type Filter = 'open' | 'archived';

/** The worst state of a case's arguable clock, as a badge: what the list shows beside each case. */
function stateOf(c: CaseSummary, now: number): { text: string; className: string } {
  if (!c.arguable) return { text: 'No clock yet', className: 'badge badge-grey' };
  const bars = deadlineBars(c.arguable, now, c.submissions);
  const submitted = bars.filter((b) => b.state === 'submitted').length;
  const passed = passedCount(bars);
  if (passed > 0) return { text: `${passed} overdue`, className: 'badge badge-red' };
  if (submitted > 0 && !bars.some((b) => b.state === 'due-soon')) return { text: `${submitted} submitted`, className: 'badge badge-green' };
  if (bars.some((b) => b.state === 'due-soon')) return { text: 'Due soon', className: 'badge badge-amber' };
  return { text: 'Open', className: 'badge badge-green' };
}

/** Four real counts across the cases that are not archived. */
export function SummaryStrip({ cases, now }: { cases: CaseSummary[]; now: number }) {
  const live = cases.filter((c) => !c.archived);
  const passed = live.reduce((n, c) => n + (c.arguable ? passedCount(deadlineBars(c.arguable, now, c.submissions)) : 0), 0);
  const awaiting = live.filter((c) => c.unreviewed > 0).length;
  const biggest = Math.max(0, ...live.map((c) => c.gapMs ?? 0));
  const items = [
    { label: 'Open cases', value: String(live.length), tip: 'Cases that are not archived.' },
    { label: 'Deadlines passed', value: String(passed), tip: 'Deadlines of the arguable clock that are behind us and not marked as submitted.' },
    { label: 'Awaiting review', value: String(awaiting), tip: 'Cases with affects or exploited evidence nobody has accepted or rejected yet.' },
    { label: 'Largest gap', value: biggest > 0 ? formatDuration(biggest) : 'none', tip: 'The biggest gap between the arguable and the started clock.' },
  ];
  return (
    <section className="kpis" aria-label="Summary">
      {items.map((i) => (
        <div key={i.label} className="kpi" title={i.tip}>
          <div className="kpi-value">{i.value}</div>
          <div className="kpi-label">{i.label}</div>
        </div>
      ))}
    </section>
  );
}

/** The case list: filter (open / archived), text search, one button per case. */
export function CaseList({ cases, selected, onSelect, now, empty, onPreview }: { cases: CaseSummary[]; selected?: string; onSelect: (id: string) => void; now: number; empty: React.ReactNode; onPreview?: () => void }) {
  const [filter, setFilter] = useState<Filter>('open');
  const [query, setQuery] = useState('');
  const archivedCount = cases.filter((c) => c.archived).length;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orderCases(cases.filter((c) => (filter === 'archived' ? c.archived : !c.archived) && (!q || `${c.cveId} ${c.productName}`.toLowerCase().includes(q))));
  }, [cases, filter, query]);

  return (
    <section className="card case-list" aria-label="Cases">
      {/* A filter and a search box are clutter until there is something to filter. */}
      {archivedCount > 0 && (
  <div className="seg" role="group" aria-label="Filter cases">
          <button className={filter === 'open' ? 'seg-btn active' : 'seg-btn'} aria-pressed={filter === 'open'} onClick={() => setFilter('open')}>Open ({cases.length - archivedCount})</button>
          <button className={filter === 'archived' ? 'seg-btn active' : 'seg-btn'} aria-pressed={filter === 'archived'} onClick={() => setFilter('archived')}>Archived ({archivedCount})</button>
        </div>
      )}
      {cases.length > 4 && <input className="search" type="search" aria-label="Search cases" placeholder="Search CVE or product" value={query} onChange={(e) => setQuery(e.target.value)} />}
      {cases.length === 0 ? empty : shown.length === 0 ? (
        <p className="muted small">{query ? 'No case matches your search.' : filter === 'archived' ? 'Nothing is archived.' : 'No open cases. Restore one from Archived.'}</p>
      ) : (
        <ul className="case-items">
          {shown.map((c) => {
            const s = stateOf(c, now);
            return (
              <li key={c.id}>
                <button className={c.id === selected ? 'case-item active' : 'case-item'} aria-current={c.id === selected} onClick={() => onSelect(c.id)}>
                  <span className="case-item-top"><strong>{c.cveId}</strong><span className={s.className}>{s.text}</span></span>
                  <span className="case-item-sub">{c.productName}</span>
                  <span className="case-item-meta">
                    <span className={`badge rung-${c.rung}`}>{RUNG[c.rung] ?? c.rung}</span>
                    {c.gapMs !== undefined
                      ? <span className="badge badge-red">{c.gapMs > 0 ? `${formatDuration(c.gapMs)} gap` : 'no gap'}</span>
                      : <span className="muted small">{c.startedAt ? 'n/a' : 'nobody has said so'}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {cases.length > 0 && onPreview && <button className="link-btn small" onClick={onPreview} title="A made-up case, read-only and stored nowhere.">Preview sample case</button>}
    </section>
  );
}
