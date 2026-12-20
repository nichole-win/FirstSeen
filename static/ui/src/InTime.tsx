import { alertText, wouldHaveTold } from '../../../src/core/alert';
import { formatDurationLong } from '../../../src/core/duration';
import { LAP_MS } from '../../../src/core/windings';
import type { CaseDetail } from '../../../src/resolvers/types';

export interface Ending { within: 'minutes' | 'day'; lateBy: string; issue: { summary: string; lines: string[] } }

/**
 * The other ending of the story (goals G-18.1 and G-19.1): what would have happened with
 * FirstSeen watching. Only when the 24 hours were missed and nothing was watching.
 */
export function otherEnding(detail: CaseDetail, now: number): Ending | undefined {
  const told = wouldHaveTold(detail.clocks);
  const lateBy = told ? (detail.clocks.started ? Date.parse(detail.clocks.started.at) : now) - Date.parse(told.at) - LAP_MS : 0;
  if (!told || lateBy <= 0 || detail.alertsOn || detail.alertIssue) return undefined;
  // The issue as it would have read a moment after the evidence was complete.
  const issue = alertText({ cveId: detail.cveId, productName: detail.productName, arguable: detail.clocks.arguable }, Date.parse(told.at));
  return { within: told.within, lateBy: formatDurationLong(lateBy), issue };
}

/** The issue FirstSeen would have opened, as it would have read. */
export function EndingIssue({ ending, onSetup }: { ending: Ending; onSetup?: () => void }) {
  return (
    <div className="ending-issue">
      <p className="muted small">The Jira issue FirstSeen would have opened</p>
      <strong>{ending.issue.summary}</strong>
      {ending.issue.lines.map((l) => <p key={l}>{l}</p>)}
      {onSetup && <button type="button" className="btn btn-primary" onClick={onSetup}>Turn on alerts</button>}
    </div>
  );
}
