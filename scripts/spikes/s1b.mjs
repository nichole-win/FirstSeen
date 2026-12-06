// S1b (G-0.3): creates 4 Confluence pages holding a CVE id in different places, then
// asks the DEPLOYED app's confluence-search spike every 10 s until each page shows up.
// Run: npm run spike:s1b. Needs SEED_* credentials, SPIKE_CONFLUENCE_SPACE, SPIKE_SECRET
// and SPIKE_CONF_URL (a webtrigger URL created for the Confluence installation).
const need = (n) => process.env[n] || (console.error(`Missing ${n} in .env`), process.exit(1));
const site = need('SEED_SITE').replace(/^https?:\/\//, '').replace(/\/$/, '');
const spaceKey = need('SPIKE_CONFLUENCE_SPACE');
const auth = `Basic ${Buffer.from(`${need('SEED_ENGINEER_EMAIL')}:${need('SEED_ENGINEER_TOKEN')}`).toString('base64')}`;
const spikeUrl = need('SPIKE_CONF_URL');
const secret = need('SPIKE_SECRET');
const ID = 'CVE-2024-3094';
const FAKE = 'CVE-2024-30940';
const run = Date.now().toString(36); // keeps titles unique when the spike is rerun

async function conf(method, path, body) {
  const res = await fetch(`https://${site}${path}`, {
    method,
    headers: { Authorization: auth, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}
const space = (await conf('GET', `/wiki/api/v2/spaces?keys=${spaceKey}`)).results[0];
const code = (t) => `<ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[${t}]]></ac:plain-text-body></ac:structured-macro>`;
const specs = {
  body: [`S1b ${run} body`, `<p>The note mentions ${ID} in normal text.</p>`],
  code: [`S1b ${run} code block`, `<p>SBOM extract:</p>${code(`{"note": "${ID}"}`)}`],
  title: [`S1b ${run} title ${ID}`, '<p>Nothing in the body.</p>'],
  lookalike: [`S1b ${run} look-alike`, `<p>${FAKE} must not match the shorter id.</p>`],
};
// Timing here is an experiment clock only; it never dates evidence.
const born = {};
for (const [label, [title, value]] of Object.entries(specs)) {
  await conf('POST', '/wiki/api/v2/pages', { spaceId: space.id, status: 'current', title, body: { representation: 'storage', value } });
  born[label] = { title, at: Date.now() };
}
console.log('Created pages:', Object.keys(born).join(', '));

const firstSeen = {};
const deadline = Date.now() + 15 * 60 * 1000;
let last;
while (Date.now() < deadline) {
  const res = await fetch(`${spikeUrl}?spike=confluence-search&space=${spaceKey}`, { headers: { 'x-spike-secret': secret } });
  const json = await res.json();
  last = json.result;
  if (!last) { console.error('Spike answered', res.status, JSON.stringify(json).slice(0, 400)); process.exit(1); }
  for (const [label, b] of Object.entries(born)) {
    for (const [query, r] of Object.entries(last)) {
      const k = `${label}|${query}`;
      if (!(k in firstSeen) && r.titles?.includes(b.title)) firstSeen[k] = Math.round((Date.now() - b.at) / 1000);
    }
  }
  if (['body', 'code', 'title'].every((l) => `${l}|textPhrase` in firstSeen || `${l}|textPlain` in firstSeen || `${l}|titlePhrase` in firstSeen)) {
    // keep polling a little so slower queries can show up too
    if (Date.now() - Math.max(...Object.values(born).map((b) => b.at)) > 90_000) break;
  }
  await new Promise((r) => setTimeout(r, 10000));
}
console.log('\nSeconds from creation until each query first returned each page ("-" = not found):');
const queries = Object.keys(last ?? {});
console.log(['page', ...queries].join('\t'));
for (const label of Object.keys(born)) console.log([label, ...queries.map((q) => firstSeen[`${label}|${q}`] ?? '-')].join('\t'));
console.log('\nStatus per query:', Object.fromEntries(queries.map((q) => [q, last[q].status])));
for (const q of queries) if (last[q].error) console.log(q, 'ERROR', last[q].error);
