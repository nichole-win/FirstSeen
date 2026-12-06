/**
 * SPIKE ONLY (G-0.4, S2a): list a page's versions and read the body of an OLD
 * version, which is what "first version containing this id" is built on.
 *
 * Endpoints (Confluence Cloud REST API v2, scope read:page:confluence):
 *   GET /wiki/api/v2/pages/{id}/versions                      list versions
 *   GET /wiki/api/v2/pages/{id}?version=N&body-format=storage body of version N
 *   GET /wiki/api/v2/pages/{page-id}/versions/{version-number} one version's details
 */
import { asApp, route } from '@forge/api';

const TARGET_ID = 'CVE-2024-3094';
const NUMERIC_ID = /^\d{1,20}$/;

interface VersionRow {
  number: number;
  createdAt: string;
  authorId?: string;
}

/** Fetch JSON as the app. Returns the status so failures are visible in the spike output. */
async function getJson(path: ReturnType<typeof route>) {
  const started = Date.now(); // timing only, never used to date evidence
  const res = await asApp().requestConfluence(path, { headers: { Accept: 'application/json' } });
  const ms = Date.now() - started;
  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    // leave data null; the status and snippet below explain what happened
  }
  return { status: res.status, ms, data, snippet: res.ok ? '' : text.slice(0, 200) };
}

export async function runConfluenceVersionsSpike(pageId: string) {
  if (!NUMERIC_ID.test(pageId)) throw new Error('page must be a numeric page id');

  // 1. List the versions (first page of results only; cursor paging comes in the real adapter).
  const list = await getJson(route`/wiki/api/v2/pages/${pageId}/versions?limit=100`);
  const versions: VersionRow[] = list.data?.results ?? [];

  // 2. Fetch the storage-format body of every listed version and test it for the id.
  const perVersion = [];
  for (const v of [...versions].sort((a, b) => a.number - b.number)) {
    const r = await getJson(route`/wiki/api/v2/pages/${pageId}?version=${v.number}&body-format=storage`);
    const body: string | undefined = r.data?.body?.storage?.value;
    perVersion.push({
      number: v.number,
      listCreatedAt: v.createdAt,
      status: r.status,
      ms: r.ms,
      returnedVersion: r.data?.version?.number,
      returnedVersionCreatedAt: r.data?.version?.createdAt,
      bodyLength: body?.length ?? null,
      containsId: body === undefined ? null : body.toUpperCase().includes(TARGET_ID),
      error: r.snippet || undefined,
    });
  }

  // 3. What does the single-version endpoint give us? (Does it include a body?)
  const first = versions[0]?.number;
  const single =
    first === undefined
      ? null
      : await getJson(route`/wiki/api/v2/pages/${pageId}/versions/${first}`);

  return {
    list: { status: list.status, ms: list.ms, count: versions.length, hasNextPage: Boolean(list.data?._links?.next), error: list.snippet || undefined },
    versionNumbers: versions.map((v) => v.number),
    sampleVersionKeys: versions[0] ? Object.keys(versions[0]) : [],
    perVersion,
    singleVersionEndpoint: single && { status: single.status, ms: single.ms, keys: Object.keys(single.data ?? {}), hasBody: Boolean(single.data?.body ?? single.data?.page?.body) },
  };
}
