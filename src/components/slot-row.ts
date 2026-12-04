/**
 * One slot line in a route (spec 3 R36, R37, R39, R47): the window, the staffing count, and one
 * of: a "Claim slot" button, the name step, the reason the slot cannot be claimed, or "Claimed".
 * Details hold the safety line and the sample label. All text is set with textContent.
 */
import {
  CLAIM_BUTTON,
  CLAIMED_LABEL,
  DETAILS_LABEL,
  SAMPLE_LABEL,
  SURGE_LABEL,
  slotDetailsName,
} from '../lib/patrol-copy.ts';
import { SAFETY_LINE } from '../lib/safety-line.ts';
import type { SlotLine } from '../lib/route-rows.ts';
export interface SlotRowOptions {
  /** False when claims are not available, so the row is read-only. */
  canClaim: boolean;
  /** The one amber button on the screen (R39). */
  primary: boolean;
  onClaim: () => void;
  /**
   * True on the first slot line only: its Details control shows the word. The others show a
   * disclosure mark and are named by their route and window (spec 4 R20).
   */
  showDetailsWord: boolean;
  /** The name step for this row, built by the view, or null. */
  nameStep: HTMLElement | null;
}
function text(page: Document, tag: string, className: string, content: string): HTMLElement {
  const element = page.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}
function createDetails(page: Document, line: SlotLine, showWord: boolean): HTMLElement {
  const details = page.createElement('details');
  details.className = 'slot-details';
  const summary = page.createElement('summary');
  summary.setAttribute('aria-label', slotDetailsName(line.routeName, line.windowText, line.surge));
  if (showWord) summary.textContent = DETAILS_LABEL;
  else details.classList.add('slot-details-mark');
  details.append(summary);
  if (line.isSample) {
    const sample = text(page, 'p', 'slot-sample', SAMPLE_LABEL);
    sample.dataset.covered = 'caption';
    details.append(sample);
  }
  details.append(text(page, 'p', 'safety-line', SAFETY_LINE));
  return details;
}
function createClaimButton(page: Document, line: SlotLine, options: SlotRowOptions) {
  const button = page.createElement('button');
  button.type = 'button';
  button.className = options.primary ? 'primary claim-button' : 'claim-button';
  button.textContent = CLAIM_BUTTON;
  button.setAttribute('aria-label', `${CLAIM_BUTTON}: ${line.routeName}, ${line.windowText}`);
  button.addEventListener('click', options.onClaim);
  return button;
}
function createAction(page: Document, line: SlotLine, options: SlotRowOptions): HTMLElement | null {
  if (line.mine) return text(page, 'p', 'slot-claimed', CLAIMED_LABEL);
  if (line.holdText) return text(page, 'p', 'slot-hold', line.holdText);
  if (!options.canClaim || line.state !== 'open') return null;
  if (options.nameStep) return options.nameStep;
  return createClaimButton(page, line, options);
}
export function createSlotRow(page: Document, line: SlotLine, options: SlotRowOptions) {
  const item = page.createElement('li');
  item.className = 'slot-line';
  item.dataset.slotId = line.id;
  if (line.surge) item.append(text(page, 'span', 'slot-kind', SURGE_LABEL));
  item.append(text(page, 'span', 'slot-window', line.windowText));
  item.append(text(page, 'span', 'slot-filled', line.filledText));
  const action = createAction(page, line, options);
  if (action) {
    action.classList.add('slot-action');
    item.append(action);
  }
  item.append(createDetails(page, line, options.showDetailsWord));
  return item;
}
