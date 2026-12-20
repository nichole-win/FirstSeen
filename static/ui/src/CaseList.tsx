import { MiniDial } from './Dial';
import { useMemo, useState } from 'react';
import { caseTask } from '../../../src/core/caseTask';
import { orderCases } from '../../../src/core/pickCase';
import { listElapsed } from '../../../src/core/windings';
import type { CaseSummary } from '../../../src/resolvers/types';

type Filter = 'open' | 'archived';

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
            const task = caseTask({ arguable: c.arguable, started: c.started, missing: c.missing ?? [], unreviewed: c.unreviewed, submissions: c.submissions }, now);
            return (
              <li key={c.id}>
                <button className={c.id === selected ? 'case-item active' : 'case-item'} aria-current={c.id === selected} onClick={() => onSelect(c.id)}>
                  <MiniDial elapsedMs={listElapsed(c, now)} />
                  <span className="case-item-words">
                  <span className="case-item-top"><strong>{task.text}</strong>{task.time && <span className={`case-time case-${task.tone}`}>{task.time}</span>}</span>
                  <span className="case-item-sub">{c.cveId} · {c.productName}</span>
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
