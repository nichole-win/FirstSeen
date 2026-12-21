import { useEffect, useRef, useState } from 'react';

const MS = 1100;

/**
 * Glides to `target` with an ease-out, starting from 0 the first time. With `live` (the replay,
 * which already moves by itself) or with reduced motion it simply follows the target.
 */
export function useTween(target: number, live: boolean): number {
  const still = live || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [value, setValue] = useState(still ? target : 0);
  const current = useRef(value);
  current.current = value;

  useEffect(() => {
    if (still) { setValue(target); return undefined; }
    const from = current.current;
    // A clock that ticks on by seconds needs no animation.
    if (Math.abs(target - from) < 0.02) { setValue(target); return undefined; }
    let begun: number | undefined;
    let frame = requestAnimationFrame(function tick(time) {
      begun ??= time;
      const p = Math.min((time - begun) / MS, 1);
      setValue(from + (target - from) * (1 - (1 - p) ** 4));
      if (p < 1) frame = requestAnimationFrame(tick);
    });
    // Frames stop in a hidden tab: make sure the right value is there when it comes back.
    const end = setTimeout(() => { cancelAnimationFrame(frame); setValue(target); }, MS + 200);
    return () => { cancelAnimationFrame(frame); clearTimeout(end); };
  }, [target, still]);

  return still ? target : value;
}
