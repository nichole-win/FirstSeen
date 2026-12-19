import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDuration } from '../../../src/core/duration';
import { replayAt, type ReplayState } from '../../../src/core/replayAt';
import { layoutTimeline, LANES, type TimelineItem } from '../../../src/core/timeline';
import type { Evidence, EvidenceKind } from '../../../src/core/types';
import type { CaseDetail } from '../../../src/resolvers/types';
import { formatEvidenceTime, formatUtc, shortDay, shortTime } from './format';
import { sourceName } from './Icons';
import { useNow } from './useWrite';

/**
 * The evidence timeline: one row per evidence kind, the arguable and started clocks as
 * vertical lines, and the gap between them shaded. Plain SVG, sized with attributes and
 * coloured with CSS classes (Forge's CSP blocks inline styles).
 */
const WIDE = 900; // drawing width in SVG units; the SVG scales to its container
const NARROW_BELOW = 600; // on a phone, draw at the real width so text is not shrunk
const RIGHT = 16;
const TOP = 58; // room for the clock labels
const LANE_H = 46;
const AXIS_H = 28;
const STEPS = 1000; // resolution of the replay slider

const LANE_LABEL: Record<EvidenceKind, string> = { MENTIONED: 'Mentioned', AFFECTS_PRODUCT: 'Affects product', EXPLOITED: 'Exploited', ASSESSED: 'Assessed' };

export function Timeline({ detail, onOpen }: { detail: CaseDetail; onOpen: (evidenceId: string) => void }) {
  const { clocks, evidence } = detail;
  const now = useNow();
  const layout = useMemo(() => layoutTimeline({ evidence, arguable: clocks.arguable, started: clocks.started, now }), [evidence, clocks.arguable, clocks.started, now]);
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
  const LEFT = narrow ? 76 : 128; // room for the row labels
  // The "Assessed" row only appears when there is something to put in it. It is the last
  // lane, so dropping it does not move the others. (G-10.1: an empty row looked broken.)
  const lanes = LANES.filter((k) => k !== 'ASSESSED' || layout.items.some((i) => i.kind === 'ASSESSED'));
  const H = TOP + lanes.length * LANE_H + AXIS_H;
  const x = (f: number) => LEFT + f * (W - LEFT - RIGHT);
  const laneY = (lane: number) => TOP + lane * LANE_H + LANE_H / 2;
  const hovered = hover ? byId.get(hover) : undefined;
  const hasEvidence = evidence.length > 0;

  // The time machine: `at` is how far along the axis the replay stands, 0 to STEPS.
  // STEPS (the right end) means "not replaying": everything is drawn as usual.
  const [at, setAt] = useState(STEPS);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return undefined;
    const timer = setInterval(() => setAt((v) => Math.min(v + STEPS / 160, STEPS)), 50); // about 8 seconds end to end
    return () => clearInterval(timer);
  }, [playing]);
  useEffect(() => { if (at >= STEPS) setPlaying(false); }, [at]);
  const replaying = at < STEPS;
  const t = layout.startMs + (at / STEPS) * (layout.endMs - layout.startMs);
  const past = replaying ? replayAt(evidence, detail.case.startedAt, t) : undefined;
  const head = at / STEPS;
  const showArguable = !past || past.arguableAt !== undefined;
  const showStarted = !past || past.started;
  // While replaying, a shaded stretch ends at the playhead.
  const shade = (band: { from: number; to: number }) => {
    const to = past ? Math.min(band.to, head) : band.to;
    return <rect className="tl-gap" x={x(band.from)} y={TOP} width={Math.max(x(to) - x(band.from), 1)} height={lanes.length * LANE_H} />;
  };
  // When both clocks fall on the same UTC day the date alone cannot tell them apart: add HH:MM.
  const sameDay = !!clocks.arguable && !!clocks.started && clocks.arguable.at.slice(0, 10) === clocks.started.at.slice(0, 10);
  const clockText = (name: string, at: string) => `${name} · ${shortDay(at)}${sameDay ? ` ${shortTime(at)}` : ''}`;

  // Put the two clock labels on opposite sides of their lines so they never overlap.
  const argFirst = layout.arguableX === undefined || layout.startedX === undefined || layout.arguableX <= layout.startedX;
  // A label that would run off the right edge sits on a second row, ending at its line.
  // (On a phone it always takes the second row, so the two labels cannot collide.)
  const startedNearRight = layout.startedX !== undefined && x(layout.startedX) > W - RIGHT - 150;
  const startedEnd = layout.startedX !== undefined && argFirst && (narrow || startedNearRight);
  // The arguable label normally ends at its line; near the left edge it starts there instead.
  const argEnd = argFirst && !(layout.arguableX !== undefined && x(layout.arguableX) < 140);

  return (
    <section className="card" aria-label="Evidence timeline">
      <div className="card-head">
        <h2>Timeline</h2>
        <ul className="legend" aria-label="Legend">
          <li><span className="swatch swatch-arguable" />Could have known</li>
          {layout.waiting
            ? <li><span className="swatch swatch-gap" />No awareness clock yet</li>
            : <><li><span className="swatch swatch-started" />Someone said so</li><li><span className="swatch swatch-gap" />Gap</li></>}
          {layout.items.some((i) => i.clamped === 'before') && <li title="This evidence is much older than the rest, so it is pinned to the edge. Hover it for its date.">‹ Earlier than shown</li>}
          {layout.items.some((i) => i.clamped === 'after') && <li title="This evidence is much later than the rest, so it is pinned to the edge. Hover it for its date.">Later than shown ›</li>}
        </ul>
      </div>
      {!hasEvidence ? (
        <p className="muted">No evidence yet, so there is nothing to draw. Run a scan from Setup &amp; scan.</p>
      ) : (
        <div ref={box}>
          <svg className="timeline" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Evidence on a time axis. Each dot opens its evidence.">
            {/* rows */}
            {lanes.map((k, i) => (
              <g key={k}>
                <rect className={i % 2 === 0 ? 'tl-lane tl-lane-alt' : 'tl-lane'} x={LEFT} y={TOP + i * LANE_H} width={W - LEFT - RIGHT} height={LANE_H} />
                <text className="tl-lane-label" x={LEFT - 10} y={laneY(i) + 4} textAnchor="end">{narrow && k === 'AFFECTS_PRODUCT' ? 'Affects' : LANE_LABEL[k]}</text>
              </g>
            ))}
            {/* the gap, behind everything else */}
            {layout.gap && showArguable && shade(layout.gap)}
            {/* nobody has started the clock: shade from the arguable clock to now */}
            {layout.waiting && showArguable && shade(layout.waiting)}
            {layout.waiting && !past && (
              <g>
                <line className="tl-now" x1={x(layout.nowX!)} x2={x(layout.nowX!)} y1={TOP - 6} y2={TOP + lanes.length * LANE_H} />
                {/* Just after the clock starts the two lines nearly meet: keep one label. */}
                {x(layout.nowX!) - x(layout.arguableX!) > 150 && <text className="tl-clock-label tl-now-text" x={x(layout.nowX!)} y={TOP - 14} textAnchor="end">Now</text>}
              </g>
            )}
            {/* day ticks */}
            {layout.ticks.filter((_, i) => !narrow || layout.ticks.length <= 4 || i % 2 === 0).map((t) => (
              <g key={t.at}>
                <line className="tl-tick" x1={x(t.x)} x2={x(t.x)} y1={TOP} y2={TOP + lanes.length * LANE_H} />
                <text className="tl-axis-label" x={x(t.x)} y={H - 8} textAnchor="middle">{layout.tickUnit === 'hour' ? shortTime(t.at) : shortDay(t.at)}</text>
              </g>
            ))}
            {/* the two clocks */}
            {layout.arguableX !== undefined && showArguable && (
              <g>
                <line className="tl-clock tl-arguable" x1={x(layout.arguableX)} x2={x(layout.arguableX)} y1={TOP - 6} y2={TOP + lanes.length * LANE_H} />
                <text className="tl-clock-label tl-arguable-text" x={x(layout.arguableX) + (argEnd ? -6 : 6)} y={TOP - 14} textAnchor={argEnd ? 'end' : 'start'}>{clockText('Could know', clocks.arguable!.at)}</text>
              </g>
            )}
            {layout.startedX !== undefined && showStarted && (
              <g>
                <line className="tl-clock tl-started" x1={x(layout.startedX)} x2={x(layout.startedX)} y1={startedEnd ? TOP - 24 : TOP - 6} y2={TOP + lanes.length * LANE_H} />
                <text className="tl-clock-label tl-started-text" x={x(layout.startedX) + (argFirst && !(startedEnd && startedNearRight) ? 6 : -6)} y={startedEnd ? TOP - 32 : TOP - 14} textAnchor={argFirst && !(startedEnd && startedNearRight) ? 'start' : 'end'}>{clockText('Said so', clocks.started!.at)}</text>
              </g>
            )}
            {/* evidence: a bar for a whole day (date-only sources), a dot for an exact time */}
            {layout.items.map((it) => {
              const e = byId.get(it.id);
              if (!e || (past && !past.visible.has(it.id))) return null;
              return <Mark key={it.id} it={it} e={e} cx={x(it.x)} cy={laneY(it.lane) + dyFor(it)} spanX={it.spanTo === undefined ? undefined : x(it.spanTo)} active={hover === it.id} onHover={setHover} onOpen={onOpen} />;
            })}
            {replaying && <line className="tl-head" x1={x(head)} x2={x(head)} y1={TOP - 6} y2={TOP + lanes.length * LANE_H} />}
          </svg>
          <div className="replay">
            <button type="button" data-tour="replay" className="btn btn-primary" onClick={() => { if (!playing && !replaying) setAt(0); setPlaying(!playing); }}>
              {playing ? 'Pause' : replaying ? 'Continue' : '▶ Replay how it unfolded'}
            </button>
            <input type="range" min={0} max={STEPS} value={at} aria-label="Move through time" aria-valuetext={replaying ? formatUtc(new Date(t).toISOString()) : 'Now: everything shown'} onChange={(ev) => { setPlaying(false); setAt(Number(ev.target.value)); }} />
            {replaying && <button type="button" className="btn" onClick={() => { setPlaying(false); setAt(STEPS); }}>Show all</button>}
          </div>
          {past && <p className={`replay-caption${past.earlyWarningLeftMs !== undefined && past.earlyWarningLeftMs < 0 && !past.started ? ' replay-late' : ''}`}><strong>{formatUtc(new Date(t).toISOString())}</strong> {caption(past)}</p>}
          <p className="readout" aria-live="polite">
            {hovered ? describe(hovered) : <span className="muted">Hover or focus a dot for details; click it to open the evidence.</span>}
          </p>
        </div>
      )}
    </section>
  );
}

/** One plain sentence for the moment the replay stands on. */
function caption(s: ReplayState): string {
  if (s.arguableAt === undefined) {
    const names = { internalMention: 'an internal mention', affects: 'a link to the product', exploited: 'a sign of exploitation' };
    return `No arguable clock yet. Still missing: ${s.missing.map((m) => names[m]).join(', ')}.`;
  }
  const left = s.earlyWarningLeftMs!;
  const window = left >= 0 ? `${formatDuration(left)} left of the 24 h early warning.` : `The 24 h early warning window closed ${formatDuration(-left)} ago.`;
  return `The arguable clock is running. ${window} ${s.started ? 'A person has started the awareness clock.' : 'Nobody has started the awareness clock.'}`;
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
      <circle className="tl-dot" cx={cx} cy={cy} r={7} />
      {/* a larger invisible target so small dots are easy to hit */}
      <circle className="tl-hit" cx={cx} cy={cy} r={13} />
    </g>
  );
}
