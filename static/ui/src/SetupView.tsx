import { useEffect, useRef, useState } from 'react';
import { SPACE_HINT } from '../../../src/core/product';
import type { Product, ScanProgress } from '../../../src/resolvers/types';
import { getScanProgress, saveProduct, startScan } from './api';
import { DemoCard } from './DemoCard';

const EMPTY = { key: '', name: '', version: '', jiraProjectKeys: '', confluenceSpaceKeys: '', sbomPageId: '' };
type Form = typeof EMPTY;

const toForm = (p: Product): Form => ({
  key: p.key,
  name: p.name,
  version: p.version ?? '',
  jiraProjectKeys: p.jiraProjectKeys.join(', '),
  confluenceSpaceKeys: p.confluenceSpaceKeys.join(', '),
  sbomPageId: p.sbom.pageId ?? '',
});

const PHASE: Record<string, string> = { sbom: 'Reading the SBOM and asking OSV', jira: 'Searching Jira', confluence: 'Searching Confluence', finish: 'Checking KEV and opening cases', done: 'Finished' };

/** Product settings, "Scan now", and live scan progress. */
export function SetupView({ products, isAdmin, onSaved, onScanFinished, onDemoReady }: { products: Product[]; isAdmin: boolean; onSaved: () => Promise<void> | void; onScanFinished: () => void; onDemoReady: (caseId: string) => void }) {
  const [form, setForm] = useState<Form>(products[0] ? toForm(products[0]) : EMPTY);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [scanError, setScanError] = useState<string>();
  const polling = useRef<number | undefined>(undefined);
  const finished = useRef(onScanFinished);
  finished.current = onScanFinished;

  const set = (field: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => { setForm({ ...form, [field]: e.target.value }); setSaved(false); };
  const known = products.some((p) => p.key === form.key);

  const stopPolling = () => { if (polling.current) window.clearInterval(polling.current); polling.current = undefined; };
  useEffect(() => stopPolling, []);

  // Show the latest progress of the selected product (a scan may already be running).
  useEffect(() => {
    if (!form.key || !known) { setProgress(null); return; }
    getScanProgress(form.key).then(setProgress).catch(() => undefined);
  }, [form.key, known]);

  const save = async () => {
    setBusy(true); setErrors([]);
    try {
      const r = await saveProduct({
        key: form.key, name: form.name, version: form.version,
        jiraProjectKeys: form.jiraProjectKeys, confluenceSpaceKeys: form.confluenceSpaceKeys,
        sbom: { pageId: form.sbomPageId },
      });
      if (r.ok) { setSaved(true); await onSaved(); } else setErrors(r.errors);
    } catch (e) { setErrors([String(e).replace(/^Error: /, '')]); } finally { setBusy(false); }
  };

  const poll = (key: string) => {
    stopPolling();
    polling.current = window.setInterval(async () => {
      try {
        const p = await getScanProgress(key);
        setProgress(p);
        if (p && p.status !== 'running') { stopPolling(); if (p.status === 'done') finished.current(); }
      } catch (e) { stopPolling(); setScanError(String(e)); }
    }, 2000);
  };

  const scan = async () => {
    setScanError(undefined); setBusy(true);
    try {
      await startScan(form.key);
      setProgress(await getScanProgress(form.key));
      poll(form.key);
    } catch (e) { setScanError(String(e).replace(/^Error: /, '')); } finally { setBusy(false); }
  };

  const running = progress?.status === 'running';
  return (
    <>
      {isAdmin && <DemoCard onReady={onDemoReady} />}
      <section className="card" aria-label="Product setup">
        <h2>Product setup</h2>
        {!isAdmin && <p className="badge badge-amber">Only a Jira administrator can change settings or run scans. You can look but not save.</p>}
        {products.length > 1 && (
          <p>Edit:{' '}
            {products.map((p) => <button key={p.key} className="link" onClick={() => { setForm(toForm(p)); setSaved(false); setErrors([]); }}>{p.name}</button>)}
            {' '}<button className="link" onClick={() => { setForm(EMPTY); setSaved(false); }}>+ new</button>
          </p>
        )}
        <div className="form">
          <label>Key<input value={form.key} onChange={set('key')} placeholder="th-200" disabled={!isAdmin || known} /><span className="muted">Lower-case letters, digits and "-". Cannot change later.</span></label>
          <label>Name<input value={form.name} onChange={set('name')} placeholder="Heatwise TH-200" disabled={!isAdmin} /></label>
          <label>Version (optional)<input value={form.version} onChange={set('version')} placeholder="2.4.0" disabled={!isAdmin} /></label>
          <label>Jira project keys<input value={form.jiraProjectKeys} onChange={set('jiraProjectKeys')} placeholder="FSDEMO" disabled={!isAdmin} /><span className="muted">Separate several with commas.</span></label>
          <label>Confluence space keys<input value={form.confluenceSpaceKeys} onChange={set('confluenceSpaceKeys')} placeholder="FSDEMO" disabled={!isAdmin} /><span className="muted">{SPACE_HINT}</span></label>
          <label>SBOM Confluence page id<input value={form.sbomPageId} onChange={set('sbomPageId')} placeholder="4128769" inputMode="numeric" disabled={!isAdmin} /><span className="muted">The number in the page URL (…/pages/<strong>4128769</strong>/…). A CycloneDX JSON SBOM in a code block.</span></label>
        </div>
        {errors.length > 0 && <ul className="errors" role="alert">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        <div className="decide">
          <button className="btn btn-primary" disabled={!isAdmin || busy} onClick={save}>Save</button>
          {saved && <span className="badge badge-green">Saved ✓</span>}
        </div>
      </section>

      <section className="card" aria-label="Scan">
        <h2>Scan</h2>
        {!known ? <p className="muted">Save the product first, then scan.</p> : (
          <>
            <p className="muted">Reads Jira issues and comments, Confluence page versions and the SBOM, then checks OSV and CISA KEV. It runs in the background and can take a few minutes.</p>
            <div className="decide">
              <button className="btn btn-primary" disabled={!isAdmin || busy || running} onClick={scan}>{running ? 'Scanning…' : 'Scan now'}</button>
            </div>
            {scanError && <p className="errors" role="alert">{scanError}</p>}
            {progress && <ProgressPanel p={progress} />}
          </>
        )}
      </section>
    </>
  );
}

function ProgressPanel({ p }: { p: ScanProgress }) {
  // A stored record from an older version may lack fields: show it raw instead of crashing.
  if (!p.counts || !p.feeds || !p.errors || !p.notes) return <pre className="muted">Unrecognised scan record: {JSON.stringify(p)}</pre>;
  return (
    <div className="progress" role="status" aria-live="polite">
      <p>
        <span className={p.status === 'done' ? 'badge badge-green' : p.status === 'failed' ? 'badge badge-red' : 'badge badge-amber'}>{p.status}</span>{' '}
        {PHASE[p.phase] ?? p.phase}
      </p>
      <p className="muted">Issues read: {p.counts.issues} · Pages read: {p.counts.pages} · Evidence items: {p.counts.evidence} · Cases: {p.counts.cases}</p>
      {(p.feeds.kev || p.feeds.osv) && <p className="muted">Feeds: KEV {p.feeds.kev ?? '–'} · OSV {p.feeds.osv ?? '–'}</p>}
      {p.errors.length > 0 && <><strong>Problems</strong><ul className="errors">{p.errors.map((e) => <li key={e}>{e}</li>)}</ul></>}
      {p.notes.length > 0 && <><strong>Notes</strong><ul className="muted">{p.notes.map((n) => <li key={n}>{n}</li>)}</ul></>}
    </div>
  );
}
