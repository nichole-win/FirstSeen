import { useEffect, useMemo, useRef, useState } from 'react';
import { replayAt, type ReplayState } from '../../../src/core/replayAt';
import { advance, storyBeats } from '../../../src/core/story';
import { layoutTimeline, type TimelineLayout } from '../../../src/core/timeline';
import { parseUtcIso } from '../../../src/core/time';
import type { CaseDetail } from '../../../src/resolvers/types';

export const STEPS = 1000; // resolution of the replay slider
const PLAY_MS = 6000; // travelling from end to end, without the stops
const HOLD_MS = 1100; // how long it rests on each moment of the story, so it can be read

export interface Replay {
  layout: TimelineLayout;
  /** How far along the axis the replay stands, 0 to STEPS. STEPS means "not replaying". */
  at: number;
  /** The moment the replay stands on, in milliseconds. */
  t: number;
  playing: boolean;
  /** What the evidence showed at `t`. Absent when not replaying: everything is drawn as usual. */
  past?: ReplayState;
  /** Milliseconds since the arguable clock began, at `t`. It stops when a person says "we know". */
  elapsedMs?: number;
  /** What has just happened at `t`, in one sentence. */
  caption?: string;
  toggle: () => void;
  seek: (at: number) => void;
}

/**
 * The time machine behind the top of a case (goals G-9.2 and G-16.1). The headline number and the
 * timeline both read from here, so while a replay runs they can never show different moments.
 */
export function useReplay(detail: CaseDetail, now: number): Replay {
  const { clocks, evidence } = detail;
  const layout = useMemo(() => layoutTimeline({ evidence, arguable: clocks.arguable, started: clocks.started, now }), [evidence, clocks.arguable, clocks.started, now]);
  const [at, setAt] = useState(STEPS);
  const [playing, setPlaying] = useState(false);

  // Where the story has something to tell. A moment before the chart begins counts as its start.
  const beats = useMemo(() => storyBeats(evidence, clocks, clocks.started ? layout.endMs : now), [evidence, clocks, layout.endMs, now]);
  const stops = useRef<number[]>([]);
  // A hair past the moment, so rounding never leaves its evidence out of the picture.
  stops.current = beats.map((b) => Math.max(((b.ms - layout.startMs) / (layout.endMs - layout.startMs)) * STEPS, 0) + 0.01);

  // requestAnimationFrame gives the time of each frame, so the replay takes the same time on
  // every screen and pauses by itself when the tab is hidden.
  const place = useRef(at);
  useEffect(() => {
    if (!playing) return undefined;
    let last: number | undefined;
    let hold = 0;
    let frame = requestAnimationFrame(function tick(time) {
      const passed = last === undefined ? 0 : Math.min(time - last, 100);
      last = time;
      if (hold > 0) hold -= passed;
      else {
        const next = advance(place.current, (passed / PLAY_MS) * STEPS, stops.current);
        if (next.stopped) hold = HOLD_MS;
        place.current = Math.min(next.at, STEPS);
        setAt(place.current);
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  useEffect(() => { if (at >= STEPS) setPlaying(false); }, [at]);

  const replaying = at < STEPS;
  const t = layout.startMs + (at / STEPS) * (layout.endMs - layout.startMs);
  const past = replaying ? replayAt(evidence, detail.case.startedAt, t) : undefined;
  const until = past?.started ? parseUtcIso(detail.case.startedAt!, 'startedAt') : t;
  const elapsedMs = past?.arguableAt ? until - parseUtcIso(past.arguableAt, 'arguable clock') : undefined;

  return {
    layout, at, t, playing, past, elapsedMs,
    caption: replaying ? beats.filter((b) => b.ms <= t).at(-1)?.text : undefined,
    toggle: () => { if (!playing && !replaying) { place.current = 0; setAt(0); } setPlaying(!playing); },
    seek: (next) => { setPlaying(false); place.current = next; setAt(next); },
  };
}
