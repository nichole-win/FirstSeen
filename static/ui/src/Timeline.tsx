import { useEffect, useMemo, useRef, useState } from 'react';
import { LANES, type TimelineItem } from '../../../src/core/timeline';
import type { Evidence, EvidenceKind } from '../../../src/core/types';
import type { CaseDetail } from '../../../src/resolvers/types';
import { formatDurationLong } from '../../../src/core/duration';
import { oneLine } from '../../../src/core/story';
import { formatEvidenceTime, formatUtc, shortDay, shortTime } from './format';
import { KindGlyph, PauseIcon, PlayIcon, sourceName } from './Icons';
import { STEPS, type Replay } from './useReplay';

/**
 * The story chart (goals G-7.5 and G-21.1): one row per fact. A fact is a bar that starts when
 * the evidence for it first existed and says what that evidence was, so the 24 hours visibly
 * start where all three bars are there. The last row is the silence: how long nobody said so.
 * Plain SVG, sized with attributes and coloured with CSS classes (Forge's CSP blocks inline styles).
 */
const WIDE = 900; // drawing width in SVG units; the SVG scales to its container
const NARROW_BELOW = 600; // on a phone, draw at the real width so text is not shrunk
const RIGHT = 16;
const STRIP_H = 22; // the bar that shows the 24 hours running out
const LANE_H = 50;
const SAID_H = 44; // the last row: did anybody say so?
const AXIS_H = 28;
const HOUR_MS = 3_600_000;

const LANE_LABEL: Record<EvidenceKind, string> = { MENTIONED: 'Written down', AFFECTS_PRODUCT: 'In our product', EXPLOITED: 'Being attacked', ASSESSED: 'Decision' };
/** The same colour per kind of source as in the proof below. */
const tone = (e: Evidence) => (e.source === 'sbom' ? 'purple' : e.source === 'kev' || e.source === 'euvd' || e.source === 'osv' ? 'teal' : 'blue');

export function Timeline({ detail, now, replay, told, onOpen }: { detail: CaseDetail; now: number; replay: Replay; /** Set while the other ending is shown: how soon FirstSeen would have told somebody. */ told?: 'minutes' | 'day'; onOpen: (evidenceId: string) => void }) {
  const { clocks, evidence } = detail;
  const { layout, at, t, playing, past, caption } = replay;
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
  const showStarted = !told && (!past || past.started);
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
  const SAID_Y = LANES_Y + lanes.length * LANE_H;
  const BOTTOM = SAID_Y + (anyClock ? SAID_H : 0);
  const H = BOTTOM + AXIS_H;
  const laneY = (lane: number) => LANES_Y + lane * LANE_H + LANE_H / 2;

  // The stretch since the evidence was complete, cut at the 24-hour mark. While replaying it
  // ends at the playhead. When a person spoke up BEFORE the evidence, there is nothing to run out.
  const band = argFirst ? layout.gap ?? layout.waiting : undefined;
  const after = (hours: number) => (clocks.arguable ? (Date.parse(clocks.arguable.at) + hours * HOUR_MS - layout.startMs) / (layout.endMs - layout.startMs) : 1);
  const bandTo = told ? after(24) : band && (past ? Math.min(band.to, head) : band.to);
  const parts = band && showArguable ? [
    { cls: 'soon', from: band.from, to: Math.min(after(24), bandTo!), long: '24 hours to report', short: '24 h' },
    { cls: 'late', from: after(24), to: Math.min(after(72), bandTo!), long: 'The 24 hours are over', short: 'Over' },
    { cls: 'late', from: after(72), to: bandTo!, long: '72 hours are over too', short: '72 h' },
  ].filter((p) => p.to > p.from) : [];

  // A fact stays known once it is: its bar runs on to now, or to the moment somebody said so.
  const lastMark = Math.max(0, ...layout.items.map((i) => i.x));
    // Words are placed for the finished chart, so they do not move while a replay runs.
  const wordsTo = layout.nowX ?? (anyClock ? Math.max(layout.startedX ?? 0, layout.arguableX ?? 0, lastMark) : 1);
  const factsTo = past ? head : wordsTo;
  const facts = (part: 'bar' | 'words') => lanes.map((k, i) => (
    <Fact key={k} part={part} lane={layout.items.filter((it) => it.kind === k)} byId={byId} past={past?.visible} x={x} to={x(factsTo)} end={x(wordsTo)} y={LANES_Y + i * LANE_H} left={LEFT} narrow={narrow} startMs={layout.startMs} />
  ));
  // The silence: from the evidence being complete until somebody spoke, or until now.
  const silence = band && showArguable && !told ? { from: band.from, to: Math.max(bandTo!, band.from) } : undefined;
  const silentMs = replay.elapsedMs ?? clocks.gapMs ?? (clocks.arguable ? now - Date.parse(clocks.arguable.at) : 0);
  const silentFor = formatDurationLong(past ? Math.floor(silentMs / HOUR_MS) * HOUR_MS : silentMs);
  const spoken = showStarted && layout.startedX !== undefined;
  const silentText = narrow ? silentFor : spoken ? `Nobody said so for ${silentFor}` : past && silentMs < HOUR_MS ? 'Nobody has said so' : `Nobody has said so · ${silentFor}`;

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
            {/* day ticks */}
            {layout.ticks.filter((_, i) => !narrow || layout.ticks.length <= 4 || i % 2 === 0).map((t) => (
              <g key={t.at}>
                <line className="tl-tick" x1={x(t.x)} x2={x(t.x)} y1={LANES_Y} y2={BOTTOM} />
                <text className="tl-axis-label" x={x(t.x)} y={H - 8} textAnchor="middle">{layout.tickUnit === 'hour' ? shortTime(t.at) : shortDay(t.at)}</text>
              </g>
            ))}
            {facts('bar')}
            {/* the 24 hours running out, then everything after them */}
            {parts.map((p) => {
              const w = x(p.to) - x(p.from);
              const text = w > 150 ? p.long : w > 34 ? p.short : '';
              return (
                <g key={p.cls} className={`tl-band tl-band-${p.cls}`}>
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
            {facts('words')}
            {/* the last row: the silence, and the person who ended it */}
            {anyClock && (
              <g>
                <text className="tl-lane-label" x={LEFT - 10} y={SAID_Y + SAID_H / 2 + 4} textAnchor="end">{narrow ? 'Said so' : 'Someone said so'}</text>
                {silence && <Stretch cls="tl-silence" from={x(silence.from)} to={x(silence.to)} y={SAID_Y + 7} text={silentText} right={W - RIGHT} pad={spoken ? 18 : 6} />}
                {told && <Stretch cls="tl-told" from={x(told === 'minutes' ? layout.arguableX! : Math.min(after(24), factsTo))} to={x(factsTo)} y={SAID_Y + 7} text={narrow ? 'Jira issue opened' : `FirstSeen opens a Jira issue ${told === 'minutes' ? 'within minutes' : 'within a day'}`} right={W - RIGHT} pad={6} />}
                {spoken && <g className="tl-said"><circle cx={x(layout.startedX!)} cy={SAID_Y + SAID_H / 2} r={13} /><KindGlyph kind="ASSESSED" x={x(layout.startedX!) - 7} y={SAID_Y + SAID_H / 2 - 7} /></g>}
              </g>
            )}
            {/* every piece of evidence is a mark; pressing it opens its source */}
            {layout.items.map((it) => {
              const e = byId.get(it.id);
              if (!e || (past && !past.visible.has(it.id))) return null;
              return <Mark key={it.id} it={it} e={e} cx={x(it.x)} cy={laneY(it.lane) + dyFor(it)} active={hover === it.id} onHover={setHover} onOpen={onOpen} />;
            })}
            {replaying && <line className="tl-head" x1={x(head)} x2={x(head)} y1={TOP - 6} y2={BOTTOM} />}
          </svg>
          {/* Without a clock nothing would run, so there is nothing to replay. The slider sits right
              under the chart and is as wide as its time axis, so its knob is the moment above it. */}
          {anyClock && <input className={narrow ? 'tl-slide tl-slide-narrow' : 'tl-slide'} type="range" min={0} max={STEPS} value={Math.round(at)} aria-label="Move through time" aria-valuetext={replaying ? formatUtc(new Date(t).toISOString()) : 'Now: everything shown'} onChange={(ev) => replay.seek(Number(ev.target.value))} />}
          <div className="replay">
            {anyClock && <button type="button" data-tour="replay" className="btn btn-dark" onClick={replay.toggle}>
              {playing ? <PauseIcon /> : <PlayIcon />} {playing ? 'Pause' : replaying ? 'Continue' : 'Replay how it happened'}
            </button>}
            <p className={replaying && !hovered ? 'readout readout-story' : 'readout'} aria-live="polite">
              {hovered ? describe(hovered) : replaying ? caption ?? 'Nothing is known yet.' : <Why detail={detail} onOpen={onOpen} />}
            </p>
            {replaying && <button type="button" className="btn" onClick={() => replay.seek(STEPS)}>Show all</button>}
          </div>
        </div>
      )}
    </section>
  );
}

/** One fact: a bar from its first evidence on, and what that evidence was, in the widest free place. */
function Fact({ part, lane, byId, past, x, to, end, y, left, narrow, startMs }: { part: 'bar' | 'words'; lane: TimelineItem[]; byId: Map<string, Evidence>; past?: Set<string>; x: (f: number) => number; to: number; end: number; y: number; left: number; narrow: boolean; startMs: number }) {
  const all = lane.filter((i) => !i.rejected).sort((a, b) => a.x - b.x);
  const first = all[0];
  if (!first || (past && !past.has(first.id))) return null;
  const from = x(first.x);
  // Free places: after each mark up to the next one, and before the first mark. Take the first one
  // that is wide enough to read, else the widest. It is worked out once, so it stays put in a replay.
  const marks = lane.filter((i) => i.stack === 0).sort((a, b) => a.x - b.x);
  const places = marks.filter((m) => !m.rejected).map((m) => {
    const next = marks.find((n) => n.x > m.x);
    return { m, at: x(m.x) + 20, room: (next ? x(next.x) - 18 : end) - x(m.x) - 24, anchor: 'start' as const };
  });
  const before = { m: first, at: from - 20, room: from - left - 28, anchor: 'end' as const };
  const place = places.find((p) => p.room >= 250) ?? [...places, before].sort((a, b) => b.room - a.room)[0]!;
  const e = byId.get(place.m.id);
  const year = e && e.observedAt.slice(0, 4) !== new Date(startMs).toISOString().slice(0, 4) ? ` ${e.observedAt.slice(0, 4)}` : '';
  const when = e && (e.precision === 'day' ? `by ${shortDay(e.observedAt)}${year}` : `${shortDay(e.observedAt)}${year} ${shortTime(e.observedAt)}`);
  const name = e && (e.restricted ? 'Restricted source' : e.source === 'sbom' ? 'Parts list' : e.ref.title ?? e.ref.issueKey ?? sourceName(e.source));
  // SVG text does not cut itself off: count characters (about 7 units each in the title, 6 below).
  const titleMax = Math.floor((place.room - when!.length * 7 - 12) / 7.4);
  const withDate = !narrow && titleMax >= 8;
  const max = withDate ? titleMax : Math.floor(place.room / 7);
  const others = all.length - 1;
  const more = others > 0 && place.room > 300 ? ` · ${others} more` : '';
  const line = e ? oneLine(e, Math.max(Math.floor(place.room / 6.1) - more.length, 4)) : '';
  return (
    <g className={`tl-fact tl-fact-${e ? tone(e) : 'blue'}${place.anchor === 'end' ? ' tl-fact-beside' : ''}`}>
      {/* In a replay the words stand ahead of the moving line, so they get a faint bar of their own. */}
      {part === 'bar' && past && end > to && <rect className="tl-fact-bar tl-fact-ahead" x={from - 16} y={y + 4} width={Math.max(end - from + 16, 32)} height={LANE_H - 8} rx={8} />}
      {part === 'bar' && <rect className="tl-fact-bar" x={from - 16} y={y + 4} width={Math.max(to - from + 16, 32)} height={LANE_H - 8} rx={8} />}
      {part === 'words' && e && place.room > 60 && (!past || past.has(e.id)) && (
        <>
          <text className="tl-fact-name" x={place.at} y={y + 21} textAnchor={place.anchor}>
            {name!.length > max ? `${name!.slice(0, max - 1).trimEnd()}…` : name}
            {withDate && <tspan className="tl-fact-when" dx="8">{when}</tspan>}
          </text>
          <text className="tl-fact-line" x={place.at} y={y + 37} textAnchor={place.anchor}>{line}{more}</text>
        </>
      )}
    </g>
  );
}

/** A labelled stretch of time. Its text moves beside it when the stretch is too short to hold it. */
function Stretch({ cls, from, to, y, text, right, pad }: { cls: string; from: number; to: number; y: number; text: string; right: number; pad: number }) {
  const width = Math.max(to - from, 2);
  const needs = text.length * 7 + 20;
  const inside = width - pad >= needs;
  const after = right - to - pad >= needs;
  return (
    <g className={cls}>
      <rect x={from} y={y} width={width} height={SAID_H - 14} rx={Math.min(8, width / 2)} />
      <text x={inside ? from + (width - pad) / 2 : after ? to + pad + 6 : from - 8} y={y + 19.5} textAnchor={inside ? 'middle' : after ? 'start' : 'end'}>{text}</text>
    </g>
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

function Mark(props: { it: TimelineItem; e: Evidence; cx: number; cy: number; active: boolean; onHover: (id?: string) => void; onOpen: (id: string) => void }) {
  const { it, e, cx, cy, active } = props;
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
      <circle className="tl-dot" cx={cx} cy={cy} r={it.stack === 0 ? 12 : 7} />
      {it.stack === 0 && <KindGlyph kind={it.kind} x={cx - 7} y={cy - 7} />}
      {/* a larger invisible target so small marks are easy to hit */}
      <circle className="tl-hit" cx={cx} cy={cy} r={15} />
    </g>
  );
}
