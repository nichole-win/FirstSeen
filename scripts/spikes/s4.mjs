// S4 + S2c (G-0.10 and G-0.5b). Posts Jira comments and Confluence page edits, and watches the
// deployed event triggers write storage records through the `records` spike.
//   Phase 1: 5 Jira comments (manager account), each timed until its record appears.
//   Phase 2: 3 Confluence page edits (engineer), each timed the same way.
//   Phase 3: 1 more Jira comment, to see whether the Jira function can now read the
//            record the Confluence function wrote (is storage shared between products?).
// Run: npm run spike:s4   (needs SPIKE_URL, SPIKE_SECRET and a page in scripts/spikes/s2-pages.json)
import { readFileSync } from 'node:fs';
import { toAdf } from '../seed/lib.mjs';

const need = (n) => process.env[n] || (console.error(`Missing ${n} in .env`), process.exit(1));
const site = need('SEED_SITE').replace(/^https?:\/\//, '').replace(/\/$/, '');
const project = need('SPIKE_JIRA_PROJECT');
const basic = (who) => `Basic ${Buffer.from(`${need(`SEED_${who.toUpperCase()}_EMAIL`)}:${need(`SEED_${who.toUpperCase()}_TOKEN`)}`).toString('base64')}`;
const spikeUrl = need('SPIKE_URL');
const secret = need('SPIKE_SECRET');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(who, method, path, body, attempt = 1) {
  const res = await fetch(`https://${site}${path}`, {
    method,
    headers: { Authorization: basic(who), Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (res.status === 409 && attempt < 6) { await sleep(1500); return api(who, method, path, body, attempt + 1); }
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.status === 204 ? null : res.json();
}
const records = async (clear = false) => {
  const res = await fetch(`${spikeUrl}?spike=records${clear ? '&clear=1' : ''}`, { headers: { 'x-spike-secret': secret } });
  const json = await res.json();
  if (!json.result) throw new Error(`records spike answered ${res.status}: ${JSON.stringify(json).slice(0, 300)}`);
  return json.result.records;
};
/** Waits until a record with this key prefix exists; returns [record, seconds since `since`]. */
async function waitFor(prefix, since, timeoutMs = 180000) {
  while (Date.now() - since < timeoutMs) {
    const hit = (await records()).find((r) => r.key.startsWith(prefix));
    if (hit) return [hit, (Date.now() - since) / 1000];
    await sleep(2000);
  }
  return [null, null];
}

await records(true); // start clean
const issue = await api('engineer', 'POST', '/rest/api/3/issue', {
  fields: { project: { key: project }, issuetype: { name: process.env.SEED_ISSUE_TYPE || 'Task' }, summary: 'S4 spike: comment trigger timing', description: toAdf('Comments on this issue time the event trigger.') },
});
console.log('Issue', issue.key);

const jiraRows = [];
async function comment(label) {
  const posted = Date.now(); // experiment clock only
  const c = await api('manager', 'POST', `/rest/api/3/issue/${issue.key}/comment`, { body: toAdf(`S4 ${label} ${new Date(posted).toISOString()}`) });
  const [rec, seconds] = await waitFor(`spike:jira:${c.id}`, posted);
  jiraRows.push({ label, commentId: c.id, seconds, rec });
  console.log(`${label}: ${rec ? `record after ${seconds.toFixed(1)} s, delivery to handler ${(rec.deliveryMs / 1000).toFixed(1)} s, Confluence call ${rec.confluenceCallStatus}` : 'NO RECORD within 180 s'}`);
}
console.log('\nPhase 1: Jira comments');
for (let i = 1; i <= 5; i++) await comment(`comment ${i}`);

console.log('\nPhase 2: Confluence page edits');
const pages = JSON.parse(readFileSync(new URL('./s2-pages.json', import.meta.url), 'utf8'));
const target = pages.find((p) => p.label === 'continuous');
const confRows = [];
for (let i = 1; i <= 3; i++) {
  const current = await api('engineer', 'GET', `/wiki/api/v2/pages/${target.id}`);
  const next = current.version.number + 1;
  const edited = Date.now();
  await api('engineer', 'PUT', `/wiki/api/v2/pages/${target.id}`, {
    id: target.id, status: 'current', title: current.title,
    body: { representation: 'storage', value: `<p>S4 edit ${i} at ${new Date(edited).toISOString()}</p>` }, version: { number: next },
  });
  const [rec, seconds] = await waitFor(`spike:confluence:${target.id}:${next}`, edited);
  confRows.push({ next, seconds, rec });
  console.log(`edit ${i} (v${next}): ${rec ? `record after ${seconds.toFixed(1)} s; event keys ${rec.eventKeys}; content keys ${rec.contentKeys}; has body: ${rec.hasBody}` : 'NO RECORD within 180 s'}`);
}

console.log('\nPhase 3: one more Jira comment, after Confluence wrote records');
await comment('comment 6 (after confluence)');

const last = jiraRows.at(-1)?.rec;
const firstConfluence = confRows[0]?.rec;
console.log('\n=== Summary ===');
const secs = jiraRows.slice(0, 5).map((r) => r.seconds).filter((s) => s !== null);
console.log(`Jira comment -> record (5 runs): ${secs.map((s) => s.toFixed(1)).join(', ')} s; max ${Math.max(...secs).toFixed(1)} s; all < 60 s: ${secs.length === 5 && Math.max(...secs) < 60}`);
console.log(`Jira function calling Confluence as the app: statuses ${jiraRows.map((r) => r.rec?.confluenceCallStatus).join(', ')}`);
console.log(`Origins visible to the first Confluence handler: ${JSON.stringify(firstConfluence?.visibleOrigins)}`);
console.log(`Origins visible to the last Jira handler:       ${JSON.stringify(last?.visibleOrigins)}`);
