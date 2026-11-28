/**
 * The place of a released boarding pass (spec 3 R16): "Released." with an Undo button, in the
 * spot the pass was. When an undo fails the button is gone and the sentence says why. All text
 * is set with textContent. The sentence takes focus by script after a failed undo.
 */
import { RELEASED, UNDO_BUTTON } from '../lib/patrol-copy.ts';
export interface ReleasedView {
  slotId: string;
  routeName: string;
  windowText: string;
  /** Why the undo did not work, or null while Undo is still on offer. */
  failure: string | null;
}
function createSentence(page: Document, view: ReleasedView): HTMLElement {
  const sentence = page.createElement('p');
  sentence.className = 'released-text';
  sentence.tabIndex = -1;
  sentence.textContent = view.failure ?? `${RELEASED} ${view.routeName}, ${view.windowText}.`;
  return sentence;
}
function createUndoButton(page: Document, view: ReleasedView, onUndo: () => void) {
  const button = page.createElement('button');
  button.type = 'button';
  button.className = 'undo-button';
  button.textContent = UNDO_BUTTON;
  button.setAttribute('aria-label', `${UNDO_BUTTON}: ${view.routeName}, ${view.windowText}`);
  button.addEventListener('click', onUndo);
  return button;
}
export function createReleasedPass(page: Document, view: ReleasedView, onUndo: () => void) {
  const item = page.createElement('li');
  item.className = 'pass-released';
  item.dataset.slotId = view.slotId;
  item.append(createSentence(page, view));
  if (!view.failure) item.append(createUndoButton(page, view, onUndo));
  return item;
}
