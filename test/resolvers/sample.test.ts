import { describe, expect, it } from 'vitest';
import { formatDuration } from '../../src/core/duration';
import { layoutTimeline } from '../../src/core/timeline';
import { sampleCases, sampleDetail, samplePacket } from '../../src/resolvers/sample';

describe('the sample case (preview mode)', () => {
  const d = sampleDetail();
  it('has a gap of 3 days 4 hours, computed by the real clock code', () => {
    expect(formatDuration(d.gapMs!)).toBe('3d 4h');
    expect(d.clocks.arguable!.at).toBe('2026-12-08T10:00:00.000Z');
    expect(d.clocks.started!.at).toBe('2026-12-11T14:00:00.000Z');
  });
  it('reaches every rung with evidence from several sources', () => {
    expect(d.ladder.rung).toBe('ASSESSED');
    expect(new Set(d.evidence.map((e) => e.source))).toEqual(new Set(['confluence-version', 'kev', 'jira-comment', 'sbom']));
    expect(d.evidence.some((e) => e.precision === 'day')).toBe(true);
  });
  it('draws a timeline with a gap and the final report deadline', () => {
    const l = layoutTimeline({ evidence: d.evidence, arguable: d.clocks.arguable, started: d.clocks.started });
    expect(l.gap).toBeDefined();
    expect(d.clocks.started!.deadlines.final14).toBe('2026-12-28T00:00:00.000Z');
  });
  it('builds a packet and is never marked as real data', () => {
    const p = samplePacket(d);
    expect(p.fields).toHaveLength(16);
    expect(p.fields.find((f) => f.id === 'awareness')!.value).toContain('Started: 2026-12-11 14:00 UTC');
    expect(d.productName).toBe('Sample gateway');
  });
});

describe('the sandbox sample list (G-14.2)', () => {
  const [story, running, quiet] = sampleCases();
  it('has three invented cases in three different states', () => {
    expect(sampleCases()).toHaveLength(3);
    expect(story!.id).toBe(sampleDetail().id);
    // Clock running, nobody has confirmed awareness, and there is something to review.
    expect(running!.arguable).toBeDefined();
    expect(running!.started).toBeUndefined();
    expect(running!.unreviewed).toBeGreaterThan(0);
    // In the parts list and attacked, but nobody in the company has written about it.
    expect(quiet!.arguable).toBeUndefined();
    expect(quiet!.clocks.missing).toEqual(['internalMention']);
  });
  it('builds a report for each, all marked as the sample product', () => {
    for (const c of sampleCases()) {
      expect(c.productName).toBe('Sample gateway');
      expect(samplePacket(c).fields).toHaveLength(16);
    }
  });
});
