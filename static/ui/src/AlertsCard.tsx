import { useEffect, useState } from 'react';
import type { Product } from '../../../src/resolvers/types';
import type { AlertSettings } from '../../../src/store/alertRecords';
import { getAlerts, setAlerts } from './api';
import { BellIcon } from './Icons';

/** "Be told in time" (goal G-18.1): one switch. While it is on, FirstSeen opens the Jira issue by itself. */
/** `onChanged`: the switch moved, so the page can tick "Turn on alerts" in Get started. */
export function AlertsCard({ product, onChanged }: { product: Product; onChanged?: () => void }) {
  const [alerts, setState] = useState<AlertSettings | null>();
  const [project, setProject] = useState(product.jiraProjectKeys[0] ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const say = (e: unknown) => setError(String(e).replace(/^Error: /, ''));

  useEffect(() => {
    let current = true;
    setState(undefined); setError(undefined); setProject(product.jiraProjectKeys[0] ?? '');
    getAlerts(product.key).then((r) => { if (current) setState(r.alerts ?? null); }).catch((e) => { if (current) say(e); });
    return () => { current = false; };
  }, [product]);

  const change = async (projectKey: string | null) => {
    setBusy(true); setError(undefined);
    try { setState((await setAlerts(product.key, projectKey)).alerts ?? null); onChanged?.(); } catch (e) { say(e); } finally { setBusy(false); }
  };

  return (
    <section className="card" aria-label="Alerts">
      <h2><BellIcon /> Be told in time {alerts && <span className="badge badge-green" role="status">On</span>}</h2>
      <p className="lead">When the evidence lines up, FirstSeen opens one Jira issue with the 24-hour deadline on it.</p>
      {product.jiraProjectKeys.length === 0 ? <p className="muted">Add a Jira project in Product settings first.</p>
        : alerts ? (
          <div className="decide">
            <span>New issues go to <strong>{alerts.projectKey}</strong>.</span>
            <button type="button" className="btn" disabled={busy} onClick={() => change(null)}>Turn off</button>
          </div>
        ) : (
          <div className="decide">
            {product.jiraProjectKeys.length > 1 && (
              <select value={project} onChange={(e) => setProject(e.target.value)} disabled={busy} aria-label="Project for the issues">
                {product.jiraProjectKeys.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            )}
            <button type="button" className="btn btn-primary" disabled={busy || alerts === undefined} onClick={() => change(project)}>{busy ? 'Checking…' : `Turn on for ${project}`}</button>
          </div>
        )}
      <p className="muted small">Cases already on your list get no issue. The issue is a written record too, so it counts as evidence like any other.</p>
      {alerts?.lastError && <p className="errors" role="alert">The last issue could not be created: {alerts.lastError}</p>}
      {error && <p className="errors" role="alert">{error}</p>}
    </section>
  );
}
