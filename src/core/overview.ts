/**
 * The overview for a manager (goal G-22.3): every open case at once, as one sentence and a
 * wall of small clocks.
 *
 * Pure code: `now` is injected. It counts only what the case list already holds.
 *
 * "Silence" is the time from the arguable clock (all three facts on record) until someone said
 * "we know", or until now if nobody has. It is the same gap the case view shows, summed. Like
 * every FirstSeen figure it is what the evidence suggests, not a legal finding.
 */
import type { Clock } from './clocks';

const DAY = 24 * 3_600_000;

export interface OverviewCase {
  id: string;
  cveId: string;
  productName: string;
  archived?: boolean;
  arguable?: Clock;
  startedAt?: string;
  /** The Jira issue FirstSeen opened for this case. */
  alertIssue?: string;
}

/** late: silence went past 24 hours. inTime: a clock, still within or said within 24 hours. waiting: no clock yet. */
export type OverviewState = 'late' | 'inTime' | 'waiting';

export interface OverviewRow {
  id: string;
  cveId: string;
  productName: string;
  state: OverviewState;
  /** Absent when no clock has started. */
  silenceMs?: number;
  /** Someone has said "we know". */
  said: boolean;
}

export interface Overview {
  open: number;
  late: number;
  inTime: number;
  waiting: number;
  /** Sum of the silence of every open case with a clock. */
  totalSilenceMs: number;
  /** The longest single silence, for the headline's second line. */
  longest?: OverviewRow;
  /** Issues FirstSeen opened. */
  told: number;
  products: number;
  /** Worst first: late by silence, then in time by silence, then waiting by CVE. */
  rows: OverviewRow[];
}

export function overview(cases: OverviewCase[], now: number): Overview {
  const rows: OverviewRow[] = cases
    .filter((c) => !c.archived)
    .map((c) => {
      const said = !!c.startedAt;
      if (!c.arguable) return { id: c.id, cveId: c.cveId, productName: c.productName, state: 'waiting' as const, said };
      const end = c.startedAt ? Date.parse(c.startedAt) : now;
      const silenceMs = Math.max(0, end - Date.parse(c.arguable.at));
      return { id: c.id, cveId: c.cveId, productName: c.productName, state: silenceMs > DAY ? ('late' as const) : ('inTime' as const), silenceMs, said };
    });
  const rank: Record<OverviewState, number> = { late: 0, inTime: 1, waiting: 2 };
  rows.sort((a, b) => rank[a.state] - rank[b.state] || (b.silenceMs ?? 0) - (a.silenceMs ?? 0) || a.cveId.localeCompare(b.cveId));
  const count = (s: OverviewState) => rows.filter((r) => r.state === s).length;
  const open = cases.filter((c) => !c.archived);
  return {
    open: rows.length,
    late: count('late'),
    inTime: count('inTime'),
    waiting: count('waiting'),
    totalSilenceMs: rows.reduce((sum, r) => sum + (r.silenceMs ?? 0), 0),
    ...(rows[0]?.silenceMs !== undefined ? { longest: rows[0] } : {}),
    told: open.filter((c) => c.alertIssue).length,
    products: new Set(open.map((c) => c.productName)).size,
    rows,
  };
}
