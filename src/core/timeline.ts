/**
 * Layout of the evidence timeline (goal G-7.5a).
 *
 * Turns evidence and the two clocks into plain numbers between 0 and 1 along the time axis,
 * so the SVG only has to multiply by its width. Nothing here draws anything.
 *
 *  - one lane per evidence kind (rows of the swimlane chart);
 *  - items with exactly the same time in the same lane are stacked (`stack` 0, 1, 2 ...), so
 *    none hides another;
 *  - day-precision items (KEV gives a date only) get a `spanTo`: they sit at the START of the
 *    day and the UI draws a bar to the end of it, because the true time is "on or before"
 *    that day, not a point;
 *  - the gap is the stretch between the arguable and the started clock.
 *
 * Pure function: no Forge, no network, no `Date.now()`.
 */
import type { Clock } from './clocks';
import { parseUtcIso } from './time';
import type { Evidence, EvidenceKind } from './types';

const DAY_MS = 24 * 3_600_000;
const HOUR_MS = 3_600_000;
const MIN_SPAN_MS = 6 * HOUR_MS;
/** Below this span the axis is labelled in hours, not days. */
const HOURLY_BELOW_MS = 2 * DAY_MS;

export const LANES: EvidenceKind[] = ['MENTIONED', 'AFFECTS_PRODUCT', 'EXPLOITED', 'ASSESSED'];

export interface TimelineItem {
  id: string;
  kind: EvidenceKind;
  /** Row index into LANES. */
  lane: number;
  /** Position along the axis, 0 (left) to 1 (right). */
  x: number;
  /** For day-precision items: where that UTC day ends. Absent for exact times. */
  spanTo?: number;
  /** Set when the item lies far outside the part of the story being shown: it is pinned to that edge instead of stretching the axis. */
  clamped?: 'before' | 'after';
  /** 0 for the first item at this exact time in this lane, then 1, 2 ... */
  stack: number;
  rejected: boolean;
}

export interface TimelineTick {
  x: number;
  /** UTC ISO time of this tick: midnight for day ticks, a whole hour for hour ticks. */
  at: string;
}

export interface TimelineLayout {
  startMs: number;
  endMs: number;
  items: TimelineItem[];
  /** Absent while that clock has not started. */
  arguableX?: number;
  startedX?: number;
  /** The shaded gap: from the earlier clock to the later one. Only when both clocks exist and differ. */
  gap?: { from: number; to: number };
  /** While no started clock exists: the stretch from the arguable clock to now, and where now is. */
  waiting?: { from: number; to: number };
  nowX?: number;
  /** Day (or multi-day) tick marks along the axis; hour marks when the whole axis spans under 48 hours. */
  ticks: TimelineTick[];
  /** What a tick stands for, so the UI knows whether to print HH:MM. */
  tickUnit: 'hour' | 'day';
}

export interface TimelineInput {
  evidence: Pick<Evidence, 'id' | 'kind' | 'observedAt' | 'precision' | 'assessment'>[];
  arguable?: Pick<Clock, 'at'>;
  started?: Pick<Clock, 'at'>;
  /** The screen's current time, injected. Display only; used while no clock is started. */
  now?: number;
}

/** An hour step that gives about 3 to 7 labels: 1, 2, 3, 6 or 12 hours. */
function tickStepHours(spanMs: number): number {
  const hours = spanMs / HOUR_MS;
  for (const step of [1, 2, 3, 6]) if (hours / step <= 7) return step;
  return 12;
}

/** A tick step that gives about 3 to 7 labels: 1, 2, 5, 7, 14 or 30 days. */
function tickStepDays(spanMs: number): number {
  const days = spanMs / DAY_MS;
  for (const step of [1, 2, 5, 7, 14]) if (days / step <= 7) return step;
  return 30;
}

export function layoutTimeline(input: TimelineInput): TimelineLayout {
  const times: number[] = [];
  const parsed = input.evidence.map((e) => {
    const at = parseUtcIso(e.observedAt, `observedAt of evidence ${e.id}`);
    const end = e.precision === 'day' ? at + DAY_MS : at;
    times.push(at, end);
    return { e, at, end };
  });
  const arguableMs = input.arguable ? parseUtcIso(input.arguable.at, 'arguable clock') : undefined;
  const startedMs = input.started ? parseUtcIso(input.started.at, 'started clock') : undefined;
  if (arguableMs !== undefined) times.push(arguableMs);
  if (startedMs !== undefined) times.push(startedMs);
  const waitingTo = startedMs === undefined && arguableMs !== undefined && input.now !== undefined && input.now > arguableMs ? input.now : undefined;
  if (waitingTo !== undefined) times.push(waitingTo);

  // The part of the story to show: the clocks and the exact-time evidence. A date-only item
  // months away (an old KEV listing) would stretch the axis until the gap became a hairline,
  // so anything further out than twice that span (and at least 2 days) is pinned to the edge.
  const core = [...parsed.filter((p) => p.e.precision === 'instant').map((p) => p.at)];
  if (arguableMs !== undefined) core.push(arguableMs);
  if (startedMs !== undefined) core.push(startedMs);
  if (waitingTo !== undefined) core.push(waitingTo);
  const coreTimes = core.length ? core : times;
  const coreLo = coreTimes.length ? Math.min(...coreTimes) : 0;
  const coreHi = coreTimes.length ? Math.max(...coreTimes) : MIN_SPAN_MS;
  // Without a clock there is no gap to protect, so a month either way is still the story.
  const reach = Math.max(2 * (coreHi - coreLo), (arguableMs === undefined && startedMs === undefined ? 30 : 2) * DAY_MS);
  const farBefore = (t: number) => t < coreLo - reach;
  const farAfter = (t: number) => t > coreHi + reach;
  const inView = times.filter((t) => !farBefore(t) && !farAfter(t));

  // Nothing to place: an empty axis over one day, so callers need no special case.
  const lo = inView.length ? Math.min(...inView) : 0;
  const hi = inView.length ? Math.max(...inView) : MIN_SPAN_MS;
  // Pad each side by 4% (at least 1 hour) so the first and last marks do not touch the edge,
  // without leaving a wide blank stretch after the latest marker.
  const rawSpan = Math.max(hi - lo, MIN_SPAN_MS);
  const pad = Math.max(rawSpan * 0.04, HOUR_MS);
  const startMs = lo - pad;
  const endMs = startMs + Math.max(rawSpan, MIN_SPAN_MS) + 2 * pad;
  const span = endMs - startMs;
  const pos = (ms: number) => (ms - startMs) / span;

  // Stable order, then count how many items share an exact time in a lane.
  const ordered = [...parsed].sort((a, b) => a.at - b.at || a.e.id.localeCompare(b.e.id));
  const seen = new Map<string, number>();
  const items: TimelineItem[] = ordered.map(({ e, at, end }) => {
    const slot = `${e.kind}|${at}`;
    const stack = seen.get(slot) ?? 0;
    seen.set(slot, stack + 1);
    const clamped = farBefore(at) ? 'before' : farAfter(at) ? 'after' : undefined;
    return {
      id: e.id,
      kind: e.kind,
      lane: LANES.indexOf(e.kind),
      x: clamped === 'before' ? 0.03 : clamped === 'after' ? 0.97 : pos(at),
      ...(clamped ? { clamped } : e.precision === 'day' ? { spanTo: pos(end) } : {}),
      stack,
      rejected: e.assessment?.decision === 'rejected',
    };
  });

  // Midnight UTC ticks, every `step` days, counted from the first midnight inside the axis.
  // A short story (under 48 hours) gets whole-hour ticks instead of a single day tick.
  const tickUnit: 'hour' | 'day' = span < HOURLY_BELOW_MS ? 'hour' : 'day';
  const step = tickUnit === 'hour' ? tickStepHours(span) * HOUR_MS : tickStepDays(span) * DAY_MS;
  const ticks: TimelineTick[] = [];
  // Hour ticks align to multiples of the step (e.g. 00:00, 06:00, 12:00) so labels look regular.
  for (let t = Math.ceil(startMs / step) * step; t <= endMs; t += step) ticks.push({ x: pos(t), at: new Date(t).toISOString() });

  const layout: TimelineLayout = { startMs, endMs, items, ticks, tickUnit };
  if (arguableMs !== undefined) layout.arguableX = pos(arguableMs);
  if (startedMs !== undefined) layout.startedX = pos(startedMs);
  if (waitingTo !== undefined) {
    layout.nowX = pos(waitingTo);
    layout.waiting = { from: pos(arguableMs!), to: layout.nowX };
  }
  if (arguableMs !== undefined && startedMs !== undefined && arguableMs !== startedMs) {
    layout.gap = { from: pos(Math.min(arguableMs, startedMs)), to: pos(Math.max(arguableMs, startedMs)) };
  }
  return layout;
}
