import { describe, expect, it } from 'vitest';
import { replayAt } from '../src/core/replayAt';
import { sampleDetail } from '../src/resolvers/sample';

const d = sampleDetail();
const at = (s: string) => replayAt(d.evidence, d.case.startedAt, Date.parse(s));

describe('replay of a case at a past moment', () => {
  it('shows only what existed by then, with no arguable clock while a part is missing', () => {
    const s = at('2026-12-07T00:00:00Z');
    expect(s.visible.size).toBe(2); // KEV (5 Dec) and the watch note (6 Dec)
    expect(s.arguableAt).toBeUndefined();
    expect(s.missing).toEqual(['affects']);
  });
  it('starts the arguable clock at the instant the last part arrives', () => {
    expect(at('2026-12-08T09:59:59Z').arguableAt).toBeUndefined();
    const s = at('2026-12-08T10:00:00Z');
    expect(s.arguableAt).toBe('2026-12-08T10:00:00.000Z');
    expect(s.earlyWarningLeftMs).toBe(24 * 3_600_000);
  });
  it('lets the 24 hours run out while nobody has started the clock', () => {
    const s = at('2026-12-10T10:00:00Z');
    expect(s.earlyWarningLeftMs).toBe(-24 * 3_600_000);
    expect(s.started).toBe(false);
  });
  it('counts the clock as started only from the moment a person started it', () => {
    expect(at('2026-12-11T13:59:59Z').started).toBe(false);
    expect(at('2026-12-11T14:00:00Z').started).toBe(true);
  });
});
