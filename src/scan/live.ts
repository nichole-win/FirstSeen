/**
 * Live updates from Jira (goal G-4.1). When someone creates or edits an issue, or adds or
 * edits a comment, Forge calls the trigger and this code brings FirstSeen up to date for
 * that ONE issue: the same extraction the backfill scan uses, so a CVE written in Jira shows
 * up as evidence (and, if it is exploited, as a case) within seconds instead of at the next
 * scan.
 *
 * Why re-read the issue instead of trusting the event payload: the payload only carries the
 * piece that changed, and an edited comment does not say what was edited. Re-reading one
 * issue costs 3 to 4 calls, and everything is an upsert, so an event delivered twice, or an
 * edit that changes nothing, does no harm. Evidence times come from Jira (comment `created`,
 * changelog), never from the moment the trigger ran.
 *
 * What it does NOT do: SBOM/"affects" evidence (needs OSV and the Confluence history; the
 * scan owns that, and livePage.ts starts one when the parts list changes). The case policy is the scan's: a case
 * opens only for a CVE with exploitation evidence (a KEV listing or exploited wording).
 *
 * Pure TypeScript: Jira, feeds and storage are injected (forge wiring is in liveJira.ts).
 */
import { describeFeed, kevEvidence, loadKev, type FeedHttp } from '../adapters/feeds';
import { evidenceFromIssue, type JiraClient } from '../adapters/jira';
import type { Evidence } from '../core/types';
import type { KvStore } from '../store/kv';
import { getCase, listEvidence, listProducts, saveEvidence, upsertCase } from '../store/store';

export interface LiveDeps {
  kv: KvStore;
  jira: JiraClient;
  http: FeedHttp;
  snapshots: { kev: unknown };
  /** Called for every case opened or refreshed, with its evidence (G-18.1: tell people in time). */
  onCase?(caseId: string, evidence: Evidence[]): Promise<unknown>;
}

export interface LiveResult {
  /** Keys of the products that watch this issue's project. */
  products: string[];
  /** Evidence items written (new or unchanged: every one is an upsert). */
  evidence: number;
  /** Cases opened or refreshed. */
  cases: number;
}

const NOTHING: LiveResult = { products: [], evidence: 0, cases: 0 };
/** A Jira issue key. The event comes from Jira, but the key goes into a URL, so check its shape. */
const ISSUE_KEY = /^([A-Z][A-Z0-9_]{1,9})-\d+$/;

/** The part of a Jira issue/comment event we use. */
export interface JiraEvent {
  issue?: { key?: unknown };
}

export async function handleJiraEvent(deps: LiveDeps, event: JiraEvent | undefined): Promise<LiveResult> {
  const key = event?.issue?.key;
  const match = typeof key === 'string' ? ISSUE_KEY.exec(key) : null;
  if (!match) return NOTHING;
  const projectKey = match[1]!;

  // Cheap check first: does any product watch this project? If not, no Jira call at all.
  const products = (await listProducts(deps.kv)).filter((p) => p.jiraProjectKeys.includes(projectKey));
  if (products.length === 0) return NOTHING;

  const issue = await deps.jira.getIssue(key as string);
  if (!issue) return { ...NOTHING, products: products.map((p) => p.key) };

  let written = 0;
  let cases = 0;
  // Evidence just written from this issue, per product. Kept in memory because listing
  // storage is eventually consistent and could miss what was saved a moment ago.
  const found = new Map<string, Evidence[]>();
  for (const product of products) {
    const { evidence } = await evidenceFromIssue(deps.jira, issue, product.key);
    for (const e of evidence) {
      await saveEvidence(deps.kv, e);
      written += 1;
      found.set(product.key, [...(found.get(product.key) ?? []), e]);
    }
  }
  if (found.size === 0) return { products: products.map((p) => p.key), evidence: 0, cases: 0 };

  const opened = await openCases(deps, found);
  written += opened.written;
  cases += opened.cases;
  return { products: products.map((p) => p.key), evidence: written, cases };
}

/** Add KEV evidence for what was just found, and open or refresh the case of every attacked flaw. */
export async function openCases(deps: Pick<LiveDeps, 'kv' | 'http' | 'snapshots' | 'onCase'>, found: Map<string, Evidence[]>): Promise<{ written: number; cases: number }> {
  let written = 0;
  let cases = 0;
  // KEV is global: ask about every CVE found. One download for all products.
  const kev = await loadKev(deps.http, deps.snapshots.kev);
  for (const [productKey, items] of found) {
    for (const cveId of new Set(items.map((e) => e.cveId))) {
      const listed = kevEvidence(kev, cveId, productKey);
      if (listed) {
        await saveEvidence(deps.kv, listed);
        written += 1;
      }
      // A case needs exploitation evidence: a KEV listing, exploited wording in this issue, or
      // exploitation evidence a scan stored earlier (listing is eventually consistent, so the
      // items just written are checked directly as well).
      const stored: Evidence[] = await listEvidence(deps.kv, cveId, productKey);
      const exploited = !!listed || items.some((e) => e.cveId === cveId && e.kind === 'EXPLOITED') || stored.some((e) => e.kind === 'EXPLOITED');
      if (!exploited) continue;
      const existing = await getCase(deps.kv, productKey, cveId);
      await upsertCase(deps.kv, {
        cveId,
        productKey,
        // Keep what the last scan knew about OSV; KEV is what this run checked.
        feedSnapshot: { kev: describeFeed(kev), osv: existing?.feedSnapshot?.osv ?? 'not used' },
      });
      cases += 1;
      // Items just written go along: listing storage may not show them yet.
      await deps.onCase?.(`${productKey}:${cveId}`, [...stored, ...items, ...(listed ? [listed] : [])].filter((e) => e.cveId === cveId));
    }
  }
  return { written, cases };
}
