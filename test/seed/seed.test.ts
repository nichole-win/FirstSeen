import { describe, expect, it } from 'vitest';
// @ts-ignore: plain JavaScript helper used by the seed script
import { nextDay, toStorage } from '../../scripts/seed/lib.mjs';
import story from '../../scripts/seed/story.json';

describe('demo story', () => {
  const steps = story.days.flatMap((d) => d.steps);

  it('has unique step ids', () => {
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
  });

  it('creates every page and issue before editing it', () => {
    const made = new Set<string>();
    for (const s of steps as any[]) {
      if (s.do.startsWith('create')) made.add(s.page ?? s.issue);
      else expect(made.has(s.page ?? s.issue), s.id).toBe(true);
    }
  });

  it('does not mention the CVE or its component before the planned days', () => {
    const text = (n: number) => JSON.stringify(story.days[n - 1]);
    expect(text(1) + text(2)).not.toContain(story.cve);
    expect(text(1) + text(2) + text(3)).not.toContain('starlette');
    expect(text(3)).toContain(story.cve);
    expect(text(4)).toContain('starlette');
  });
});

describe('nextDay', () => {
  const fresh = { done: [] as string[], runDates: [] as string[] };
  const day1 = story.days[0]!.steps.map((s) => s.id);

  it('starts at day 1', () => {
    expect(nextDay(story, fresh, '2026-12-04').day.day).toBe(1);
  });

  it('runs only one story day per calendar date unless forced', () => {
    const state = { done: day1, runDates: ['2026-12-04'] };
    expect(nextDay(story, state, '2026-12-04').status).toBe('already-ran-today');
    expect(nextDay(story, state, '2026-12-04', true).day.day).toBe(2);
    expect(nextDay(story, state, '2026-12-05').day.day).toBe(2);
  });

  it('resumes a half-finished day with only the missing steps', () => {
    const state = { done: day1.slice(0, 1), runDates: ['2026-12-04'] };
    const plan = nextDay(story, state, '2026-12-04');
    expect(plan.steps.map((s: { id: string }) => s.id)).toEqual(day1.slice(1));
  });
});

describe('toStorage', () => {
  it('escapes text and wraps code in a code macro', () => {
    expect(toStorage([{ p: 'a < b & c' }])).toBe('<p>a &lt; b &amp; c</p>');
    expect(toStorage([{ code: '{}' }])).toContain('<![CDATA[{}]]>');
  });
});
