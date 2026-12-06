// S2b (G-0.5a): adds two harder pages to the ones `npm run spike:s2` made, then runs the
// deployed confluence-first-version spike (linear and bisect) on all four pages.
//   earlybird: id in v2-v3, removed v4-v6, back in v7-v8 (true first = 2, bisect says 7)
//   long:      24 versions, id added in v13 and stays    (the n > 20 path)
// Run: npm run spike:s2b   (needs scripts/spikes/s2-pages.json from spike:s2)
import { readFileSync, writeFileSync } from 'node:fs';

const need = (n) => process.env[n] || (console.error(`Missing ${n} in .env`), process.exit(1));
const site = need('SEED_SITE').replace(/^https?:\/\//, '').replace(/\/$/, '');
const spaceKey = need('SPIKE_CONFLUENCE_SPACE');
const auth = `Basic ${Buffer.from(`${need('SEED_ENGINEER_EMAIL')}:${need('SEED_ENGINEER_TOKEN')}`).toString('base64')}`;
const spikeUrl = need('SPIKE_CONF_URL');
const secret = need('SPIKE_SECRET');
const ID = 'CVE-2024-3094';
const run = Date.now().toString(36);
const file = new URL('./s2-pages.json', import.meta.url);
const pages = JSON.parse(readFileSync(file, 'utf8'));

async function conf(method, path, body, attempt = 1) {
  const res = await fetch(`https://${site}${path}`, {
    method,
    headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  // 409 = the previous save is still being committed; wait and retry the same request.
  if (res.status === 409 && attempt < 6) {
    await new Promise((r) => setTimeout(r, 1500));
    return conf(method, path, body, attempt + 1);
  }
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}
const space = (await conf('GET', `/wiki/api/v2/spaces?keys=${spaceKey}`)).results[0];
const bodyFor = (n, has) => `<p>Revision ${n} of the weekly notes.</p>${has(n) ? `<p>Heard about ${ID} today.</p>` : ''}<p>Filler line ${n}.</p>`;

async function build(label, versions, has) {
  const title = `S2b ${run} ${label}`;
  const page = await conf('POST', '/wiki/api/v2/pages', { spaceId: space.id, status: 'current', title, body: { representation: 'storage', value: bodyFor(1, has) } });
  for (let n = 2; n <= versions; n++) {
    await conf('PUT', `/wiki/api/v2/pages/${page.id}`, { id: page.id, status: 'current', title, body: { representation: 'storage', value: bodyFor(n, has) }, version: { number: n } });
  }
  const all = Array.from({ length: versions }, (_, i) => i + 1);
  return { label, id: page.id, title, expectedFirstVersion: all.find(has) };
}
if (!pages.some((p) => p.label === 'earlybird')) pages.push(await build('earlybird', 8, (n) => (n >= 2 && n <= 3) || n >= 7));
if (!pages.some((p) => p.label === 'long')) pages.push(await build('long', 24, (n) => n >= 13));
writeFileSync(file, `${JSON.stringify(pages, null, 2)}\n`);

console.log('page\tversions\ttruth\tlinear(v/fetches/ms)\tbisect(v/fetches/ms)\tbisect correct?');
for (const p of pages) {
  const res = await fetch(`${spikeUrl}?spike=confluence-first-version&page=${p.id}`, { headers: { 'x-spike-secret': secret } });
  const json = await res.json();
  if (!json.result) { console.log(p.label, 'FAILED', res.status, JSON.stringify(json).slice(0, 300)); continue; }
  const { linear, bisect, versionCount } = json.result;
  const cell = (r) => `v${r.first}/${r.checks}/${r.ms}ms`;
  console.log([p.label, versionCount, `v${p.expectedFirstVersion}`, cell(linear), cell(bisect), bisect.first === p.expectedFirstVersion ? 'yes' : `NO (${bisect.note})`].join('\t'));
  if (linear.first !== p.expectedFirstVersion) console.log('   !! linear differs from truth:', JSON.stringify(linear));
  console.log(`   linear observedAt=${linear.observedAt}`);
}
