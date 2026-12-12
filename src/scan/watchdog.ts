/**
 * The daily watchdog (goal G-8.3 / G-4.3). Once a day it asks: "has anything FirstSeen
 * already knows about just become an actively exploited vulnerability?"
 *
 * What it does, in order:
 *  1. Load the CISA KEV catalogue (live, or the bundled snapshot if the live call fails).
 *  2. Look at every CVE that FirstSeen holds stored evidence for (a mention in Jira or
 *     Confluence, an SBOM match), per product. If KEV lists it, store the KEV listing as
 *     EXPLOITED evidence, dated by KEV's own `dateAdded`, and open (or refresh) the case.
 *     That is the day a tracked CVE "enters KEV": the arguable clock can now move.
 *  3. Optionally queue one rescan per product, which re-asks OSV about the SBOM components.
 *
 * Guarantees:
 *  - Idempotent: evidence ids are deterministic, so a second run the same day changes
 *    nothing and reports `newlyListed: []`. A case is only written when its stored feed
 *    label actually changes.
 *  - Evidence times come from KEV (`dateAdded`), never from the moment this runs.
 *  - A CVE nobody has mentioned or matched is not tracked, so it is ignored (the watchdog
 *    widens nothing; it only follows what FirstSeen already knows).
 *  - It never throws away a person's decision: `saveEvidence` keeps stored assessments.
 *
 * Pure TypeScript: storage, the feed client and the queue are injected.
 */
import { describeFeed, kevEvidence, loadKev, type FeedHttp } from '../adapters/feeds';
import type { Evidence } from '../core/types';
import type { KvStore } from '../store/kv';
import { getCase, listAllEvidence, listProducts, saveEvidence, upsertCase } from '../store/store';

export interface WatchdogDeps {
  kv: KvStore;
  http: FeedHttp;
  snapshots: { kev: unknown };
  /** Queue one rescan for a product (re-asks OSV). Optional: leave out to skip step 3. */
  rescan?(productKey: string): Promise<void>;
}

export interface WatchdogResult {
  /** `live`, or `snapshot <date>` when the live KEV call failed. */
  kev: string;
  /** How many (product, CVE) pairs were looked at. */
  checked: number;
  /** Pairs that KEV lists but FirstSeen had no KEV evidence for yet (the transition). */
  newlyListed: { productKey: string; cveId: string; dateAdded: string }[];
  casesOpened: number;
  casesRefreshed: number;
  rescans: number;
}

export async function runWatchdog(deps: WatchdogDeps): Promise<WatchdogResult> {
  const kev = await loadKev(deps.http, deps.snapshots.kev);
  const label = describeFeed(kev);

  // Group what is stored by product and CVE.
  const pairs = new Map<string, { productKey: string; cveId: string; evidence: Evidence[] }>();
  for (const e of await listAllEvidence(deps.kv)) {
    const k = `${e.productKey}|${e.cveId}`;
    const g = pairs.get(k) ?? { productKey: e.productKey, cveId: e.cveId, evidence: [] };
    g.evidence.push(e);
    pairs.set(k, g);
  }

  const result: WatchdogResult = { kev: label, checked: pairs.size, newlyListed: [], casesOpened: 0, casesRefreshed: 0, rescans: 0 };
  for (const { productKey, cveId, evidence } of pairs.values()) {
    const listed = kevEvidence(kev, cveId, productKey);
    if (listed) {
      if (!evidence.some((e) => e.id === listed.id)) {
        result.newlyListed.push({ productKey, cveId, dateAdded: listed.observedAt.slice(0, 10) });
        await saveEvidence(deps.kv, listed);
      }
    }
    const exploited = !!listed || evidence.some((e) => e.kind === 'EXPLOITED');
    if (!exploited) continue;
    const existing = await getCase(deps.kv, productKey, cveId);
    // Only write when something changed: the case is new, or the KEV label differs.
    if (existing && existing.feedSnapshot?.kev === label) continue;
    await upsertCase(deps.kv, { cveId, productKey, feedSnapshot: { kev: label, osv: existing?.feedSnapshot?.osv ?? 'not used' } });
    if (existing) result.casesRefreshed += 1;
    else result.casesOpened += 1;
  }

  if (deps.rescan) {
    for (const p of await listProducts(deps.kv)) {
      await deps.rescan(p.key);
      result.rescans += 1;
    }
  }
  return result;
}
