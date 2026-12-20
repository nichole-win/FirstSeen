import { useEffect, useMemo, useState } from 'react';
import { replayAt, type ReplayState } from '../../../src/core/replayAt';
import { layoutTimeline, type TimelineLayout } from '../../../src/core/timeline';
import { parseUtcIso } from '../../../src/core/time';
import type { CaseDetail } from '../../../src/resolvers/types';

export const STEPS = 1000; // resolution of the replay slider
const PLAY_MS = 9000; // one full replay, end to end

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

  // requestAnimationFrame gives the time of each frame, so the replay takes the same time on
  // every screen and pauses by itself when the tab is hidden.
  useEffect(() => {
    if (!playing) return undefined;
    let last: number | undefined;
    let frame = requestAnimationFrame(function tick(time) {
      const step = last === undefined ? 0 : (Math.min(time - last, 100) / PLAY_MS) * STEPS;
      last = time;
      setAt((v) => Math.min(v + step, STEPS));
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
    toggle: () => { if (!playing && !replaying) setAt(0); setPlaying(!playing); },
    seek: (next) => { setPlaying(false); setAt(next); },
  };
}
