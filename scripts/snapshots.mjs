// Regenerates the trimmed feed snapshots in data/snapshots/ (SPEC 2.1.3).
// Run from a laptop: `npm run snapshots`. Only public data is requested.
import { readFileSync, writeFileSync } from 'node:fs';

const story = JSON.parse(readFileSync(new URL('./seed/story.json', import.meta.url), 'utf8'));
const demoCves = [story.cve, ...story.alternatives.map((a) => a.cve)];
// When this copy was taken. This describes the snapshot; it never dates evidence.
const fetchedAt = new Date().toISOString();

async function getJson(url, init) {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}

function write(name, data) {
  writeFileSync(new URL(`../data/snapshots/${name}`, import.meta.url), `${JSON.stringify(data, null, 2)}\n`);
}

const KEV_URL = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
const kev = await getJson(KEV_URL);
write('kev.json', {
  source: KEV_URL,
  fetchedAt,
  catalogVersion: kev.catalogVersion,
  dateReleased: kev.dateReleased,
  trimmedTo: demoCves,
  vulnerabilities: kev.vulnerabilities.filter((v) => demoCves.includes(v.cveID)),
});

const batch = await getJson('https://api.osv.dev/v1/querybatch', {
  method: 'POST',
  body: JSON.stringify({ queries: story.sbomPurls.map((purl) => ({ package: { purl } })) }),
});
const results = story.sbomPurls.map((purl, i) => ({
  purl,
  ids: (batch.results[i].vulns ?? []).map((v) => v.id),
}));
const vulns = {};
for (const id of new Set(results.flatMap((r) => r.ids))) {
  const v = await getJson(`https://api.osv.dev/v1/vulns/${id}`);
  // Keep only what matching and display need.
  vulns[id] = { id: v.id, aliases: v.aliases ?? [], summary: v.summary, published: v.published, modified: v.modified };
}
write('osv.json', { source: 'https://api.osv.dev/v1', fetchedAt, results, vulns });
console.log(`KEV ${kev.catalogVersion}; OSV: ${Object.keys(vulns).length} advisories for ${results.length} purls`);
