/**
 * SPIKE ONLY (G-0.3, S1b): which CQL queries find a CVE id inside Confluence pages?
 *
 * Runs as the app (`asApp`). Endpoint: GET /wiki/rest/api/search?cql=...
 * (v1 search, not deprecated; there is no v2 search). Scope: search:confluence.
 */
import { asApp, route } from '@forge/api';

/** Space keys look like FSSPIKE. Checking keeps odd text out of the CQL. */
const SPACE_KEY = /^[A-Za-z][A-Za-z0-9]{1,254}$/;

export const TARGET_ID = 'CVE-2024-3094';
export const LOOKALIKE_ID = 'CVE-2024-30940';

/** The queries under test. */
export function buildCql(spaceKey: string): Record<string, string> {
  if (!SPACE_KEY.test(spaceKey)) throw new Error('invalid space key');
  const s = `space = "${spaceKey}" AND type = page AND`;
  return {
    textPhrase: `${s} text ~ "\\"${TARGET_ID}\\""`,
    textPlain: `${s} text ~ "${TARGET_ID}"`,
    siteSearchPhrase: `siteSearch ~ "\\"${TARGET_ID}\\"" AND space = "${spaceKey}" AND type = page`,
    titlePhrase: `${s} title ~ "\\"${TARGET_ID}\\""`,
    textBareWord: `${s} text ~ "CVE"`,
    textWildcardCve: `${s} text ~ "CVE*"`,
    textWildcardYear: `${s} text ~ "CVE-2024*"`,
    textLookalike: `${s} text ~ "\\"${LOOKALIKE_ID}\\""`,
  };
}

/** Run one CQL query and return the matching page titles (first page only). */
async function search(cql: string) {
  const started = Date.now(); // timing only, never used to date evidence
  const res = await asApp().requestConfluence(route`/wiki/rest/api/search?cql=${cql}&limit=50`, {
    headers: { Accept: 'application/json' },
  });
  const ms = Date.now() - started;
  if (!res.ok) return { status: res.status, ms, titles: [] as string[], error: (await res.text()).slice(0, 200) };
  const data = (await res.json()) as { results?: { title?: string; content?: { title?: string } }[] };
  const titles = (data.results ?? []).map((r) => r.content?.title ?? r.title ?? '?').sort();
  return { status: res.status, ms, titles };
}

export async function runConfluenceSearchSpike(spaceKey: string) {
  const results: Record<string, unknown> = {};
  for (const [name, cql] of Object.entries(buildCql(spaceKey))) {
    results[name] = { cql, ...(await search(cql)) };
  }
  return results;
}
