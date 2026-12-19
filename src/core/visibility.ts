/**
 * Viewer permission filter (goal G-3.10), pure part.
 *
 * Scans read Jira and Confluence as the app (`asApp`), so the store can hold evidence from
 * issues and pages that the PERSON now looking at a case is not allowed to open. Before
 * evidence goes to that person, anything from a source they cannot open is replaced by a
 * placeholder ("restricted source").
 *
 * What a placeholder keeps, and why (decision, Dec 2026):
 *  - CVE, product, kind, source type, time, precision, basis: the clocks and the ladder
 *    are facts about the CASE and are computed from the full evidence BEFORE hiding, so a
 *    hidden item still counts. Showing its time and kind is the "safe placeholder" the
 *    spec asks for; it tells the viewer that something exists, not what it says.
 *  - the decision (accepted/rejected) and who made it: so a rejected item still reads as
 *    excluded. The free-text reason is dropped, because it may quote the source.
 *  - the id becomes an opaque hash (`opaqueId`): the real id spells out the issue key or page id.
 *  - dropped: excerpt, actor, link target (issue key, comment id, page id, url).
 * Public feeds (KEV, OSV, EUVD) and human notes have no Jira/Confluence source, so they are
 * never restricted.
 */
import type { ClockPart, ClockResult } from './clocks';
import { sha256Hex } from './sha256';
import type { Evidence } from './types';

/** Shown in place of a source the viewer cannot open. */
export const RESTRICTED_LABEL = 'Restricted source';

/** Prefix of an opaque id. Real evidence ids never start with it (they start with a product key and source). */
export const OPAQUE_PREFIX = 'restricted-';

/**
 * A stand-in for an evidence id that hides the source. Evidence ids are readable and contain the
 * Jira issue key or Confluence page id (see `evidenceId` in ladder.ts), so a placeholder must not
 * keep one. The stand-in is a hash of the real id: stable (same item, same stand-in, so the UI
 * and the audit file stay consistent), unique per item, and not reversible. Idempotent.
 */
export function opaqueId(id: string): string {
  return id.startsWith(OPAQUE_PREFIX) ? id : `${OPAQUE_PREFIX}${sha256Hex(id).slice(0, 16)}`;
}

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
  const { excerpt: _excerpt, actor: _actor, actorId: _actorId, ref: _ref, assessment, ...kept } = e;
  return {
    ...kept,
    id: opaqueId(e.id),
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

/**
 * `clocks.firsts` holds whole evidence objects: swap in the restricted copies. `original` and
 * `restricted` are the same list before and after `restrictEvidence` (same order), because the
 * placeholder's id differs from the original's.
 */
export function redactClocks(clocks: ClockResult, original: Evidence[], restricted: Evidence[]): ClockResult {
  const byId = new Map(original.map((e, i) => [e.id, restricted[i]!]));
  const firsts: ClockResult['firsts'] = {};
  for (const [part, e] of Object.entries(clocks.firsts) as [ClockPart, Evidence][]) firsts[part] = byId.get(e.id) ?? e;
  return { ...clocks, firsts };
}
