/**
 * The story a case tells, as text and moments (goal G-21.1): what each bar of the chart says,
 * and where the replay stops for a moment so a newcomer can read what just happened.
 *
 * Display only. Every moment is a time that is already in the evidence or the clocks; nothing
 * here dates, adds or changes evidence. Pure: no Forge, no network, no `Date.now()`.
 */
import type { ClockResult } from './clocks';
import { markText, readListing, readParts } from './evidenceView';
import type { Evidence, EvidenceKind } from './types';

const HOUR_MS = 3_600_000;
const FACTS: EvidenceKind[] = ['EXPLOITED', 'MENTIONED', 'AFFECTS_PRODUCT'];

export interface Beat { ms: number; text: string }

const cut = (s: string, max: number) => (s.length <= max ? s : `${s.slice(0, Math.max(max - 1, 1)).trimEnd()}…`);

/**
 * What one piece of evidence says, in at most `max` characters: the part and its version, the
 * name of the public listing, or the words around the place the rule read.
 */
export function oneLine(e: Evidence, max: number): string {
  if (e.restricted || !e.excerpt) return '';
  const parts = readParts(e.excerpt)?.parts;
  if (parts?.length) return cut(`${parts[0]!.name} ${parts[0]!.version}${parts.length > 1 ? ` and ${parts.length - 1} more` : ''}`, max);
  if (e.source === 'kev' || e.source === 'euvd') return cut(readListing(e.excerpt)?.name ?? e.excerpt, max);
  const text = e.excerpt.replace(/\s+/g, ' ').trim();
  if (text.length <= max - 2) return `“${text}”`;
  // A long text: keep the words the rule read, with a little of what stands before them.
  const segments = markText(text, e);
  const wanted = segments.some((s) => s.mark === 'words') ? 'words' : 'id';
  let at = 0;
  for (const s of segments) {
    if (s.mark === wanted) break;
    at += s.text.length;
  }
  if (at >= text.length) at = 0; // nothing marked: start at the beginning
  let from = Math.min(Math.max(at - Math.floor(max / 3), 0), Math.max(text.length - max + 4, 0));
  if (from > 0) {
    const space = text.indexOf(' ', from); // start at a whole word, but never after the marked one
    if (space >= 0 && space < at) from = space + 1;
  }
  const lead = from > 0 ? '…' : '';
  return `“${lead}${cut(text.slice(from), max - 2 - lead.length)}”`;
}

function factText(e: Evidence): string {
  const from = e.restricted || !e.ref.title ? '' : ` (${cut(e.ref.title, 60)})`;
  if (e.kind === 'MENTIONED') return `Someone writes it down${from}.`;
  if (e.kind === 'AFFECTS_PRODUCT') return e.source === 'sbom' ? 'The parts list shows the product has it.' : `Someone links it to the product${from}.`;
  return e.source === 'kev' || e.source === 'euvd' ? 'A public list says attackers are using it.' : `Someone writes that it is being attacked${from}.`;
}

/**
 * The moments worth stopping at, in order: the first evidence of each fact, the clock starting,
 * the 24 and 72 hours running out, and a person saying "we know". `untilMs` is where the story
 * ends (now, or the end of the chart). Moments at the same time become one.
 */
export function storyBeats(evidence: Evidence[], clocks: Pick<ClockResult, 'arguable' | 'started'>, untilMs: number): Beat[] {
  const beats: Beat[] = [];
  const add = (ms: number, text: string) => {
    if (ms > untilMs) return;
    const same = beats.find((b) => b.ms === ms);
    if (same) same.text += ` ${text}`;
    else beats.push({ ms, text });
  };
  const start = clocks.arguable && Date.parse(clocks.arguable.at);
  const said = clocks.started && Date.parse(clocks.started.at);
  for (const kind of FACTS) {
    const times = evidence.filter((e) => e.kind === kind && e.assessment?.decision !== 'rejected');
    const first = times.sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt))[0];
    if (first) add(Date.parse(first.observedAt), factText(first));
  }
  if (start !== undefined) {
    add(start, 'All three facts are there: the 24 hours start.');
    // Once somebody has spoken up, these hours are no longer silent ones.
    for (const h of [24, 72]) {
      const over = start + h * HOUR_MS;
      if (said === undefined || over < said) add(over, h === 24 ? 'The 24 hours are over. Nobody has said so.' : '72 hours are over: the full notification would be due too.');
    }
  }
  if (said !== undefined) add(said, 'Someone says “we know”.');
  return beats.sort((a, b) => a.ms - b.ms);
}

/** One step of the replay: move by `step`, but stop exactly at the next moment on the way. */
export function advance(at: number, step: number, stops: number[]): { at: number; stopped: boolean } {
  const next = stops.filter((s) => s > at && s <= at + step).sort((a, b) => a - b)[0];
  return next === undefined ? { at: at + step, stopped: false } : { at: next, stopped: true };
}
