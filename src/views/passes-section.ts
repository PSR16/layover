/**
 * "My boarding passes" (spec 3 R34, R41): shown only when the person holds a slot for the chosen
 * night, above the routes. Passes arrive already ordered by start time, then slot ID. A released
 * pass stays in its place with Undo until the next action (R16).
 */
import { createBoardingPass } from '../components/boarding-pass.ts';
import { createReleasedPass, type ReleasedView } from '../components/released-pass.ts';
import { BOARDING_PASSES_HEADING } from '../lib/patrol-copy.ts';
import type { Pass } from '../lib/passes.ts';
export interface PassesOptions {
  passes: readonly Pass[];
  personLabel: string;
  /** The released slot waiting for Undo, and where in the list it sat. */
  released: { view: ReleasedView; index: number } | null;
  onRelease: (slotId: string) => void;
  onUndo: () => void;
}
function createItems(page: Document, options: PassesOptions): HTMLElement[] {
  const items: HTMLElement[] = options.passes.map((pass) =>
    createBoardingPass(page, pass, options.personLabel, () => options.onRelease(pass.slotId)),
  );
  const { released } = options;
  if (released) {
    const index = Math.min(released.index, items.length);
    items.splice(index, 0, createReleasedPass(page, released.view, options.onUndo));
  }
  return items;
}
export function createPassesSection(page: Document, options: PassesOptions): HTMLElement | null {
  if (options.passes.length === 0 && !options.released) return null;
  const section = page.createElement('section');
  section.className = 'passes';
  section.setAttribute('aria-labelledby', 'passes-heading');
  const heading = page.createElement('h2');
  heading.id = 'passes-heading';
  heading.className = 'board-title';
  heading.textContent = BOARDING_PASSES_HEADING;
  const list = page.createElement('ul');
  list.className = 'pass-list';
  list.append(...createItems(page, options));
  section.append(heading, list);
  return section;
}
