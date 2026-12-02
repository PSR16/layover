/** Half-open time intervals [start, end) in milliseconds, for coverage gaps. Pure logic. */
export type Interval = [start: number, end: number];
/** Sorted union: overlapping and touching intervals join, empty ones are dropped. */
export function mergeIntervals(intervals: readonly Interval[]): Interval[] {
  const sorted = intervals
    .filter(([start, end]) => start < end)
    .sort((first, second) => first[0] - second[0]);
  const merged: Interval[] = [];
  for (const [start, end] of sorted) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}
/** The parts of `base` outside `blocks` (which must be merged and sorted). */
export function subtractIntervals(base: Interval, blocks: readonly Interval[]): Interval[] {
  const pieces: Interval[] = [];
  let cursor = base[0];
  for (const [start, end] of blocks) {
    if (start > cursor) pieces.push([cursor, Math.min(start, base[1])]);
    cursor = Math.max(cursor, end);
    if (cursor >= base[1]) return pieces.filter(([from, until]) => from < until);
  }
  if (cursor < base[1]) pieces.push([cursor, base[1]]);
  return pieces.filter(([from, until]) => from < until);
}
export function overlaps(first: Interval, second: Interval): boolean {
  return first[0] < second[1] && second[0] < first[1];
}
/** Cuts `piece` at each point that lies strictly inside it. */
export function cutAt(piece: Interval, points: readonly number[]): Interval[] {
  const inside = [...new Set(points)]
    .filter((point) => point > piece[0] && point < piece[1])
    .sort((first, second) => first - second);
  const edges = [piece[0], ...inside, piece[1]];
  return edges.slice(1).map((edge, index): Interval => [edges[index], edge]);
}
