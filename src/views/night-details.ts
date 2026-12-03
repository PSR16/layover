/**
 * The "Details" control under the board. It holds the labels that are not needed to read the
 * night (where the migration level came from, the city note) and the sample migration level
 * picker. It is built once, so it stays open while the board redraws.
 */
import { NIGHT_DETAILS_LABEL } from '../lib/patrol-copy.ts';
export interface DetailsSlots {
  root: HTMLElement;
  badges: HTMLElement;
  level: HTMLElement;
  /** Compact bar only: the other reasons and the conditions. */
  body: HTMLElement;
  /** Compact bar only: the night picker lives inside the control. */
  selector: HTMLElement;
}
export function createDetails(page: Document, compact = false): DetailsSlots {
  const root = page.createElement('details');
  root.className = 'details';
  const summary = page.createElement('summary');
  summary.textContent = NIGHT_DETAILS_LABEL;
  const badges = page.createElement('div');
  badges.className = 'board-badges';
  const level = page.createElement('div');
  const body = page.createElement('div');
  const selector = page.createElement('div');
  if (compact) {
    root.classList.add('night-details');
    body.className = 'night-details-body';
    root.append(summary, body, badges, selector, level);
  } else {
    root.append(summary, badges, level);
  }
  return { root, badges, level, body, selector };
}
