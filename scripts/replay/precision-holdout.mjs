// The holdout test of Amendment 2: re-collects nothing. It reads the full sentence list written by
// precision.mjs (--all) and draws unread sentences for judging after the rule was extended.
//   node scripts/replay/precision-holdout.mjs <all.json> <old-ladder.ts>
// <old-ladder.ts> is the rule before the change: git show <commit>:src/core/ladder.ts > src/core/ladder.old.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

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
const { findExploitationSignals: oldRule } = await import(new URL(process.argv[3], `file://${process.cwd()}/`).href);

const CANDIDATE = /exploit|attack|in the wild|\bKEV\b|ransomware|compromis/i;
const all = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const first = JSON.parse(readFileSync('docs/replay/precision-github.json', 'utf8'));
const read = new Set([...first.flagged, ...first.candidates].map((r) => r.sentence));
const unread = all.filter((r) => !read.has(r.sentence)).map((r) => ({ ...r, flagged: oldRule(r.sentence, extractIds(r.sentence)).length > 0, now: findExploitationSignals(r.sentence, extractIds(r.sentence)).length > 0 }));

let state = first.seed;
const random = () => ((state = (state * 48271) % 2147483647) / 2147483647);
const sample = (list) => {
  const a = [...list].sort((x, y) => x.sentence.localeCompare(y.sentence));
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, 40);
};
const newly = unread.filter((r) => r.now && !r.flagged);
const missed = unread.filter((r) => !r.now && CANDIDATE.test(r.sentence));
writeFileSync('docs/replay/precision-holdout.json', JSON.stringify({ seed: first.seed, unread: unread.length, newlyFlaggedTotal: newly.length, missedTotal: missed.length, newlyFlagged: sample(newly), missed: sample(missed) }, null, 1) + '\n');
console.log(`unread ${unread.length}, newly flagged ${newly.length}, still-missed candidates ${missed.length}`);
