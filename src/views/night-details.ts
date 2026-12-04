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
  /** Compact only: where the credits go, at the end of the opened panel. */
  credits: HTMLElement;
  /** Removes the listeners that close the compact panel. */
  stop: () => void;
}
/**
 * The compact control is a small popover: Escape closes it and returns focus to its button, and
 * so does a press anywhere outside it. Closing never moves focus when the press landed elsewhere.
 */
function closeOnEscapeOrOutside(root: HTMLDetailsElement, summary: HTMLElement): () => void {
  const page = root.ownerDocument;
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !root.open) return;
    root.open = false;
    summary.focus();
  };
  const onPress = (event: Event) => {
    if (root.open && event.target instanceof Node && !root.parentElement?.contains(event.target)) {
      root.open = false;
    }
  };
  root.addEventListener('keydown', onKey);
  page.addEventListener('pointerdown', onPress);
  return () => {
    root.removeEventListener('keydown', onKey);
    page.removeEventListener('pointerdown', onPress);
  };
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
  const credits = page.createElement('div');
  let stop = () => {};
  if (compact) {
    root.classList.add('night-details');
    body.className = 'night-details-body';
    const panel = page.createElement('div');
    panel.className = 'night-panel';
    panel.append(body, badges, selector, level, credits);
    root.append(summary, panel);
    stop = closeOnEscapeOrOutside(root, summary);
  } else {
    root.append(summary, badges, level);
  }
  return { root, badges, level, body, selector, credits, stop };
}
