/**
 * The data the resolver sends to the Custom UI. Plain JSON only (no Dates, no
 * functions), because it crosses the iframe boundary through `invoke`.
 * The UI imports these as TYPES only, so no server code ends up in the browser bundle.
 */
import type { Clock, ClockPart, ClockResult } from '../core/clocks';
import type { LadderStatus } from '../core/ladder';
import type { Packet } from '../core/packet';
import type { Case, Evidence, Product } from '../core/types';
import type { ScanProgress } from '../scan/scanner';

export type { Packet, ScanProgress, Product };

/** One row of the case list. */
export interface CaseSummary {
  /** `<productKey>:<cveId>` */
  id: string;
  productKey: string;
  productName: string;
  cveId: string;
  status: Case['status'];
  /** Milliseconds between the arguable and started clocks, if both exist. */
  gapMs?: number;
  /** Highest ladder rung reached. */
  rung: LadderStatus['rung'];
  startedAt?: string;
  /** Hidden from the default list (an administrator archived it). */
  archived?: boolean;
  /** The two clocks, so the list can show deadline states without loading every case. */
  arguable?: Clock;
  started?: Clock;
  /** Stages a person marked as submitted. */
  submissions?: Case['submissions'];
  /** Affects/exploited evidence nobody has accepted or rejected yet ("awaiting review"). */
  unreviewed: number;
  /** What the arguable clock still needs, so the list can name the next task. */
  missing?: ClockPart[];
  /** The Jira issue FirstSeen opened for this case. */
  alertIssue?: string;
}

/** Everything the case view needs. */
export interface CaseDetail extends CaseSummary {
  case: Case;
  product: Product;
  clocks: ClockResult;
  ladder: LadderStatus;
  evidence: Evidence[];
  /** FirstSeen opens Jira issues by itself for this product. Absent on samples. */
  alertsOn?: boolean;
}

export interface CasesResponse {
  disclaimer: string;
  /** What the person using the app may do. */
  viewer: { isAdmin: boolean; accountId?: string };
  products: Product[];
  cases: CaseSummary[];
  /** Products whose alerts are on, and the project new issues go to (G-22.1 "Get started"). */
  alerts: { productKey: string; projectKey: string }[];
}

/** What the Jira issue panel shows for one tracked CVE (goal G-7.9). */
export interface PanelCase {
  id: string;
  cveId: string;
  productName: string;
  gapMs?: number;
  arguable?: Clock;
  started?: Clock;
  submissions?: Case['submissions'];
  /** Evidence nobody has accepted or rejected yet. */
  unreviewed: number;
}

export interface IssuePanelResponse {
  cases: PanelCase[];
}

export interface CaseResponse {
  detail: CaseDetail | null;
}
