import { useCallback, useEffect, useState } from 'react';
import type { CaseDetail, CasesResponse, CaseSummary } from '../../../src/resolvers/types';
import { getCase, getCases, getSiteUrl } from './api';
import { CaseView } from './CaseView';
import { formatDuration } from './format';
import { SetupView } from './SetupView';

type Tab = 'cases' | 'setup';

/** Shell: tabs for Cases and Setup, the case list, and the selected case. */
export function App() {
  const [tab, setTab] = useState<Tab>('cases');
  const [list, setList] = useState<CasesResponse>();
  const [selected, setSelected] = useState<string>();
  const [detail, setDetail] = useState<CaseDetail | null>();
  const [siteUrl, setSiteUrl] = useState<string>();
  const [error, setError] = useState<string>();

  const refresh = useCallback(async () => {
    try {
      const res = await getCases();
      setList(res);
      setSelected((current) => (current && res.cases.some((c) => c.id === current) ? current : res.cases[0]?.id));
      setError(undefined);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    void refresh();
    void getSiteUrl().then(setSiteUrl);
  }, [refresh]);

  useEffect(() => {
    setDetail(undefined);
    if (!selected) return;
    getCase(selected)
      .then((r) => setDetail(r.detail))
      .catch((e) => setError(String(e)));
  }, [selected]);

  /** A write returned the recomputed case: show it at once, and refresh the list's gap column. */
  const onChanged = (d: CaseDetail | null) => {
    setDetail(d);
    void refresh();
  };

  if (!list && !error) return <main className="page"><p className="muted">Loading…</p></main>;

  return (
    <main className="page">
      <nav className="tabs" aria-label="Sections">
        <button className={tab === 'cases' ? 'tab active' : 'tab'} onClick={() => setTab('cases')}>Cases</button>
        <button className={tab === 'setup' ? 'tab active' : 'tab'} onClick={() => setTab('setup')}>Setup &amp; scan</button>
      </nav>

      {error && <div className="card error" role="alert">{error} <button className="btn btn-small" onClick={() => { setError(undefined); void refresh(); }}>Retry</button></div>}

      {list && tab === 'setup' && (
        <SetupView
          products={list.products}
          isAdmin={list.viewer.isAdmin}
          onSaved={refresh}
          onScanFinished={() => { void refresh(); setTab('cases'); }}
        />
      )}

      {list && tab === 'cases' && (
        <>
          <section className="card" aria-label="Cases">
            <h2>Cases</h2>
            {list.cases.length === 0 ? (
              <EmptyCases hasProducts={list.products.length > 0} goSetup={() => setTab('setup')} />
            ) : (
              <table className="cases">
                <thead><tr><th>Vulnerability</th><th>Product</th><th>Highest evidence</th><th>Gap</th></tr></thead>
                <tbody>
                  {list.cases.map((c) => <CaseRow key={c.id} c={c} active={c.id === selected} onSelect={() => setSelected(c.id)} />)}
                </tbody>
              </table>
            )}
          </section>
          {detail && (
            <CaseView
              key={detail.id}
              detail={detail}
              viewer={list.viewer}
              siteUrl={siteUrl}
              onChanged={onChanged}
              onError={setError}
            />
          )}
          {selected && detail === null && <div className="card muted">This case no longer exists.</div>}
        </>
      )}

      {list && <footer className="disclaimer" role="note">{list.disclaimer}</footer>}
    </main>
  );
}

function EmptyCases({ hasProducts, goSetup }: { hasProducts: boolean; goSetup: () => void }) {
  return (
    <div className="empty">
      <p><strong>{hasProducts ? 'No cases yet.' : 'Nothing is set up yet.'}</strong></p>
      <p className="muted">
        {hasProducts
          ? 'A case appears when a scan finds evidence that a vulnerability affecting your product is being actively exploited. Run a scan from Setup & scan.'
          : 'Add a product and say where to look (Jira projects, Confluence spaces, the SBOM page), then run a scan.'}
      </p>
      <button className="btn btn-primary" onClick={goSetup}>{hasProducts ? 'Go to Setup & scan' : 'Set up a product'}</button>
    </div>
  );
}

function CaseRow({ c, active, onSelect }: { c: CaseSummary; active: boolean; onSelect: () => void }) {
  return (
    <tr className={active ? 'row active' : 'row'} onClick={onSelect}>
      <td><button className="link" onClick={onSelect} aria-current={active}>{c.cveId}</button></td>
      <td>{c.productName}</td>
      <td><span className={`badge rung-${c.rung}`}>{c.rung.replace('_', ' ')}</span></td>
      <td>
        {c.gapMs === undefined
          ? <span className="muted">{c.startedAt ? 'n/a' : 'awareness not started'}</span>
          : <span className="badge badge-red">{c.gapMs > 0 ? `${formatDuration(c.gapMs)} earlier` : 'none'}</span>}
      </td>
    </tr>
  );
}
