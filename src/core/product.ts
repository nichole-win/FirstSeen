/**
 * Product setup validation (goal G-2.6). Pure code: takes whatever the settings form sent
 * and either returns a clean `Product` or a list of problems in plain words.
 *
 * Space keys are typed by an admin: the app has no scope to list spaces (SPEC 2.8), and it
 * can only find pages the app user is allowed to view.
 */
import type { Product } from './types';

const PRODUCT_KEY = /^[a-z0-9][a-z0-9-]{0,39}$/;
const JIRA_PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,9}$/;
const SPACE_KEY = /^[A-Za-z][A-Za-z0-9]{1,254}$/;
const PAGE_ID = /^\d{1,20}$/;

export type ProductResult = { ok: true; product: Product } | { ok: false; errors: string[] };

/** Accept a list or a comma/space separated string; trim, drop empties, remove repeats. */
function list(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[\s,]+/) : [];
  return [...new Set(raw.map((v) => String(v).trim()).filter(Boolean))];
}

export function validateProduct(input: unknown): ProductResult {
  const i = (input ?? {}) as Record<string, unknown>;
  const errors: string[] = [];

  const key = String(i.key ?? '').trim();
  if (!PRODUCT_KEY.test(key)) errors.push('Product ID: use lower-case letters, digits and "-", at most 40 characters, starting with a letter or digit.');

  const name = String(i.name ?? '').trim();
  if (!name || name.length > 100) errors.push('Product name: required, at most 100 characters.');

  const version = String(i.version ?? '').trim();
  if (version.length > 50) errors.push('Version: at most 50 characters.');

  const jiraProjectKeys = [...new Set(list(i.jiraProjectKeys).map((k) => k.toUpperCase()))];
  for (const k of jiraProjectKeys) if (!JIRA_PROJECT_KEY.test(k)) errors.push(`Jira project key "${k}" is not valid (for example FSDEMO).`);

  const confluenceSpaceKeys = list(i.confluenceSpaceKeys);
  for (const k of confluenceSpaceKeys) if (!SPACE_KEY.test(k)) errors.push(`Confluence space key "${k}" is not valid (for example FSDEMO).`);

  if (jiraProjectKeys.length === 0 && confluenceSpaceKeys.length === 0) errors.push('Add at least one Jira project or Confluence space to search.');

  const sbom = (i.sbom ?? {}) as Record<string, unknown>;
  const pageId = String(sbom.pageId ?? '').trim();
  if (pageId && !PAGE_ID.test(pageId)) errors.push('Parts list: paste the address of the Confluence page, or its number.');
  if (sbom.attachmentId || sbom.issueKey) errors.push('Only an SBOM stored on a Confluence page is supported for now.');

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    product: {
      key,
      name,
      ...(version ? { version } : {}),
      jiraProjectKeys,
      confluenceSpaceKeys,
      sbom: pageId ? { pageId } : {},
    },
  };
}

/** Shown next to the space field in the setup screen. */
export const SPACE_HINT =
  'Type the space keys. FirstSeen can only find pages that the app user is allowed to view: grant that user access to each space.';
