/**
 * The four read-only Rovo actions (goal M8.1). Rovo calls them for the FirstSeen agent and,
 * through the `rovo:mcp` module, for outside MCP clients.
 *
 * Rules every action follows:
 *  - READ ONLY. Nothing here writes; `isAdmin` is fixed to false so even a bug cannot reach
 *    a write path in `makeHandlers`.
 *  - WHO is asking comes from the platform, never from the arguments. Visibility is asked as
 *    the calling user (`deps.viewable` uses `asUser`), then the same filter as the app page
 *    (`restrictEvidence`) is applied: a source the user cannot open shows no excerpt or link.
 *  - The Jira issue key, when there is one, comes from `payload.context.jira.issueKey`
 *    (set by Rovo when the agent is opened on a ticket), not from a typed argument.
 *  - DETERMINISTIC: every time comes from stored evidence; nothing is guessed or invented.
 *  - Every answer carries the disclaimer: "arguable" is not a legal determination.
 *
 * Pure with injected dependencies, so it is tested without Forge (src/agent/forge.ts wires it).
 */
import { deadlineBars, type DeadlineBar } from '../core/deadlines';
import { formatDuration } from '../core/duration';
import { DISCLAIMER, type PacketStage } from '../core/packet';
import type { Clock } from '../core/clocks';
import { loadCases } from '../resolvers/cases';
import { makeHandlers, type HandlerDeps } from '../resolvers/handlers';

export type AgentDeps = Omit<HandlerDeps, 'isAdmin' | 'pushScan' | 'now'> & {
  /** "Now" in epoch ms, for deadline states only. Never used to date evidence. */
  nowMs(): number;
};

/** What Rovo hands the function: the input values plus, on a Jira issue, the page context. */
export interface ActionPayload {
  [input: string]: unknown;
  context?: { jira?: { issueKey?: unknown }; confluence?: unknown };
}

const CVE = /^CVE-\d{4}-\d{4,}$/i;
const PACKAGE = /^[\w@./:+%-]{2,100}$/;
const ISSUE_KEY = /^[A-Za-z][A-Za-z0-9_]*-\d+$/;
const norm = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

/** A CVE id from an argument, or undefined if absent. Throws a plain message if malformed. */
function cveArg(v: unknown): string | undefined {
  const s = norm(v);
  if (!s) return undefined;
  if (!CVE.test(s)) throw new Error('cveId must look like CVE-2025-55182.');
  return s.toUpperCase();
}

const clockOut = (c?: Clock) => (c ? { at: c.at, ...(c.approximate ? { approximate: true } : {}), deadlines: c.deadlines } : null);
const bars = (c: Clock | undefined, now: number, sub?: Parameters<typeof deadlineBars>[2]) =>
  c
    ? deadlineBars(c, now, sub).map((b: DeadlineBar) => ({
        stage: b.stage,
        state: b.state,
        ...(b.dueAt ? { dueAt: b.dueAt } : {}),
        // Ready-made wording, so the agent copies it instead of doing date arithmetic.
        ...(b.remainingMs !== undefined && b.state !== 'submitted'
          ? { timing: b.remainingMs > 0 ? `due in ${formatDuration(b.remainingMs)}` : `passed ${formatDuration(-b.remainingMs)} ago` }
          : {}),
      }))
    : [];

const STAGE_LABEL: Record<PacketStage, string> = { 'early-warning': '24h early warning', notification: '72h notification', 'final-report': '14-day final report' };

export function makeAgentActions(deps: AgentDeps) {
  // Read-only by construction: no admin, no queue, no clock stamp.
  const h = makeHandlers({
    ...deps,
    isAdmin: async () => false,
    pushScan: async () => { throw new Error('read-only'); },
    now: () => { throw new Error('read-only'); },
  });
  const ok = <T extends object>(body: T) => ({ ...body, disclaimer: DISCLAIMER });

  /** Visible detail for every case of this CVE (one per product). */
  const detailsFor = async (cveId: string) => {
    const { cases } = await loadCases(deps.kv);
    const out = [];
    for (const s of cases.filter((c) => c.cveId === cveId && !c.archived)) {
      const d = (await h.getCase(s.id)).detail;
      if (d) out.push(d);
    }
    return out;
  };

  return {
    /** 1. All open (not archived) cases with clocks, gap and deadline counts. */
    async listOpenCases() {
      const { cases } = await loadCases(deps.kv);
      const now = deps.nowMs();
      const open = cases.filter((c) => !c.archived);
      let passed = 0;
      let dueSoon = 0;
      let unreviewed = 0;
      const rows = open.map((c) => {
        const arguableBars = bars(c.arguable, now, c.submissions);
        passed += arguableBars.filter((b) => b.state === 'passed').length;
        dueSoon += arguableBars.filter((b) => b.state === 'due-soon').length;
        unreviewed += c.unreviewed;
        return {
          caseId: c.id, cveId: c.cveId, product: c.productName,
          arguableClock: clockOut(c.arguable), startedClock: clockOut(c.started),
          gap: c.gapMs === undefined ? null : formatDuration(c.gapMs),
          awarenessStarted: Boolean(c.startedAt),
          arguableDeadlines: arguableBars, startedDeadlines: bars(c.started, now, c.submissions),
          evidenceAwaitingReview: c.unreviewed,
        };
      });
      return ok({
        openCases: rows.length,
        counts: { deadlinesPassed: passed, deadlinesDueSoon: dueSoon, basis: 'arguable clock, stages not marked submitted', dueSoonMeans: 'less than 25% of the stage window left (6h of 24h, 18h of 72h, 3 days of 14)', evidenceAwaitingReview: unreviewed },
        cases: rows,
      });
    },

    /** 2. Clocks for one CVE, or for the CVEs the current Jira issue cites. */
    async getCaseClocks(payload: ActionPayload = {}) {
      const cveId = cveArg(payload.cveId);
      const now = deps.nowMs();
      const pack = (d: { id: string; cveId: string; productName: string; gapMs?: number; clocks: { arguable?: Clock; started?: Clock }; submissions?: Parameters<typeof deadlineBars>[2] }) => ({
        caseId: d.id, cveId: d.cveId, product: d.productName,
        arguableClock: clockOut(d.clocks.arguable), startedClock: clockOut(d.clocks.started), gap: d.gapMs === undefined ? null : formatDuration(d.gapMs),
        arguableDeadlines: bars(d.clocks.arguable, now, d.submissions), startedDeadlines: bars(d.clocks.started, now, d.submissions),
      });
      if (cveId) return ok({ source: 'cveId', cases: (await detailsFor(cveId)).map(pack) });
      // No CVE typed: use the ticket the agent is open on. Taken from the platform context only.
      const issueKey = payload.context?.jira?.issueKey;
      if (typeof issueKey === 'string' && ISSUE_KEY.test(issueKey)) {
        const panel = await h.getIssuePanel(issueKey);
        const cases = [];
        for (const p of panel.cases) {
          const d = (await h.getCase(p.id)).detail;
          if (d) cases.push(pack(d));
        }
        return ok({ source: 'jiraIssue', issueKey, cases, ...(cases.length ? {} : { note: 'This issue does not cite a CVE that FirstSeen tracks.' }) });
      }
      return ok({ source: 'none', cases: [], note: 'Give a cveId, or open the assistant on a Jira issue that cites a CVE.' });
    },

    /** 3. How ready the 24h / 72h / 14d report fields are, and which are still missing. */
    async getCraPacketReadiness(payload: ActionPayload = {}) {
      const cveId = cveArg(payload.cveId);
      const { cases } = await loadCases(deps.kv);
      const picked = cases.filter((c) => !c.archived && (!cveId || c.cveId === cveId));
      const out = [];
      for (const c of picked) {
        const packet = await h.getPacket({ id: c.id });
        if (!packet) continue;
        const stages = (['early-warning', 'notification', 'final-report'] as PacketStage[]).map((stage) => {
          const fields = packet.fields.filter((f) => f.stage === stage);
          const missing = fields.filter((f) => f.needsInput).map((f) => f.label);
          return { stage: STAGE_LABEL[stage], ready: fields.length - missing.length, total: fields.length, missingFields: missing };
        });
        out.push({ caseId: c.id, cveId: c.cveId, product: c.productName, stages });
      }
      return ok({ cases: out, note: packet_note });
    },

    /** 4. Is this CVE or package in our SBOM / internal evidence? (as far as THIS user may see) */
    async checkCveExposure(payload: ActionPayload = {}) {
      const cveId = cveArg(payload.cveId);
      const pkg = cveId ? undefined : norm(payload.packageName);
      if (!cveId && !pkg) return ok({ matches: [], note: 'Give a cveId or a packageName.' });
      if (pkg && !PACKAGE.test(pkg)) throw new Error('packageName has characters that are not allowed.');
      const { cases } = await loadCases(deps.kv);
      const matches = [];
      for (const s of cases) {
        if (s.archived) continue;
        const d = (await h.getCase(s.id)).detail;
        if (!d) continue;
        // Evidence is already restricted for this viewer by getCase; restricted items carry no text.
        const ev = d.evidence;
        const hit = cveId ? d.cveId === cveId : ev.some((e) => !e.restricted && e.excerpt?.toLowerCase().includes(pkg!.toLowerCase())) || d.product.name.toLowerCase().includes(pkg!.toLowerCase());
        if (!hit) continue;
        const kinds = (k: string) => ev.filter((e) => e.kind === k).length;
        matches.push({
          caseId: d.id, cveId: d.cveId, product: d.productName,
          inSbom: ev.some((e) => e.source === 'sbom' && e.kind === 'AFFECTS_PRODUCT'),
          exploitedInKev: ev.some((e) => e.source === 'kev'),
          evidenceCounts: { mentioned: kinds('MENTIONED'), affectsProduct: kinds('AFFECTS_PRODUCT'), exploited: kinds('EXPLOITED') },
          restrictedItems: ev.filter((e) => e.restricted).length,
          arguableClock: clockOut(d.clocks.arguable),
          sbomExcerpts: ev.filter((e) => e.source === 'sbom' && !e.restricted && e.excerpt).map((e) => e.excerpt),
        });
      }
      return ok({ query: cveId ?? pkg, matches, ...(matches.length ? {} : { note: 'No tracked case matches. That is not proof the product is unaffected: only scanned sources and what you may open are searched.' }) });
    },
  };
}

const packet_note = 'Field names follow the CRA Art. 14 wording and were not checked against the live ENISA form.';


