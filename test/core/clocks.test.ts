// Tests for src/core/clocks.ts (G-1.3). Pure functions: no Forge, no network, no clock.
//   arguableAt = max(firstInternalMentionAt, firstAffectsAt, firstExploitedAt)
import { describe, expect, it } from 'vitest';
import { computeClocks } from '../../src/core/clocks';
import type { Evidence, Source } from '../../src/core/types';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const CVE = 'CVE-2026-48710';

let counter = 0;
/** Build a piece of evidence; only the fields the clocks read matter. */
function ev(kind: Evidence['kind'], source: Source, observedAt: string, extra: Partial<Evidence> = {}): Evidence {
  counter += 1;
  return {
    id: `e${counter}`,
    cveId: CVE,
    productKey: 'th-200',
    kind,
    source,
    ref: { url: 'u' },
    observedAt,
    precision: 'instant',
    basis: 'direct',
    ...extra,
  };
}
const mention = (at: string, extra: Partial<Evidence> = {}) => ev('MENTIONED', 'jira-comment', at, extra);
const affects = (at: string, extra: Partial<Evidence> = {}) => ev('AFFECTS_PRODUCT', 'sbom', at, extra);
const kev = (day: string, extra: Partial<Evidence> = {}) =>
  ev('EXPLOITED', 'kev', `${day}T00:00:00.000Z`, { precision: 'day', ...extra });
const rejected = { decision: 'rejected' as const, by: 'a', at: '2026-12-20T00:00:00.000Z', reason: 'unrelated' };
const accepted = { ...rejected, decision: 'accepted' as const };

describe('arguable clock: the four rules from the goal', () => {
  const sbom = affects('2026-12-05T08:00:00.000Z'); // component already in the SBOM
  const oldKev = kev('2026-09-02'); // public exploitation signal from long ago

  it('1. a pre-existing SBOM plus an old KEV date but NO internal mention starts no clock', () => {
    const r = computeClocks([sbom, oldKev], {});
    expect(r.arguable).toBeUndefined();
    expect(r.missing).toEqual(['internalMention']);
    expect(r.decidedBy).toBeUndefined();
    expect(r.firsts.affects?.id).toBe(sbom.id); // what exists is still reported
    expect(r.firsts.exploited?.id).toBe(oldKev.id);
  });

  it('2. the same data plus one Jira mention starts the clock at that mention', () => {
    const m = mention('2026-12-08T09:30:00.000Z');
    const r = computeClocks([sbom, oldKev, m], {});
    expect(r.arguable?.at).toBe('2026-12-08T09:30:00.000Z');
    expect(r.decidedBy).toBe('internalMention');
    expect(r.missing).toEqual([]);
    expect(r.arguable?.approximate).toBe(false); // KEV is months earlier: its uncertain day cannot matter
  });

  it('3. a rejected mention is ignored', () => {
    const r = computeClocks([sbom, oldKev, mention('2026-12-08T09:30:00.000Z', { assessment: rejected })], {});
    expect(r.arguable).toBeUndefined();
    expect(r.missing).toEqual(['internalMention']);

    // an earlier rejected mention is skipped in favour of a later accepted one
    const later = mention('2026-12-10T09:30:00.000Z', { assessment: accepted });
    const r2 = computeClocks([sbom, oldKev, mention('2026-12-06T09:30:00.000Z', { assessment: rejected }), later], {});
    expect(r2.arguable?.at).toBe('2026-12-10T09:30:00.000Z');
    expect(r2.firsts.internalMention?.id).toBe(later.id);
  });

  it('4. whichever of the three is the LATEST decides the result', () => {
    const early = mention('2026-12-01T00:00:00.000Z');
    const late = affects('2026-12-09T10:00:00.000Z');
    expect(computeClocks([early, late, oldKev], {})).toMatchObject({
      arguable: { at: '2026-12-09T10:00:00.000Z' },
      decidedBy: 'affects',
    });
    const exploitedLast = ev('EXPLOITED', 'euvd', '2026-12-12T00:00:00.000Z');
    expect(computeClocks([early, late, exploitedLast], {})).toMatchObject({
      arguable: { at: '2026-12-12T00:00:00.000Z' },
      decidedBy: 'exploited',
    });
    expect(computeClocks([mention('2026-12-20T00:00:00.000Z'), late, oldKev], {}).decidedBy).toBe('internalMention');
  });
});

describe('missing parts', () => {
  it('lists every missing part and gives no clock', () => {
    expect(computeClocks([], {})).toEqual({ missing: ['internalMention', 'affects', 'exploited'], firsts: {} });
    expect(computeClocks([mention('2026-12-08T09:30:00.000Z')], {}).missing).toEqual(['affects', 'exploited']);
    expect(computeClocks([mention('2026-12-08T09:30:00.000Z'), kev('2026-09-02')], {}).missing).toEqual(['affects']);
  });

  it('rejected AFFECTS or EXPLOITED evidence counts as missing', () => {
    const r = computeClocks(
      [mention('2026-12-08T09:30:00.000Z'), affects('2026-12-05T00:00:00.000Z', { assessment: rejected }), kev('2026-09-02')],
      {},
    );
    expect(r.missing).toEqual(['affects']);
  });
});

describe('which evidence counts as what', () => {
  it('uses the earliest non-rejected item of each part', () => {
    const first = mention('2026-12-06T00:00:00.000Z');
    const r = computeClocks(
      [mention('2026-12-09T00:00:00.000Z'), first, mention('2026-12-07T00:00:00.000Z'), affects('2026-12-01T00:00:00.000Z'), kev('2026-09-02')],
      {},
    );
    expect(r.firsts.internalMention?.id).toBe(first.id);
  });

  it('counts only Jira and Confluence sources as an internal mention', () => {
    for (const source of ['sbom', 'kev', 'euvd', 'osv', 'human'] as Source[]) {
      const r = computeClocks([ev('MENTIONED', source, '2026-12-08T00:00:00.000Z')], {});
      expect(r.firsts.internalMention, source).toBeUndefined();
    }
    for (const source of ['jira-issue', 'jira-comment', 'jira-desc-change', 'confluence-version'] as Source[]) {
      const r = computeClocks([ev('MENTIONED', source, '2026-12-08T00:00:00.000Z')], {});
      expect(r.firsts.internalMention, source).toBeDefined();
    }
  });

  it('ignores ASSESSED-kind items and does not need a human decision for other evidence', () => {
    const r = computeClocks([ev('ASSESSED', 'human', '2026-12-30T00:00:00.000Z'), mention('2026-12-08T00:00:00.000Z')], {});
    expect(r.firsts.internalMention).toBeDefined();
    expect(r.missing).toEqual(['affects', 'exploited']);
  });

  it('is independent of input order and does not change its input', () => {
    const items = Object.freeze([
      mention('2026-12-08T09:30:00.000Z'),
      affects('2026-12-09T10:00:00.000Z'),
      kev('2026-09-02'),
    ]);
    const reversed = Object.freeze([...items].reverse());
    expect(computeClocks(items as Evidence[], {})).toEqual(computeClocks(reversed as Evidence[], {}));
  });
});

describe('day precision (KEV) and the approximate flag', () => {
  const m = (at: string) => mention(at);
  const a = (at: string) => affects(at);

  it('is approximate when the KEV day is what decides the clock', () => {
    const r = computeClocks([m('2026-08-01T00:00:00.000Z'), a('2026-08-02T00:00:00.000Z'), kev('2026-09-02')], {});
    expect(r.arguable).toMatchObject({ at: '2026-09-02T00:00:00.000Z', approximate: true });
    expect(r.decidedBy).toBe('exploited');
  });

  it('is approximate when the decisive instant is on the same day as the KEV date', () => {
    // KEV may have been added later that day than the mention, so the true maximum is unknown.
    const r = computeClocks([m('2026-09-02T09:00:00.000Z'), a('2026-08-02T00:00:00.000Z'), kev('2026-09-02')], {});
    expect(r.arguable).toMatchObject({ at: '2026-09-02T09:00:00.000Z', approximate: true });
    expect(r.decidedBy).toBe('internalMention');
  });

  it('is exact once the decisive instant is a full day after the KEV day', () => {
    const justOver = Date.parse('2026-09-03T00:00:00.000Z');
    const exact = computeClocks([m(new Date(justOver).toISOString()), a('2026-08-02T00:00:00.000Z'), kev('2026-09-02')], {});
    expect(exact.arguable?.approximate).toBe(false); // KEV was on or before 23:59:59.999 of Sep 2
    const justUnder = computeClocks([m(new Date(justOver - 1).toISOString()), a('2026-08-02T00:00:00.000Z'), kev('2026-09-02')], {});
    expect(justUnder.arguable?.approximate).toBe(true);
  });

  it('prefers the instant when an instant and a day tie, and still flags the day', () => {
    const r = computeClocks([m('2026-09-02T00:00:00.000Z'), a('2026-08-02T00:00:00.000Z'), kev('2026-09-02')], {});
    expect(r.decidedBy).toBe('internalMention');
    expect(r.arguable?.approximate).toBe(true);
  });

  it('a decisive instant that is not day-precision is exact when no day evidence is near', () => {
    const r = computeClocks([m('2026-12-08T09:30:00.000Z'), a('2026-12-05T08:00:00.000Z'), ev('EXPLOITED', 'jira-comment', '2026-12-07T00:00:00.000Z', { basis: 'inferred' })], {});
    expect(r.arguable?.approximate).toBe(false);
  });
});

describe('deadlines', () => {
  const evidence = [mention('2026-12-08T09:30:00.000Z'), affects('2026-12-09T10:00:00.000Z'), kev('2026-09-02')];

  it('adds 24 h and 72 h to each clock', () => {
    const r = computeClocks(evidence, { startedAt: '2026-12-12T14:00:00.000Z' });
    expect(r.arguable?.deadlines).toEqual({ ew24: '2026-12-10T10:00:00.000Z', notif72: '2026-12-12T10:00:00.000Z' });
    expect(r.started?.deadlines).toEqual({ ew24: '2026-12-13T14:00:00.000Z', notif72: '2026-12-15T14:00:00.000Z' });
  });

  it('has a 14-day final report deadline only once a corrective measure is available, the same for both clocks', () => {
    expect(computeClocks(evidence, { startedAt: '2026-12-12T14:00:00.000Z' }).started?.deadlines.final14).toBeUndefined();
    const r = computeClocks(evidence, { startedAt: '2026-12-12T14:00:00.000Z', correctiveAvailableAt: '2026-12-20T08:00:00.000Z' });
    expect(r.started?.deadlines.final14).toBe('2027-01-03T08:00:00.000Z');
    expect(r.arguable?.deadlines.final14).toBe('2027-01-03T08:00:00.000Z');
  });

  it('keeps fractional seconds and crosses month and year ends correctly', () => {
    const r = computeClocks([mention('2026-12-30T23:30:00.500Z'), affects('2026-12-30T23:30:00.500Z'), kev('2026-09-02')], {});
    expect(r.arguable?.deadlines).toEqual({ ew24: '2026-12-31T23:30:00.500Z', notif72: '2027-01-02T23:30:00.500Z' });
  });
});

describe('started clock and the gap', () => {
  const evidence = [mention('2026-12-08T09:30:00.000Z'), affects('2026-12-09T10:00:00.000Z'), kev('2026-09-02')];

  it('reports the demo headline: the arguable clock started 3 days 4 hours earlier', () => {
    const r = computeClocks(evidence, { startedAt: '2026-12-12T14:00:00.000Z' });
    expect(r.started).toMatchObject({ at: '2026-12-12T14:00:00.000Z', approximate: false });
    expect(r.gapMs).toBe(3 * DAY + 4 * HOUR);
  });

  it('gives a negative gap when the team started before the evidence would have', () => {
    const r = computeClocks(evidence, { startedAt: '2026-12-09T00:00:00.000Z' });
    expect(r.gapMs).toBe(-10 * HOUR);
  });

  it('has a zero gap when both start together', () => {
    expect(computeClocks(evidence, { startedAt: '2026-12-09T10:00:00.000Z' }).gapMs).toBe(0);
  });

  it('has no gap while either clock is missing', () => {
    expect(computeClocks(evidence, {}).gapMs).toBeUndefined();
    expect(computeClocks(evidence, {}).started).toBeUndefined();
    const noArguable = computeClocks([affects('2026-12-09T10:00:00.000Z')], { startedAt: '2026-12-12T14:00:00.000Z' });
    expect(noArguable.started?.at).toBe('2026-12-12T14:00:00.000Z');
    expect(noArguable.gapMs).toBeUndefined();
  });
});

describe('bad input is refused, never silently fixed', () => {
  it('throws on an evidence time that is not a UTC ISO string, naming the evidence', () => {
    const bad = mention('2026-12-08T09:30:00-0500', { id: 'bad-1' });
    expect(() => computeClocks([bad], {})).toThrow(/bad-1/);
    expect(() => computeClocks([mention('yesterday')], {})).toThrow(/UTC ISO/);
    expect(() => computeClocks([mention('2026-12-08')], {})).toThrow(/UTC ISO/);
  });

  it('throws on a bad started or corrective time', () => {
    expect(() => computeClocks([], { startedAt: '2026-12-12 14:00' })).toThrow(/startedAt/);
    expect(() => computeClocks([], { correctiveAvailableAt: 'soon' })).toThrow(/correctiveAvailableAt/);
  });

  it('does not even look at the time of rejected evidence', () => {
    // A rejected item is excluded before anything else, so its time cannot break the result.
    expect(() => computeClocks([mention('garbage', { assessment: rejected })], {})).not.toThrow();
  });
});
