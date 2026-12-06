// Tests for src/core/time.ts: strict UTC ISO times, no silent fixing.
import { describe, expect, it } from 'vitest';
import { isUtcIso, parseUtcIso } from '../../src/core/time';

describe('isUtcIso', () => {
  it.each([
    '2026-12-08T09:30:00Z',
    '2026-12-08T09:30:00.000Z',
    '2026-12-08T09:30:00.123456789Z',
    '2026-02-28T23:59:59.999Z',
    '2028-02-29T00:00:00Z', // leap day
    '1970-01-01T00:00:00Z',
  ])('accepts %s', (v) => expect(isUtcIso(v)).toBe(true));

  it.each([
    ['impossible day (Feb 31 would roll over to March)', '2026-02-31T00:00:00Z'],
    ['non-leap Feb 29', '2027-02-29T00:00:00Z'],
    ['hour 24 (would roll over to the next day)', '2026-12-08T24:00:00Z'],
    ['month 13', '2026-13-01T00:00:00Z'],
    ['hour 25', '2026-12-08T25:00:00Z'],
    ['leap second', '2026-12-08T23:59:60Z'],
    ['numeric offset', '2026-12-08T09:30:00+00:00'],
    ['Jira-style offset', '2026-12-08T09:30:00.000-0500'],
    ['lower-case z', '2026-12-08T09:30:00z'],
    ['no zone', '2026-12-08T09:30:00'],
    ['date only', '2026-12-08'],
    ['space instead of T', '2026-12-08 09:30:00Z'],
    ['leading space', ' 2026-12-08T09:30:00Z'],
    ['trailing text', '2026-12-08T09:30:00Z!'],
    ['empty', ''],
    ['words', 'yesterday'],
  ])('rejects %s', (_label, v) => expect(isUtcIso(v)).toBe(false));
});

describe('parseUtcIso', () => {
  it('returns milliseconds since 1970', () => {
    expect(parseUtcIso('1970-01-01T00:00:01.500Z', 'x')).toBe(1500);
    expect(parseUtcIso('2026-12-08T09:30:00Z', 'x')).toBe(Date.UTC(2026, 11, 8, 9, 30, 0));
  });

  it('names the field and the bad value in the error', () => {
    expect(() => parseUtcIso('2026-02-31T00:00:00Z', 'startedAt')).toThrow(/startedAt must be a UTC ISO string.*2026-02-31/);
  });
});
