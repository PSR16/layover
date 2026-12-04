/**
 * Moves overlapping map pins apart (spec 7 Task 6). Pins keep their text labels and 44 px
 * targets, so two routes close together would sit on top of each other. Each pin that would
 * overlap an earlier one is pushed down until it clears it. The anchor pin (the selected route)
 * never moves. Pure logic: pixel positions in, vertical offsets out.
 */
export interface PinBox {
  id: string;
  /** Pixel position of the pin's point and the size of its label box. */
  x: number;
  y: number;
  width: number;
  height: number;
}
/** Space kept between two pins, in px (ux.md: 8 px between targets). */
export const PIN_GAP = 8;
interface Placed {
  box: PinBox;
  shift: number;
}
function overlaps(other: Placed, pin: PinBox, shift: number): boolean {
  const across = Math.abs(other.box.x - pin.x) < (other.box.width + pin.width) / 2 + PIN_GAP;
  const gap = Math.abs(other.box.y + other.shift - (pin.y + shift));
  return across && gap < (other.box.height + pin.height) / 2 + PIN_GAP;
}
function settle(pin: PinBox, placed: Placed[]): number {
  let shift = 0;
  for (let round = 0; round <= placed.length; round += 1) {
    const hit = placed.find((other) => overlaps(other, pin, shift));
    if (!hit) return shift;
    shift = hit.box.y + hit.shift + (hit.box.height + pin.height) / 2 + PIN_GAP - pin.y;
  }
  return shift;
}
/**
 * @returns how far to move each pin down, in px. Every pin has an entry, 0 when it stays put.
 */
export function spreadPins(pins: PinBox[], anchorId: string | null = null): Map<string, number> {
  const ordered = [...pins].sort(
    (first, second) =>
      Number(second.id === anchorId) - Number(first.id === anchorId) ||
      first.y - second.y ||
      first.x - second.x ||
      first.id.localeCompare(second.id),
  );
  const placed: Placed[] = [];
  const shifts = new Map<string, number>();
  for (const box of ordered) {
    const shift = box.id === anchorId ? 0 : settle(box, placed);
    placed.push({ box, shift });
    shifts.set(box.id, shift);
  }
  return shifts;
}
