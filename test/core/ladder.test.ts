// Tests for src/core/ladder.ts (G-1.2): evidence ids, exploitation wording, and
// turning text and feed entries into evidence. Pure functions, no Forge, no network.
import { describe, expect, it } from 'vitest';
import { extractIds } from '../../src/core/cve';
import {
  evidenceFromText,
  evidenceId,
  exploitedFromFeed,
  MAX_EVIDENCE_ID_LENGTH,
  findExploitationSignals,
  ladderStatus,
  rungRank,
  type TextSource,
} from '../../src/core/ladder';
import type { Evidence } from '../../src/core/types';

const CVE = 'CVE-2026-48710';

/** Does this sentence, which mentions the CVE once, signal exploitation? */
const signals = (text: string) => findExploitationSignals(text, extractIds(text));
const exploited = (text: string) => signals(text).length > 0;

describe('exploitation wording: statements that count', () => {
  it.each([
    [`${CVE} is being actively exploited in the wild.`, 'exploited in the wild'],
    [`Partner says ${CVE} is actively exploited against API gateways.`, 'actively exploited'],
    [`We see active exploitation of ${CVE}.`, 'active exploitation'],
    [`${CVE} is under active attack.`, 'under active attack'],
    [`${CVE} has been exploited by threat actors.`, 'has been exploited'],
    [`${CVE}: exploitation in the wild confirmed by the vendor`, 'exploited in the wild'],
    [`${CVE} is exploited in-the-wild`, 'exploited in the wild'],
    [`${CVE} is part of a ransomware campaign.`, 'ransomware campaign'],
    [`${CVE} is listed in CISA KEV.`, 'CISA KEV'],
    [`${CVE} added to KEV on 2026-09-02`, 'KEV'],
    [`${CVE} appears in the Known Exploited Vulnerabilities catalog`, 'known exploited vulnerabilities'],
    [`${CVE} was exploited as a zero-day`, 'exploited as a zero-day'],
    [`The ${CVE} flaw is known to be exploited.`, 'known to be exploited'],
    [`Attackers are weaponizing ${CVE}.`, 'weaponized'],
    [`CVE-2024-3094 is fine but ${CVE} is actively exploited.`, 'actively exploited'],
  ])('%s', (text, phrase) => {
    const found = signals(text);
    expect(found.some((s) => s.mention.id === CVE || text.includes('CVE-2024-3094'))).toBe(true);
    expect(found.flatMap((s) => s.phrases.map((x) => x.toLowerCase()))).toContain(phrase.toLowerCase());
  });

  it('works across line breaks only within one block (same sentence)', () => {
    expect(exploited(`Heads up\n${CVE} is actively exploited`)).toBe(true);
    expect(exploited(`${CVE}\nis actively exploited`)).toBe(false); // different block: not "next to"
  });
});

describe('exploitation wording: statements that do NOT count', () => {
  it.each([
    `${CVE} was mentioned on a mailing list.`,
    `Is this our version of starlette? ${CVE} affects releases before 1.0.1.`,
    `${CVE} is not exploited in the wild.`,
    `${CVE} is not being exploited.`,
    `No evidence that ${CVE} is being actively exploited.`,
    `We are not aware of ${CVE} being actively exploited.`,
    `${CVE} (not in KEV)`,
    `${CVE}, not yet exploited in the wild`,
    `${CVE}: exploitation in the wild has not been observed`,
    `${CVE} exploitation in the wild is not confirmed`,
    `Is ${CVE} actively exploited?`,
    `Please check whether ${CVE} is exploited in the wild.`,
    `${CVE} could be actively exploited soon.`,
    `If ${CVE} is actively exploited we must report it.`,
    `${CVE} might become part of a ransomware campaign.`,
    `Unconfirmed rumour that ${CVE} is actively exploited.`,
    `A public PoC exists for ${CVE}.`,
    `Exploit code for ${CVE} is publicly available.`,
    `${CVE} is exploitable remotely.`,
    `Kev asked about ${CVE}.`, // a person's name, not the KEV catalogue
    `${CVE} was patched. Actively exploited vulnerabilities are tracked elsewhere.`, // other sentence
    `${CVE} isn't being exploited as far as we know.`,
  ])('%s', (text) => {
    expect(exploited(text)).toBe(false);
  });

  it('a negation in an earlier clause does not cancel a later statement', () => {
    expect(exploited(`No patch yet, but ${CVE} is actively exploited.`)).toBe(true);
    expect(exploited(`No patch, ${CVE} is actively exploited.`)).toBe(true);
    expect(exploited(`Patch No. 4 is out. ${CVE} is actively exploited.`)).toBe(true);
  });

  it('a statement about one clause does not leak into the next', () => {
    expect(exploited(`${CVE} is not exploited in the wild but CVE-2026-1111 is actively exploited.`)).toBe(true);
    const only = signals(`${CVE} is not exploited in the wild but CVE-2026-1111 is actively exploited.`);
    expect(only.map((s) => s.mention.id)).toEqual(['CVE-2026-1111']);
  });
});

describe('exploitation wording: which CVE gets the signal', () => {
  it('reports every CVE in the same clause (a human assesses inferred evidence)', () => {
    const text = `CVE-2024-3094 and ${CVE} are actively exploited.`;
    expect(signals(text).map((s) => s.mention.id).sort()).toEqual(['CVE-2024-3094', CVE]);
  });

  it('does not attach a statement from another sentence', () => {
    const found = signals(`${CVE} was patched. CVE-2026-1111 is actively exploited.`);
    expect(found.map((s) => s.mention.id)).toEqual(['CVE-2026-1111']);
  });

  it('keeps the matched sentence for the evidence excerpt', () => {
    const [s] = signals(`Intro. ${CVE} is actively exploited. Outro.`);
    expect(s!.sentence).toBe(`${CVE} is actively exploited.`);
  });

  it('handles typographic apostrophes and any capitalisation', () => {
    expect(exploited(`${CVE} ISN’T BEING ACTIVELY EXPLOITED`)).toBe(false);
    expect(exploited(`${CVE} IS ACTIVELY EXPLOITED`)).toBe(true);
  });
});

describe('evidenceId', () => {
  const base = {
    productKey: 'th-200',
    source: 'jira-comment' as const,
    ref: { url: 'https://x/browse/FSDEMO-1', issueKey: 'FSDEMO-1', commentId: '84907' },
    cveId: CVE,
    kind: 'MENTIONED' as const,
  };

  it('is stable and readable', () => {
    expect(evidenceId(base)).toBe(evidenceId({ ...base }));
    expect(evidenceId(base)).toBe(`th-200:jira-comment:FSDEMO-1:84907:${CVE}:MENTIONED`);
  });

  it('differs when anything that identifies the evidence differs', () => {
    const ids = new Set([
      evidenceId(base),
      evidenceId({ ...base, kind: 'EXPLOITED' }),
      evidenceId({ ...base, cveId: 'CVE-2024-3094' }),
      evidenceId({ ...base, productKey: 'other' }),
      evidenceId({ ...base, ref: { ...base.ref, commentId: '2' } }),
      evidenceId({ ...base, source: 'jira-issue', ref: { url: 'u', issueKey: 'FSDEMO-1' } }),
      evidenceId({ ...base, source: 'confluence-version', ref: { url: 'u', pageId: '9', version: 4 } }),
      evidenceId({ ...base, source: 'confluence-version', ref: { url: 'u', pageId: '9', version: 5 } }),
    ]);
    expect(ids.size).toBe(8);
  });

  it('stays within the length limit and stays unique when the parts are very long', () => {
    const long = 'k'.repeat(400);
    const a = evidenceId({ ...base, ref: { url: 'u', issueKey: `${long}1` } });
    const b = evidenceId({ ...base, ref: { url: 'u', issueKey: `${long}2` } });
    for (const id of [a, b]) {
      expect(id.length).toBeLessThanOrEqual(MAX_EVIDENCE_ID_LENGTH);
      expect(id).toMatch(/^[a-zA-Z0-9:._#-]+$/);
    }
    expect(a).not.toBe(b); // they only differ after the cut, so the hash must tell them apart
    expect(a).toBe(evidenceId({ ...base, ref: { url: 'u', issueKey: `${long}1` } })); // still stable
    expect(a.startsWith('th-200:jira-comment:kkk')).toBe(true); // still readable
  });

  it('leaves short ids untouched and accepts ids exactly at the limit', () => {
    expect(evidenceId(base).length).toBeLessThan(MAX_EVIDENCE_ID_LENGTH);
    const prefix = `th-200:jira-comment:`;
    const suffix = `:${CVE}:MENTIONED`;
    const exact = 'x'.repeat(MAX_EVIDENCE_ID_LENGTH - prefix.length - suffix.length);
    const id = evidenceId({ ...base, ref: { url: 'u', issueKey: exact } });
    expect(id.length).toBe(MAX_EVIDENCE_ID_LENGTH);
    expect(id).toBe(`${prefix}${exact}${suffix}`);
  });

  it('only uses characters Forge storage keys allow', () => {
    const id = evidenceId({ ...base, productKey: 'weird key/√', ref: { url: 'u', issueKey: 'A B' } });
    expect(id).toMatch(/^[a-zA-Z0-9:._#-]+$/);
  });
});

describe('evidenceFromText', () => {
  const src: TextSource = {
    productKey: 'th-200',
    source: 'jira-comment',
    ref: { url: 'https://x/browse/FSDEMO-1', issueKey: 'FSDEMO-1', commentId: '7' },
    observedAt: '2026-12-08T09:30:00.000Z',
    actor: 'acc-1',
  };

  it('makes one MENTIONED item per CVE however often it is mentioned', () => {
    const { evidence } = evidenceFromText(`${CVE} here and ${CVE.toLowerCase()} again`, src);
    expect(evidence).toHaveLength(1);
    expect(evidence[0]).toMatchObject({
      cveId: CVE,
      kind: 'MENTIONED',
      basis: 'direct',
      precision: 'instant',
      observedAt: '2026-12-08T09:30:00.000Z',
      actor: 'acc-1',
      source: 'jira-comment',
    });
    expect(evidence[0]!.excerpt).toContain(CVE);
    expect(evidence[0]!.id).toBe(evidenceId({ ...src, cveId: CVE, kind: 'MENTIONED' }));
  });

  it('adds an inferred EXPLOITED item when the wording says so, dated by the source', () => {
    const { evidence } = evidenceFromText(`Partner reports ${CVE} is actively exploited in the wild.`, src);
    expect(evidence.map((e) => e.kind).sort()).toEqual(['EXPLOITED', 'MENTIONED']);
    const e = evidence.find((x) => x.kind === 'EXPLOITED')!;
    expect(e).toMatchObject({ basis: 'inferred', observedAt: src.observedAt, cveId: CVE });
    expect(e.excerpt).toContain('actively exploited');
  });

  it('treats each CVE on its own', () => {
    const { evidence } = evidenceFromText(`${CVE} was patched. CVE-2024-3094 is actively exploited.`, src);
    const kinds = (id: string) => evidence.filter((e) => e.cveId === id).map((e) => e.kind).sort();
    expect(kinds(CVE)).toEqual(['MENTIONED']);
    expect(kinds('CVE-2024-3094')).toEqual(['EXPLOITED', 'MENTIONED']);
  });

  it('returns nothing for text without ids', () => {
    expect(evidenceFromText('nothing here', src)).toEqual({ evidence: [], unresolved: [] });
  });

  it('maps EUVD ids through the injected resolver and reports the rest', () => {
    const text = 'EUVD-2026-1234 and EUVD-2026-9999 were discussed';
    const resolve = (id: string) => (id === 'EUVD-2026-1234' ? CVE : undefined);
    const { evidence, unresolved } = evidenceFromText(text, src, resolve);
    expect(evidence.map((e) => e.cveId)).toEqual([CVE]);
    expect(unresolved).toEqual(['EUVD-2026-9999']);
    // without a resolver nothing is guessed
    expect(evidenceFromText('EUVD-2026-1234', src).unresolved).toEqual(['EUVD-2026-1234']);
  });

  it('refuses a source time that is not a UTC ISO string (never fall back to the clock)', () => {
    for (const bad of ['', '2026-12-08', '2026-12-08T09:30:00-0500', 'yesterday', '2026-12-08 09:30:00Z']) {
      expect(() => evidenceFromText(CVE, { ...src, observedAt: bad })).toThrow(/UTC ISO/);
    }
  });
});

describe('exploitedFromFeed', () => {
  it('turns a KEV date into direct, day-precision EXPLOITED evidence at the start of that UTC day', () => {
    const e = exploitedFromFeed({ source: 'kev', cveId: 'cve-2026-48710', date: '2026-09-02', productKey: 'th-200' });
    expect(e).toMatchObject({
      kind: 'EXPLOITED',
      basis: 'direct',
      source: 'kev',
      precision: 'day',
      observedAt: '2026-09-02T00:00:00.000Z',
      cveId: CVE,
    });
    expect(e.ref.url).toContain('cisa.gov');
  });

  it('rejects a malformed date', () => {
    expect(() => exploitedFromFeed({ source: 'kev', cveId: CVE, date: '02/09/2026', productKey: 'p' })).toThrow(/date/);
    expect(() => exploitedFromFeed({ source: 'kev', cveId: CVE, date: '2026-13-40', productKey: 'p' })).toThrow(/date/);
  });

  it('supports EUVD with its own timestamp precision', () => {
    const e = exploitedFromFeed({ source: 'euvd', cveId: CVE, date: '2026-09-05T10:11:12.000Z', productKey: 'p' });
    expect(e).toMatchObject({ source: 'euvd', precision: 'instant', observedAt: '2026-09-05T10:11:12.000Z' });
  });
});

describe('ladder ranks and status', () => {
  const ev = (kind: Evidence['kind'], extra: Partial<Evidence> = {}): Evidence => ({
    id: `${kind}-${Math.random()}`,
    cveId: CVE,
    productKey: 'p',
    kind,
    source: 'jira-comment',
    ref: { url: 'u' },
    observedAt: '2026-12-08T09:30:00.000Z',
    precision: 'instant',
    basis: 'direct',
    ...extra,
  });
  const accepted = { decision: 'accepted' as const, by: 'a', at: '2026-12-09T00:00:00.000Z', reason: 'seen it' };
  const rejected = { ...accepted, decision: 'rejected' as const };

  it('orders the rungs', () => {
    expect(['ASSESSED', 'MENTIONED', 'EXPLOITED', 'AFFECTS_PRODUCT'].sort((a, b) => rungRank(a as never) - rungRank(b as never)))
      .toEqual(['MENTIONED', 'AFFECTS_PRODUCT', 'EXPLOITED', 'ASSESSED']);
  });

  it('is NONE without evidence', () => {
    expect(ladderStatus([])).toEqual({ rung: 'NONE', reached: [], assessed: false });
  });

  it('reports the highest rung reached by non-rejected evidence', () => {
    expect(ladderStatus([ev('MENTIONED')]).rung).toBe('MENTIONED');
    expect(ladderStatus([ev('MENTIONED'), ev('EXPLOITED')]).rung).toBe('EXPLOITED');
    expect(ladderStatus([ev('MENTIONED'), ev('AFFECTS_PRODUCT'), ev('EXPLOITED')]).reached)
      .toEqual(['MENTIONED', 'AFFECTS_PRODUCT', 'EXPLOITED']);
  });

  it('ignores rejected evidence', () => {
    expect(ladderStatus([ev('MENTIONED'), ev('EXPLOITED', { assessment: rejected })]).rung).toBe('MENTIONED');
    expect(ladderStatus([ev('EXPLOITED', { assessment: rejected })]).rung).toBe('NONE');
  });

  it('reaches ASSESSED only when a human accepted both the AFFECTS and the EXPLOITED evidence', () => {
    const aff = ev('AFFECTS_PRODUCT', { assessment: accepted });
    const exp = ev('EXPLOITED', { assessment: accepted });
    expect(ladderStatus([ev('MENTIONED'), aff, ev('EXPLOITED')]).rung).toBe('EXPLOITED');
    expect(ladderStatus([ev('MENTIONED'), aff, exp])).toMatchObject({ rung: 'ASSESSED', assessed: true });
    expect(ladderStatus([ev('MENTIONED', { assessment: accepted }), ev('EXPLOITED', { assessment: accepted })]).rung).toBe('EXPLOITED');
  });
});

// The seeded demo story (scripts/seed/story.json) is what the live demo will show,
// so the ladder must read it the way the story intends.
import story from '../../scripts/seed/story.json';

describe('the seeded demo story', () => {
  const src: TextSource = {
    productKey: 'th-200',
    source: 'confluence-version',
    ref: { url: 'u', pageId: '1', version: 1 },
    observedAt: '2026-12-08T09:30:00.000Z',
  };
  /** Plain text of one story step (page blocks, issue text or comment text). */
  const textOf = (step: any): string =>
    step.text ?? (step.body ?? []).map((b: any) => b.p ?? b.code ?? '').join('\n');

  const result = story.days.flatMap((d) =>
    d.steps.map((step) => ({ id: step.id, kinds: evidenceFromText(textOf(step), src).evidence.map((e) => `${e.cveId}:${e.kind}`) })),
  );
  const kindsFor = (id: string) => result.find((r) => r.id === id)!.kinds;

  it('reads the day 3 note as a plain mention', () => {
    expect(kindsFor('notes-3')).toEqual([`${story.cve}:MENTIONED`]);
  });

  it('reads the day 4 "is this our version?" comment as a plain mention', () => {
    expect(kindsFor('api-c1')).toEqual([`${story.cve}:MENTIONED`]);
  });

  it('reads the day 7 partner report as exploitation', () => {
    expect(kindsFor('notes-7').sort()).toEqual([`${story.cve}:EXPLOITED`, `${story.cve}:MENTIONED`]);
  });

  it('finds nothing in the days before the CVE appears', () => {
    for (const id of ['sbom-create', 'notes-create', 'mqtt-issue', 'mqtt-c1', 'notes-2']) expect(kindsFor(id)).toEqual([]);
  });
});

// Found by the accuracy run on public GitHub issues (G-12.2): common wording the rule missed.
describe('findExploitationSignals: wording found in real text', () => {
  const flagged = (text: string) => findExploitationSignals(text, extractIds(text)).length > 0;

  it.each([
    'Hackers are actively exploiting the critical vulnerability (CVE-2025-54236) in Adobe Commerce.',
    'Attackers are exploiting CVE-2026-33017 against exposed servers.',
    'CVE-2026-39987: Marimo RCE exploited in hours after disclosure',
    'Marimo RCE Flaw CVE-2026-39987 Exploited Within 10 Hours of Disclosure',
    'CVE-2026-42208 was exploited ~26 h after disclosure.',
    'Critical Langflow Flaw CVE-2026-33017 Triggers Attacks within 20 Hours of Disclosure',
    'Over 250 attacks hit Adobe Commerce via critical CVE-2025-54236 flaw',
    'CISA Flags Craft CMS Vulnerability CVE-2025-23209 Amid Active Attacks',
    'Threat Actors Exploit GeoServer Vulnerability CVE-2024-36401 to Launch Malware Campaigns',
    "Trivy's release pipeline was compromised on 2026-03-19 (CVE-2026-33634).",
    'CVE-2026-45321 is a credential-harvesting supply chain attack.',
  ])('reads "%s" as exploitation', (text) => {
    expect(flagged(text)).toBe(true);
  });

  it.each([
    'CVE-2026-9082 can be exploited without authentication.',
    'Real world exploitation PoC for CVE-2025-55182',
    'Attackers could exploit CVE-2026-9082 to read data.',
    'No attacks have been seen; if attackers exploit CVE-2026-9082, rotate keys.',
    'We check whether the build server was compromised (CVE-2026-33634 scan).',
    'An exploit module for CVE-2026-33017 was requested.',
  ])('does not read "%s" as exploitation', (text) => {
    expect(flagged(text)).toBe(false);
  });
});
