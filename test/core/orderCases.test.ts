import { describe, expect, it } from 'vitest';
import { orderCases } from '../../src/core/pickCase';

describe('case list order (G-14.1)', () => {
  it('puts running clocks first, longest running on top, then the ones nobody has mentioned', () => {
    const cases = [
      { id: 'quiet-b' },
      { id: 'newer', arguable: { at: '2026-12-18T10:00:00.000Z' } },
      { id: 'quiet-a' },
      { id: 'older', arguable: { at: '2026-12-11T10:00:00.000Z' } },
    ];
    expect(orderCases(cases).map((c) => c.id)).toEqual(['older', 'newer', 'quiet-b', 'quiet-a']);
    // The input is left alone.
    expect(cases[0]!.id).toBe('quiet-b');
  });
});
