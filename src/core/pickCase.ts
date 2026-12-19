/**
 * Which case the app opens first (goal G-10.1): the one with the most to show.
 * "Most" is the recorded gap, or, while nobody has started the clock, how long the arguable
 * clock has been running. Pure: `now` is passed in.
 */
export interface Pickable {
  id: string;
  archived?: boolean;
  gapMs?: number;
  arguable?: { at: string };
}

export function pickCase(cases: Pickable[], now: number): string | undefined {
  const weight = (c: Pickable) => c.gapMs ?? (c.arguable ? now - Date.parse(c.arguable.at) : -1);
  const open = cases.filter((c) => !c.archived);
  // A strictly-greater comparison keeps the list's own order between equals.
  const best = open.reduce<Pickable | undefined>((top, c) => (!top || weight(c) > weight(top) ? c : top), undefined);
  return (best ?? cases[0])?.id;
}

/**
 * The order of the case list (G-14.1): running clocks first, the longest running on top, then
 * the cases nobody in the company has mentioned yet. Equals keep the order they arrived in.
 */
export function orderCases<T extends { arguable?: { at: string } }>(cases: T[]): T[] {
  const started = (c: T) => (c.arguable ? Date.parse(c.arguable.at) : Number.MAX_SAFE_INTEGER);
  return [...cases].sort((a, b) => started(a) - started(b));
}
