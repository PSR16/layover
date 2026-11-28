/**
 * Moves focus after a redraw (spec 3 R37, R49): a claim puts it on the new boarding pass, a name
 * step on its field, a refusal back on the claim button or, when that is gone, the route name.
 */
import type { FocusTarget } from './routes-state.ts';
const SELECTORS: Record<FocusTarget['kind'], { scope: string; attribute: string; field: string }> =
  {
    pass: { scope: '.boarding-pass', attribute: 'slotId', field: '.pass-title' },
    name: { scope: '.name-step', attribute: 'slotId', field: 'input[type="text"]' },
    claim: { scope: '.slot-line', attribute: 'slotId', field: '.claim-button' },
    route: { scope: '.route-row', attribute: 'routeId', field: '.route-name' },
  };
function findTarget(container: HTMLElement, target: FocusTarget): HTMLElement | null {
  const { scope, attribute, field } = SELECTORS[target.kind];
  for (const candidate of container.querySelectorAll<HTMLElement>(scope)) {
    if (candidate.dataset[attribute] === target.id) {
      return candidate.querySelector<HTMLElement>(field);
    }
  }
  return null;
}
/** Focuses the first target that exists, then forgets the list. */
export function applyFocus(container: HTMLElement, targets: FocusTarget[]): FocusTarget[] {
  for (const target of targets) {
    const element = findTarget(container, target);
    if (element) {
      element.focus();
      break;
    }
  }
  return [];
}
