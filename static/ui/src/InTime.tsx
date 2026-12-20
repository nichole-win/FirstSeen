import { alertText, wouldHaveTold } from '../../../src/core/alert';
import { formatDurationLong } from '../../../src/core/duration';
import type { CaseDetail } from '../../../src/resolvers/types';
import { BellIcon } from './Icons';

const DAY = 24 * 3_600_000;

/**
 * The other ending of the story (goal G-18.1): what would have happened with FirstSeen watching.
 * Only shown when the 24 hours were missed and alerts are not on, and it can show the very issue.
 */
export function InTime({ detail, now, onSetup }: { detail: CaseDetail; now: number; onSetup?: () => void }) {
  const told = wouldHaveTold(detail.clocks);
  const lateBy = told ? (detail.clocks.started ? Date.parse(detail.clocks.started.at) : now) - Date.parse(told.at) - DAY : 0;
  if (!told || lateBy <= 0 || detail.alertsOn || detail.alertIssue) return null;
  // The issue as it would have read a moment after the evidence was complete.
  const issue = alertText({ cveId: detail.cveId, productName: detail.productName, arguable: detail.clocks.arguable }, Date.parse(told.at));
  return (
    <div className="in-time" data-tour="in-time">
      <span className="in-time-bell"><BellIcon /></span>
      <div>
        <p>
          <strong>With FirstSeen watching:</strong> a Jira issue {told.within === 'minutes' ? 'minutes after the evidence lined up, with almost 24 hours left' : 'within a day of the public listing'}.
          {' '}Not {formatDurationLong(lateBy)} late.
          {onSetup && <> <button type="button" className="link-btn" onClick={onSetup}>Turn on alerts</button></>}
        </p>
        <details>
          <summary>See that issue</summary>
          <div className="issue-preview">
            <strong>{issue.summary}</strong>
            {issue.lines.map((l) => <p key={l}>{l}</p>)}
          </div>
        </details>
      </div>
    </div>
  );
}
