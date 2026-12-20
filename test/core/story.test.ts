import { describe, expect, it } from 'vitest';
import { advance, oneLine, storyBeats } from '../../src/core/story';
import type { Evidence } from '../../src/core/types';
import { sampleCases, sampleDetail } from '../../src/resolvers/sample';

const d = sampleDetail();
const of = (kind: string, source?: string) => d.evidence.find((e) => e.kind === kind && (!source || e.source === source))!;

describe('oneLine', () => {
  it('shows a part with its version, and a listing by its name', () => {
    expect(oneLine(of('AFFECTS_PRODUCT'), 60)).toBe('libsample-codec 2.3.1');
    expect(oneLine(of('EXPLOITED', 'kev'), 60)).toBe('Sample Codec Buffer Overflow Vulnerability');
  });
  it('keeps the words the rule read in view when the text is long', () => {
    const e: Evidence = { ...of('EXPLOITED', 'jira-comment'), excerpt: `${'Nothing of note happened this week. '.repeat(8)}Then ${d.cveId} is being actively exploited in the wild against gateways. ${'More notes follow here. '.repeat(8)}` };
    const line = oneLine(e, 60);
    expect(line).toContain('actively exploited');
    expect(line.length).toBeLessThanOrEqual(60);
  });
  it.each([12, 20, 35, 60, 90])('never runs past %i characters', (max) => {
    for (const c of sampleCases()) for (const e of c.evidence) expect(oneLine(e, max).length).toBeLessThanOrEqual(max);
  });
  it('says nothing about a source the viewer cannot open', () => expect(oneLine({ ...of('MENTIONED'), restricted: true }, 60)).toBe(''));
});

describe('storyBeats', () => {
  it('tells the sample story in order', () => {
    const beats = storyBeats(d.evidence, d.clocks, Infinity);
    expect(beats.map((b) => new Date(b.ms).toISOString().slice(0, 13))).toEqual(['2026-12-05T00', '2026-12-06T09', '2026-12-08T10', '2026-12-09T10', '2026-12-11T10', '2026-12-11T14']);
    expect(beats[2]!.text).toBe('The parts list shows the product has it. All three facts are there: the 24 hours start.');
    expect(beats.at(-1)!.text).toContain('we know');
  });
  it('does not claim silence after somebody spoke up, nor anything after the end', () => {
    const early = { arguable: d.clocks.arguable, started: { ...d.clocks.started!, at: '2026-12-08T12:00:00.000Z' } };
    expect(storyBeats(d.evidence, early, Infinity).some((b) => /over/.test(b.text))).toBe(false);
    expect(storyBeats(d.evidence, { arguable: d.clocks.arguable }, Date.parse('2026-12-08T12:00:00Z')).some((b) => /over/.test(b.text))).toBe(false);
  });
  it('skips rejected evidence and never names a restricted source', () => {
    const ev = d.evidence.map((e) => (e.kind === 'MENTIONED' ? { ...e, restricted: true } : e));
    expect(storyBeats(ev, {}, Infinity).find((b) => /writes it down/.test(b.text))!.text).toBe('Someone writes it down.');
    const none = d.evidence.map((e) => ({ ...e, assessment: { decision: 'rejected' as const, by: 'x', at: e.observedAt, reason: '' } }));
    expect(storyBeats(none, {}, Infinity)).toEqual([]);
  });
});

describe('advance', () => {
  it('stops at the first moment on the way, then moves on', () => {
    expect(advance(0, 50, [40, 20])).toEqual({ at: 20, stopped: true });
    expect(advance(20, 50, [40, 20])).toEqual({ at: 40, stopped: true });
    expect(advance(40, 50, [40, 20])).toEqual({ at: 90, stopped: false });
  });
});
