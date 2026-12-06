// S2 setup (G-0.4 / G-0.5a): builds two pages in the spike space with 8 versions each.
//   continuous: the CVE is added in v4 and stays        (expected first version: 4)
//   flapping:   added in v3, removed in v5, added in v7 (expected first version: 3,
//               "present continuously since" would be 7: the case bisect can get wrong)
// Writes the page ids to scripts/spikes/s2-pages.json, then calls the deployed
// confluence-versions spike for each. Run: npm run spike:s2
import { writeFileSync } from 'node:fs';

const need = (n) => process.env[n] || (console.error(`Missing ${n} in .env`), process.exit(1));
const site = need('SEED_SITE').replace(/^https?:\/\//, '').replace(/\/$/, '');
const spaceKey = need('SPIKE_CONFLUENCE_SPACE');
const auth = `Basic ${Buffer.from(`${need('SEED_ENGINEER_EMAIL')}:${need('SEED_ENGINEER_TOKEN')}`).toString('base64')}`;
const spikeUrl = need('SPIKE_CONF_URL');
const secret = need('SPIKE_SECRET');
const ID = 'CVE-2024-3094';
const run = Date.now().toString(36);

async function conf(method, path, body, attempt = 1) {
  const res = await fetch(`https://${site}${path}`, {
    method,
    headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  // Confluence answers 409 when an edit lands while the previous save is still being
  // committed. Waiting a moment and retrying the same version number fixes it.
  if (res.status === 409 && attempt < 6) {
    await new Promise((r) => setTimeout(r, 1500));
    return conf(method, path, body, attempt + 1);
  }
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}
const space = (await conf('GET', `/wiki/api/v2/spaces?keys=${spaceKey}`)).results[0];

/** Body of version n. `has(n)` says whether the id is in the text of that version. */
const bodyFor = (n, has) =>
  `<p>Revision ${n} of the weekly notes.</p>${has(n) ? `<p>Heard about ${ID} today.</p>` : ''}<p>Filler line ${n}.</p>`;

async function build(label, has) {
  const title = `S2 ${run} ${label}`;
  const page = await conf('POST', '/wiki/api/v2/pages', {
    spaceId: space.id, status: 'current', title, body: { representation: 'storage', value: bodyFor(1, has) },
  });
  for (let n = 2; n <= 8; n++) {
    await conf('PUT', `/wiki/api/v2/pages/${page.id}`, {
      id: page.id, status: 'current', title, body: { representation: 'storage', value: bodyFor(n, has) }, version: { number: n },
    });
  }
  return { label, id: page.id, title, expectedFirstVersion: [1, 2, 3, 4, 5, 6, 7, 8].find(has) };
}
const pages = [
  await build('continuous', (n) => n >= 4),
  await build('flapping', (n) => n === 3 || n === 4 || n >= 7),
];
writeFileSync(new URL('./s2-pages.json', import.meta.url), `${JSON.stringify(pages, null, 2)}\n`);
console.log('Created:', pages.map((p) => `${p.label}=${p.id}`).join(' '));

for (const p of pages) {
  const res = await fetch(`${spikeUrl}?spike=confluence-versions&page=${p.id}`, { headers: { 'x-spike-secret': secret } });
  const json = await res.json();
  console.log(`\n== ${p.label} (page ${p.id}), HTTP ${res.status}`);
  if (!json.result) { console.log(JSON.stringify(json).slice(0, 500)); continue; }
  const r = json.result;
  console.log('list:', JSON.stringify(r.list), '| version keys:', r.sampleVersionKeys.join(','));
  console.log('single-version endpoint:', JSON.stringify(r.singleVersionEndpoint));
  console.log('v\tHTTP\tms\treturnedV\tcontainsId\tbodyLen\tcreatedAt (list)');
  for (const v of r.perVersion) console.log([v.number, v.status, v.ms, v.returnedVersion, v.containsId, v.bodyLength, v.listCreatedAt].join('\t'));
  console.log('expected first version containing the id:', p.expectedFirstVersion);
}
