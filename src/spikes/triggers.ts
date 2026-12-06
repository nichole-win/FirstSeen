/**
 * SPIKE ONLY (G-0.5b and G-0.10): product event triggers that write a storage
 * record, so we can measure how quickly an event arrives and find out which
 * product's storage a function can see.
 *
 *  - onJiraComment   (Jira event avi:jira:commented:issue)      -> writes spike:jira:<commentId>
 *  - onConfluencePage (Confluence event avi:confluence:updated:page) -> writes spike:confluence:<pageId>:<version>
 *
 * Each handler also (a) lists every `spike:` record it can see, to show whether
 * Jira-written and Confluence-written records are visible to each other, and
 * (b) in the Jira handler, calls Confluence as the app, to test cross-product calls.
 */
import { asApp, route } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';

/** How many `spike:` records of each origin this function can currently read. */
async function visibleOrigins(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  const page = await kvs.query().where('key', WhereConditions.beginsWith('spike:')).limit(100).getMany<unknown>();
  for (const { key } of page.results) {
    const origin = key.split(':')[1] ?? '?';
    counts[origin] = (counts[origin] ?? 0) + 1;
  }
  return counts;
}

/** Jira: an issue comment was created or edited. */
export async function onJiraComment(event: any): Promise<void> {
  const handlerStartedAtMs = Date.now(); // measurement only, never used to date evidence
  const comment = event?.comment ?? {};

  // Cross-product test: can a function running for a JIRA event call CONFLUENCE as the app?
  const conf = await asApp().requestConfluence(route`/wiki/api/v2/pages?limit=1`, { headers: { Accept: 'application/json' } });

  await kvs.set(`spike:jira:${comment.id ?? handlerStartedAtMs}`, {
    origin: 'jira',
    issueKey: event?.issue?.key,
    commentCreated: comment.created, // source timestamp from Jira
    commentUpdated: comment.updated,
    handlerStartedAtMs,
    handlerStartedAt: new Date(handlerStartedAtMs).toISOString(),
    deliveryMs: comment.created ? handlerStartedAtMs - Date.parse(comment.created) : null,
    selfGenerated: event?.selfGenerated,
    eventKeys: Object.keys(event ?? {}),
    confluenceCallStatus: conf.status,
    visibleOrigins: await visibleOrigins(),
  });
  console.log(`spike: stored Jira comment ${comment.id}, Confluence call ${conf.status}`);
}

/** Confluence: a page was updated. */
export async function onConfluencePage(event: any): Promise<void> {
  const handlerStartedAtMs = Date.now(); // measurement only
  const content = event?.content ?? {};
  await kvs.set(`spike:confluence:${content.id ?? handlerStartedAtMs}:${content.version?.number ?? 0}`, {
    origin: 'confluence',
    title: content.title,
    version: content.version?.number,
    versionCreatedAt: content.version?.when ?? content.version?.createdAt,
    handlerStartedAtMs,
    handlerStartedAt: new Date(handlerStartedAtMs).toISOString(),
    eventKeys: Object.keys(event ?? {}),
    contentKeys: Object.keys(content),
    hasBody: Boolean(content.body),
    visibleOrigins: await visibleOrigins(),
  });
  console.log(`spike: stored Confluence page ${content.id} v${content.version?.number}`);
}

/** Web trigger helper: every `spike:` record, newest handler start first. */
export async function listSpikeRecords() {
  const page = await kvs.query().where('key', WhereConditions.beginsWith('spike:')).limit(100).getMany<any>();
  return page.results
    .map(({ key, value }) => ({ key, ...value }))
    .sort((a, b) => (b.handlerStartedAtMs ?? 0) - (a.handlerStartedAtMs ?? 0));
}

/** Web trigger helper: delete all spike records so a measurement run starts clean. */
export async function clearSpikeRecords(): Promise<number> {
  const page = await kvs.query().where('key', WhereConditions.beginsWith('spike:')).limit(100).getMany<unknown>();
  for (const { key } of page.results) await kvs.delete(key);
  return page.results.length;
}
