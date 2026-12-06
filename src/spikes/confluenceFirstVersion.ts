/**
 * SPIKE ONLY (G-0.5a, S2b): run both first-version strategies against a real page.
 * Reads the page versions (v2 API, scope read:page:confluence) and decides whether
 * each version contains the id with the real extractor from src/core/cve.ts.
 */
import { asApp, route } from '@forge/api';
import { extractFromStorage } from '../core/cve';
import { bisectFirst, linearFirst } from './firstVersion';

const TARGET_ID = 'CVE-2024-3094';
const NUMERIC_ID = /^\d{1,20}$/;

export async function runConfluenceFirstVersionSpike(pageId: string) {
  if (!NUMERIC_ID.test(pageId)) throw new Error('page must be a numeric page id');

  // Version list, oldest first. A real adapter must follow `_links.next`; the spike pages are small.
  const listRes = await asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}/versions?limit=250`, {
    headers: { Accept: 'application/json' },
  });
  if (!listRes.ok) throw new Error(`version list answered ${listRes.status}`);
  const list = (await listRes.json()) as { results: { number: number; createdAt: string }[]; _links?: { next?: string } };
  const versions = [...list.results].sort((a, b) => a.number - b.number);
  const numbers = versions.map((v) => v.number);
  const createdAt = new Map(versions.map((v) => [v.number, v.createdAt]));

  /** Fetch one old version's body and look for the id with cve.ts. */
  const contains = async (version: number): Promise<boolean> => {
    const res = await asApp().requestConfluence(route`/wiki/api/v2/pages/${pageId}?version=${version}&body-format=storage`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`version ${version} answered ${res.status}`);
    const page = (await res.json()) as { body?: { storage?: { value?: string } } };
    return extractFromStorage(page.body?.storage?.value ?? '').some((m) => m.id === TARGET_ID);
  };

  const timed = async (run: typeof linearFirst) => {
    const started = Date.now(); // timing only, never used to date evidence
    const result = await run(numbers, contains);
    return { ...result, ms: Date.now() - started, observedAt: result.first === null ? null : createdAt.get(result.first) };
  };
  return {
    versionCount: numbers.length,
    hasNextPage: Boolean(list._links?.next),
    linear: await timed(linearFirst),
    bisect: await timed(bisectFirst),
  };
}
