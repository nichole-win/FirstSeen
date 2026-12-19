// Fetches public data and writes docs/replay/RESULTS.md and results.json. Rules: docs/replay/PROTOCOL.md.
//   node scripts/replay/run.mjs
import { writeFileSync } from 'node:fs';
import { classify, mentionTimes } from './classify.mjs';

const JIRA = 'https://issues.apache.org/jira/rest/api/2/search';
// KEV product name -> Jira projects that maintain that component (everything else is downstream).
const UPSTREAM = [
  [/log4j/i, ['LOG4J2']], [/solr/i, ['SOLR']], [/struts/i, ['WW', 'STR']], [/tomcat/i, []], [/activemq/i, ['AMQ']],
  [/ofbiz/i, ['OFBIZ']], [/spark/i, ['SPARK']], [/shiro/i, ['SHIRO']], [/flink/i, ['FLINK']], [/airflow/i, ['AIRFLOW']],
  [/superset/i, ['SUPERSET']], [/couchdb/i, ['COUCHDB']], [/kylin/i, ['KYLIN']], [/apisix/i, ['APISIX']],
  [/rocketmq/i, ['ROCKETMQ']], [/hugegraph/i, ['HUGEGRAPH']], [/axis/i, ['AXIS', 'AXIS2']], [/roller/i, ['ROL']],
  [/spring/i, []],
];

async function get(url, tries = 4) {
  const res = await fetch(url, { headers: { 'User-Agent': 'research-script' }, signal: AbortSignal.timeout(45_000) }).catch((e) => ({ ok: false, status: e.name }));
  if (res.ok) return res.json();
  if (tries <= 1) throw new Error(`${res.status} ${url}`);
  await new Promise((r) => setTimeout(r, 3000));
  return get(url, tries - 1);
}
async function pool(items, size, fn) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i]); } }));
  return out;
}

const kev = (await get('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json'));
const entries = kev.vulnerabilities.filter((v) => v.vendorProject === 'Apache');

const rows = (await pool(entries, 4, async (v) => {
  const published = (await get(`https://cveawg.mitre.org/api/cve/${v.cveID}`)).cveMetadata.datePublished;
  const issues = [];
  for (let start = 0, total = 1; start < total; start += 50) {
    const q = new URLSearchParams({ jql: `text ~ "\\"${v.cveID}\\""`, fields: 'project,created,summary,description,comment', expand: 'changelog', maxResults: '50', startAt: String(start), validateQuery: 'false' });
    const page = await get(`${JIRA}?${q}`);
    total = page.total;
    issues.push(...page.issues);
  }
  const byProject = new Map();
  for (const issue of issues) {
    const times = mentionTimes(issue, v.cveID);
    if (times.length) byProject.set(issue.fields.project.key, [...(byProject.get(issue.fields.project.key) ?? []), ...times]);
  }
  const upstream = UPSTREAM.find(([re]) => re.test(v.product))?.[1] ?? [];
  // Listed within 60 days of publication (both dates at day precision).
  const prompt = Date.parse(v.dateAdded) - Date.parse(published.slice(0, 10)) <= 60 * 86_400_000;
  return [...byProject].map(([project, times]) => ({ cve: v.cveID, product: v.product, project, upstream: upstream.includes(project), prompt, kevDate: v.dateAdded, first: new Date(Math.min(...times)).toISOString(), ...classify(times, v.dateAdded) }));
})).flat().sort((a, b) => a.cve.localeCompare(b.cve) || a.project.localeCompare(b.project));

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : 0; };
const summarise = (name, set) => {
  const count = (cls) => set.filter((r) => r.cls === cls);
  const pct = (n) => (set.length ? `${n} (${Math.round((100 * n) / set.length)}%)` : '0');
  return `| ${name} | ${set.length} | ${new Set(set.map((r) => r.cve)).size} | ${pct(count('before').length)} | ${pct(set.filter((r) => r.silent).length)} | ${pct(count('around').length)} | ${pct(count('late').length)} | ${count('late').length ? Math.round(median(count('late').map((r) => r.lagDays))) : '-'} |`;
};
const primary = rows.filter((r) => !r.upstream && r.prompt);
const table = [
  '| Set | Pairs | CVEs | before | of which silent | around | late | median days, late |',
  '|---|---|---|---|---|---|---|---|',
  summarise('**Primary:** downstream, listed within 60 days', primary),
  summarise('All downstream', rows.filter((r) => !r.upstream)),
  summarise('Upstream (maintains the component)', rows.filter((r) => r.upstream)),
].join('\n');
const byCve = [...new Set(primary.map((r) => r.cve))].map((c) => summarise(`${c} (${primary.find((r) => r.cve === c).product})`, primary.filter((r) => r.cve === c))).join('\n');
const run = new Date().toISOString().slice(0, 10);
writeFileSync('docs/replay/results.json', JSON.stringify({ run, kevVersion: kev.catalogVersion, entries: entries.length, rows }, null, 1) + '\n');
writeFileSync('docs/replay/TABLES.md', `Run ${run}, KEV ${kev.catalogVersion}, ${entries.length} Apache entries. Rules: [PROTOCOL.md](PROTOCOL.md).\n\n${table}\n\n### Primary set by CVE\n\n| CVE | Pairs | CVEs | before | of which silent | around | late | median days, late |\n|---|---|---|---|---|---|---|---|\n${byCve}\n`);
console.log(table);
