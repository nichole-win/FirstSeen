import { dialWords, pitchFor, spiralPath, windings } from '../../../src/core/windings';
import { useTween } from './useTween';

const SIZE = 400;
const C = SIZE / 2;
const R0 = 98; // where the first lap starts
const ROOM = 88; // from there to the edge
const WIDEST = 26;

export interface DialProps {
  /** Time since the evidence was complete. Absent: no clock yet. */
  elapsedMs?: number;
  /** The longest time this drawing will have to show, so a replay does not rescale as it runs. */
  longestMs?: number;
  /** How many of the three kinds of evidence exist. Absent: the inner ring is not drawn. */
  found?: number;
  /** Follow the value exactly (the replay), instead of gliding to it. */
  live?: boolean;
  /** The good ending: the whole first lap is still there. */
  saved?: boolean;
  /** Replaces the words in the middle. */
  words?: { value: string; label: string };
  label: string;
}

/**
 * The clock that overflows (goal G-19.1), used everywhere FirstSeen shows a case. One lap is
 * the 24 hours; what comes after winds outwards in red. The inner ring has three parts, one per
 * kind of evidence: the clock only starts once all three are lit.
 */
export function Dial({ elapsedMs, longestMs, found, live = false, saved = false, words, label }: DialProps) {
  const full = windings(longestMs ?? elapsedMs ?? 0);
  const laps = useTween(saved ? 0 : windings(elapsedMs ?? 0).laps, live);
  const pitch = pitchFor(full.laps, ROOM, WIDEST);
  const shape = { c: C, r0: R0, pitch };
  const width = pitch * 0.8;
  const middle = words ?? (elapsedMs === undefined ? { value: found === undefined ? '?' : `${found} of 3`, label: found === undefined ? '' : 'found' } : dialWords(elapsedMs));
  const angle = laps * 360;

  return (
    <svg className={`dial${saved ? ' dial-saved' : ''}`} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={label}>
      <path className="dial-track" d={spiralPath(0, 1, shape)} strokeWidth={width} />
      {/* The good ending keeps a ghost of the bad one behind it. */}
      {saved && <path className="dial-ghost" d={spiralPath(1, full.laps, shape)} strokeWidth={width} />}
      {saved && <path className="dial-safe" d={spiralPath(0, 1, shape)} strokeWidth={width} />}
      {laps > 0 && <path className="dial-first" d={spiralPath(0, Math.min(laps, 1), shape)} strokeWidth={width} />}
      {laps > 1 && <path className="dial-over" d={spiralPath(1, laps, shape)} strokeWidth={width} />}
      {/* Where each day ends, on the ribbon itself. Too many laps leave no room for it. */}
      {pitch >= 18 && Array.from({ length: Math.floor(laps) }, (_, i) => (
        <text key={i} className={i === 0 ? 'dial-day dial-day-first' : 'dial-day'} x={C - 5} y={C - (R0 + pitch * (i + 1)) + 5} textAnchor="end">{i + 1}d</text>
      ))}
      {/* the clock face: 24 hours, a longer mark every 6 */}
      {Array.from({ length: 24 }, (_, h) => (
        <line key={h} className={h % 6 === 0 ? 'dial-tick dial-tick-main' : 'dial-tick'} x1={C} x2={C} y1={C - 82} y2={C - (h % 6 === 0 ? 74 : 78)} transform={`rotate(${h * 15} ${C} ${C})`} />
      ))}
      {found !== undefined && [0, 1, 2].map((i) => (
        <path key={i} className={i < found ? 'dial-key dial-key-lit' : 'dial-key'} d={spiralPath(i / 3 + 0.015, (i + 1) / 3 - 0.015, { c: C, r0: 66, pitch: 0 })} />
      ))}
      {elapsedMs !== undefined && !saved && <line className="dial-hand" x1={C} x2={C} y1={C - 72} y2={C - (R0 + pitch * laps + width / 2 + 4)} transform={`rotate(${angle} ${C} ${C})`} />}
      {elapsedMs === undefined && found === undefined && <line className="dial-hand dial-hand-idle" x1={C} x2={C} y1={C - 72} y2={C - R0 - width / 2} />}
      <text className="dial-value" x={C} y={middle.label ? C + 4 : C + 22} textAnchor="middle" fontSize={middle.value.length > 6 ? 25 : middle.value.length > 1 ? 32 : 64}>{middle.value}</text>
      {middle.label && <text className="dial-word" x={C} y={C + 26} textAnchor="middle">{middle.label}</text>}
    </svg>
  );
}

/** The same clock at icon size, for lists and the Jira issue. It says nothing a text beside it does not. */
export function MiniDial({ elapsedMs }: { elapsedMs?: number }) {
  const { laps } = windings(elapsedMs ?? 0, 3.2);
  const shape = { c: 20, r0: 6.5, pitch: 3.9 };
  return (
    <svg className="mini-dial" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
      {elapsedMs === undefined
        ? <circle className="mini-none" cx="20" cy="20" r="9" />
        : <path className="mini-track" d={spiralPath(0, 1, shape)} />}
      <path className="mini-first" d={spiralPath(0, Math.min(laps, 1), shape)} />
      <path className="mini-over" d={spiralPath(1, laps, shape)} />
    </svg>
  );
}
