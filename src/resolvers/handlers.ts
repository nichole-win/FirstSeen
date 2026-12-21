/**
 * What the UI can ask for (goals G-2.6 and G-2.5). Plain functions with injected helpers,
 * so they can be tested without Forge; index.ts connects them to the real ones.
 * Changing settings and starting scans need a Jira administrator.
 */
import { buildPacket, DISCLAIMER, type Packet } from '../core/packet';
import { validateProduct } from '../core/product';
import { isUtcIso } from '../core/time';
import { OPAQUE_PREFIX, redactClocks, restrictEvidence, type Viewable } from '../core/visibility';
import type { Case, Evidence, Product } from '../core/types';
import type { KvStore } from '../store/kv';
import { assessEvidence, clearAssessment, getCase, getProduct, listProducts, saveProduct, upsertCase } from '../store/store';
import { openIssueByHand, setAlerts, type JiraApi } from '../scan/alerts';
import { alertSettingsKey, type AlertSettings } from '../store/alertRecords';
import { getProgress, queueScan, type ScanEvent, type ScanProgress } from '../scan/scanner';
import { loadCases, loadDetail, parseCaseId } from './cases';
import type { CaseDetail, CaseResponse, CasesResponse, IssuePanelResponse } from './types';

export interface HandlerDeps {
  kv: KvStore;
  /** Is the person calling a Jira administrator? */
  isAdmin(): Promise<boolean>;
  /** Put the first scan event on the queue; returns the job id. */
  pushScan(event: ScanEvent): Promise<string>;
  /**
   * The time of a person's action, as UTC ISO. This stamps what a PERSON did in FirstSeen
   * (a decision, "awareness confirmed"); it is never used to date evidence, which always
   * comes from the source system.
   */
  now(): string;
  /**
   * Which of the issues and pages behind this evidence can the person OPEN (asked as them)?
   * Anything they cannot open is hidden from what they receive (G-3.10). Must fail closed.
   */
  viewable(evidence: Evidence[]): Promise<Viewable>;
  /**
   * CVE ids named in one Jira issue's text, read as the viewer (the issue panel, G-7.9a).
   * Optional: without it the panel uses stored evidence only.
   */
  issueCves?(issueKey: string): Promise<string[]>;
  /** Same for one Confluence page (the byline item, G-8.2). Read as the viewer. */
  pageCves?(pageId: string): Promise<string[]>;
  /** Jira as the person (the button) and as the app (automatic issues), G-18.1. */
  jiraAsUser?: JiraApi;
  jiraAsApp?: JiraApi;
  /** Who is using the app (for the `by` of a decision). */
  viewer?: { accountId?: string };
}

export type Saved = { ok: true; product: Product } | { ok: false; errors: string[] };

export function makeHandlers(deps: HandlerDeps) {
  const requireAdmin = async () => {
    if (!(await deps.isAdmin())) throw new Error('Only a Jira administrator can do this.');
  };
  const writeCase = async (id: unknown) => {
    const parsed = parseCaseId(id);
    const stored = parsed && (await getCase(deps.kv, parsed.productKey, parsed.cveId));
    if (!stored) throw new Error('Unknown case.');
    return stored;
  };
  /**
   * What THIS viewer may see of a case: evidence from sources they cannot open becomes a
   * placeholder. The clocks and ladder were computed from the full evidence before this,
   * so hidden items still count. One batched lookup per call (see forgeVisibility.ts).
   */
  const forViewer = async (d: CaseDetail | null): Promise<CaseDetail | null> => {
    if (!d) return null;
    const evidence = restrictEvidence(d.evidence, await deps.viewable(d.evidence));
    // The product's SBOM page id is admin setup, and that page may be one this viewer cannot open:
    // the case view never needs it, so it is not sent (the settings screen reads products separately).
    return { ...d, product: { ...d.product, sbom: {} }, evidence, clocks: redactClocks(d.clocks, d.evidence, evidence) };
  };
  /** Panel rows for every non-archived case that `cites` accepts, through the viewer filter. */
  const panelCases = async (cites: (d: CaseDetail) => boolean): Promise<IssuePanelResponse> => {
    const { cases } = await loadCases(deps.kv);
    const out: IssuePanelResponse['cases'] = [];
    for (const s of cases) {
      if (s.archived) continue;
      const detail = await loadDetail(deps.kv, s.id);
      if (!detail || !cites(detail)) continue;
      const d = (await forViewer(detail))!;
      out.push({ id: d.id, cveId: d.cveId, productName: d.productName, gapMs: d.gapMs, arguable: d.clocks.arguable, started: d.clocks.started, submissions: d.submissions, unreviewed: d.unreviewed });
    }
    return { cases: out };
  };
  return {
    /** Case list for the home screen. */
    async getCases(): Promise<CasesResponse> {
      const { products, cases } = await loadCases(deps.kv);
      // Which products have alerts on: one small read per product, so "Get started" can tick that step.
      const settings = await Promise.all(products.map((p) => deps.kv.get<AlertSettings>(alertSettingsKey(p.key))));
      const alerts = products.flatMap((p, i) => (settings[i] ? [{ productKey: p.key, projectKey: settings[i]!.projectKey }] : []));
      return { disclaimer: DISCLAIMER, viewer: { isAdmin: await deps.isAdmin(), accountId: deps.viewer?.accountId }, products, cases, alerts };
    },

    async getCase(id: unknown): Promise<CaseResponse> {
      return { detail: await forViewer(await loadDetail(deps.kv, id)) };
    },

    /**
     * The Jira issue panel (G-7.9a): the tracked cases that this issue cites. A case counts when
     * the issue's own text names its CVE, or when stored evidence points at this issue. Each case
     * goes through the same viewer filter as the main page, so nothing restricted is revealed.
     * Archived cases are left out. Read-only, so any viewer may call it.
     */
    async getIssuePanel(issueKey: unknown): Promise<IssuePanelResponse> {
      if (typeof issueKey !== 'string' || !/^[A-Za-z][A-Za-z0-9_]*-\d+$/.test(issueKey)) return { cases: [] };
      const named = new Set((await (deps.issueCves?.(issueKey) ?? Promise.resolve([]))).map((c) => c.toUpperCase()));
      return panelCases((d) => named.has(d.cveId) || d.evidence.some((e) => e.ref.issueKey === issueKey));
    },

    /**
     * The Confluence byline item (G-8.2): the tracked cases this page cites, same rules as the
     * issue panel. A case counts when the page text names its CVE (read as the viewer) or stored
     * evidence points at this page (for example it is the SBOM page).
     */
    async getPagePanel(pageId: unknown): Promise<IssuePanelResponse> {
      if (typeof pageId !== 'string' || !/^\d{1,19}$/.test(pageId)) return { cases: [] };
      const named = new Set((await (deps.pageCves?.(pageId) ?? Promise.resolve([]))).map((c) => c.toUpperCase()));
      return panelCases((d) => named.has(d.cveId) || d.evidence.some((e) => e.ref.pageId === pageId));
    },

    /** Accept, reject or clear (undo) one evidence item; returns the recomputed case. */
    async assess(input: { id?: unknown; evidenceId?: unknown; decision?: unknown; reason?: unknown }): Promise<CaseResponse> {
      await requireAdmin();
      const c = await writeCase(input.id);
      if (typeof input.evidenceId !== 'string' || !input.evidenceId) throw new Error('Missing evidence id.');
      const reason = String(input.reason ?? '').trim().slice(0, 500);
      // A person who cannot open the source must not rule on it (G-3.10).
      // Placeholders carry opaque ids, so check the REAL item against what the viewer may open
      // (a guessed raw id must not slip through), and refuse an opaque id outright.
      const full = await loadDetail(deps.kv, input.id);
      const target = full?.evidence.find((e) => e.id === input.evidenceId);
      const hidden = target ? restrictEvidence([target], await deps.viewable([target]))[0]!.restricted : false;
      if (hidden || input.evidenceId.startsWith(OPAQUE_PREFIX)) throw new Error('You cannot open this source, so you cannot assess it.');
      let updated: Evidence;
      if (input.decision === 'clear') updated = await clearAssessment(deps.kv, c.cveId, input.evidenceId);
      else if (input.decision === 'accepted' || input.decision === 'rejected') {
        updated = await assessEvidence(deps.kv, c.cveId, input.evidenceId, { decision: input.decision, by: deps.viewer?.accountId ?? 'unknown', at: deps.now(), reason });
      } else throw new Error('Decision must be accepted, rejected or clear.');
      return { detail: await forViewer(await loadDetail(deps.kv, input.id, [updated])) };
    },

    /** "Start awareness clock": records now as `startedAt`. Does nothing if already started. */
    async startAwareness(id: unknown): Promise<CaseResponse> {
      await requireAdmin();
      const c = await writeCase(id);
      const next: Case = c.startedAt ? c : await upsertCase(deps.kv, { cveId: c.cveId, productKey: c.productKey, startedAt: deps.now() });
      return { detail: await forViewer(await loadDetail(deps.kv, id, [], next)) };
    },

    /**
     * Undo "Start awareness clock" (G-21.2), for a mistaken press or a rehearsal. Admin only. The
     * start is not erased: it moves to `undoneStarts` with who undid it and when, and the audit
     * file carries that list, so an undo is always visible to anyone who checks the case later.
     */
    async undoAwareness(id: unknown): Promise<CaseResponse> {
      await requireAdmin();
      const c = await writeCase(id);
      if (!c.startedAt) return { detail: await forViewer(await loadDetail(deps.kv, id, [], c)) };
      const { startedAt, ...rest } = c;
      const next: Case = { ...rest, undoneStarts: [...(c.undoneStarts ?? []), { startedAt, at: deps.now(), by: deps.viewer?.accountId ?? 'unknown' }] };
      // A full write (not upsert): upsert keeps fields it is not given, so it could not remove startedAt.
      await deps.kv.set(`case:${c.productKey}:${c.cveId}`, next);
      return { detail: await forViewer(await loadDetail(deps.kv, id, [], next)) };
    },

    /** Archive or restore a case (admin only). Nothing is deleted; a rescan keeps the flag. */
    async setArchived(input: { id?: unknown; archived?: unknown }): Promise<CaseResponse> {
      await requireAdmin();
      const c = await writeCase(input.id);
      if (typeof input.archived !== 'boolean') throw new Error('archived must be true or false.');
      const next = await upsertCase(deps.kv, { cveId: c.cveId, productKey: c.productKey, archived: input.archived });
      return { detail: await forViewer(await loadDetail(deps.kv, input.id, [], next)) };
    },

    /**
     * "Mark as submitted" (or undo) for one deadline stage. Admin only. Records who and when
     * the PERSON pressed it; FirstSeen sends nothing and cannot check that a report went out.
     */
    async setSubmitted(input: { id?: unknown; stage?: unknown; submitted?: unknown }): Promise<CaseResponse> {
      await requireAdmin();
      const c = await writeCase(input.id);
      const stage = input.stage;
      if (stage !== 'ew24' && stage !== 'notif72' && stage !== 'final14') throw new Error('Unknown deadline stage.');
      if (typeof input.submitted !== 'boolean') throw new Error('submitted must be true or false.');
      const { [stage]: _old, ...others } = c.submissions ?? {};
      const submissions = input.submitted ? { ...others, [stage]: { at: deps.now(), by: deps.viewer?.accountId ?? 'unknown' } } : others;
      const { submissions: _all, ...rest } = c;
      const next: Case = Object.keys(submissions).length ? { ...rest, submissions } : rest;
      // A full write (not upsert): upsert keeps fields it is not given, so it could not remove the last one.
      await deps.kv.set(`case:${c.productKey}:${c.cveId}`, next);
      return { detail: await forViewer(await loadDetail(deps.kv, input.id, [], next)) };
    },

    /** Set (or clear with null) when a corrective measure became available: a UTC ISO time or a date. */
    async setCorrectiveDate(input: { id?: unknown; date?: unknown }): Promise<CaseResponse> {
      await requireAdmin();
      const c = await writeCase(input.id);
      let value: string | undefined;
      if (input.date !== null && input.date !== undefined && input.date !== '') {
        const raw = String(input.date);
        value = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00.000Z` : raw;
        if (!isUtcIso(value)) throw new Error('The date must be a real date (YYYY-MM-DD).');
      }
      const { correctiveAvailableAt: _old, ...rest } = c;
      await deps.kv.set(`case:${c.productKey}:${c.cveId}`, value ? { ...rest, correctiveAvailableAt: value } : rest);
      return { detail: await forViewer(await loadDetail(deps.kv, input.id, [], value ? { ...rest, correctiveAvailableAt: value } : rest)) };
    },

    /** The CRA Art. 14 packet for one case. `siteUrl` (https, atlassian.net) makes appendix links absolute. */
    async getPacket(input: { id?: unknown; siteUrl?: unknown }): Promise<Packet | null> {
      const d = await forViewer(await loadDetail(deps.kv, input.id));
      if (!d) return null;
      const siteUrl = typeof input.siteUrl === 'string' && /^https:\/\/[a-z0-9-]+\.atlassian\.net\/?$/.test(input.siteUrl) ? input.siteUrl : undefined;
      return buildPacket({
        cveId: d.cveId,
        productKey: d.productKey,
        product: { name: d.product.name, ...(d.product.version ? { version: d.product.version } : {}) },
        case: { startedAt: d.case.startedAt, correctiveAvailableAt: d.case.correctiveAvailableAt, status: d.case.status, undoneStarts: d.case.undoneStarts },
        evidence: d.evidence,
        feedSnapshot: d.case.feedSnapshot,
        siteUrl,
      });
    },

    /**
     * "Create Jira issue": made as the person pressing it, so Jira decides whether they may.
     * Not limited to administrators: raising a security issue is everybody's job.
     */
    async createIssue(id: unknown): Promise<CaseResponse> {
      if (!deps.jiraAsUser) throw new Error('Jira is not available.');
      await openIssueByHand({ kv: deps.kv, jira: deps.jiraAsUser, now: () => Date.parse(deps.now()) }, id);
      return { detail: await forViewer(await loadDetail(deps.kv, id)) };
    },

    /** Are automatic issues on for this product, and did the last one work? */
    async getAlerts(productKey: unknown): Promise<{ alerts: AlertSettings | null }> {
      await requireAdmin();
      const product = typeof productKey === 'string' ? await getProduct(deps.kv, productKey) : undefined;
      return { alerts: (product && (await deps.kv.get<AlertSettings>(alertSettingsKey(product.key)))) ?? null };
    },

    /** Turn automatic issues on (with a project) or off (null). Admin only. */
    async setAlerts(input: { productKey?: unknown; projectKey?: unknown }): Promise<{ alerts: AlertSettings | null }> {
      await requireAdmin();
      if (!deps.jiraAsApp) throw new Error('Jira is not available.');
      const { productKey, projectKey } = input;
      if (typeof productKey !== 'string' || (projectKey !== null && typeof projectKey !== 'string')) throw new Error('Choose a Jira project.');
      return { alerts: await setAlerts({ kv: deps.kv, jira: deps.jiraAsApp, now: () => Date.parse(deps.now()) }, productKey, projectKey) };
    },

    getProducts: (): Promise<Product[]> => listProducts(deps.kv),

    async saveProduct(input: unknown): Promise<Saved> {
      await requireAdmin();
      const result = validateProduct(input);
      if (!result.ok) return result;
      await saveProduct(deps.kv, result.product);
      return result;
    },

    /** Start a scan and return at once: the scan runs on the queue. */
    async startScan(productKey: unknown): Promise<{ jobId: string }> {
      await requireAdmin();
      if (typeof productKey !== 'string' || !(await getProduct(deps.kv, productKey))) throw new Error('Unknown product.');
      return { jobId: await queueScan(deps.kv, productKey, deps.pushScan) };
    },

    async getScanProgress(productKey: unknown): Promise<ScanProgress | null> {
      if (typeof productKey !== 'string') return null;
      return (await getProgress(deps.kv, productKey)) ?? null;
    },
  };
}
