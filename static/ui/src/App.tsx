import { useEffect, useState } from 'react';
import type { CaseResponse, CasesResponse, CaseSummary } from '../../../src/resolvers/types';
import { getCase, getCases } from './api';
import { CaseView } from './CaseView';
import { formatDuration } from './format';

/** Load the case list, then the first case; the user can pick another row. */
export function App() {
  const [list, setList] = useState<CasesResponse>();
  const [selected, setSelected] = useState<string>();
  const [detail, setDetail] = useState<CaseResponse>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    getCases()
      .then((res) => {
        setList(res);
        setSelected((current) => current ?? res.cases[0]?.id);
      })
      .catch((e) => setError(String(e)));
  }, []);

  useEffect(() => {
    if (!selected) return;
    getCase(selected)
      .then(setDetail)
      .catch((e) => setError(String(e)));
  }, [selected]);

  if (error) return <main className="page"><div className="card error" role="alert">Could not load FirstSeen: {error}</div></main>;
  if (!list) return <main className="page"><p className="muted">Loading…</p></main>;

  return (
    <main className="page">
      <header className="topbar">
        <h1>FirstSeen</h1>
        <span className="subtitle">When did we first have evidence of an exploited vulnerability?</span>
        {list.fixture && <span className="badge badge-fixture" title="Storage is not wired yet; this is built-in demo data.">Preview fixture data</span>}
      </header>

      <section className="card" aria-label="Cases">
        <h2>Cases</h2>
        {list.cases.length === 0 ? (
          <p className="muted">No cases yet.</p>
        ) : (
          <table className="cases">
            <thead>
              <tr><th>Vulnerability</th><th>Product</th><th>Highest evidence</th><th>Gap</th></tr>
            </thead>
            <tbody>
              {list.cases.map((c) => (
                <CaseRow key={c.id} c={c} active={c.id === selected} onSelect={() => setSelected(c.id)} />
              ))}
            </tbody>
          </table>
        )}
      </section>

      {detail?.detail && <CaseView detail={detail.detail} />}

      <footer className="disclaimer" role="note">{list.disclaimer}</footer>
    </main>
  );
}

function CaseRow({ c, active, onSelect }: { c: CaseSummary; active: boolean; onSelect: () => void }) {
  return (
    <tr className={active ? 'row active' : 'row'} onClick={onSelect}>
      <td><button className="link" onClick={onSelect}>{c.cveId}</button></td>
      <td>{c.company} · {c.productName}</td>
      <td><span className={`badge rung-${c.rung}`}>{c.rung.replace('_', ' ')}</span></td>
      <td>{c.gapMs === undefined ? <span className="muted">n/a</span> : <span className="badge badge-red">{formatDuration(c.gapMs)} earlier</span>}</td>
    </tr>
  );
}
