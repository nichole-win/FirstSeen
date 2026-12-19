// Fetches public data and writes docs/replay/github.json and TABLES-GITHUB.md.
// Rules: docs/replay/PROTOCOL-GITHUB.md. Needs a logged-in `gh`.   node scripts/replay/github.mjs
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { classify } from './classify.mjs';
import { byRepo, ECOSYSTEMS, primaryRows } from './github-rules.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function gh(path, tries = 4) {
  try {
    return JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }));
  } catch (e) {
    if (tries <= 1) throw e;
    await sleep(30_000);
    return gh(path, tries - 1);
  }
}
const json = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'research-script' }, signal: AbortSignal.timeout(45_000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
};

const kev = await json('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json');
const inWindow = kev.vulnerabilities.filter((v) => v.dateAdded >= '2024-01-01' && v.dateAdded <= '2026-06-30');
console.log('KEV entries in window', inWindow.length);

const selected = [];
for (const v of inWindow) {
  const advisories = await gh(`/advisories?cve_id=${v.cveID}&type=reviewed`);
  const adv = advisories.find((a) => a.vulnerabilities?.some((x) => ECOSYSTEMS.includes(x.package?.ecosystem)));
  if (!adv) continue;
  const published = (await json(`https://cveawg.mitre.org/api/cve/${v.cveID}`)).cveMetadata.datePublished;
  if (Date.parse(v.dateAdded) - Date.parse(published.slice(0, 10)) > 60 * 86_400_000) continue;
  const owner = adv.source_code_location?.split('github.com/')[1]?.split('/')[0]?.toLowerCase();
  selected.push({ cve: v.cveID, kevDate: v.dateAdded, owner, product: v.product });
}
console.log('selected', selected.length);

const rows = [];
const truncated = [];
for (const s of selected) {
  const issues = [];
  for (let page = 1; page <= 10; page += 1) {
    await sleep(2200); // the search API allows 30 requests a minute
    const q = encodeURIComponent(`"${s.cve}" is:issue in:title,body`);
    const res = await gh(`/search/issues?q=${q}&sort=created&order=asc&per_page=100&page=${page}`);
    issues.push(...res.items);
    if (res.total_count > 1000 && page === 1) truncated.push(s.cve);
    if (res.items.length < 100) break;
  }
  for (const [repo, times] of byRepo(issues, s.cve)) {
    const bot = times.people.length === 0;
    const used = bot ? times.all : times.people;
    rows.push({ cve: s.cve, repo, kevDate: s.kevDate, upstream: !!s.owner && repo.split('/')[0].toLowerCase() === s.owner, bot, first: new Date(Math.min(...used)).toISOString(), ...classify(used, s.kevDate) });
  }
  console.log(s.cve, issues.length);
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : 0; };
const summarise = (name, set) => {
  const count = (cls) => set.filter((r) => r.cls === cls);
  const pct = (n) => (set.length ? `${n} (${Math.round((100 * n) / set.length)}%)` : '0');
  return `| ${name} | ${set.length} | ${new Set(set.map((r) => r.cve)).size} | ${pct(count('before').length)} | ${pct(count('around').length)} | ${pct(count('late').length)} | ${count('late').length ? Math.round(median(count('late').map((r) => r.lagDays))) : '-'} |`;
};
const table = [
  '| Set | Pairs | CVEs | before | around | late | median days, late |',
  '|---|---|---|---|---|---|---|',
  summarise('**Primary:** downstream, people, no catalogues', primaryRows(rows)),
  summarise('All downstream', rows.filter((r) => !r.upstream)),
  summarise('Upstream (owns the package)', rows.filter((r) => r.upstream)),
].join('\n');
const run = new Date().toISOString().slice(0, 10);
writeFileSync('docs/replay/github.json', JSON.stringify({ run, kevVersion: kev.catalogVersion, inWindow: inWindow.length, selected: selected.map((s) => s.cve), truncated, rows }, null, 1) + '\n');
writeFileSync('docs/replay/TABLES-GITHUB.md', `Run ${run}, KEV ${kev.catalogVersion}: ${inWindow.length} entries in the window, ${selected.length} selected${truncated.length ? `; search results capped at 1,000 for ${truncated.join(', ')}` : ''}. Rules: [PROTOCOL-GITHUB.md](PROTOCOL-GITHUB.md).\n\n${table}\n`);
console.log(table);
