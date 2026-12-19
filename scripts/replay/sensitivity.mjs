// Added AFTER seeing the results, and reported as such: for "late" Log4Shell pairs, did the project
// already have an issue naming the library (not the CVE id) before its first CVE mention?
//   node scripts/replay/sensitivity.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const { rows } = JSON.parse(readFileSync('docs/replay/results.json', 'utf8'));
const late = rows.filter((r) => r.cve === 'CVE-2021-44228' && !r.upstream && r.cls === 'late');
const out = [];
for (const r of late) {
  const jql = `project = "${r.project}" AND (text ~ "log4j" OR text ~ "log4shell" OR text ~ "log4j2") AND created >= "2021-12-09" AND created <= "${r.first.slice(0, 10)} 23:59" ORDER BY created ASC`;
  const res = await fetch(`https://issues.apache.org/jira/rest/api/2/search?${new URLSearchParams({ jql, fields: 'created,summary', maxResults: '1' })}`, { headers: { 'User-Agent': 'research-script' }, signal: AbortSignal.timeout(45_000) });
  if (!res.ok) throw new Error(`${res.status} ${r.project}`);
  const first = (await res.json()).issues[0];
  const early = first && Date.parse(first.fields.created) < Date.parse(`${r.kevDate}T00:00:00Z`) + 2 * 86_400_000;
  out.push({ project: r.project, key: first?.key, created: first?.fields.created, early: Boolean(early) });
}
const n = out.filter((o) => o.early).length;
console.log(`late pairs ${out.length}; of these, the project named the library in an issue created within the window: ${n}`);
console.log(out.filter((o) => o.early).map((o) => `${o.key} ${o.created.slice(0, 10)}`).join(', '));
writeFileSync('docs/replay/sensitivity.json', JSON.stringify(out, null, 1) + '\n');
