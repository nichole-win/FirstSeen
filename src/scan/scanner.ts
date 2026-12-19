/**
 * The backfill scan (goal G-2.5). One scan of one product is a chain of small steps; each
 * step is one queue event, so a scan can be longer than any single invocation and can be
 * resumed from its cursor if a step fails.
 *
 *   sbom        read the SBOM page, ask OSV, store AFFECTS_PRODUCT evidence
 *   jira        one page of search results (cursor = nextPageToken), every issue scanned
 *   confluence  one page of search results for one space and search word (cursor)
 *   finish      add KEV evidence, create cases, mark the scan done
 *
 * `runStep` does the work for one event and returns the events to push next, so tests can
 * drive a whole scan in memory. Everything is an upsert, so an event delivered twice (the
 * queue is at-least-once) does no harm. Progress lives in storage (`scan:progress:<key>`)
 * for the UI to poll; a resolver must never wait for a scan (25 s limit).
 */
import { evidenceFromIssue, searchPage as searchJira, type JiraClient } from '../adapters/jira';
import {
  SEARCH_WORDS,
  evidenceFromPage,
  listAllVersions,
  searchPage as searchConfluence,
  type ConfluenceClient,
} from '../adapters/confluence';
import { describeFeed, kevEvidence, loadKev, queryOsv, type FeedHttp } from '../adapters/feeds';
import { storageToText } from '../core/cve';
import { findFirstVersion } from '../core/firstVersion';
import { affectsEvidence, matchSbom, parseCycloneDx, sbomContainsPurl } from '../core/sbomMatch';
import type { Evidence, Product } from '../core/types';
import type { KvStore } from '../store/kv';
import { kvFactsCache } from '../store/versionCache';
import { getProduct, saveEvidence, upsertCase } from '../store/store';

// --- Events and progress ---

export type ScanEvent = { productKey: string; attempt?: number } & (
  | { type: 'sbom' }
  | { type: 'jira'; pageToken?: string }
  | { type: 'confluence'; spaceIndex: number; wordIndex: number; cursor?: string }
  | { type: 'finish' }
);

export interface ScanProgress {
  productKey: string;
  status: 'running' | 'done' | 'failed';
  phase: 'sbom' | 'jira' | 'confluence' | 'finish' | 'done';
  counts: { issues: number; pages: number; evidence: number; cases: number };
  /** CVE ids that have evidence for this product in this scan. */
  cves: string[];
  /** The subset with exploitation evidence (a KEV listing or exploited wording): these get a case. */
  exploitedCves: string[];
  /** Feed states, for example `live` or `snapshot 2026-12-04`. */
  feeds: { kev?: string; osv?: string };
  /** Things the user should know (snapshot in use, unresolved ids, quick-search dating...). */
  notes: string[];
  /** Items that failed (one issue or page); the scan went on without them. */
  errors: string[];
  /** When the scan last saved this record. Not evidence: only used to spot a lost scan. */
  updatedAt?: string;
}

export interface ScanDeps {
  kv: KvStore;
  jira: JiraClient;
  confluence: ConfluenceClient;
  http: FeedHttp;
  snapshots: { kev: unknown; osv: unknown };
}

/** After this many failed attempts of one step the scan is marked failed. */
export const MAX_ATTEMPTS = 4;
/** Seconds before a failed step is tried again. */
export const RETRY_DELAY_SECONDS = 60;
const MAX_LIST = 20;

export const progressKey = (productKey: string) => `scan:progress:${productKey}`;

export async function getProgress(kv: KvStore, productKey: string): Promise<ScanProgress | undefined> {
  return kv.get<ScanProgress>(progressKey(productKey));
}

const fresh = (productKey: string): ScanProgress => ({
  productKey,
  status: 'running',
  phase: 'sbom',
  counts: { issues: 0, pages: 0, evidence: 0, cases: 0 },
  cves: [],
  exploitedCves: [],
  feeds: {},
  notes: [],
  errors: [],
});

/** Every save stamps the record, so a scan that goes silent can be told apart from a slow one. */
async function saveProgress(kv: KvStore, progress: ScanProgress): Promise<void> {
  progress.updatedAt = new Date().toISOString();
  await kv.set(progressKey(progress.productKey), progress);
}

/** Reset progress for a new scan and return the first event. Throws if the product is unknown. */
export async function beginScan(kv: KvStore, productKey: string): Promise<ScanEvent> {
  if (!(await getProduct(kv, productKey))) throw new Error(`unknown product "${productKey}"`);
  await saveProgress(kv, fresh(productKey));
  return { type: 'sbom', productKey };
}

/**
 * Begin a scan and hand its first step to the queue. If the queue refuses it, say so in the
 * progress record: otherwise the product would read "scanning" for ever.
 */
export async function queueScan<T>(kv: KvStore, productKey: string, push: (first: ScanEvent) => Promise<T>): Promise<T> {
  const first = await beginScan(kv, productKey);
  try {
    return await push(first);
  } catch (error) {
    await saveProgress(kv, { ...fresh(productKey), status: 'failed', errors: ['The scan could not be started. Press Scan now to try again.'] });
    throw error;
  }
}

function addUnique(list: string[], item: string): void {
  if (!list.includes(item) && list.length < MAX_LIST) list.push(item);
}

/** Save evidence and record the counts and CVE ids in the progress object. */
async function store(kv: KvStore, progress: ScanProgress, items: Evidence[]): Promise<void> {
  for (const e of items) {
    await saveEvidence(kv, e);
    progress.counts.evidence += 1;
    if (!progress.cves.includes(e.cveId)) progress.cves.push(e.cveId);
    if (e.kind === 'EXPLOITED' && !progress.exploitedCves.includes(e.cveId)) progress.exploitedCves.push(e.cveId);
  }
}

// --- Steps ---

/** SBOM: components, OSV advisories, and the first SBOM version that listed each component. */
async function sbomStep(deps: ScanDeps, product: Product, progress: ScanProgress): Promise<ScanEvent[]> {
  const pageId = product.sbom.pageId;
  if (!pageId) {
    addUnique(progress.notes, 'No SBOM page is set for this product, so "affects" evidence cannot be built.');
  } else {
    const versions = await listAllVersions(deps.confluence, pageId);
    const newest = versions[versions.length - 1];
    if (!newest) {
      addUnique(progress.notes, `The SBOM page ${pageId} has no versions.`);
    } else {
      const bodies = new Map<number, string>();
      const textOf = async (n: number) => {
        if (!bodies.has(n)) bodies.set(n, storageToText(await deps.confluence.getVersionBody(pageId, n)));
        return bodies.get(n) as string;
      };
      const sbom = parseCycloneDx(await textOf(newest.number));
      if (sbom.error) addUnique(progress.notes, `The SBOM page ${pageId}: ${sbom.error}.`);
      for (const s of sbom.skipped) addUnique(progress.notes, `SBOM component "${s.name}" skipped (${s.reason}).`);

      if (sbom.components.length > 0) {
        const osv = await queryOsv(deps.http, deps.snapshots.osv, sbom.components.map((c) => c.purl));
        progress.feeds.osv = describeFeed(osv);
        if (osv.source === 'snapshot') addUnique(progress.notes, `OSV: using the snapshot of ${osv.asOf.slice(0, 10)} (${osv.reason}).`);
        for (const p of osv.incomplete) addUnique(progress.notes, `OSV has more advisories for ${p} than it returned.`);
        for (const p of osv.notCovered) addUnique(progress.notes, `The OSV snapshot has no answer for ${p}.`);

        const { matches, unresolved } = matchSbom(sbom.components, osv.results, (id) => osv.aliases.get(id));
        for (const id of [...unresolved, ...osv.unresolved]) addUnique(progress.notes, `Advisory ${id} could not be mapped to a CVE.`);

        // The date of an "affects" fact is the first SBOM version that listed the component.
        const when = new Map<string, { number: number; createdAt: string; inferred: boolean }>();
        for (const purl of new Set(matches.map((m) => m.purl))) {
          const r = await findFirstVersion({ versions, contains: async (n) => sbomContainsPurl(await textOf(n), purl) });
          if (r.status === 'found' && r.version) when.set(purl, { ...r.version, inferred: r.basis === 'inferred' });
        }
        for (const cveId of new Set(matches.map((m) => m.cveId))) {
          const mine = matches.filter((m) => m.cveId === cveId && when.has(m.purl));
          const earliest = mine.map((m) => when.get(m.purl)!).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
          if (!earliest) continue;
          const e = affectsEvidence(cveId, mine, {
            productKey: product.key,
            ref: { url: `/wiki/pages/viewpage.action?pageId=${pageId}&pageVersion=${earliest.number}`, pageId, version: earliest.number },
            observedAt: earliest.createdAt,
          });
          await store(deps.kv, progress, [earliest.inferred ? { ...e, basis: 'inferred' } : e]);
        }
      }
    }
  }
  progress.phase = 'jira';
  return [{ type: 'jira', productKey: product.key }];
}

/** Jira: one page of search results; every issue is read for mentions, comments and history. */
async function jiraStep(deps: ScanDeps, product: Product, progress: ScanProgress, pageToken?: string): Promise<ScanEvent[]> {
  if (product.jiraProjectKeys.length === 0) return nextAfterJira(product, progress);
  const page = await searchJira(deps.jira, product.jiraProjectKeys, pageToken);
  for (const issue of page.issues) {
    try {
      const r = await evidenceFromIssue(deps.jira, issue, product.key);
      await store(deps.kv, progress, r.evidence);
      for (const id of r.unresolved) addUnique(progress.notes, `${id} could not be mapped to a CVE.`);
      progress.counts.issues += 1;
    } catch (error) {
      addUnique(progress.errors, `Jira ${issue.key}: ${String(error).slice(0, 160)}`);
    }
  }
  if (page.nextPageToken) return [{ type: 'jira', productKey: product.key, pageToken: page.nextPageToken }];
  return nextAfterJira(product, progress);
}

function nextAfterJira(product: Product, progress: ScanProgress): ScanEvent[] {
  progress.phase = 'confluence';
  return product.confluenceSpaceKeys.length > 0
    ? [{ type: 'confluence', productKey: product.key, spaceIndex: 0, wordIndex: 0 }]
    : finishEvents(product, progress);
}

function finishEvents(product: Product, progress: ScanProgress): ScanEvent[] {
  progress.phase = 'finish';
  return [{ type: 'finish', productKey: product.key }];
}

/** Confluence: one page of search results for one (space, word); then the next combination. */
async function confluenceStep(
  deps: ScanDeps,
  product: Product,
  progress: ScanProgress,
  e: Extract<ScanEvent, { type: 'confluence' }>,
): Promise<ScanEvent[]> {
  const space = product.confluenceSpaceKeys[e.spaceIndex];
  const word = SEARCH_WORDS[e.wordIndex];
  if (space && word) {
    const page = await searchConfluence(deps.confluence, space, word, e.cursor);
    const cache = kvFactsCache(deps.kv);
    for (const hit of page.results) {
      try {
        const r = await evidenceFromPage(deps.confluence, hit.id, product.key, { cache, title: hit.title });
        await store(deps.kv, progress, r.evidence);
        for (const n of r.notes) addUnique(progress.notes, `Page ${hit.id}: ${n}`);
        for (const id of r.unresolved) addUnique(progress.notes, `${id} could not be mapped to a CVE.`);
        progress.counts.pages += 1;
      } catch (error) {
        addUnique(progress.errors, `Confluence page ${hit.id}: ${String(error).slice(0, 160)}`);
      }
    }
    if (page.nextCursor) return [{ ...e, cursor: page.nextCursor }];
  }
  // Next word for this space, then the next space.
  if (e.wordIndex + 1 < SEARCH_WORDS.length) return [{ type: 'confluence', productKey: product.key, spaceIndex: e.spaceIndex, wordIndex: e.wordIndex + 1 }];
  if (e.spaceIndex + 1 < product.confluenceSpaceKeys.length) return [{ type: 'confluence', productKey: product.key, spaceIndex: e.spaceIndex + 1, wordIndex: 0 }];
  return finishEvents(product, progress);
}

/**
 * Finish: KEV evidence for every CVE found, then a case for each CVE with exploitation
 * evidence (a KEV listing or exploited wording), because only an exploited vulnerability
 * can trigger CRA Art. 14 reporting. Mentions and "affects" items for other CVEs stay
 * stored as evidence (every advisory on an SBOM component would otherwise flood the list).
 */
async function finishStep(deps: ScanDeps, product: Product, progress: ScanProgress): Promise<ScanEvent[]> {
  const kev = await loadKev(deps.http, deps.snapshots.kev);
  progress.feeds.kev = describeFeed(kev);
  if (kev.source === 'snapshot') addUnique(progress.notes, `KEV: using the snapshot of ${kev.asOf.slice(0, 10)} (${kev.reason}).`);

  // KEV is global, so ask about every CVE this scan found. A KEV listing is exploitation evidence.
  for (const cveId of [...progress.cves]) {
    const listed = kevEvidence(kev, cveId, product.key);
    if (listed) await store(deps.kv, progress, [listed]);
  }
  // Tracked in the progress record, not read back from storage: listing is eventually consistent.
  for (const cveId of progress.exploitedCves) {
    await upsertCase(deps.kv, { cveId, productKey: product.key, feedSnapshot: { kev: describeFeed(kev), osv: progress.feeds.osv ?? 'not used' } });
    progress.counts.cases += 1;
  }
  progress.status = 'done';
  progress.phase = 'done';
  return [];
}

/**
 * Do one step. Returns the events to push next (none when the scan is finished).
 * If the step throws, the attempt is counted: it is retried after a delay, and after
 * MAX_ATTEMPTS the scan is marked failed with the reason. The returned `delaySeconds`
 * applies to every returned event.
 */
export async function runStep(deps: ScanDeps, event: ScanEvent): Promise<{ next: ScanEvent[]; delaySeconds: number }> {
  const product = await getProduct(deps.kv, event.productKey);
  const progress = (await getProgress(deps.kv, event.productKey)) ?? fresh(event.productKey);
  if (!product) {
    progress.status = 'failed';
    addUnique(progress.errors, `Product "${event.productKey}" is not set up.`);
    await saveProgress(deps.kv, progress);
    return { next: [], delaySeconds: 0 };
  }
  try {
    const run =
      event.type === 'sbom' ? sbomStep(deps, product, progress)
      : event.type === 'jira' ? jiraStep(deps, product, progress, event.pageToken)
      : event.type === 'confluence' ? confluenceStep(deps, product, progress, event)
      : finishStep(deps, product, progress);
    const next = await run;
    await saveProgress(deps.kv, progress);
    return { next, delaySeconds: 0 };
  } catch (error) {
    const attempt = (event.attempt ?? 0) + 1;
    if (attempt >= MAX_ATTEMPTS) {
      progress.status = 'failed';
      addUnique(progress.errors, `Step "${event.type}" failed ${attempt} times: ${String(error).slice(0, 160)}`);
      await saveProgress(deps.kv, progress);
      return { next: [], delaySeconds: 0 };
    }
    addUnique(progress.notes, `Step "${event.type}" failed (attempt ${attempt}), trying again: ${String(error).slice(0, 120)}`);
    await saveProgress(deps.kv, progress);
    return { next: [{ ...event, attempt }], delaySeconds: RETRY_DELAY_SECONDS };
  }
}
