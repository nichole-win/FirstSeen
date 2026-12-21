import { useEffect, useRef, useState } from 'react';
import { keyFromName, pageIdFrom } from '../../../src/core/plainInput';
import { isStalled } from '../../../src/core/scanStalled';
import { SPACE_HINT } from '../../../src/core/product';
import type { Product, ScanProgress } from '../../../src/resolvers/types';
import { getScanProgress, saveProduct, startScan } from './api';
import { AlertsCard } from './AlertsCard';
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

const PHASE: Record<string, string> = { sbom: 'Reading your parts list', jira: 'Searching Jira', confluence: 'Searching Confluence', finish: 'Checking the public lists', done: 'Finished' };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Setup, ordered by what a person needs next. A new site sees the demo, then three short
 * questions. A site with a product sees "Scan now" first, and the settings fold away.
 */
export function SetupView({ products, isAdmin, onSaved, onScanFinished, onDemoReady }: { products: Product[]; isAdmin: boolean; onSaved: () => Promise<void> | void; onScanFinished: () => void; onDemoReady: (caseId: string) => void }) {
  // The product being edited or scanned; undefined while adding a new one.
  const [selected, setSelected] = useState<string | undefined>(products[0]?.key);
  const [form, setForm] = useState<Form>(products[0] ? toForm(products[0]) : EMPTY);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [scanError, setScanError] = useState<string>();
  const polling = useRef<number | undefined>(undefined);
  const finished = useRef(onScanFinished);
  finished.current = onScanFinished;

  const product = products.find((p) => p.key === selected);
  // A new product gets its key from its name unless the person typed one.
  const key = product ? product.key : form.key || keyFromName(form.name, products.map((p) => p.key));

  const set = (field: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = field === 'sbomPageId' ? pageIdFrom(e.target.value) : e.target.value;
    setForm({ ...form, [field]: value }); setSaved(false);
  };
  const choose = (p?: Product) => {
    setSelected(p?.key); setForm(p ? toForm(p) : EMPTY); setSaved(false); setErrors([]); setScanError(undefined);
  };

  const stopPolling = () => { if (polling.current) window.clearInterval(polling.current); polling.current = undefined; };
  useEffect(() => stopPolling, []);

  // Show the latest progress of the selected product (a scan may already be running).
  useEffect(() => {
    setProgress(null);
    if (!selected) return;
    getScanProgress(selected)
      .then((p) => {
        setProgress(p);
        // A scan started earlier (or by the daily check) may still be going: follow it.
        if (p?.status === 'running' && !isStalled(p, Date.now())) poll(selected, false);
      })
      .catch(() => undefined);
    return stopPolling;
  }, [selected]);

  /** `moveOn` shows the cases when the scan ends: only for a scan this person just started. */
  function poll(productKey: string, moveOn: boolean) {
    stopPolling();
    polling.current = window.setInterval(async () => {
      try {
        const p = await getScanProgress(productKey);
        setProgress(p);
        if (p && p.status !== 'running') { stopPolling(); if (p.status === 'done' && moveOn) finished.current(); }
      } catch (e) { stopPolling(); setScanError(String(e)); }
    }, 2000);
  }

  const scan = async (productKey: string) => {
    setScanError(undefined); setBusy(true);
    try {
      await startScan(productKey);
      setProgress(await getScanProgress(productKey));
      poll(productKey, true);
    } catch (e) { setScanError(String(e).replace(/^Error: /, '')); } finally { setBusy(false); }
  };

  const save = async () => {
    const isNew = !product;
    setBusy(true); setErrors([]);
    try {
      const r = await saveProduct({
        key, name: form.name, version: form.version,
        jiraProjectKeys: form.jiraProjectKeys, confluenceSpaceKeys: form.confluenceSpaceKeys,
        sbom: { pageId: form.sbomPageId },
      });
      if (!r.ok) { setErrors(r.errors); return; }
      setSaved(true);
      await onSaved();
      setSelected(r.product.key);
      if (isNew) await scan(r.product.key); // a new product is only useful once it has been scanned
    } catch (e) { setErrors([String(e).replace(/^Error: /, '')]); } finally { setBusy(false); }
  };

  const stalled = !!progress && isStalled(progress, Date.now());
  const running = progress?.status === 'running' && !stalled;
  const fields = (
    <>
      <div className="form">
        <h3>Your product</h3>
        <label>Product name<input value={form.name} onChange={set('name')} placeholder="Heatwise TH-200" disabled={!isAdmin} /></label>
        <label>Version (optional)<input value={form.version} onChange={set('version')} placeholder="2.4.0" disabled={!isAdmin} /></label>

        <h3>Where should we look?</h3>
        <label>Jira project keys<input value={form.jiraProjectKeys} onChange={set('jiraProjectKeys')} placeholder="SUP, DEV" disabled={!isAdmin} /><span className="muted">The short code in front of issue numbers, like SUP in SUP-12.</span></label>
        <label>Confluence space keys<input value={form.confluenceSpaceKeys} onChange={set('confluenceSpaceKeys')} placeholder="DOCS" disabled={!isAdmin} /><span className="muted">{SPACE_HINT}</span></label>

        <h3>What is it built from?</h3>
        <label>Parts list page (optional)<input value={form.sbomPageId} onChange={set('sbomPageId')} placeholder="Paste the page address" disabled={!isAdmin} /><span className="muted">The Confluence page that holds your SBOM: a CycloneDX JSON file in a code block. Without it, FirstSeen cannot tell whether a flaw affects you.</span></label>

        {!product && (
          <details>
            <summary>Advanced</summary>
            <label>Product ID<input value={form.key} onChange={set('key')} placeholder={key || 'made from the name'} disabled={!isAdmin} /><span className="muted">Lower-case letters, digits and "-". Cannot change later.</span></label>
          </details>
        )}
      </div>
      {errors.length > 0 && <ul className="errors" role="alert">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      <div className="decide">
        <button className="btn btn-primary" disabled={!isAdmin || busy || running} onClick={save}>{product ? 'Save changes' : 'Save and scan'}</button>
        {saved && <span className="badge badge-green" role="status">Saved ✓</span>}
      </div>
    </>
  );

  return (
    <>
      {!isAdmin && <p className="card">Only a Jira administrator can change settings or run scans. You can look but not save.</p>}
      {isAdmin && products.length === 0 && <DemoCard onReady={onDemoReady} />}

      {products.length > 0 && (
        <div className="products" role="group" aria-label="Product">
          {products.map((p) => <button key={p.key} className={p.key === selected ? 'btn active' : 'btn'} aria-pressed={p.key === selected} onClick={() => choose(p)}>{p.name}</button>)}
          {isAdmin && <button className={selected ? 'btn' : 'btn active'} aria-pressed={!selected} onClick={() => choose()}>+ Add product</button>}
        </div>
      )}

      {product ? (
        <>
          <section className="card" aria-label="Scan">
            <h2>Check {product.name}</h2>
            <p className="lead">Reads your Jira and Confluence, then asks the public lists whether anything you use is being attacked. It can take a few minutes.</p>
            <button className="btn btn-primary btn-large" disabled={!isAdmin || busy || running} onClick={() => scan(product.key)}>{running ? 'Scanning…' : 'Scan now'}</button>
            {scanError && <p className="errors" role="alert">{scanError}</p>}
            {progress && <ProgressPanel p={progress} stalled={stalled} onSee={onScanFinished} />}
          </section>
          {isAdmin && <AlertsCard product={product} onChanged={onSaved} />}
          <details className="card" aria-label="Product setup" open={settingsOpen} onToggle={(e) => setSettingsOpen(e.currentTarget.open)}>
            <summary>Product settings</summary>
            {fields}
          </details>
        </>
      ) : (
        <section className="card" aria-label="Product setup">
          <h2>{products.length === 0 ? 'Or set up your own product' : 'Add a product'}</h2>
          {fields}
        </section>
      )}

      {isAdmin && products.length > 0 && (
        <details className="card">
          <summary>Try the built-in demo</summary>
          <DemoCard onReady={onDemoReady} bare />
        </details>
      )}
    </>
  );
}

function ProgressPanel({ p, stalled, onSee }: { p: ScanProgress; stalled: boolean; onSee: () => void }) {
  // A stored record from an older version may lack fields: show it raw instead of crashing.
  if (!p.counts || !p.feeds || !p.errors || !p.notes) return <pre className="muted">Unrecognised scan record: {JSON.stringify(p)}</pre>;
  const headline =
    stalled ? 'The last scan stopped before it finished. Press Scan now to try again.'
      : p.status === 'running' ? `${PHASE[p.phase] ?? p.phase}…`
      : p.status === 'failed' ? 'The scan did not finish.'
        : p.counts.cases === 0 ? 'Last scan: no cases found.' : `Last scan: ${plural(p.counts.cases, 'case')} found.`;
  return (
    <div className="progress" role="status" aria-live="polite">
      <p className="progress-headline">{headline}</p>
      <p className="muted small">Read {plural(p.counts.issues, 'issue')} and {plural(p.counts.pages, 'page')}; kept {plural(p.counts.evidence, 'piece')} of proof.</p>
      {p.status === 'done' && p.counts.cases > 0 && <button className="btn" onClick={onSee}>See the cases</button>}
      {p.errors.length > 0 && <><strong>Problems</strong><ul className="errors">{p.errors.map((e) => <li key={e}>{e}</li>)}</ul></>}
      {(p.notes.length > 0 || p.feeds.kev || p.feeds.osv) && (
        <details>
          <summary>Scan details</summary>
          {(p.feeds.kev || p.feeds.osv) && <p className="muted small">Public lists: CISA KEV {p.feeds.kev ?? '–'} · OSV {p.feeds.osv ?? '–'}</p>}
          {p.notes.length > 0 && <ul className="muted small">{p.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
        </details>
      )}
    </div>
  );
}
