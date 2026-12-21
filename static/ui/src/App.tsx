import { useCallback, useEffect, useState, useRef } from 'react';
import { view } from '@forge/bridge';
import type { CaseDetail, CasesResponse } from '../../../src/resolvers/types';
import { getCase, getCases, getSiteUrl } from './api';
import { CaseView } from './CaseView';
import { CaseList } from './CaseList';
import { useNow } from './useWrite';
import { SetupView } from './SetupView';
import { Opening } from './Opening';
import { Tour } from './Tour';
import { Overview } from './Overview';
import { Start, remember } from './Start';
import { startPlan } from '../../../src/core/gettingStarted';
import { pickCase } from '../../../src/core/pickCase';
import { sampleDetail } from '../../../src/resolvers/sample';

type Tab = 'cases' | 'overview' | 'setup';

/** Shell: tabs for Cases and Setup, the case list, and the selected case. */
export function App() {
  const [tab, setTab] = useState<Tab>('cases');
  const [list, setList] = useState<CasesResponse>();
  const [selected, setSelected] = useState<string>();
  const [detail, setDetail] = useState<CaseDetail | null>();
  const [siteUrl, setSiteUrl] = useState<string>();
  const [error, setError] = useState<string>();
  const now = useNow();
  // The read-only sample case (G-7.10): built in the browser, never stored.
  const [sample, setSample] = useState<CaseDetail>();
  const [touring, setTouring] = useState(false);
  // "Get started" (G-22.1): whether this browser opened the sample, and whether the list was closed.
  const [sawSample, setSawSample] = useState(() => remember.get('sawSample'));
  const [startClosed, setStartClosed] = useState(() => remember.get('startClosed'));
  useEffect(() => {
    if (sample && !sawSample) { remember.set('sawSample', true); setSawSample(true); }
  }, [sample, sawSample]);
  // A fresh install opens on the sample once, so the first screen shows what the app is for.
  const greeted = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const res = await getCases();
      setList(res);
      if (!greeted.current) {
        greeted.current = true;
        if (res.cases.length === 0 && res.products.length === 0) setSample(sampleDetail());
      }
      setSelected((current) => (current && res.cases.some((c) => c.id === current) ? current : pickCase(res.cases, Date.now())));
      setError(undefined);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  // A link from the Jira issue panel arrives as /case/<id>: select that case.
  useEffect(() => {
    view.createHistory()
      .then((h) => {
        const m = /\/case\/([^/]+)$/.exec(h.location.pathname);
        if (m?.[1]) setSelected(decodeURIComponent(m[1]));
      })
      .catch(() => undefined);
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

  const plan = list && startPlan({ sawSample, products: list.products, cases: list.cases, alerts: list.alerts ?? [] });
  const showStart = !!plan?.next && !sample;
  const setClosed = (closed: boolean) => { remember.set('startClosed', closed); setStartClosed(closed); };

  if (!list && !error) return <main className="page"><p className="muted">Loading…</p></main>;

  return (
    <main className="page">
      {touring && sample && tab === 'cases' && <Tour onClose={() => setTouring(false)} />}
      <nav className="tabs" aria-label="Sections">
        <button className={tab === 'cases' && !sample ? 'tab active' : 'tab'} onClick={() => { setSample(undefined); setTab('cases'); }}>Cases</button>
        {/* For a manager (G-22.3): all open cases at once. Only once there is something to add up. */}
        {list && list.cases.some((c) => !c.archived) && <button className={tab === 'overview' && !sample ? 'tab active' : 'tab'} onClick={() => { setSample(undefined); setTab('overview'); }}>Overview</button>}
        <button className={tab === 'setup' ? 'tab active' : 'tab'} onClick={() => { setSample(undefined); setTab('setup'); }}>Setup &amp; scan</button>
        {/* Closed, the list waits here with its count, until every step is done. */}
        {showStart && startClosed && <button className="tab tab-start" onClick={() => setClosed(false)}>Get started <span className="start-count">{plan!.doneCount}/{plan!.steps.length}</span></button>}
        {/* Always reachable (G-8.3): the read-only 3d 4h sample, from any screen, and a clean way back. */}
        <button className={sample ? 'tab tab-preview active push-right' : 'tab tab-preview push-right'} aria-pressed={!!sample}
          title="A made-up, read-only case with a 3 day 4 hour gap. Nothing is stored and it is not about your products."
          onClick={() => { if (sample) { setSample(undefined); } else { setSample(sampleDetail()); setTab('cases'); } }}>
          {sample ? '← Exit preview' : 'Preview sample'}
        </button>
      </nav>

      {error && <div className="card error" role="alert">{error} <button className="btn btn-small" onClick={() => { setError(undefined); void refresh(); }}>Retry</button></div>}

      {list && plan && showStart && !startClosed && (
        <Start
          plan={plan}
          isAdmin={list.viewer.isAdmin}
          inSetup={tab === 'setup'}
          actions={{
            openSample: () => { setSample(sampleDetail()); setTab('cases'); },
            goSetup: () => setTab('setup'),
            check: refresh,
            close: () => setClosed(true),
          }}
        />
      )}

      {list && tab === 'overview' && !sample && (
        <Overview cases={list.cases} now={now} onOpen={(id) => { setSelected(id); setTab('cases'); }} />
      )}

      {list && tab === 'setup' && (
        <SetupView
          products={list.products}
          isAdmin={list.viewer.isAdmin}
          onSaved={refresh}
          onScanFinished={() => { void refresh(); setTab('cases'); }}
          onDemoReady={(id) => { setSelected(id); void refresh(); setTab('cases'); }}
        />
      )}

      {list && tab === 'cases' && sample && (
        <div className="layout layout-single">
          <Opening
            onTour={() => setTouring(true)}
            extra={list.products.length === 0 && <button type="button" className="btn" onClick={() => { setSample(undefined); setTab('setup'); }}>Try it on this site</button>}
          >
            <CaseView detail={sample} viewer={{ isAdmin: false }} sample onChanged={() => undefined} onError={setError} />
          </Opening>
        </div>
      )}

      {list && tab === 'cases' && !sample && (
        <>
          <div className="layout">
            <CaseList
              cases={list.cases}
              selected={selected}
              onSelect={setSelected}
              now={now}
              onPreview={() => setSample(sampleDetail())}
              empty={<EmptyCases hasProducts={list.products.length > 0} goSetup={() => setTab('setup')} onPreview={() => setSample(sampleDetail())} />}
            />
            <div className="detail">
              {detail && (
                <CaseView
                  key={detail.id}
                  detail={detail}
                  viewer={list.viewer}
                  siteUrl={siteUrl}
                  onChanged={onChanged}
                  onError={setError}
                  onSetup={() => setTab('setup')}
                />
              )}
              {selected && detail === undefined && <div className="card muted">Loading the case…</div>}
              {selected && detail === null && <div className="card muted">This case no longer exists.</div>}
            </div>
          </div>
        </>
      )}

      {list && <footer className="disclaimer" role="note">{list.disclaimer}</footer>}
    </main>
  );
}

function EmptyCases({ hasProducts, goSetup, onPreview }: { hasProducts: boolean; goSetup: () => void; onPreview: () => void }) {
  return (
    <div className="empty">
      <p><strong>{hasProducts ? 'No cases yet.' : 'Nothing is set up yet.'}</strong></p>
      <p className="muted">
        {hasProducts
          ? 'A case appears when a scan finds evidence that a vulnerability affecting your product is being actively exploited. Run a scan from Setup & scan.'
          : 'Add a product and say where to look (Jira projects, Confluence spaces, the SBOM page), then run a scan.'}
      </p>
      <div className="decide">
        {/* On a fresh install the sample comes first: it shows the point with no setup. */}
        <button className={hasProducts ? 'btn' : 'btn btn-primary'} onClick={onPreview} title="Opens a made-up case with a 3 day gap so you can see the timeline, evidence and CRA packet. Nothing is stored.">{hasProducts ? 'Preview sample case' : 'See a sample case first'}</button>
        <button className={hasProducts ? 'btn btn-primary' : 'btn'} onClick={goSetup}>{hasProducts ? 'Go to Setup & scan' : 'Set up a product'}</button>
      </div>
    </div>
  );
}
