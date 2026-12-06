// Tests for src/core/cve.ts (G-1.1). Pure functions: no Forge, no network.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  adfToText,
  extractFromAdf,
  extractFromStorage,
  extractIds,
  storageToText,
  uniqueIds,
} from '../../src/core/cve';
import adfComment from '../fixtures/adf-comment.json';

const storageNotes = readFileSync(new URL('../fixtures/storage-notes.html', import.meta.url), 'utf8');
const ids = (text: string) => extractIds(text).map((m) => m.id);

describe('extractIds (plain text)', () => {
  it('finds a CVE and gives its offsets', () => {
    const text = 'see CVE-2024-3094 now';
    const [m] = extractIds(text);
    expect(m).toMatchObject({ id: 'CVE-2024-3094', kind: 'CVE', start: 4, end: 17 });
    expect(text.slice(m!.start, m!.end)).toBe('CVE-2024-3094');
  });

  it('normalises case and finds every occurrence in order', () => {
    expect(ids('cve-2024-3094, Cve-2024-3094 and CVE-2023-44487')).toEqual([
      'CVE-2024-3094',
      'CVE-2024-3094',
      'CVE-2023-44487',
    ]);
  });

  it('accepts 4 to 7 digit sequence numbers only', () => {
    expect(ids('CVE-2024-123')).toEqual([]);
    expect(ids('CVE-2024-1234')).toEqual(['CVE-2024-1234']);
    expect(ids('CVE-2024-1234567')).toEqual(['CVE-2024-1234567']);
    expect(ids('CVE-2024-12345678')).toEqual([]);
  });

  it('does not report a prefix of a longer ID (CVE-2024-30940 is not CVE-2024-3094)', () => {
    expect(ids('CVE-2024-30940')).toEqual(['CVE-2024-30940']);
  });

  it('ignores IDs glued to other letters or digits', () => {
    expect(ids('XCVE-2024-3094')).toEqual([]);
    expect(ids('1CVE-2024-3094')).toEqual([]);
    expect(ids('CVE-2024-3094x')).toEqual(['CVE-2024-3094']); // trailing text is fine
  });

  it('finds IDs in URLs, file names and punctuation', () => {
    expect(ids('https://nvd.nist.gov/vuln/detail/CVE-2024-3094.')).toEqual(['CVE-2024-3094']);
    expect(ids('report_CVE-2024-3094.pdf')).toEqual(['CVE-2024-3094']);
    expect(ids('(CVE-2024-3094)')).toEqual(['CVE-2024-3094']);
  });

  it('accepts typographic hyphens that editors insert', () => {
    // U+2011 non-breaking hyphen, U+2013 en dash, U+2212 minus sign
    expect(ids('CVE‑2024–3094')).toEqual(['CVE-2024-3094']);
    expect(ids('CVE−2024−3094')).toEqual(['CVE-2024-3094']);
  });

  it('finds EUVD identifiers separately from CVEs', () => {
    expect(extractIds('EUVD-2026-1234 and CVE-2026-1234')).toMatchObject([
      { id: 'EUVD-2026-1234', kind: 'EUVD' },
      { id: 'CVE-2026-1234', kind: 'CVE' },
    ]);
  });

  it('returns nothing for empty or unrelated text', () => {
    expect(extractIds('')).toEqual([]);
    expect(extractIds('no identifiers here, just CVE and 2024')).toEqual([]);
  });
});

describe('excerpts', () => {
  it('shows the text around the match', () => {
    const [m] = extractIds('before CVE-2024-3094 after');
    expect(m!.excerpt).toBe('before CVE-2024-3094 after');
  });

  it('is at most 240 characters and marks cut ends', () => {
    const long = `${'a '.repeat(300)}CVE-2024-3094${' b'.repeat(300)}`;
    const [m] = extractIds(long);
    expect(m!.excerpt.length).toBeLessThanOrEqual(240);
    expect(m!.excerpt).toContain('CVE-2024-3094');
    expect(m!.excerpt.startsWith('…')).toBe(true);
    expect(m!.excerpt.endsWith('…')).toBe(true);
  });

  it('collapses line breaks and repeated spaces', () => {
    const [m] = extractIds('line one\n\n   CVE-2024-3094\n\tline  two');
    expect(m!.excerpt).toBe('line one CVE-2024-3094 line two');
  });

  it('does not add cut marks when nothing was cut', () => {
    expect(extractIds('CVE-2024-3094')[0]!.excerpt).toBe('CVE-2024-3094');
  });
});

describe('uniqueIds', () => {
  it('keeps the first occurrence of each ID, in order', () => {
    const found = extractIds('CVE-2024-3094 EUVD-2026-1234 cve-2024-3094');
    expect(uniqueIds(found).map((m) => m.id)).toEqual(['CVE-2024-3094', 'EUVD-2026-1234']);
    expect(uniqueIds(found)[0]!.start).toBe(0);
  });
});

describe('adfToText / extractFromAdf (Jira Atlassian Document Format)', () => {
  it('joins inline nodes and separates blocks with line breaks', () => {
    const text = adfToText(adfComment);
    expect(text).toContain('Is this our version of starlette? cve-2026-48710 affects releases before 1.0.1.');
    expect(text.split('\n').length).toBeGreaterThan(3);
  });

  it('reads link cards, hard breaks and code blocks', () => {
    const text = adfToText(adfComment);
    expect(text).toContain('https://nvd.nist.gov/vuln/detail/CVE-2025-55182');
    expect(text).toContain('Not this one: CVE-2024-30940x\nEUVD-2026-1234');
    expect(text).toContain('grep CVE-2021-44228 sbom.json');
  });

  it('extracts the IDs from a whole document', () => {
    expect(extractFromAdf(adfComment).map((m) => m.id)).toEqual([
      'CVE-2026-48710',
      'CVE-2025-55182',
      'CVE-2024-30940',
      'EUVD-2026-1234',
      'CVE-2021-44228',
    ]);
  });

  it('copes with missing, empty or odd input', () => {
    expect(extractFromAdf(null)).toEqual([]);
    expect(extractFromAdf(undefined)).toEqual([]);
    expect(extractFromAdf({ type: 'doc', version: 1, content: [] })).toEqual([]);
    expect(adfToText({ type: 'doc', content: [{ type: 'mystery', content: [{ type: 'text', text: 'hi' }] }] })).toContain('hi');
  });
});

describe('storageToText / extractFromStorage (Confluence storage format)', () => {
  it('strips tags, decodes entities and keeps code macro bodies', () => {
    const text = storageToText(storageNotes);
    expect(text).toContain('mailing list & need to check it.');
    expect(text).toContain('"purl": "pkg:pypi/starlette@0.40.0"');
    expect(text).not.toContain('<strong>');
    expect(text).not.toContain('CDATA');
  });

  it('decodes numeric character references inside an ID', () => {
    expect(extractFromStorage('<p>CVE&#45;2026&#45;48710</p>').map((m) => m.id)).toEqual(['CVE-2026-48710']);
    expect(extractFromStorage('<p>CVE&#x2d;2026&#x2d;48710</p>').map((m) => m.id)).toEqual(['CVE-2026-48710']);
  });

  it('finds IDs split by inline formatting but not across blocks', () => {
    expect(extractFromStorage('<p>CVE-2026-<b>48710</b></p>').map((m) => m.id)).toEqual(['CVE-2026-48710']);
    expect(extractFromStorage('<p>CVE-2026-</p><p>48710</p>')).toEqual([]);
  });

  it('extracts every ID from a realistic page', () => {
    expect(extractFromStorage(storageNotes).map((m) => m.id)).toEqual([
      'CVE-2026-48710',
      'CVE-2026-12345',
      'CVE-2025-55182',
      'EUVD-2026-0042',
    ]);
  });

  it('does not treat markup as text', () => {
    expect(extractFromStorage('<a href="https://x/CVE-2024-3094">link</a>').map((m) => m.id)).toEqual([]);
  });

  it('copes with empty input', () => {
    expect(extractFromStorage('')).toEqual([]);
  });
});
