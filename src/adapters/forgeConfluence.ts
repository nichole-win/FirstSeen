/**
 * The real Confluence client: calls Confluence as the app. Scopes: `search:confluence`
 * (search) and `read:page:confluence` (versions and bodies). A failed call throws with the
 * status code only, never the response body.
 */
import { asApp, route } from '@forge/api';
import type { ConfluenceClient } from './confluence';

type Res = Awaited<ReturnType<ReturnType<typeof asApp>['requestConfluence']>>;

async function json<T>(res: Res, what: string): Promise<T> {
  if (!res.ok) throw new Error(`Confluence ${what} failed with status ${res.status}`);
  return (await res.json()) as T;
}

/** `_links.next` is a relative URL that carries a `cursor` parameter: take just the cursor. */
function cursorOf(next?: string): string | undefined {
  if (!next) return undefined;
  return new URL(next, 'https://example.invalid').searchParams.get('cursor') ?? undefined;
}

export const forgeConfluence: ConfluenceClient = {
  async searchPages(cql, cursor) {
    const res = cursor
      ? await asApp().requestConfluence(route`/wiki/rest/api/search?cql=${cql}&limit=50&cursor=${cursor}`, { headers: { Accept: 'application/json' } })
      : await asApp().requestConfluence(route`/wiki/rest/api/search?cql=${cql}&limit=50`, { headers: { Accept: 'application/json' } });
    const data = await json<{ results?: { content?: { id?: string; title?: string }; title?: string }[]; _links?: { next?: string } }>(res, 'search');
    const results = (data.results ?? [])
      .filter((r) => r.content?.id)
      .map((r) => ({ id: String(r.content!.id), title: r.content?.title ?? r.title ?? '' }));
    return { results, nextCursor: cursorOf(data._links?.next) };
  },
  async listVersions(pageId, cursor) {
    const res = cursor
      ? await asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}/versions?limit=100&cursor=${cursor}`, { headers: { Accept: 'application/json' } })
      : await asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}/versions?limit=100`, { headers: { Accept: 'application/json' } });
    const data = await json<{ results: { number: number; createdAt: string }[]; _links?: { next?: string } }>(res, 'version list');
    return { versions: data.results, nextCursor: cursorOf(data._links?.next) };
  },
  async getVersionBody(pageId, version) {
    const res = await asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}?version=${version}&body-format=storage`, { headers: { Accept: 'application/json' } });
    const data = await json<{ body?: { storage?: { value?: string } } }>(res, 'page body');
    return data.body?.storage?.value ?? '';
  },
};
