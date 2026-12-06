/**
 * The data the resolver sends to the Custom UI. Plain JSON only (no Dates, no
 * functions), because it crosses the iframe boundary through `invoke`.
 * The UI imports these as TYPES only, so no server code ends up in the browser bundle.
 */
import type { ClockResult } from '../core/clocks';
import type { LadderStatus } from '../core/ladder';
import type { Evidence } from '../core/types';

/** One row of the case list. */
export interface CaseSummary {
  id: string;
  company: string;
  productName: string;
  cveId: string;
  /** Milliseconds between the arguable and started clocks, if both exist. */
  gapMs?: number;
  /** Highest ladder rung reached. */
  rung: LadderStatus['rung'];
}

/** Everything the case view needs. */
export interface CaseDetail extends CaseSummary {
  clocks: ClockResult;
  ladder: LadderStatus;
  evidence: Evidence[];
}

export interface CasesResponse {
  /** True while the data comes from the built-in fixture, not Forge Storage (until G-3.1b). */
  fixture: boolean;
  disclaimer: string;
  cases: CaseSummary[];
}

export interface CaseResponse {
  fixture: boolean;
  disclaimer: string;
  detail: CaseDetail | null;
}
