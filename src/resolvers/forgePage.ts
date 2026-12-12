/**
 * Reads the text of ONE Confluence page as the person looking at it (`asUser`), so Confluence
 * applies its own permission checks (goal G-8.2). The byline item uses it to spot CVE ids on
 * the page. Scope: read:page:confluence (already declared). Never throws: on failure the
 * byline falls back to stored evidence, so the viewer sees less, never more.
 */
import { asUser, route } from '@forge/api';
import { extractIds } from '../core/cve';

const PAGE_ID = /^\d{1,19}$/;

/** Storage format is XHTML: drop tags so only the words are searched. */
const stripTags = (html: string) => html.replace(/<[^>]*>/g, ' ');

export async function lookupPageCves(pageId: string): Promise<string[]> {
  if (!PAGE_ID.test(pageId)) return [];
  try {
    const res = await asUser().requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=storage`, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Confluence ${res.status}`);
    const body = ((await res.json()) as { title?: string; body?: { storage?: { value?: string } } });
    const text = `${body.title ?? ''}\n${stripTags(body.body?.storage?.value ?? '')}`;
    return extractIds(text).filter((m) => m.kind === 'CVE').map((m) => m.id);
  } catch (e) {
    console.warn('byline: could not read the page text', String(e));
    return [];
  }
}
