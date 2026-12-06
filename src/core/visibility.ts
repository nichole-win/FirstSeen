/**
 * Viewer permission filter (goal G-3.10), pure part.
 *
 * Scans read Jira and Confluence as the app (`asApp`), so the store can hold evidence from
 * issues and pages that the PERSON now looking at a case is not allowed to open. Before
 * evidence goes to that person, anything from a source they cannot open is replaced by a
 * placeholder ("restricted source").
 *
 * What a placeholder keeps, and why (decision, Dec 2026):
 *  - id, CVE, product, kind, source type, time, precision, basis: the clocks and the ladder
 *    are facts about the CASE and are computed from the full evidence BEFORE hiding, so a
 *    hidden item still counts. Showing its time and kind is the "safe placeholder" the
 *    spec asks for; it tells the viewer that something exists, not what it says.
 *  - the decision (accepted/rejected) and who made it: so a rejected item still reads as
 *    excluded. The free-text reason is dropped, because it may quote the source.
 *  - dropped: excerpt, actor, link target (issue key, comment id, page id, url).
 * Public feeds (KEV, OSV, EUVD) and human notes have no Jira/Confluence source, so they are
 * never restricted.
 */
import type { ClockPart, ClockResult } from './clocks';
import type { Evidence } from './types';

/** Shown in place of a source the viewer cannot open. */
export const RESTRICTED_LABEL = 'Restricted source';

/** The Jira issues and Confluence pages a viewer can open, among those asked about. */
export interface Viewable {
  issueKeys: Set<string>;
  pageIds: Set<string>;
}

/** Every distinct Jira issue key and Confluence page id the evidence points to. */
export function sourcesOf(evidence: Evidence[]): { issueKeys: string[]; pageIds: string[] } {
  const issueKeys = new Set<string>();
  const pageIds = new Set<string>();
  for (const e of evidence) {
    if (e.ref.issueKey) issueKeys.add(e.ref.issueKey);
    if (e.ref.pageId) pageIds.add(e.ref.pageId);
  }
  return { issueKeys: [...issueKeys], pageIds: [...pageIds] };
}

/** True when the item points at a Jira issue or Confluence page the viewer cannot open. */
function isHidden(e: Evidence, viewable: Viewable): boolean {
  if (e.ref.issueKey && !viewable.issueKeys.has(e.ref.issueKey)) return true;
  if (e.ref.pageId && !viewable.pageIds.has(e.ref.pageId)) return true;
  return false;
}

/** The placeholder for one hidden item (see the file comment for what stays). */
function placeholder(e: Evidence): Evidence {
  const { excerpt: _excerpt, actor: _actor, ref: _ref, assessment, ...kept } = e;
  return {
    ...kept,
    ref: { url: '' },
    restricted: true,
    ...(assessment ? { assessment: { ...assessment, reason: '' } } : {}),
  };
}

/**
 * The evidence as this viewer may see it. Same order, same length. If the permission lookup
 * failed, pass empty sets: everything from Jira or Confluence is then hidden (fail closed).
 */
export function restrictEvidence(evidence: Evidence[], viewable: Viewable): Evidence[] {
  return evidence.map((e) => (isHidden(e, viewable) ? placeholder(e) : e));
}

/** `clocks.firsts` holds whole evidence objects: swap in the restricted copies (by id). */
export function redactClocks(clocks: ClockResult, restricted: Evidence[]): ClockResult {
  const byId = new Map(restricted.map((e) => [e.id, e]));
  const firsts: ClockResult['firsts'] = {};
  for (const [part, e] of Object.entries(clocks.firsts) as [ClockPart, Evidence][]) firsts[part] = byId.get(e.id) ?? e;
  return { ...clocks, firsts };
}
