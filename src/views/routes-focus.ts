/**
 * Moves focus after a redraw (spec 3 R37, R49): a claim puts it on the new boarding pass, a name
 * step on its field, a refusal back on the claim button or, when that is gone, the route name, a release on
 * its Undo button.
 */
import type { FocusTarget } from './routes-state.ts';
const SELECTORS: Record<FocusTarget['kind'], { scope: string; attribute: string; field: string }> =
  {
    pass: { scope: '.boarding-pass', attribute: 'slotId', field: '.pass-title' },
    name: { scope: '.name-step', attribute: 'slotId', field: 'input[type="text"]' },
    claim: { scope: '.slot-line', attribute: 'slotId', field: '.claim-button' },
    route: { scope: '.route-row', attribute: 'routeId', field: '.route-name' },
    release: { scope: '.boarding-pass', attribute: 'slotId', field: '.release-button' },
    undo: { scope: '.pass-released', attribute: 'slotId', field: '.undo-button' },
    released: { scope: '.pass-released', attribute: 'slotId', field: '.released-text' },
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

/**
 * Where focus is now, so a redraw that nobody asked for (another tab changed the claims) can put
 * it back. Null when focus is outside the container or on something that is not redrawn by id.
 */
export function currentTarget(container: HTMLElement): FocusTarget | null {
  const active = container.ownerDocument.activeElement;
  if (!active || !container.contains(active)) return null;
  for (const [kind, { scope, attribute, field }] of Object.entries(SELECTORS)) {
    const holder = active.closest<HTMLElement>(scope);
    const id = holder?.dataset[attribute];
    if (id && active.matches(field)) return { kind: kind as FocusTarget['kind'], id };
  }
  return null;
}
