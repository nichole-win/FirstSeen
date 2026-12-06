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

import { normalizeSourceTime } from '../../src/core/time';

describe('normalizeSourceTime (Jira +hhmm, Confluence Z, +hh:mm)', () => {
  it.each([
    ['2026-12-06T12:34:06.161-0500', '2026-12-06T17:34:06.161Z'], // Jira, west of UTC
    ['2026-12-06T12:34:06.161+0100', '2026-12-06T11:34:06.161Z'],
    ['2026-12-06T12:34:06.161+05:30', '2026-12-06T07:04:06.161Z'], // with colon
    ['2026-12-06T12:34:06.161+0000', '2026-12-06T12:34:06.161Z'],
    ['2026-12-06T12:34:06Z', '2026-12-06T12:34:06.000Z'], // Confluence, no millis
    ['2026-12-06T12:34:06.5Z', '2026-12-06T12:34:06.500Z'],
    ['2026-12-31T23:30:00.000-0200', '2027-01-01T01:30:00.000Z'], // crosses the year
    ['2026-03-01T00:30:00.000+0100', '2026-02-28T23:30:00.000Z'], // crosses a month
  ])('%s -> %s', (input, expected) => expect(normalizeSourceTime(input)).toBe(expected));

  it.each([
    '', 'yesterday', '2026-12-06', '2026-12-06 12:34:06+0100', '2026-02-31T00:00:00.000+0100',
    '2026-12-06T12:34:06.161', '2026-12-06T12:34:06.161+25:00', '2026-12-06T12:34:06.161+0160', ' 2026-12-06T12:34:06Z',
  ])('rejects %j instead of guessing', (input) => expect(() => normalizeSourceTime(input)).toThrow(/time/));

  it('always returns a string that isUtcIso accepts', () => {
    expect(isUtcIso(normalizeSourceTime('2026-12-06T12:34:06.161-0500'))).toBe(true);
  });
});
