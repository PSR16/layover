/** Words for the People list and the demo claims buttons (spec 4 R24, R25). No bird or death numbers. */
export const PEOPLE_HEADING = 'People';
export const PEOPLE_NONE = 'Nobody holds a slot tonight. Load demo claims to see this list filled.';
export const DEMO_NOTE = 'Sample data: adds invented volunteers to tonight\u2019s open slots.';
export const PEOPLE_FAILED = 'Could not load slots. The list may be out of date.';
export function trainedBoxName(name: string): string {
  return `Trained: ${name}`;
}
export function demoLoadedText(count: number): string {
  if (count === 0) return 'No open slot had room for a demo volunteer.';
  return count === 1 ? 'Loaded 1 demo claim.' : `Loaded ${count} demo claims.`;
}
export const DEMO_CLEARED_TEXT = 'Cleared the demo claims.';
