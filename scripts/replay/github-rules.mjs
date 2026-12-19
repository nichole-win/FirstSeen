// Pure rules of the second replay (docs/replay/PROTOCOL-GITHUB.md). No network, so they can be tested.
import { extractIds } from '../../src/core/cve.ts';

const CATALOGUE = /cve|poc|exploit|advisor|vuln|security|nuclei|feed|threat|intel/i;
export const ECOSYSTEMS = ['npm', 'pip', 'maven', 'go', 'rubygems', 'composer', 'nuget', 'rust'];

export const names = (issue, cveId) => extractIds(`${issue.title ?? ''}\n${issue.body ?? ''}`).some((m) => m.id === cveId);

/** `rows`: one per (cve, repo) with `bot` (every matching issue there was opened by a bot). */
export function primaryRows(rows) {
  const perRepo = new Map();
  for (const r of rows) perRepo.set(r.repo, (perRepo.get(r.repo) ?? new Set()).add(r.cve));
  return rows.filter((r) => !r.upstream && !r.bot && !CATALOGUE.test(r.repo) && perRepo.get(r.repo).size < 5);
}

/** Group the matching issues of one CVE by repository. Bot issues count only if no person wrote one. */
export function byRepo(issues, cveId) {
  const repos = new Map();
  for (const i of issues) {
    if (i.pull_request || !names(i, cveId)) continue;
    const repo = i.repository_url.split('/repos/')[1];
    const entry = repos.get(repo) ?? { all: [], people: [] };
    entry.all.push(Date.parse(i.created_at));
    if (i.user?.type !== 'Bot') entry.people.push(Date.parse(i.created_at));
    repos.set(repo, entry);
  }
  return repos;
}
