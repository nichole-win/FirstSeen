// Collects public Apache Jira sentences that name a listed CVE, runs the app's wording rule over
// them and draws the two samples. Rules: docs/replay/PROTOCOL-PRECISION.md.
//   node scripts/replay/precision.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

// The app's TypeScript imports leave the extension off; let Node find the .ts file.
registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); } catch (error) {
      if (specifier.startsWith('.')) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});
const { findExploitationSignals } = await import('../../src/core/ladder.ts');
const { extractIds } = await import('../../src/core/cve.ts');

const JIRA = 'https://issues.apache.org/jira/rest/api/2/search';
const SEED = 20261219;
const CANDIDATE = /exploit|attack|in the wild|\bKEV\b|ransomware|compromis/i;

async function get(url, tries = 4) {
  const res = await fetch(url, { headers: { 'User-Agent': 'research-script' }, signal: AbortSignal.timeout(45_000) }).catch((e) => ({ ok: false, status: e.name }));
  if (res.ok) return res.json();
  if (tries <= 1) throw new Error(`${res.status} ${url}`);
  await new Promise((r) => setTimeout(r, 3000));
  return get(url, tries - 1);
}
async function pool(items, size, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (next < items.length) await fn(items[next++]); }));
}

const kev = await get('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json');
const ids = kev.vulnerabilities.filter((v) => v.vendorProject === 'Apache').map((v) => v.cveID);
const sentences = new Map(); // text -> record
await pool(ids, 4, async (cve) => {
  for (let start = 0, total = 1; start < total; start += 50) {
    const q = new URLSearchParams({ jql: `text ~ "\\"${cve}\\""`, fields: 'summary,description,comment', maxResults: '50', startAt: String(start), validateQuery: 'false' });
    const page = await get(`${JIRA}?${q}`);
    total = page.total;
    for (const issue of page.issues) {
      const f = issue.fields;
      for (const text of [f.summary, f.description, ...(f.comment?.comments ?? []).map((c) => c.body)]) {
        if (!text || !text.includes(cve)) continue;
        for (const part of text.split(/(?<=[.!?])\s+|[;\n]+/)) {
          const sentence = part.trim().replace(/\s+/g, ' ');
          if (!sentence.includes(cve) || sentence.length > 600 || sentences.has(sentence)) continue;
          const flagged = findExploitationSignals(sentence, extractIds(sentence)).length > 0;
          sentences.set(sentence, { issue: issue.key, cve, sentence, flagged });
        }
      }
    }
  }
});

// Small seeded shuffle, so the same data always gives the same sample.
let state = SEED;
const random = () => ((state = (state * 48271) % 2147483647) / 2147483647);
const sample = (list) => {
  const a = [...list].sort((x, y) => x.sentence.localeCompare(y.sentence));
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, 60);
};
const all = [...sentences.values()];
const flagged = all.filter((r) => r.flagged);
const candidates = all.filter((r) => !r.flagged && CANDIDATE.test(r.sentence));
const out = { run: new Date().toISOString().slice(0, 10), kevVersion: kev.catalogVersion, seed: SEED, cves: ids.length, sentences: all.length, flaggedTotal: flagged.length, candidateTotal: candidates.length, flagged: sample(flagged), candidates: sample(candidates) };
writeFileSync(process.argv[2] ?? 'docs/replay/precision.json', JSON.stringify(out, null, 1) + '\n');
console.log(`sentences ${all.length}, flagged ${flagged.length}, candidates ${candidates.length}`);
