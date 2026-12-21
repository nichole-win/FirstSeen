/**
 * Shared data types for the pure core (SPEC 2.4).
 *
 * Types only: no code, no Forge imports. The store and the adapters import these
 * so that every layer agrees on what "evidence" looks like.
 */

/**
 * The rungs of the evidence ladder, lowest first:
 * MENTIONED -> AFFECTS_PRODUCT -> EXPLOITED -> ASSESSED (a human confirmed it).
 */
export type EvidenceKind = 'MENTIONED' | 'AFFECTS_PRODUCT' | 'EXPLOITED' | 'ASSESSED';

/** Where a piece of evidence came from. */
export type Source =
  | 'jira-issue'
  | 'jira-comment'
  | 'jira-desc-change'
  | 'confluence-version'
  | 'sbom'
  | 'kev'
  | 'euvd'
  | 'osv'
  | 'human';

/** `direct`: the source states it. `inferred`: we concluded it from wording. */
export type Basis = 'direct' | 'inferred';

/**
 * How exact `observedAt` is. KEV only publishes a date, so its evidence has
 * precision `day` and means "on or before this day" (SPEC 2.5, Timestamps).
 */
export type Precision = 'instant' | 'day';

/** Points back to the exact Jira or Confluence item, so the UI can link to it. */
export interface EvidenceRef {
  url: string;
  issueKey?: string;
  commentId?: string;
  /** The Jira changelog entry, for description-change evidence. */
  changeId?: string;
  pageId?: string;
  version?: number;
  /** Readable name of the source (issue summary, page title), stored by the scan. Display only; never part of the evidence id. */
  title?: string;
}

/** A human's decision about one piece of evidence. */
export interface Assessment {
  decision: 'accepted' | 'rejected';
  by: string;
  /** UTC ISO time the decision was made (set by the caller). */
  at: string;
  reason: string;
}

export interface Evidence {
  /** Stable id, see `evidenceId` in ladder.ts. Re-scanning the same item yields the same id. */
  id: string;
  /** Normalised `CVE-YYYY-NNNN`. */
  cveId: string;
  productKey: string;
  kind: EvidenceKind;
  source: Source;
  ref: EvidenceRef;
  /** UTC ISO 8601 ending in Z, taken FROM THE SOURCE SYSTEM, never from the clock. */
  observedAt: string;
  precision: Precision;
  /** Account id or display name of whoever wrote it, when known. */
  actor?: string;
  /** Atlassian account id of `actor`. Kept so the weekly personal data report can erase the name. */
  actorId?: string;
  /** Up to 240 characters around the match. */
  excerpt?: string;
  basis: Basis;
  assessment?: Assessment;
  /** Set only on what is SENT to a viewer who cannot open the source (G-3.10); never stored. */
  restricted?: boolean;
}

/** Where feed data came from for a case: "live" or the date of the snapshot used. */
export interface FeedSnapshot {
  kev: string;
  osv: string;
  euvd?: string;
}

/** A person's note that one report was sent. FirstSeen sends nothing itself. */
export interface Submission {
  /** UTC ISO time the person pressed "Mark as submitted" (not when the report was sent). */
  at: string;
  by: string;
}

/** One CVE in one product (SPEC 2.4). The clocks are computed from evidence, not stored here. */
export interface Case {
  cveId: string;
  productKey: string;
  /** A person confirmed awareness (UTC ISO). */
  startedAt?: string;
  correctiveAvailableAt?: string;
  status: 'open' | 'reported-ew' | 'reported-notif' | 'closed';
  /** Hidden from the default case list by an administrator. Nothing is deleted, and a rescan keeps it. */
  archived?: boolean;
  /** Which deadlines a person marked as submitted (a report was sent outside FirstSeen). Keyed by stage. */
  submissions?: Partial<Record<'ew24' | 'notif72' | 'final14', Submission>>;
  feedSnapshot?: FeedSnapshot;
  /**
   * Starts of the awareness clock that an administrator undid (G-21.2), oldest first. Kept so an
   * undo is never silent: the audit file and the case both show who undid which start, and when.
   */
  undoneStarts?: UndoneStart[];
}

export interface UndoneStart {
  /** The start that was undone (UTC ISO). */
  startedAt: string;
  /** When it was undone, and by which account. */
  at: string;
  by: string;
}

/** A product with digital elements and where FirstSeen looks for evidence about it. */
export interface Product {
  key: string;
  name: string;
  version?: string;
  jiraProjectKeys: string[];
  /** Confluence space keys to search (typed by an admin; no space-listing scope). */
  confluenceSpaceKeys: string[];
  /** Where the CycloneDX SBOM lives. */
  sbom: { pageId?: string; attachmentId?: string; issueKey?: string };
}
