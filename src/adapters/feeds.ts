/**
 * Vulnerability feeds (goal G-2.4): CISA KEV and OSV, each with a snapshot fallback.
 *
 * Every function takes the HTTP client and the snapshots as arguments, so this file is
 * plain TypeScript with no Forge imports. When a live call fails or returns something
 * unusable, the saved snapshot (data/snapshots) is used instead and the result says so:
 * `source: 'snapshot'` plus a reason, so the UI can show that stale data is in use
 * (CLAUDE.md rule 4). The snapshot's own date is its `asOf`; the clock is never read.
 */
import { buildOsvQueries, parseOsvBatch, type OsvPurlResult } from '../core/sbomMatch';
import { exploitedFromFeed } from '../core/ladder';
import type { Evidence } from '../core/types';

/** Calls that throw when the request fails or the answer is not JSON. */
export interface FeedHttp {
  getJson(url: string): Promise<unknown>;
  postJson(url: string, body: unknown): Promise<unknown>;
}

export interface FeedStatus {
  source: 'live' | 'snapshot';
  /** Live: the feed's own version/date. Snapshot: when the snapshot was taken. */
  asOf: string;
  /** Why the snapshot is in use. */
  reason?: string;
}

/** How a status is stored on a case (`Case.feedSnapshot`) and shown in the appendix. */
export function describeFeed(status: FeedStatus): string {
  return status.source === 'live' ? 'live' : `snapshot ${status.asOf.slice(0, 10)}`;
}

// --- KEV ---

export const KEV_URL = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';

interface KevFile {
  catalogVersion?: string;
  dateReleased?: string;
  fetchedAt?: string;
  vulnerabilities: { cveID: string; dateAdded: string; vulnerabilityName?: string; shortDescription?: string }[];
}

/** Is this a usable KEV document? (A changed or error page must not become "no vulnerabilities".) */
function isKev(value: unknown): value is KevFile {
  const list = (value as KevFile | null)?.vulnerabilities;
  return (
    Array.isArray(list) &&
    list.length > 0 &&
    list.every((v) => typeof v?.cveID === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(String(v?.dateAdded)))
  );
}

export interface Kev extends FeedStatus {
  /** CVE id to its KEV entry: `dateAdded` (a bare date) plus the catalogue's name and description. */
  added: Map<string, { date: string; name?: string; description?: string }>;
}

function kevFrom(file: KevFile, status: FeedStatus): Kev {
  return { ...status, added: new Map(file.vulnerabilities.map((v) => [v.cveID.toUpperCase(), { date: v.dateAdded, name: v.vulnerabilityName, description: v.shortDescription }])) };
}

/** Load the KEV catalogue: live if it works, otherwise the snapshot. */
export async function loadKev(http: FeedHttp, snapshot: unknown): Promise<Kev> {
  let reason: string;
  try {
    const live = await http.getJson(KEV_URL);
    if (isKev(live)) return kevFrom(live, { source: 'live', asOf: live.dateReleased ?? live.catalogVersion ?? 'unknown' });
    reason = 'the live KEV answer was not in the expected format';
  } catch (error) {
    reason = `the live KEV request failed (${String(error).slice(0, 120)})`;
  }
  if (!isKev(snapshot)) throw new Error(`${reason}, and the KEV snapshot is not usable either`);
  return kevFrom(snapshot, { source: 'snapshot', asOf: snapshot.fetchedAt ?? snapshot.dateReleased ?? 'unknown', reason });
}

/** Direct EXPLOITED evidence if KEV lists the CVE, dated by KEV's `dateAdded` (day precision). */
export function kevEvidence(kev: Kev, cveId: string, productKey: string): Evidence | undefined {
  const entry = kev.added.get(cveId.toUpperCase());
  if (!entry) return undefined;
  const text = [entry.name, entry.description].filter(Boolean).join(': ').replace(/\s+/g, ' ').trim();
  return exploitedFromFeed({ source: 'kev', cveId, date: entry.date, productKey, ...(text ? { excerpt: text.length > 240 ? `${text.slice(0, 239)}…` : text } : {}) });
}

// --- OSV ---

const OSV_API = 'https://api.osv.dev/v1';

interface OsvSnapshotFile {
  fetchedAt?: string;
  results: OsvPurlResult[];
  vulns: Record<string, { aliases?: string[] }>;
}

function isOsvSnapshot(value: unknown): value is OsvSnapshotFile {
  const v = value as OsvSnapshotFile | null;
  return Array.isArray(v?.results) && typeof v?.vulns === 'object' && v.vulns !== null;
}

export interface OsvAnswer extends FeedStatus {
  results: OsvPurlResult[];
  /** Aliases per advisory id, for `matchSbom`. */
  aliases: Map<string, string[]>;
  /** Purls for which OSV said there are more advisories than it sent. */
  incomplete: string[];
  /** Advisory ids whose aliases could not be fetched. */
  unresolved: string[];
  /** Snapshot only: purls the snapshot has no answer for. */
  notCovered: string[];
}

/** Run `task` over `items`, at most `limit` at a time. */
async function inBatches<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += limit) out.push(...(await Promise.all(items.slice(i, i + limit).map(task))));
  return out;
}

/** Ask OSV which advisories affect each purl, and what each advisory's aliases are. */
export async function queryOsv(http: FeedHttp, snapshot: unknown, purls: string[]): Promise<OsvAnswer> {
  let reason: string;
  try {
    const results: OsvPurlResult[] = [];
    const incomplete: string[] = [];
    let at = 0;
    for (const body of buildOsvQueries(purls)) {
      const asked = purls.slice(at, at + body.queries.length);
      at += body.queries.length;
      const parsed = parseOsvBatch(asked, (await http.postJson(`${OSV_API}/querybatch`, body)) as never);
      results.push(...parsed.results);
      incomplete.push(...parsed.incomplete);
    }
    const ids = [...new Set(results.flatMap((r) => r.ids))];
    const aliases = new Map<string, string[]>();
    const unresolved: string[] = [];
    await inBatches(ids, 5, async (id) => {
      try {
        const vuln = (await http.getJson(`${OSV_API}/vulns/${encodeURIComponent(id)}`)) as { aliases?: string[] };
        aliases.set(id, vuln.aliases ?? []);
      } catch {
        unresolved.push(id);
      }
    });
    return { source: 'live', asOf: 'live', results, aliases, incomplete, unresolved, notCovered: [] };
  } catch (error) {
    reason = `the live OSV request failed (${String(error).slice(0, 120)})`;
  }
  if (!isOsvSnapshot(snapshot)) throw new Error(`${reason}, and the OSV snapshot is not usable either`);
  const known = new Map(snapshot.results.map((r) => [r.purl, r]));
  const results = purls.filter((p) => known.has(p)).map((p) => known.get(p)!);
  const aliases = new Map(Object.entries(snapshot.vulns).map(([id, v]) => [id, v.aliases ?? []]));
  return {
    source: 'snapshot',
    asOf: snapshot.fetchedAt ?? 'unknown',
    reason,
    results,
    aliases,
    incomplete: [],
    unresolved: [],
    notCovered: purls.filter((p) => !known.has(p)),
  };
}
