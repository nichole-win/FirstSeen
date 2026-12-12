import { describe, expect, it } from 'vitest';
import { formatDuration } from '../../src/core/duration';
import { layoutTimeline } from '../../src/core/timeline';
import { sampleDetail, samplePacket } from '../../src/resolvers/sample';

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
