import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { buildAuditBundle, canonicalJson, verifyAuditBundle, type AuditBundle, type AuditInput } from '../../src/core/audit';
import { computeClocks } from '../../src/core/clocks';
import { buildPacket, DISCLAIMER } from '../../src/core/packet';
import { restrictEvidence } from '../../src/core/visibility';
import { sampleDetail } from '../../src/resolvers/sample';

const d = sampleDetail();
const caseInfo = { startedAt: d.case.startedAt, correctiveAvailableAt: d.case.correctiveAvailableAt, status: d.case.status };
const input = (evidence = d.evidence, c = caseInfo): AuditInput => ({ cveId: d.cveId, productKey: d.productKey, product: { name: d.product.name, version: d.product.version }, case: c, evidence, clocks: computeClocks(evidence, c) });
const digestOf = (i: AuditInput) => buildAuditBundle(i, DISCLAIMER).digest;

describe('canonicalJson', () => {
  it('sorts keys at every level, drops undefined, keeps arrays in order', () => {
    expect(canonicalJson({ b: 1, a: { d: undefined, c: [3, 1] } })).toBe('{"a":{"c":[3,1]},"b":1}');
  });
});

describe('audit bundle', () => {
  it('is deterministic and does not depend on the order evidence arrives in', () => {
    expect(digestOf(input())).toBe(digestOf(input([...d.evidence].reverse())));
    expect(digestOf(input())).toMatch(/^[0-9a-f]{64}$/);
  });
  it('verifies, and the documented recipe reproduces the digest from the file', () => {
    const { json, digest } = buildAuditBundle(input(), DISCLAIMER);
    const parsed = JSON.parse(json) as AuditBundle;
    expect(verifyAuditBundle(parsed)).toBe(true);
    const { digest: _d, ...rest } = parsed;
    // jq -S -cj 'del(.digest)' | shasum -a 256, done here with JSON.stringify over sorted keys:
    expect(createHash('sha256').update(canonicalJson(rest)).digest('hex')).toBe(digest);
  });
  it('changes when a timestamp, a decision, a source link, the started clock or a precision changes', () => {
    const base = digestOf(input());
    const first = d.evidence[0]!;
    const edit = (f: (e: typeof first) => typeof first) => digestOf(input(d.evidence.map((e) => (e === first ? f(e) : e))));
    expect(edit((e) => ({ ...e, observedAt: '2026-12-06T09:31:00.000Z' }))).not.toBe(base);
    expect(edit((e) => ({ ...e, ref: { ...e.ref, url: '/browse/EVIL-1' } }))).not.toBe(base);
    expect(edit((e) => ({ ...e, precision: 'instant' }))).not.toBe(base);
    expect(edit((e) => ({ ...e, assessment: { decision: 'rejected', by: 'x', at: '2026-12-12T00:00:00.000Z', reason: 'r' } }))).not.toBe(base);
    expect(digestOf(input(d.evidence, { ...caseInfo, startedAt: '2026-12-11T14:01:00.000Z' }))).not.toBe(base);
  });
  it('detects tampering with the saved file', () => {
    const parsed = JSON.parse(buildAuditBundle(input(), DISCLAIMER).json) as AuditBundle;
    parsed.evidence[0]!.observedAt = '2026-12-09T00:00:00.000Z';
    expect(verifyAuditBundle(parsed)).toBe(false);
  });
  it('leaves excerpts out, so rewording a quote does not matter but what/when/where do', () => {
    const base = digestOf(input());
    expect(digestOf(input(d.evidence.map((e) => ({ ...e, excerpt: 'changed text' }))))).toBe(base);
  });
  it('is per viewer: a restricted source has no link, so the digest differs and says restricted', () => {
    const restricted = restrictEvidence(d.evidence, { issueKeys: new Set(), pageIds: new Set() });
    const { bundle, digest } = buildAuditBundle(input(restricted), DISCLAIMER);
    expect(digest).not.toBe(digestOf(input()));
    expect(bundle.evidence.some((e) => e.restricted)).toBe(true);
    expect(JSON.stringify(bundle)).not.toMatch(/SAMPLE-12/);
  });
});

describe('the packet carries the digest', () => {
  const packet = buildPacket({ cveId: d.cveId, productKey: d.productKey, product: { name: d.product.name }, case: caseInfo, evidence: d.evidence });
  it('stamps the same SHA-256 into the Markdown appendix and the JSON bundle', () => {
    expect(packet.appendix).toContain('## Integrity');
    expect(packet.appendix).toContain(packet.audit.digest);
    expect(JSON.parse(packet.audit.json).digest.value).toBe(packet.audit.digest);
  });
  it('contains no site URL in the digest, so it does not depend on where the packet was opened', () => {
    const other = buildPacket({ cveId: d.cveId, productKey: d.productKey, product: { name: d.product.name }, case: caseInfo, evidence: d.evidence, siteUrl: 'https://x.atlassian.net' });
    expect(other.audit.digest).toBe(packet.audit.digest);
  });
  it('carries undone starts of the clock, and leaves the digest alone when there are none (G-21.2)', () => {
    const plain = buildAuditBundle(input(), 'd');
    expect(buildAuditBundle(input(d.evidence, { ...caseInfo, undoneStarts: [] } as never), 'd').digest).toBe(plain.digest);
    const undone = buildAuditBundle(input(d.evidence, { ...caseInfo, undoneStarts: [{ startedAt: '2026-12-11T14:00:00.000Z', at: '2026-12-11T14:05:00.000Z', by: 'acc-1' }] } as never), 'd');
    expect(undone.digest).not.toBe(plain.digest);
    expect(JSON.stringify(undone)).toContain('2026-12-11T14:05:00.000Z');
  });
});
