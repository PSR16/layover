/**
 * One coverage gap as a departures-board row (spec 4 R14): the window in monospace, the route
 * name, the level word, a plain sentence, and "Add slot" when no slot is posted (the form opens in the row). All text is set
 * with textContent.
 */
import { ADD_SLOT_BUTTON } from '../lib/patrol-copy.ts';
import type { GapRowModel } from '../lib/gap-rows.ts';
import { createRiskBadge } from './badge.ts';

export interface GapRowOptions {
  /** The slot form for this gap, when it is open. It takes the place of the button. */
  editor: HTMLElement | null;
  onAdd: () => void;
}

function text(page: Document, tag: string, className: string, content: string): HTMLElement {
  const element = page.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}

function createAddButton(page: Document, row: GapRowModel, options: GapRowOptions) {
  const button = page.createElement('button');
  button.type = 'button';
  button.className = 'gap-add';
  button.textContent = ADD_SLOT_BUTTON;
  button.dataset.gapKey = row.key;
  // The one amber button is chosen across the whole screen (lib/primary-action.ts).
  button.dataset.primaryId = `gap:${row.key}`;
  button.dataset.focusKey = `add:gap:${row.key}`;
  button.setAttribute('aria-label', `${ADD_SLOT_BUTTON}: ${row.routeName}, ${row.windowText}`);
  button.addEventListener('click', options.onAdd);
  return button;
}

export function createGapRow(page: Document, row: GapRowModel, options: GapRowOptions) {
  const item = page.createElement('li');
  item.className = 'gap-row';
  item.dataset.routeId = row.gap.routeId;
  item.dataset.gapKind = row.gap.kind;
  item.append(text(page, 'span', 'gap-window', row.windowText));
  const route = text(page, 'span', 'gap-route', row.routeName);
  item.append(route);
  if (row.level) item.append(createRiskBadge(page, row.level));
  item.append(text(page, 'span', 'gap-sentence', row.sentence));
  if (options.editor) item.append(options.editor);
  else if (row.canAdd) item.append(createAddButton(page, row, options));
  return item;
}
