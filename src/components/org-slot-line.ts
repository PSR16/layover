/**
 * One slot of a route on the organization board (spec 4 R19, R20): the window in monospace, "2 of
 * 3 filled", the state as a word, and one control by state. An open or full slot has "Edit slot",
 * a cancelled one "Restore slot" in place, an ended one nothing. The open slot form takes the
 * place of the buttons. Every control is named by its route and window. Text via textContent.
 */
import { RESTORE_SLOT_BUTTON, SURGE_LABEL } from '../lib/patrol-copy.ts';
import type { OrgSlotLine } from '../lib/org-routes-model.ts';
import { EDIT_SLOT_BUTTON, slotControlName } from '../lib/slot-editor-copy.ts';

export interface OrgSlotLineOptions {
  /** The slot form for this slot, when it is the selected one. */
  editor: HTMLElement | null;
  /** Why the last restore did not save. */
  notice: string | null;
  onEdit: () => void;
  onRestore: () => void;
}

function text(page: Document, tag: string, className: string, content: string): HTMLElement {
  const element = page.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}

/** An extra patrol can share a route and window with a regular slot, so its name says so (R20). */
export function routeLabelOf(line: OrgSlotLine): string {
  return line.surge ? `${line.routeName}, extra patrol` : line.routeName;
}

function createControl(page: Document, label: string, line: OrgSlotLine, key: string) {
  const button = page.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.className = 'slot-control';
  button.setAttribute('aria-label', slotControlName(label, routeLabelOf(line), line.windowText));
  button.dataset.focusKey = `${key}:${line.id}`;
  return button;
}

function createAction(page: Document, line: OrgSlotLine, options: OrgSlotLineOptions) {
  if (line.ended || options.editor) return null;
  if (line.cancelled) {
    const restore = createControl(page, RESTORE_SLOT_BUTTON, line, 'restore');
    restore.addEventListener('click', options.onRestore);
    return restore;
  }
  const edit = createControl(page, EDIT_SLOT_BUTTON, line, 'edit');
  edit.addEventListener('click', options.onEdit);
  return edit;
}

export function createOrgSlotLine(page: Document, line: OrgSlotLine, options: OrgSlotLineOptions) {
  const item = page.createElement('li');
  item.className = 'org-slot';
  item.dataset.slotId = line.id;
  item.dataset.state = line.ended ? 'ended' : line.state;
  const board = page.createElement('div');
  board.className = 'org-slot-board';
  if (line.surge) board.append(text(page, 'span', 'slot-kind', SURGE_LABEL));
  board.append(
    text(page, 'span', 'slot-window', line.windowText),
    text(page, 'span', 'slot-filled', line.filledText),
    text(page, 'span', 'slot-state', line.stateWord),
  );
  item.append(board);
  const action = createAction(page, line, options);
  if (action) item.append(action);
  if (line.heldText) item.append(text(page, 'p', 'slot-held', line.heldText));
  if (options.notice) item.append(text(page, 'p', 'route-refusal', options.notice));
  if (options.editor) item.append(options.editor);
  return item;
}
