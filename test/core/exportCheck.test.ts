import { describe, expect, it } from 'vitest';
import { checkExport, parseCsv, parseExportDate } from '../../src/core/exportCheck';

const KEV = { 'CVE-2025-1111': '2025-12-05', 'CVE-2025-2222': '2025-12-05' };

describe('parseCsv', () => {
  it('handles quotes, commas, doubled quotes and newlines inside a cell', () => {
    expect(parseCsv('a,b\r\n"1,x","say ""hi""\nthere"\n')).toEqual([['a', 'b'], ['1,x', 'say "hi"\nthere']]);
  });
});

describe('parseExportDate', () => {
  it('reads Jira’s default format and ISO, as UTC', () => {
    expect(parseExportDate('05/Dec/25 3:04 PM')).toBe(Date.parse('2025-12-05T15:04:00Z'));
    expect(parseExportDate('05/Dec/25 12:00 AM')).toBe(Date.parse('2025-12-05T00:00:00Z'));
    expect(parseExportDate('2025-12-05 15:04')).toBe(Date.parse('2025-12-05T15:04:00Z'));
    expect(parseExportDate('yesterday')).toBeUndefined();
  });
});

describe('checkExport', () => {
  const csv = [
    'Issue key,Summary,Created,Description,Comment,Comment',
    'AB-1,Upgrade parser,01/Dec/25 9:00 AM,We ship it. CVE-2025-1111,,',
    'AB-2,Weekly notes,01/Dec/25 9:00 AM,,"08/Dec/25 10:00 AM;u1;Is CVE-2025-2222 ours?","09/Dec/25 10:00 AM;u1;CVE-2025-2222 again"',
    'AB-3,Old bug CVE-2019-0001,01/Dec/25 9:00 AM,,,',
  ].join('\n');

  it('dates the first mention of each listed id and classes it against the listing', () => {
    const r = checkExport(csv, KEV);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.issues).toBe(3);
    expect(r.listed.map((x) => [x.cveId, x.issueKey, x.cls, x.days])).toEqual([
      ['CVE-2025-2222', 'AB-2', 'late', 3],
      ['CVE-2025-1111', 'AB-1', 'before', -3],
    ]);
    expect(r.notListed).toEqual(['CVE-2019-0001']);
  });

  it('says what is wrong with a file it cannot use, and counts dates it cannot read', () => {
    expect(checkExport('a,b\n1,2', KEV)).toMatchObject({ ok: false });
    const r = checkExport('Issue key,Summary,Created\nAB-1,CVE-2025-1111,gestern', KEV);
    expect(r).toMatchObject({ ok: true, unreadableDates: 1, listed: [] });
  });
});
