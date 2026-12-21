import { describe, expect, it } from 'vitest';
import { markText, readListing, readParts, whatIf } from '../../src/core/evidenceView';
import { affectsEvidence } from '../../src/core/sbomMatch';
import { sampleDetail } from '../../src/resolvers/sample';

const CVE = 'CVE-2026-48710';

describe('readParts', () => {
  it('reads what the scanner really writes', () => {
    const e = affectsEvidence(CVE, [
      { cveId: CVE, purl: 'pkg:npm/%40scope/codec@1.2.3', advisoryIds: ['GHSA-1'] },
      { cveId: CVE, purl: 'pkg:maven/org.apache.logging.log4j/log4j-core@2.14.1', advisoryIds: ['GHSA-1', 'PYSEC-2'] },
    ] as never, { productKey: 'p', ref: { url: '/x', pageId: '1', version: 1 }, observedAt: '2026-12-08T10:00:00.000Z' });
    expect(readParts(e.excerpt!)).toEqual({
      parts: [{ ecosystem: 'npm', name: '@scope/codec', version: '1.2.3' }, { ecosystem: 'maven', name: 'org.apache.logging.log4j/log4j-core', version: '2.14.1' }],
      advisories: ['GHSA-1', 'PYSEC-2'],
    });
  });
  it.each(['pkg:npm/a@1 is listed in the SBOM; OSV reports it as aff…', 'pkg:npm/%zz@1 is listed in the SBOM; OSV reports it as affected (A).', 'something else'])('leaves other text alone: %s', (t) => {
    expect(readParts(t)).toBeUndefined();
  });
});

describe('readListing', () => {
  it('splits the name from the description', () => expect(readListing('Acme Flaw: it is bad')).toEqual({ name: 'Acme Flaw', text: 'it is bad' }));
  it('needs a name', () => expect(readListing('just words')).toBeUndefined());
});

describe('markText', () => {
  const text = `A partner reports that ${CVE} is being actively exploited in the wild against similar API gateways.`;
  it('marks the id and the words the rule read, and loses no text', () => {
    const s = markText(text, { cveId: CVE, kind: 'EXPLOITED' });
    expect(s.map((x) => x.text).join('')).toBe(text);
    expect(s.filter((x) => x.mark === 'id').map((x) => x.text)).toEqual([CVE]);
    expect(s.filter((x) => x.mark === 'words').length).toBeGreaterThan(0);
    expect(s.find((x) => x.mark === 'words')!.text).toMatch(/exploited/);
  });
  it('marks only the id on a mention', () => {
    expect(markText(text, { cveId: CVE, kind: 'MENTIONED' }).filter((x) => x.mark).map((x) => x.mark)).toEqual(['id']);
  });
  it('marks no words the rule refused', () => {
    expect(markText(`${CVE} is not being exploited.`, { cveId: CVE, kind: 'EXPLOITED' }).some((x) => x.mark === 'words')).toBe(false);
  });
});

describe('whatIf: leaving one item out', () => {
  const d = sampleDetail();
  const of = (pick: (e: (typeof d.evidence)[number]) => boolean) => whatIf(d.evidence, d.case, d.evidence.find(pick)!.id);
  it('loses the clock when it was the only proof of its kind', () => {
    expect(of((e) => e.kind === 'AFFECTS_PRODUCT')).toEqual({ kind: 'lost', text: 'The clock would go away. Nothing else shows that your product has it.' });
  });
  it('changes nothing when another source carries it', () => {
    expect(of((e) => e.source === 'kev').kind).toBe('same');
  });
  it('moves the start later when the next proof came later', () => {
    const affects = d.evidence.find((e) => e.kind === 'AFFECTS_PRODUCT')!;
    const more = [...d.evidence, { ...affects, id: 'later', observedAt: '2026-12-09T12:00:00.000Z' }];
    expect(whatIf(more, d.case, affects.id)).toEqual({ kind: 'later', text: 'The 24 hours would start 1 day 2 hours later.', at: '2026-12-09T12:00:00.000Z' });
  });
  it('a second item seconds later counts as the same start, not "0 min later"', () => {
    const affects = d.evidence.find((e) => e.kind === 'AFFECTS_PRODUCT')!;
    const twin = { ...affects, id: 'twin', observedAt: new Date(Date.parse(affects.observedAt) + 20_000).toISOString() };
    expect(whatIf([...d.evidence, twin], d.case, affects.id).kind).toBe('same');
  });
  it('says so when there is no clock', () => expect(whatIf([], {}, 'x').kind).toBe('none'));
});
