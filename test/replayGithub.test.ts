import { describe, expect, it } from 'vitest';
// @ts-expect-error plain script module without types
import { byRepo, primaryRows } from '../scripts/replay/github-rules.mjs';

const issue = (repo: string, at: string, over: object = {}) => ({ title: 'CVE-2025-1111 affects us', body: '', created_at: at, repository_url: `https://api.github.com/repos/${repo}`, user: { type: 'User' }, ...over });

describe('second replay rules', () => {
  it('groups by repository, ignoring pull requests and text that does not name the id', () => {
    const repos = byRepo([
      issue('a/app', '2025-01-02T00:00:00Z'),
      issue('a/app', '2025-01-01T00:00:00Z', { user: { type: 'Bot' } }),
      issue('b/app', '2025-01-03T00:00:00Z', { pull_request: {} }),
      issue('c/app', '2025-01-03T00:00:00Z', { title: 'CVE-2025-11112' }),
    ], 'CVE-2025-1111');
    expect([...repos.keys()]).toEqual(['a/app']);
    expect(repos.get('a/app').people).toEqual([Date.parse('2025-01-02T00:00:00Z')]);
    expect(repos.get('a/app').all).toHaveLength(2);
  });

  it('leaves out upstream, bots, catalogues and repositories that list many CVEs', () => {
    const row = (repo: string, cve = 'C1', over: object = {}) => ({ repo, cve, upstream: false, bot: false, ...over });
    const kept = primaryRows([
      row('a/app'),
      row('up/lib', 'C1', { upstream: true }),
      row('b/app', 'C1', { bot: true }),
      row('x/cve-tracker'),
      ...['C1', 'C2', 'C3', 'C4', 'C5'].map((c) => row('y/list', c)),
    ]);
    expect(kept.map((r: { repo: string }) => r.repo)).toEqual(['a/app']);
  });
});
