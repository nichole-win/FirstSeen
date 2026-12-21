/**
 * How one piece of evidence is shown (goal G-20.1). A parts-list row, a public listing and a
 * sentence somebody wrote are different things, so each is taken apart into what matters.
 *
 * Pure display code: it reads the stored excerpt and never changes or adds evidence. When a
 * text does not have the expected shape the answer is `undefined` and the UI shows the quote.
 */
import { computeClocks, type ClockCase, type ClockPart } from './clocks';
import { extractIds } from './cve';
import { formatDurationLong } from './duration';
import { findExploitationSignals } from './ladder';
import type { Evidence } from './types';

export interface Part { ecosystem: string; name: string; version: string }

/** "pkg:pypi/starlette@0.40.0 is listed in the SBOM; OSV reports it as affected (GHSA-…)." */
export function readParts(excerpt: string): { parts: Part[]; advisories: string[] } | undefined {
  const m = /^(pkg:.+?) is listed in the SBOM; OSV reports it as affected \((.*)\)\.$/.exec(excerpt);
  if (!m) return undefined; // also when a very long text was cut short
  const parts: Part[] = [];
  for (const purl of m[1]!.split(', ')) {
    const p = /^pkg:([^/]+)\/(.+)@([^@?#]+)/.exec(purl);
    if (!p) return undefined;
    try {
      parts.push({ ecosystem: p[1]!, name: decodeURIComponent(p[2]!), version: decodeURIComponent(p[3]!) });
    } catch {
      return undefined; // a broken %-escape: show the text as it is
    }
  }
  return { parts, advisories: m[2]!.split(', ').filter(Boolean) };
}

/** A public listing is stored as "Name: description". */
export function readListing(excerpt: string): { name: string; text: string } | undefined {
  const at = excerpt.indexOf(': ');
  return at > 0 && at < 160 ? { name: excerpt.slice(0, at), text: excerpt.slice(at + 2) } : undefined;
}

export interface Segment { text: string; mark?: 'id' | 'words' }

/**
 * The sentence, cut where FirstSeen read something: the CVE id, and for "being attacked"
 * the very words the rule matched. It runs the SAME rule, so it cannot mark anything else.
 */
export function markText(text: string, e: Pick<Evidence, 'cveId' | 'kind'>): Segment[] {
  const ids = extractIds(text);
  const spans: { start: number; end: number; mark: 'id' | 'words' }[] = ids.filter((m) => m.id === e.cveId).map((m) => ({ start: m.start, end: m.end, mark: 'id' }));
  if (e.kind === 'EXPLOITED') {
    for (const s of findExploitationSignals(text, ids)) for (const p of s.spans) spans.push({ ...p, mark: 'words' });
  }
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Segment[] = [];
  let at = 0;
  for (const s of spans) {
    if (s.start < at) continue; // inside one that is already marked
    if (s.start > at) out.push({ text: text.slice(at, s.start) });
    out.push({ text: text.slice(s.start, s.end), mark: s.mark });
    at = s.end;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

export interface WhatIf {
  kind: 'same' | 'later' | 'lost' | 'none';
  text: string;
  /** Where the 24 hours would start instead. */
  at?: string;
}

const PART: Record<ClockPart, string> = { internalMention: 'that anyone wrote it down', affects: 'that your product has it', exploited: 'that it is being attacked' };

/** What leaving one item out would do to the clock. It runs the real clock code on the rest. */
export function whatIf(evidence: Evidence[], clockCase: ClockCase, id: string): WhatIf {
  const before = computeClocks(evidence, clockCase).arguable;
  const after = computeClocks(evidence.filter((e) => e.id !== id), clockCase);
  if (!before) return { kind: 'none', text: 'There is no clock yet, so nothing would move.' };
  if (!after.arguable) return { kind: 'lost', text: `The clock would go away. Nothing else shows ${after.missing.map((m) => PART[m]).join(' or ')}.` };
  const delta = Date.parse(after.arguable.at) - Date.parse(before.at);
  // Taking evidence away can only move the latest of the three first dates later.
  // Under a minute is the same moment (an issue and its comment saved together): say nothing changes.
  return delta < 60_000
    ? { kind: 'same', text: 'Nothing would change. The other proof gives the same start.', at: after.arguable.at }
    : { kind: 'later', text: `The 24 hours would start ${formatDurationLong(delta)} later.`, at: after.arguable.at };
}
