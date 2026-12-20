import { useEffect, useMemo, useRef, useState } from 'react';
import { LANES, type TimelineItem } from '../../../src/core/timeline';
import type { Evidence, EvidenceKind } from '../../../src/core/types';
import type { CaseDetail } from '../../../src/resolvers/types';
import { formatEvidenceTime, formatUtc, shortDay, shortTime } from './format';
import { KindGlyph, PauseIcon, PlayIcon, sourceName } from './Icons';
import { STEPS, type Replay } from './useReplay';

/**
 * The evidence timeline: one row per evidence kind, the arguable and started clocks as
 * vertical lines, and the stretch between them shaded: amber for the first 24 hours (the
 * early warning window), red for everything after it. Plain SVG, sized with attributes and
 * coloured with CSS classes (Forge's CSP blocks inline styles).
 */
const WIDE = 900; // drawing width in SVG units; the SVG scales to its container
const NARROW_BELOW = 600; // on a phone, draw at the real width so text is not shrunk
const RIGHT = 16;
const STRIP_H = 22; // the bar that shows the 24 hours running out
const LANE_H = 40;
const AXIS_H = 28;
const DAY_MS = 24 * 3_600_000;

const LANE_LABEL: Record<EvidenceKind, string> = { MENTIONED: 'Written down', AFFECTS_PRODUCT: 'In our product', EXPLOITED: 'Being attacked', ASSESSED: 'Decision' };

export function Timeline({ detail, replay, onOpen }: { detail: CaseDetail; replay: Replay; onOpen: (evidenceId: string) => void }) {
  const { clocks, evidence } = detail;
  const { layout, at, t, playing, past } = replay;
  const [hover, setHover] = useState<string>();
  const byId = useMemo(() => new Map(evidence.map((e) => [e.id, e])), [evidence]);

  // Scaling a 900-unit drawing into a phone screen makes its text unreadable, so below
  // NARROW_BELOW the drawing is as wide as the screen and one unit is one pixel.
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(WIDE);
  useEffect(() => {
    if (!box.current) return undefined;
    const watch = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [evidence.length]);
  const narrow = width < NARROW_BELOW;
  const W = narrow ? Math.max(Math.round(width), 300) : WIDE;
  const LEFT = narrow ? 94 : 112; // room for the row labels
  // The "Assessed" row only appears when there is something to put in it. It is the last
  // lane, so dropping it does not move the others. (G-10.1: an empty row looked broken.)
  const lanes = LANES.filter((k) => k !== 'ASSESSED' || layout.items.some((i) => i.kind === 'ASSESSED'));
  const x = (f: number) => LEFT + f * (W - LEFT - RIGHT);
  const hovered = hover ? byId.get(hover) : undefined;
  const hasEvidence = evidence.length > 0;

  const replaying = past !== undefined;
  const head = at / STEPS;
  const showArguable = !past || past.arguableAt !== undefined;
  const showStarted = !past || past.started;
  // When both clocks fall on the same UTC day the date alone cannot tell them apart: add HH:MM.
  const sameDay = !!clocks.arguable && !!clocks.started && clocks.arguable.at.slice(0, 10) === clocks.started.at.slice(0, 10);
  const clockText = (name: string, at: string) => `${name} · ${shortDay(at)}${sameDay || !narrow ? ` ${shortTime(at)}` : ''}`;

  // Put the two clock labels on opposite sides of their lines so they never overlap.
  const argFirst = layout.arguableX === undefined || layout.startedX === undefined || layout.arguableX <= layout.startedX;
  // A label that would run off the right edge sits on a second row, ending at its line.
  // (On a phone it always takes the second row, so the two labels cannot collide.)
  const startedNearRight = layout.startedX !== undefined && x(layout.startedX) > W - RIGHT - 210;
  const startedEnd = layout.startedX !== undefined && argFirst && (narrow || startedNearRight);
  // The arguable label normally ends at its line; near the left edge it starts there instead.
  const argEnd = argFirst && !(layout.arguableX !== undefined && x(layout.arguableX) < (narrow ? 140 : 210));

  // Labels take one row above the drawing, or two when they would collide.
  // With no clock at all there is nothing to label.
  const anyClock = layout.arguableX !== undefined || layout.startedX !== undefined;
  const TOP = !anyClock ? 4 : startedEnd ? 52 : 32;
  const LANES_Y = TOP + (anyClock ? STRIP_H : 0);
  const BOTTOM = LANES_Y + lanes.length * LANE_H;
  const H = BOTTOM + AXIS_H;
  const laneY = (lane: number) => LANES_Y + lane * LANE_H + LANE_H / 2;

  // The stretch since the evidence was complete, cut at the 24-hour mark. While replaying it
  // ends at the playhead. When a person spoke up BEFORE the evidence, there is nothing to run out.
  const band = argFirst ? layout.gap ?? layout.waiting : undefined;
  const due = clocks.arguable ? (Date.parse(clocks.arguable.at) + DAY_MS - layout.startMs) / (layout.endMs - layout.startMs) : 1;
  const bandTo = band && (past ? Math.min(band.to, head) : band.to);
  const parts = band && showArguable ? [
    { cls: 'soon', from: band.from, to: Math.min(due, bandTo!), long: '24 hours to report', short: '24 h' },
    { cls: 'late', from: due, to: bandTo!, long: 'The 24 hours are over', short: 'Over' },
  ].filter((p) => p.to > p.from) : [];

  return (
    <section className="tl" aria-label="Evidence timeline">
      {!hasEvidence ? (
        <p className="muted">No evidence yet. Run a scan from Setup &amp; scan.</p>
      ) : (
        <div ref={box}>
          <svg className={replaying ? 'timeline tl-replaying' : 'timeline'} viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Evidence on a time axis. Each dot opens its evidence.">
            {/* rows */}
            {lanes.map((k, i) => (
              <g key={k}>
                <rect className={i % 2 === 0 ? 'tl-lane tl-lane-alt' : 'tl-lane'} x={LEFT} y={LANES_Y + i * LANE_H} width={W - LEFT - RIGHT} height={LANE_H} />
                <text className="tl-lane-label" x={LEFT - 10} y={laneY(i) + 4} textAnchor="end">{narrow ? LANE_LABEL[k].replace('In our', 'Our').replace('Being attacked', 'Attacked') : LANE_LABEL[k]}</text>
                {/* An empty row is the answer to "what is missing?", so it says so. */}
                {!replaying && !layout.items.some((it) => it.kind === k) && <text className="tl-empty" x={LEFT + 12} y={laneY(i) + 4}>Nothing found yet</text>}
              </g>
            ))}
            {/* the 24 hours running out, then everything after them */}
            {parts.map((p) => {
              const w = x(p.to) - x(p.from);
              const text = w > 150 ? p.long : w > 34 ? p.short : '';
              return (
                <g key={p.cls} className={`tl-band tl-band-${p.cls}`}>
                  <rect className="tl-band-fill" x={x(p.from)} y={LANES_Y} width={w} height={BOTTOM - LANES_Y} />
                  <rect className="tl-band-bar" x={x(p.from)} y={TOP} width={w} height={STRIP_H - 4} />
                  {text && <text className="tl-band-text" x={x(p.from) + 8} y={TOP + 13}>{text}</text>}
                </g>
              );
            })}
            {layout.waiting && !past && (
              <g>
                <line className="tl-now" x1={x(layout.nowX!)} x2={x(layout.nowX!)} y1={TOP - 6} y2={BOTTOM} />
                {/* Just after the clock starts the two lines nearly meet: keep one label. */}
                {x(layout.nowX!) - x(layout.arguableX!) > 150 && <text className="tl-clock-label tl-now-text" x={x(layout.nowX!)} y={TOP - 12} textAnchor="end">Now</text>}
              </g>
            )}
            {/* day ticks */}
            {layout.ticks.filter((_, i) => !narrow || layout.ticks.length <= 4 || i % 2 === 0).map((t) => (
              <g key={t.at}>
                <line className="tl-tick" x1={x(t.x)} x2={x(t.x)} y1={LANES_Y} y2={BOTTOM} />
                <text className="tl-axis-label" x={x(t.x)} y={H - 8} textAnchor="middle">{layout.tickUnit === 'hour' ? shortTime(t.at) : shortDay(t.at)}</text>
              </g>
            ))}
            {/* the two clocks */}
            {layout.arguableX !== undefined && showArguable && (
              <g>
                <line className="tl-clock tl-arguable" x1={x(layout.arguableX)} x2={x(layout.arguableX)} y1={TOP - 6} y2={BOTTOM} />
                <text className="tl-clock-label tl-arguable-text" x={x(layout.arguableX) + (argEnd ? -6 : 6)} y={TOP - 12} textAnchor={argEnd ? 'end' : 'start'}>{clockText(narrow ? 'Could know' : 'Could have known', clocks.arguable!.at)}</text>
              </g>
            )}
            {layout.startedX !== undefined && showStarted && (
              <g>
                <line className="tl-clock tl-started" x1={x(layout.startedX)} x2={x(layout.startedX)} y1={startedEnd ? TOP - 24 : TOP - 6} y2={BOTTOM} />
                <text className="tl-clock-label tl-started-text" x={x(layout.startedX) + (argFirst && !(startedEnd && startedNearRight) ? 6 : -6)} y={startedEnd ? TOP - 32 : TOP - 12} textAnchor={argFirst && !(startedEnd && startedNearRight) ? 'start' : 'end'}>{clockText(narrow ? 'Said so' : 'Someone said so', clocks.started!.at)}</text>
              </g>
            )}
            {/* evidence: a bar for a whole day (date-only sources), a dot for an exact time */}
            {layout.items.map((it) => {
              const e = byId.get(it.id);
              if (!e || (past && !past.visible.has(it.id))) return null;
              return <Mark key={it.id} it={it} e={e} cx={x(it.x)} cy={laneY(it.lane) + dyFor(it)} spanX={it.spanTo === undefined ? undefined : x(it.spanTo)} active={hover === it.id} onHover={setHover} onOpen={onOpen} />;
            })}
            {replaying && <line className="tl-head" x1={x(head)} x2={x(head)} y1={TOP - 6} y2={BOTTOM} />}
          </svg>
          {/* Without a clock nothing would run, so there is nothing to replay. */}
          {anyClock && <div className="replay">
            <button type="button" data-tour="replay" className="btn btn-dark" onClick={replay.toggle}>
              {playing ? <PauseIcon /> : <PlayIcon />} {playing ? 'Pause' : replaying ? 'Continue' : 'Replay how it happened'}
            </button>
            <input type="range" min={0} max={STEPS} value={Math.round(at)} aria-label="Move through time" aria-valuetext={replaying ? formatUtc(new Date(t).toISOString()) : 'Now: everything shown'} onChange={(ev) => replay.seek(Number(ev.target.value))} />
            {replaying && <button type="button" className="btn" onClick={() => replay.seek(STEPS)}>Show all</button>}
          </div>}
          <p className="readout" aria-live="polite">
            {hovered ? describe(hovered) : <Why detail={detail} onOpen={onOpen} />}
          </p>
        </div>
      )}
    </section>
  );
}

const PART_KIND: Record<string, EvidenceKind> = { internalMention: 'MENTIONED', affects: 'AFFECTS_PRODUCT', exploited: 'EXPLOITED' };

/** Why the clock starts where it does: the rule in one sentence, and the item that completed it. */
function Why({ detail: { clocks, evidence }, onOpen }: { detail: CaseDetail; onOpen: (id: string) => void }) {
  const kind = PART_KIND[clocks.decidedBy ?? ''];
  const last = clocks.arguable && evidence.find((e) => e.kind === kind && e.observedAt === clocks.arguable!.at && e.assessment?.decision !== 'rejected' && !e.restricted);
  return (
    <span className="muted">
      The 24 hours start once all three rows have evidence.
      {last && <> Last to arrive: <button type="button" className="link-btn" onClick={() => onOpen(last.id)}>{last.ref.title ?? last.ref.issueKey ?? sourceName(last.source)}</button></>}
    </span>
  );
}

/** Items with an identical time in a row fan out vertically so none hides another. */
const dyFor = (it: TimelineItem) => (it.stack === 0 ? 0 : (it.stack % 2 ? 1 : -1) * Math.ceil(it.stack / 2) * 11);

function describe(e: Evidence): string {
  const when = formatEvidenceTime(e.observedAt, e.precision);
  if (e.restricted) return `${when} · Restricted source (you cannot open the original)`;
  const what = e.ref.title ?? e.ref.issueKey ?? sourceName(e.source);
  const decision = e.assessment ? ` · ${e.assessment.decision}` : '';
  return `${when} · ${LANE_LABEL[e.kind]} · ${sourceName(e.source)}: ${what}${decision}`;
}

function Mark(props: { it: TimelineItem; e: Evidence; cx: number; cy: number; spanX?: number; active: boolean; onHover: (id?: string) => void; onOpen: (id: string) => void }) {
  const { it, e, cx, cy, spanX, active } = props;
  const cls = ['tl-mark', `tl-${it.kind}`, it.rejected ? 'tl-rejected' : '', e.restricted ? 'tl-restricted' : '', active ? 'tl-active' : ''].filter(Boolean).join(' ');
  const label = describe(e);
  return (
    <g
      className={cls}
      tabIndex={0}
      role="button"
      aria-label={`${label}. Open this evidence.`}
      onMouseEnter={() => props.onHover(it.id)}
      onMouseLeave={() => props.onHover(undefined)}
      onFocus={() => props.onHover(it.id)}
      onBlur={() => props.onHover(undefined)}
      onClick={() => props.onOpen(it.id)}
      onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); props.onOpen(it.id); } }}
    >
      <title>{label}</title>
      {it.clamped === 'before' && <path className="tl-edge" d={`M ${cx - 9} ${cy - 6} l -6 6 l 6 6`} />}
      {it.clamped === 'after' && <path className="tl-edge" d={`M ${cx + 9} ${cy - 6} l 6 6 l -6 6`} />}
      {spanX !== undefined && <rect className="tl-day" x={cx} y={cy - 5} width={Math.max(spanX - cx, 6)} height={10} rx={5} />}
      <circle className="tl-dot" cx={cx} cy={cy} r={it.stack === 0 ? 12 : 7} />
      {it.stack === 0 && <KindGlyph kind={it.kind} x={cx - 7} y={cy - 7} />}
      {/* a larger invisible target so small marks are easy to hit */}
      <circle className="tl-hit" cx={cx} cy={cy} r={15} />
    </g>
  );
}
