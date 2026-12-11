import { describe, expect, it } from 'vitest';
import { feedTag, formatDuration, formatEvidenceTime, formatUtc } from '../../static/ui/src/format';

const H = 3_600_000;
describe('UI formatting', () => {
  it('formats durations the way the gap banner shows them', () => {
    expect(formatDuration(76 * H)).toBe('3d 4h');
    expect(formatDuration(5 * H + 30 * 60_000)).toBe('5h 30m');
    expect(formatDuration(45 * 60_000)).toBe('45m');
    expect(formatDuration(-10 * H)).toBe('-10h 0m');
  });
  it('always shows UTC', () => {
    expect(formatUtc('2026-12-09T10:00:00.000Z')).toBe('9 Dec 2026, 10:00 UTC');
  });
  it('shows date-only evidence as "on or before" the day, never an exact time', () => {
    expect(formatEvidenceTime('2026-09-02T00:00:00.000Z', 'day')).toBe('on or before 2 Sep 2026');
    expect(formatEvidenceTime('2026-09-02T00:00:00.000Z', 'instant')).toBe('2 Sep 2026, 00:00 UTC');
  });
});

describe('feedTag', () => {
  it('only claims a snapshot was used when one was', () => {
    expect(feedTag('live')).toEqual({ className: 'badge badge-green', title: 'Fetched live during the scan.' });
    expect(feedTag('snapshot 2026-12-06').title).toMatch(/saved snapshot was used/);
    expect(feedTag('not used')).toEqual({ className: 'badge badge-grey', title: 'This feed was not checked for this case.' });
  });
});
