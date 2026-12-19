import { useEffect, useState } from 'react';
import { router, view } from '@forge/bridge';
import { deadlineBars, msSince } from '../../../src/core/deadlines';
import type { PanelCase } from '../../../src/resolvers/types';
import { getIssuePanel, getPagePanel } from './api';
import { formatDuration, formatUtc } from './format';
import { useNow } from './useWrite';

const STATE_LABEL = { passed: 'Passed', 'due-soon': 'Due soon', open: 'Open', pending: 'Not set', submitted: 'Submitted' } as const;
const SHORT_LABEL: Record<string, string> = { ew24: '24 h', notif72: '72 h', final14: 'Final' };

/** Open FirstSeen's own page, straight on the case when one is given. */
function openFirstSeen(caseId?: string) {
  void router
    .navigate({ target: 'module', moduleKey: 'firstseen-page', ...(caseId ? { path: `/case/${encodeURIComponent(caseId)}` } : {}) })
    .catch(() => undefined);
}

/**
 * The panel on a Jira issue (goal G-7.9b), also the popup of the Confluence byline item (G-8.2). If the issue cites a tracked CVE it shows both
 * clocks, the gap and the three deadline pills, with a link to the case. Otherwise a short
 * "nothing tracked here" line. Read-only: all changes happen on the FirstSeen page.
 */
export function IssuePanel() {
  const [cases, setCases] = useState<PanelCase[]>();
  const [error, setError] = useState<string>();
  // On a Confluence page (the byline popup) the FirstSeen page lives in Jira, so no link.
  const [onPage, setOnPage] = useState(false);
  const now = useNow();

  useEffect(() => {
    view
      .getContext()
      .then((ctx) => {
        const ext = (ctx as { extension?: { issue?: { key?: string }; content?: { id?: string } } }).extension;
        if (ext?.content?.id) {
          setOnPage(true);
          return getPagePanel(String(ext.content.id));
        }
        if (!ext?.issue?.key) throw new Error('This panel only works on a Jira issue or a Confluence page.');
        return getIssuePanel(ext.issue.key);
      })
      .then((r) => setCases(r.cases))
      .catch((e) => setError(String(e).replace(/^Error: /, '')));
  }, []);

  if (error) return <p className="muted panel-note" role="alert">FirstSeen could not load: {error}</p>;
  if (!cases) return <p className="muted panel-note">Checking this {onPage ? 'page' : 'issue'}…</p>;
  if (cases.length === 0) {
    return (
      <div className="panel panel-empty">
        <p className="muted">No tracked CVE is cited in this {onPage ? 'page' : 'issue'}.</p>
        {!onPage && <button className="btn btn-small" onClick={() => openFirstSeen()}>Open FirstSeen</button>}
      </div>
    );
  }
  return (
    <div className="panel">
      {cases.map((c) => <PanelCaseView key={c.id} c={c} now={now} canOpen={!onPage} />)}
      <p className="muted small">Evidence suggests, it is not a legal determination.{onPage && ' Open FirstSeen from the Jira Apps menu to act on a case.'}</p>
    </div>
  );
}

function PanelCaseView({ c, now, canOpen }: { c: PanelCase; now: number; canOpen: boolean }) {
  const hasGap = c.gapMs !== undefined && c.arguable;
  const waiting = !c.started && c.arguable ? msSince(c.arguable.at, now) : undefined;
  return (
    <section className="panel-case" aria-label={c.cveId}>
      <div className="panel-top">
        <strong>{c.cveId}</strong>
        <span className="muted"> · {c.productName}</span>
        {c.unreviewed > 0 && <span className="badge badge-amber" title="Evidence nobody has accepted or rejected yet.">{c.unreviewed} to review</span>}
      </div>
      <div className="panel-gap">
        {hasGap
          ? <><span className={c.gapMs! > 0 ? 'panel-gap-value' : 'panel-gap-value gap-none'}>{formatDuration(Math.abs(c.gapMs!))}</span> <span className="muted small">{c.gapMs! > 0 ? 'gap: arguable clock began earlier' : 'started before the arguable clock'}</span></>
          : waiting !== undefined
            ? <><span className="panel-gap-value">{formatDuration(waiting)}</span> <span className="muted small">since the arguable clock; awareness clock not started</span></>
            : <span className="muted">Gap: {c.arguable ? 'pending (awareness not started)' : 'not started'}</span>}
      </div>
      <dl className="panel-clocks">
        <dt>Arguable</dt><dd>{c.arguable ? formatUtc(c.arguable.at) : 'not started'}</dd>
        <dt>Started</dt><dd>{c.started ? formatUtc(c.started.at) : 'not started'}</dd>
      </dl>
      {c.arguable && (
        <ul className="panel-pills" aria-label="Deadlines of the arguable clock">
          {deadlineBars(c.arguable, now, c.submissions).map((b) => (
            <li key={b.stage}><span className="small">{SHORT_LABEL[b.stage]}</span> <span className={`state-pill state-${b.state}`}>{STATE_LABEL[b.state]}</span></li>
          ))}
        </ul>
      )}
      {canOpen && <button className="btn btn-small btn-primary" onClick={() => openFirstSeen(c.id)}>Open in FirstSeen</button>}
    </section>
  );
}
