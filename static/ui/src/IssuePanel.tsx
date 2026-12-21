import { useEffect, useState } from 'react';
import { router, view } from '@forge/bridge';
import { deadlineBars, msSince } from '../../../src/core/deadlines';
import type { PanelCase } from '../../../src/resolvers/types';
import { Dial } from './Dial';
import { getIssuePanel, getPagePanel } from './api';
import { dialWords } from '../../../src/core/windings';
import { formatDuration, formatUtc } from './format';
import { useNow } from './useWrite';

const STATE_LABEL = { passed: 'Passed', 'due-soon': 'Due soon', open: 'Open', pending: 'Not set', submitted: 'Submitted' } as const;
const REPORT: Record<string, string> = { ew24: '24-hour report', notif72: '72-hour report', final14: 'Final report' };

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
        {c.unreviewed > 0 && <span className="badge badge-amber" title="Proof nobody has accepted or rejected yet.">{c.unreviewed} to check</span>}
      </div>
      <div className="panel-story">
      <div className="panel-dial"><Dial elapsedMs={c.arguable && Math.max(c.gapMs ?? waiting ?? 0, 0)} saved={c.gapMs !== undefined && c.gapMs <= 0} words={c.gapMs !== undefined && c.gapMs <= 0 ? { value: 'In time', label: '' } : c.gapMs !== undefined ? dialWords(c.gapMs, true) : c.arguable ? undefined : { value: 'No', label: 'clock yet' }} label="One lap is 24 hours." /></div>
      {/* One sentence a newcomer can follow, then the two dates it is made of. */}
      <p className="panel-gap">
        {hasGap
          ? c.gapMs! > 0
            ? <><span className="panel-gap-value">{formatDuration(c.gapMs!)}</span> passed between when you could have known and when someone said so.</>
            : <>Someone said so <span className="panel-gap-value gap-none">{formatDuration(-c.gapMs!)}</span> before the evidence alone would show it.</>
          : waiting !== undefined
            ? <><span className="panel-gap-value">{formatDuration(waiting)}</span> since you could have known. Nobody has said “we know” yet.</>
            : <span className="muted">Not enough proof yet to date this.</span>}
      </p>
      </div>
      <dl className="panel-clocks">
        <dt>Could have known</dt><dd>{c.arguable ? formatUtc(c.arguable.at) : 'no date yet'}</dd>
        <dt>Someone said so</dt><dd>{c.started ? formatUtc(c.started.at) : 'nobody has yet'}</dd>
      </dl>
      {c.arguable && (
        <ul className="panel-pills" aria-label="Report deadlines, counted from when you could have known">
          {deadlineBars(c.arguable, now, c.submissions).map((b) => (
            <li key={b.stage}><span className="small">{REPORT[b.stage]}</span> <span className={`state-pill state-${b.state}`}>{STATE_LABEL[b.state]}</span></li>
          ))}
        </ul>
      )}
      {canOpen && <button className="btn btn-small btn-primary" onClick={() => openFirstSeen(c.id)}>Open in FirstSeen</button>}
    </section>
  );
}
