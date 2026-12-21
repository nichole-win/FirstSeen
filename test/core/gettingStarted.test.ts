import { describe, expect, it } from 'vitest';
import { startPlan, type StartInput } from '../../src/core/gettingStarted';
import { findExploitationSignals } from '../../src/core/ladder';
import { extractIds } from '../../src/core/cve';

const product = { key: 'demo', name: 'Demo web dashboard', jiraProjectKeys: ['CLSD'] };
const empty: StartInput = { sawSample: false, products: [], cases: [], alerts: [] };

describe('get started (G-22.1)', () => {
  it('a fresh install starts with the sample', () => {
    const p = startPlan(empty);
    expect(p.next).toBe('sample');
    expect(p.doneCount).toBe(0);
    expect(p.steps.map((s) => s.id)).toEqual(['sample', 'data', 'alerts', 'live']);
  });

  it('after the sample, the next step is real data; real data also counts as having seen the sample', () => {
    expect(startPlan({ ...empty, sawSample: true }).next).toBe('data');
    const p = startPlan({ ...empty, products: [product] });
    expect(p.steps[0]!.done).toBe(true);
    expect(p.next).toBe('alerts');
  });

  it('with alerts on, suggests naming a CVE that only lacks a mention, in the alerts project', () => {
    const p = startPlan({
      ...empty,
      products: [product],
      alerts: [{ productKey: 'demo', projectKey: 'CLSD' }],
      cases: [
        { productKey: 'demo', cveId: 'CVE-2025-55182', missing: [] },
        { productKey: 'demo', cveId: 'CVE-2021-45046', missing: ['internalMention'] },
      ],
    });
    expect(p.next).toBe('live');
    expect(p.live).toEqual(expect.objectContaining({ cveId: 'CVE-2021-45046', projectKey: 'CLSD', productName: 'Demo web dashboard' }));
    expect(p.live!.comment).toContain('CVE-2021-45046');
  });

  it('never suggests a case someone already started, archived, or that has its issue', () => {
    const base = { productKey: 'demo', cveId: 'CVE-1', missing: ['internalMention' as const] };
    for (const c of [{ ...base, startedAt: '2026-12-01T00:00:00Z' }, { ...base, archived: true }, { ...base, missing: ['internalMention' as const, 'affects' as const] }]) {
      expect(startPlan({ ...empty, products: [product], alerts: [{ productKey: 'demo', projectKey: 'CLSD' }], cases: [c] }).live).toBeUndefined();
    }
    // Without alerts on, nothing would open an issue: no suggestion.
    expect(startPlan({ ...empty, products: [product], cases: [base] }).live).toBeUndefined();
  });

  it('all done once FirstSeen has opened an issue', () => {
    const p = startPlan({
      ...empty,
      products: [product],
      alerts: [{ productKey: 'demo', projectKey: 'CLSD' }],
      cases: [{ productKey: 'demo', cveId: 'CVE-2021-45046', alertIssue: 'CLSD-7' }],
    });
    expect(p.next).toBeUndefined();
    expect(p.doneCount).toBe(4);
    expect(p.opened).toBe('CLSD-7');
  });

  it('the suggested comment does not itself claim an attack (FirstSeen may not write its own proof)', () => {
    const p = startPlan({
      ...empty,
      products: [product],
      alerts: [{ productKey: 'demo', projectKey: 'CLSD' }],
      cases: [{ productKey: 'demo', cveId: 'CVE-2021-45046', missing: ['internalMention'] }],
    });
    const text = p.live!.comment;
    expect(extractIds(text).map((m) => m.id)).toEqual(['CVE-2021-45046']);
    expect(findExploitationSignals(text, extractIds(text))).toEqual([]);
  });
});
