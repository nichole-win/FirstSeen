// S1a (G-0.2): creates 4 Jira issues holding a CVE id in different places, then
// asks the DEPLOYED app's jira-search spike every 10 s until each issue shows up.
// That gives the index lag per place. Run: npm run spike:s1a
// Needs in .env: SEED_* credentials, SPIKE_JIRA_PROJECT, SPIKE_SECRET and SPIKE_URL (the webtrigger URL).
import { toAdf } from '../seed/lib.mjs';

const need = (n) => process.env[n] || (console.error(`Missing ${n} in .env`), process.exit(1));
const site = need('SEED_SITE').replace(/^https?:\/\//, '').replace(/\/$/, '');
const project = need('SPIKE_JIRA_PROJECT'); // spikes use their own project so demo data stays clean
const auth = `Basic ${Buffer.from(`${need('SEED_ENGINEER_EMAIL')}:${need('SEED_ENGINEER_TOKEN')}`).toString('base64')}`;
const spikeUrl = need('SPIKE_URL');
const secret = need('SPIKE_SECRET');
const ID = 'CVE-2024-3094';
const FAKE = 'CVE-2024-30940';

async function jira(method, path, body) {
  const res = await fetch(`https://${site}${path}`, {
    method,
    headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}
const create = (summary, text) =>
  jira('POST', '/rest/api/3/issue', {
    fields: { project: { key: project }, issuetype: { name: process.env.SEED_ISSUE_TYPE || 'Task' }, summary, description: toAdf(text) },
  });

// Timing here is an experiment clock only; it never dates evidence.
const born = {};
const make = async (label, summary, text) => {
  const issue = await create(summary, text);
  born[label] = { key: issue.key, at: Date.now() };
  return issue;
};
await make('summary', `S1a spike: ${ID} in the summary`, 'Nothing special in the description.');
await make('description', 'S1a spike: id only in the description', `The description mentions ${ID} once.`);
const c = await make('comment', 'S1a spike: id only in a comment', 'Nothing special in the description.');
await jira('POST', `/rest/api/3/issue/${c.key}/comment`, { body: toAdf(`A comment about ${ID}.`) });
born.comment.at = Date.now(); // the comment is the thing being indexed
await make('lookalike', `S1a spike: look-alike ${FAKE}`, 'Must not be returned for the shorter id.');
console.log('Created:', Object.entries(born).map(([l, b]) => `${l}=${b.key}`).join(' '));

const firstSeen = {}; // `${label}|${query}` -> seconds
const deadline = Date.now() + 10 * 60 * 1000;
let last;
while (Date.now() < deadline) {
  const res = await fetch(`${spikeUrl}?spike=jira-search&project=${project}`, { headers: { 'x-spike-secret': secret } });
  last = (await res.json()).result;
  if (!last) { console.error('Spike answered', res.status, JSON.stringify(last)); process.exit(1); }
  for (const [label, b] of Object.entries(born)) {
    for (const [query, r] of Object.entries(last)) {
      const k = `${label}|${query}`;
      if (!(k in firstSeen) && r.keys?.includes(b.key)) firstSeen[k] = Math.round((Date.now() - b.at) / 1000);
    }
  }
  const wanted = ['summary|textPhrase', 'description|textPhrase', 'comment|textPhrase'];
  if (wanted.every((k) => k in firstSeen)) break;
  await new Promise((r) => setTimeout(r, 10000));
}
console.log('\nSeconds from creation until each query first returned each issue ("-" = not found):');
const queries = Object.keys(last ?? {});
console.log(['issue', ...queries].join('\t'));
for (const label of Object.keys(born)) {
  console.log([label, ...queries.map((q) => firstSeen[`${label}|${q}`] ?? '-')].join('\t'));
}
console.log('\nHTTP status per query:', Object.fromEntries(queries.map((q) => [q, last[q].status])));
