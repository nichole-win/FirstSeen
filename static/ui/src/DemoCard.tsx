/** "Try it on this site" (goal G-10.2): choose a project and a space, press once, see a case. */
import { useEffect, useRef, useState } from 'react';
import type { DemoTargets } from '../../../src/resolvers/demo';
import { createDemo, getDemoTargets, getScanProgress } from './api';

/** `bare`: the card is already inside another one, so draw no frame and no second title. */
export function DemoCard({ onReady, bare }: { onReady: (caseId: string) => void; bare?: boolean }) {
  const [targets, setTargets] = useState<DemoTargets>();
  const [project, setProject] = useState('');
  const [space, setSpace] = useState('');
  const [status, setStatus] = useState<string>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearInterval(timer.current), []);

  useEffect(() => {
    getDemoTargets()
      .then((t) => { setTargets(t); setProject(t.projects[0]?.key ?? ''); setSpace(t.spaces[0]?.key ?? ''); })
      .catch((e) => setError(String(e).replace(/^Error: /, '')));
  }, []);

  const run = async () => {
    setBusy(true); setError(undefined); setStatus('Creating one page, one issue and one comment…');
    try {
      const r = await createDemo(project, space);
      if (!r.ok) { setError(r.error); setStatus(undefined); setBusy(false); return; }
      setStatus('Scanning what was just created…');
      window.clearInterval(timer.current);
      timer.current = window.setInterval(async () => {
        const p = await getScanProgress(r.productKey).catch(() => null);
        if (!p || p.status === 'running') return;
        window.clearInterval(timer.current);
        setBusy(false);
        if (p.status === 'done' && p.counts.cases > 0) onReady(r.caseId);
        // Jira's search can lag a few seconds behind a new issue.
        else setStatus('The scan finished without a case yet. Jira may still be indexing the new issue: wait a minute and press the button again.');
      }, 2000);
    } catch (e) {
      setError(String(e).replace(/^Error: /, '')); setStatus(undefined); setBusy(false);
    }
  };

  const nothing = targets && !targets.confluenceProblem && (targets.projects.length === 0 || targets.spaces.length === 0);
  return (
    <section className={bare ? 'demo-bare' : 'card demo-card'} aria-label="Try it on this site">
      {!bare && <h2>Try it on this site, in about a minute</h2>}
      <p>
        FirstSeen creates <strong>one parts-list page, one issue and one comment</strong>, all labelled “safe to delete”, then scans
        them. You get several real cases, some with a 24-hour clock running now. Nothing else is changed, and nothing is created until you press the button.
      </p>
      <div className="demo-row">
        <label>Jira project
          <select value={project} onChange={(e) => setProject(e.target.value)} disabled={!targets || busy}>
            {targets?.projects.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.key})</option>)}
          </select>
        </label>
        <label>Confluence space
          <select value={space} onChange={(e) => setSpace(e.target.value)} disabled={!targets || busy}>
            {targets?.spaces.map((s) => <option key={s.key} value={s.key}>{s.name} ({s.key})</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-primary btn-large" disabled={!project || !space || busy} onClick={run}>{busy ? 'Working…' : 'Create the demo'}</button>
      </div>
      {targets?.confluenceProblem && <p role="alert" className="errors">{targets.confluenceProblem}</p>}
      {nothing && <p className="muted">The demo needs at least one Jira project and one Confluence space. Create them, then reopen this page.</p>}
      {status && <p role="status" className="muted">{status}</p>}
      {error && <p role="alert" className="errors">{error}</p>}
    </section>
  );
}
