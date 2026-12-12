import { describe, expect, it } from 'vitest';
import { computeClocks } from '../../src/core/clocks';
import { buildPacket } from '../../src/core/packet';
import type { Evidence } from '../../src/core/types';
import { RESTRICTED_LABEL, opaqueId, redactClocks, restrictEvidence, sourcesOf } from '../../src/core/visibility';

const base = { cveId: 'CVE-2026-48710', productKey: 'th-200', precision: 'instant', basis: 'direct' } as const;
const jira: Evidence = { ...base, id: 'j1', kind: 'MENTIONED', source: 'jira-comment', ref: { url: '/browse/FSDEMO-2', issueKey: 'FSDEMO-2', commentId: '9' }, observedAt: '2026-12-01T10:00:00.000Z', excerpt: 'secret customer name', actor: 'acc-9' };
const page: Evidence = { ...base, id: 'p1', kind: 'AFFECTS_PRODUCT', source: 'confluence-version', ref: { url: '/wiki/pages/viewpage.action?pageId=77&pageVersion=2', pageId: '77', version: 2 }, observedAt: '2026-12-02T10:00:00.000Z', excerpt: 'internal page text' };
const kev: Evidence = { ...base, id: 'k1', kind: 'EXPLOITED', source: 'kev', ref: { url: 'https://www.cisa.gov/kev' }, observedAt: '2026-09-02T00:00:00.000Z', precision: 'day', excerpt: 'public feed text' };
const all = [jira, page, kev];
const none = { issueKeys: new Set<string>(), pageIds: new Set<string>() };

describe('sourcesOf', () => {
  it('lists each Jira issue and Confluence page once and skips public feeds', () => {
    expect(sourcesOf([jira, jira, page, kev])).toEqual({ issueKeys: ['FSDEMO-2'], pageIds: ['77'] });
  });
});

describe('restrictEvidence', () => {
  it('leaves everything alone when the viewer can open every source', () => {
    const v = { issueKeys: new Set(['FSDEMO-2']), pageIds: new Set(['77']) };
    expect(restrictEvidence(all, v)).toEqual(all);
  });

  it('replaces a hidden item by a placeholder that keeps its time, kind and decision but no text or link', () => {
    const [j, p, k] = restrictEvidence(all, { issueKeys: new Set<string>(), pageIds: new Set(['77']) });
    expect(j).toMatchObject({ id: opaqueId('j1'), kind: 'MENTIONED', observedAt: jira.observedAt, restricted: true, ref: { url: '' } });
    expect(j!.excerpt).toBeUndefined();
    expect(j!.actor).toBeUndefined();
    expect(p).toEqual(page); // visible
    expect(k).toEqual(kev); // public feeds are never restricted
  });

  it('keeps the decision of a restricted item but drops the reason text', () => {
    const assessed: Evidence = { ...jira, assessment: { decision: 'rejected', by: 'acc-1', at: '2026-12-03T00:00:00.000Z', reason: 'it is about customer Foo' } };
    const [j] = restrictEvidence([assessed], none);
    expect(j!.assessment).toEqual({ decision: 'rejected', by: 'acc-1', at: '2026-12-03T00:00:00.000Z', reason: '' });
  });

  it('fails closed: when the lookup gave nothing, every Jira and Confluence item is hidden', () => {
    const out = restrictEvidence(all, none);
    expect(out.map((e) => !!e.restricted)).toEqual([true, true, false]);
  });

  it('does not change the order or the number of items', () => {
    expect(restrictEvidence(all, none).map((e) => e.id)).toEqual([opaqueId('j1'), opaqueId('p1'), 'k1']);
  });
});

describe('clocks stay the same when evidence is hidden', () => {
  const expl: Evidence = { ...kev, observedAt: '2026-12-04T00:00:00.000Z', precision: 'instant' };
  const set = [jira, page, expl];
  it('computeClocks gives the same times on the placeholders as on the originals', () => {
    const hidden = restrictEvidence(set, none);
    const a = computeClocks(set, {});
    const b = computeClocks(hidden, {});
    expect(b.arguable?.at).toBe(a.arguable?.at);
    expect(b.decidedBy).toBe(a.decidedBy);
  });

  it('redactClocks strips the text out of `firsts`', () => {
    const hidden = restrictEvidence(set, none);
    const c = redactClocks(computeClocks(set, {}), set, hidden);
    expect(JSON.stringify(c)).not.toContain('secret customer name');
    expect(JSON.stringify(c)).not.toContain('internal page text');
    expect(c.firsts.internalMention).toMatchObject({ id: opaqueId('j1'), restricted: true });
  });

  it('the packet builds from placeholders without leaking text, and says the source is restricted', () => {
    const hidden = restrictEvidence(set, none);
    const p = buildPacket({ cveId: jira.cveId, productKey: 'th-200', product: { name: 'X' }, case: { status: 'open' }, evidence: hidden });
    expect(p.appendix).not.toContain('secret customer name');
    expect(p.appendix).not.toContain('internal page text');
    expect(p.appendix).toContain(RESTRICTED_LABEL);
  });
});

describe('source titles (G-7.6a)', () => {
  it('a restricted placeholder never carries the stored title', () => {
    const e = { id: 'x', cveId: 'CVE-2026-1111', productKey: 'p', kind: 'MENTIONED', source: 'jira-issue', ref: { url: '/browse/SEC-1', issueKey: 'SEC-1', title: 'Secret customer outage' }, observedAt: '2026-12-01T00:00:00.000Z', precision: 'instant', basis: 'direct' } as const;
    const [hidden] = restrictEvidence([e], { issueKeys: new Set(), pageIds: new Set() });
    expect(JSON.stringify(hidden)).not.toContain('Secret');
    const [shown] = restrictEvidence([e], { issueKeys: new Set(['SEC-1']), pageIds: new Set() });
    expect(shown!.ref.title).toBe('Secret customer outage');
  });
});

describe('opaque ids on placeholders (fix/opaque-restricted-ids)', () => {
  // Real ids spell out the source, e.g. th-200:jira-comment:FSDEMO-2:9:CVE-...:MENTIONED.
  const jiraReal: Evidence = { ...jira, id: 'th-200:jira-comment:FSDEMO-2:9:CVE-2026-48710:MENTIONED' };
  const pageReal: Evidence = { ...page, id: 'th-200:confluence-version:77:2:CVE-2026-48710:AFFECTS_PRODUCT' };
  const set = [jiraReal, pageReal, kev];

  it('is deterministic, unique per item, idempotent and does not contain the source', () => {
    expect(opaqueId(jiraReal.id)).toBe(opaqueId(jiraReal.id));
    expect(opaqueId(jiraReal.id)).not.toBe(opaqueId(pageReal.id));
    expect(opaqueId(opaqueId(jiraReal.id))).toBe(opaqueId(jiraReal.id));
    expect(opaqueId(jiraReal.id)).toMatch(/^restricted-[0-9a-f]{16}$/);
  });

  it('no restricted issue key or page id appears anywhere in the filtered evidence or clocks', () => {
    const hidden = restrictEvidence(set, none);
    const text = JSON.stringify([hidden, redactClocks(computeClocks(set, {}), set, hidden)]);
    expect(text).not.toContain('FSDEMO-2');
    expect(text).not.toContain('confluence-version:77');
    expect(text).not.toContain('"pageId"');
    expect(text).not.toContain('"issueKey"');
    expect(text).not.toContain(jiraReal.id);
    expect(text).not.toContain(pageReal.id);
  });

  it('visible items keep their real ids, and clock references point at the same placeholder as the list', () => {
    const v = { issueKeys: new Set<string>(), pageIds: new Set(['77']) };
    const out = restrictEvidence(set, v);
    expect(out[1]!.id).toBe(pageReal.id);
    const c = redactClocks(computeClocks(set, {}), set, out);
    expect(c.firsts.internalMention!.id).toBe(out[0]!.id);
    expect(c.firsts.affects!.id).toBe(pageReal.id);
  });
});
