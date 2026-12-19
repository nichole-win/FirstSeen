/**
 * Jira adapter (goals G-2.2a and G-2.2b): finds CVE mentions in Jira and dates each
 * one by the source system's own timestamp.
 *
 * All HTTP goes through the injected `JiraClient`, so this file is plain TypeScript with
 * no Forge imports (the Forge client is in forgeJira.ts). Search finds candidate issues;
 * `cve.ts` then confirms ids in the real text, which removes look-alike hits.
 *
 * What counts as a mention, and when it happened:
 *  - summary / description: dated by their history in the changelog. If the id was in
 *    the text when the issue was created: `jira-issue` at the issue's `created`.
 *    If a later edit added it: `jira-desc-change` at that change's time.
 *  - comments: `jira-comment` at the comment's `created`. Jira keeps no comment history,
 *    so an EDITED comment (updated differs from created) is `inferred`: the id may have
 *    been added by the edit.
 * Every timestamp is normalised to UTC ISO (`normalizeSourceTime`).
 */
import { adfToText, type AdfNode } from '../core/cve';
import { evidenceFromText } from '../core/ladder';
import { normalizeSourceTime } from '../core/time';
import type { Evidence, Source } from '../core/types';

// --- What the Forge client has to provide (shapes verified against the live API) ---

export interface JiraIssue {
  key: string;
  fields: {
    summary?: string;
    description?: AdfNode | null;
    created: string;
    creator?: { displayName?: string; accountId?: string };
  };
}
export interface JiraComment {
  id: string;
  author?: { displayName?: string; accountId?: string };
  body?: AdfNode | null;
  created: string;
  updated: string;
}
export interface JiraChange {
  id: string;
  author?: { displayName?: string; accountId?: string };
  created: string;
  items: { field: string; fromString?: string | null; toString?: string | null }[];
}

export interface JiraClient {
  /** POST /rest/api/3/search/jql */
  searchIssues(jql: string, pageToken?: string): Promise<{ issues: JiraIssue[]; nextPageToken?: string }>;
  /** GET /rest/api/3/issue/{key}?fields=...: one issue, or undefined if it no longer exists (404). */
  getIssue(issueKey: string): Promise<JiraIssue | undefined>;
  /** GET /rest/api/3/issue/{key}/comment */
  getComments(issueKey: string, startAt: number): Promise<{ comments: JiraComment[]; total: number }>;
  /** GET /rest/api/3/issue/{key}/changelog */
  getChangelog(issueKey: string, startAt: number): Promise<{ values: JiraChange[]; total: number }>;
}

// --- Search ---

/** Jira project keys look like FS or MY_PROJ. Checking keeps odd text out of the JQL. */
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,9}$/;

export function buildJql(projectKeys: string[]): string {
  if (projectKeys.length === 0) throw new Error('no Jira project keys given');
  for (const k of projectKeys) if (!PROJECT_KEY.test(k)) throw new Error(`invalid Jira project key: "${k}"`);
  return `project in (${projectKeys.join(', ')}) AND (text ~ "CVE*" OR text ~ "EUVD*") ORDER BY created ASC`;
}

/** One page of candidate issues. Pass `nextPageToken` back in to continue. */
export async function searchPage(client: JiraClient, projectKeys: string[], pageToken?: string) {
  return client.searchIssues(buildJql(projectKeys), pageToken);
}

// --- Dating ---

interface TextVersion {
  text: string;
  at: string;
  source: Source;
  actor?: string;
  actorId?: string;
  changeId?: string;
  commentId?: string;
  basis?: 'inferred';
}

/** Every page of a paged endpoint, 100 items at a time. */
async function all<T>(fetchPage: (startAt: number) => Promise<{ items: T[]; total: number }>): Promise<T[]> {
  const out: T[] = [];
  for (;;) {
    const page = await fetchPage(out.length);
    out.push(...page.items);
    if (page.items.length === 0 || out.length >= page.total) return out;
  }
}

/** The text of one field over time: the original, then each edit. */
function fieldVersions(issue: JiraIssue, field: 'summary' | 'description', changes: JiraChange[]): TextVersion[] {
  const created = normalizeSourceTime(issue.fields.created);
  const edits = changes
    .flatMap((c) => c.items.filter((i) => i.field === field).map((i) => ({ c, item: i })))
    .sort((a, b) => Date.parse(normalizeSourceTime(a.c.created)) - Date.parse(normalizeSourceTime(b.c.created)));
  const current = field === 'summary' ? (issue.fields.summary ?? '') : adfToText(issue.fields.description);
  // The original text is what the first edit replaced; with no edits it is the current text.
  const original = edits.length > 0 ? (edits[0]!.item.fromString ?? '') : current;
  const versions: TextVersion[] = [{ text: original, at: created, source: 'jira-issue', actor: issue.fields.creator?.displayName, actorId: issue.fields.creator?.accountId }];
  for (const { c, item } of edits) {
    versions.push({
      text: item.toString ?? '',
      at: normalizeSourceTime(c.created),
      source: 'jira-desc-change',
      actor: c.author?.displayName,
      actorId: c.author?.accountId,
      changeId: c.id,
    });
  }
  return versions;
}

/** Evidence from a timeline: each version only adds what the one before did not have. */
function evidenceFromVersions(
  versions: TextVersion[],
  issueKey: string,
  productKey: string,
  resolveAlias?: (id: string) => string | undefined,
): { evidence: Evidence[]; unresolved: string[] } {
  const evidence: Evidence[] = [];
  const unresolved: string[] = [];
  let before = new Set<string>();
  for (const v of versions) {
    const read = (text: string) =>
      evidenceFromText(
        text,
        {
          productKey,
          source: v.source,
          ref: { url: `/browse/${issueKey}`, issueKey, ...(v.changeId ? { changeId: v.changeId } : {}), ...(v.commentId ? { commentId: v.commentId } : {}) },
          observedAt: v.at,
          ...(v.actor ? { actor: v.actor } : {}),
          ...(v.actorId ? { actorId: v.actorId } : {}),
        },
        resolveAlias,
      );
    const now = read(v.text);
    for (const u of now.unresolved) if (!unresolved.includes(u)) unresolved.push(u);
    for (const e of now.evidence) {
      if (!before.has(`${e.cveId}:${e.kind}`)) evidence.push(v.basis ? { ...e, basis: v.basis } : e);
    }
    before = new Set(now.evidence.map((e) => `${e.cveId}:${e.kind}`));
  }
  return { evidence, unresolved };
}

/**
 * All evidence for one issue: summary and description history, plus every comment.
 * Makes 1 + comment pages + changelog pages calls (100 items per page).
 */
export async function evidenceFromIssue(
  client: JiraClient,
  issue: JiraIssue,
  productKey: string,
  resolveAlias?: (id: string) => string | undefined,
): Promise<{ evidence: Evidence[]; unresolved: string[] }> {
  const changes = await all((startAt) => client.getChangelog(issue.key, startAt).then((r) => ({ items: r.values, total: r.total })));
  const comments = await all((startAt) => client.getComments(issue.key, startAt).then((r) => ({ items: r.comments, total: r.total })));

  const evidence: Evidence[] = [];
  const unresolved: string[] = [];
  const add = (r: { evidence: Evidence[]; unresolved: string[] }) => {
    evidence.push(...r.evidence);
    for (const u of r.unresolved) if (!unresolved.includes(u)) unresolved.push(u);
  };

  add(evidenceFromVersions(fieldVersions(issue, 'summary', changes), issue.key, productKey, resolveAlias));
  add(evidenceFromVersions(fieldVersions(issue, 'description', changes), issue.key, productKey, resolveAlias));
  for (const c of comments) {
    const created = normalizeSourceTime(c.created);
    const edited = normalizeSourceTime(c.updated) !== created;
    add(
      evidenceFromVersions(
        [{ text: adfToText(c.body), at: created, source: 'jira-comment', actor: c.author?.displayName, actorId: c.author?.accountId, commentId: c.id, ...(edited ? { basis: 'inferred' as const } : {}) }],
        issue.key,
        productKey,
        resolveAlias,
      ),
    );
  }
  // A readable name for the source: the issue's current summary, cut to 120 characters.
  const title = (issue.fields.summary ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return { evidence: title ? evidence.map((e) => ({ ...e, ref: { ...e.ref, title } })) : evidence, unresolved };
}
