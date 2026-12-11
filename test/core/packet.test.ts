// Tests for src/core/packet.ts (G-1.6): CRA Art. 14 packet fields and the Markdown appendix.
import { describe, expect, it } from 'vitest';
import { buildPacket, DISCLAIMER, escapeMarkdown, type PacketInput } from '../../src/core/packet';
import { previewDetail } from '../../src/resolvers/preview';
import type { Evidence } from '../../src/core/types';

const CVE = 'CVE-2026-48710';

/** The demo story's evidence, built by the real builders, plus a started clock. */
function input(extra: Partial<PacketInput> = {}): PacketInput {
  return {
    cveId: CVE,
    productKey: 'th-200',
    product: { name: 'Heatwise TH-200', version: '2.4.0' },
    company: 'Brindlewarm Thermal',
    case: { startedAt: '2026-12-12T14:00:00.000Z', status: 'open' },
    evidence: previewDetail().evidence,
    feedSnapshot: { kev: 'live', osv: 'live' },
    vulnerabilitySummary: 'Starlette Host header validation weakness.',
    siteUrl: 'https://one-atlas-ilft.atlassian.net',
    ...extra,
  };
}
const field = (p: ReturnType<typeof buildPacket>, id: string) => p.fields.find((f) => f.id === id)!;

describe('packet fields', () => {
  const p = buildPacket(input());

  it('are in a fixed order: early warning, then notification, then final report', () => {
    const stages = p.fields.map((f) => f.stage);
    expect(stages).toEqual([...stages].sort((a, b) => order(a) - order(b)));
    expect(new Set(stages)).toEqual(new Set(['early-warning', 'notification', 'final-report']));
    expect(new Set(p.fields.map((f) => f.id)).size).toBe(p.fields.length);
    function order(s: string) { return ['early-warning', 'notification', 'final-report'].indexOf(s); }
  });

  it('fills what the evidence knows and says so in careful wording', () => {
    expect(field(p, 'vulnerability').value).toContain(CVE);
    expect(field(p, 'product').value).toBe('Heatwise TH-200 (version 2.4.0)');
    expect(field(p, 'exploitation').value).toMatch(/^Evidence suggests/);
    expect(field(p, 'exploitation').value).toContain('on or before 2026-12-07'); // the KEV day
    expect(field(p, 'exploitation').needsInput).toBe(false);
    expect(field(p, 'awareness').value).toContain('Started: 2026-12-12 14:00 UTC');
    expect(field(p, 'awareness').value).toContain('Arguable (evidence suggests): 2026-12-09 10:00 UTC');
    expect(field(p, 'awareness').value).toContain('3d 4h before the started clock');
  });

  it('shows deadlines for both clocks', () => {
    expect(field(p, 'deadline-early-warning').value).toContain('2026-12-13 14:00 UTC');
    expect(field(p, 'deadline-early-warning').value).toContain('2026-12-10 10:00 UTC');
    expect(field(p, 'deadline-notification').value).toContain('2026-12-15 14:00 UTC');
  });

  it('marks what only a person can supply, and never invents it', () => {
    for (const id of ['member-states', 'corrective-measures', 'user-mitigation', 'severity-impact', 'threat-actor', 'security-update']) {
      expect(field(p, id), id).toMatchObject({ value: '', needsInput: true });
      expect(field(p, id).help.length).toBeGreaterThan(10);
    }
  });

  it('carries the disclaimer and tells the user to check labels against the live form', () => {
    expect(p.disclaimer).toBe(DISCLAIMER);
    expect(p.formNote).toMatch(/live ENISA/);
    expect(JSON.stringify(p.fields)).not.toMatch(/legally aware/i);
  });
});

describe('packet with less evidence', () => {
  it('has no exploitation text, no clocks and says what is missing', () => {
    const p = buildPacket(input({ evidence: [], case: { status: 'open' } }));
    expect(field(p, 'exploitation')).toMatchObject({ needsInput: true });
    expect(field(p, 'awareness').value).toMatch(/Started: not started/);
    expect(field(p, 'awareness').value).toMatch(/Arguable: not available yet \(missing: internal mention, affects, exploited\)/);
    expect(field(p, 'deadline-early-warning').needsInput).toBe(true);
    expect(p.appendix).toMatch(/No evidence recorded/);
  });

  it('ignores evidence for another CVE or product', () => {
    const other: Evidence = { ...previewDetail().evidence[0]!, id: 'x', cveId: 'CVE-2030-0001' };
    const p = buildPacket(input({ evidence: [other] }));
    expect(p.clocks.missing).toHaveLength(3);
    expect(p.appendix).not.toContain('CVE-2030-0001');
  });

  it('a rejected item is shown in the appendix but excluded from the clocks', () => {
    const base = previewDetail().evidence;
    const rejected = base.map((e) => (e.kind === 'MENTIONED'
      ? { ...e, assessment: { decision: 'rejected' as const, by: 'Manager', at: '2026-12-13T08:00:00.000Z', reason: 'Different product | not ours' } }
      : e));
    const p = buildPacket(input({ evidence: rejected }));
    expect(p.clocks.arguable).toBeUndefined();
    expect(p.appendix).toMatch(/Rejected by Manager/);
    expect(p.appendix).toContain('Different product \\| not ours');
  });

  it('shows the 14 day final-report deadline once a corrective measure date is known', () => {
    const p = buildPacket(input({ case: { startedAt: '2026-12-12T14:00:00.000Z', correctiveAvailableAt: '2026-12-20T08:00:00.000Z', status: 'open' } }));
    expect(field(p, 'deadline-final-report').value).toContain('2027-01-03 08:00 UTC');
    expect(field(p, 'corrective-measures').value).toContain('2026-12-20 08:00 UTC');
  });
});

describe('Markdown appendix', () => {
  const p = buildPacket(input());

  it('matches the reviewed snapshot', async () => {
    await expect(p.appendix).toMatchFileSnapshot('./__snapshots__/packet-appendix.md');
  });

  it('links every item to its source, in time order, with absolute links when the site is known', () => {
    const links = [...p.appendix.matchAll(/\]\((https?:[^)]+)\)/g)].map((m) => m[1]);
    expect(links).toContain('https://one-atlas-ilft.atlassian.net/wiki/spaces/FSDEMO/pages/2');
    const headings = p.appendix.match(/^### \d+\. /gm) ?? [];
    expect(headings.length).toBe(previewDetail().evidence.length);
    // listed oldest first: the KEV day (7 Dec) comes before the 8 Dec mention
    expect(p.appendix.indexOf('on or before 2026-12-07')).toBeLessThan(p.appendix.indexOf('2026-12-08 09:30 UTC'));
  });

  it('contains the disclaimer and the feed snapshot state', () => {
    expect(p.appendix).toContain(DISCLAIMER);
    expect(p.appendix).toMatch(/KEV: live/);
    expect(buildPacket(input({ feedSnapshot: { kev: 'snapshot 2026-12-04', osv: 'live' } })).appendix).toMatch(/KEV: snapshot 2026-12-04/);
  });
});

describe('escapeMarkdown', () => {
  it('neutralises markup, links, html and line breaks from untrusted text', () => {
    const out = escapeMarkdown('# hi *x* _y_ [a](http://evil) <script>\nnext | `c`');
    expect(out).not.toMatch(/\n/);
    expect(out).toBe('\\# hi \\*x\\* \\_y\\_ \\[a\\]\\(http://evil\\) \\<script\\> next \\| \\`c\\`');
  });
});

// The three contradictions found in the 11 Dec UX audit: the text under a field must agree with it.
describe('help text agrees with the field', () => {
  it('does not say exploitation evidence is missing when it is filled in', () => {
    const f = field(buildPacket(input()), 'exploitation');
    expect(f.needsInput).toBe(false);
    expect(f.help).not.toMatch(/No exploitation evidence/);
    expect(field(buildPacket(input({ evidence: [] })), 'exploitation').help).toMatch(/No exploitation evidence/);
  });

  it('does not ask for a corrective-measure date once the deadline is shown', () => {
    const set = buildPacket(input({ case: { status: 'open', startedAt: '2026-12-12T14:00:00.000Z', correctiveAvailableAt: '2026-12-20T08:00:00.000Z' } }));
    expect(field(set, 'deadline-final-report').help).not.toMatch(/^Needs/);
    expect(field(buildPacket(input()), 'deadline-final-report').help).toMatch(/^Needs/);
  });

  it('writes the gap the same way as the case header, minutes included', () => {
    const p = buildPacket(input({ case: { status: 'open', startedAt: '2026-12-09T13:35:00.000Z' } }));
    expect(field(p, 'awareness').value).toContain('3h 35m before the started clock');
  });
});
