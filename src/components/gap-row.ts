/**
 * One coverage gap as a departures-board row (spec 4 R14): the window in monospace, the route
 * name, the level word, a plain sentence, and "Add slot" when no slot is posted. All text is set
 * with textContent.
 */
import { ADD_SLOT_BUTTON } from '../lib/patrol-copy.ts';
import type { GapRowModel } from '../lib/gap-rows.ts';
import { createRiskBadge } from './badge.ts';

export interface GapRowOptions {
  /** The one amber button on the screen goes to the first row that has one. */
  primary: boolean;
  /** Why the last "Add slot" on this row did not save. */
  notice: string | null;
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
  button.className = options.primary ? 'primary gap-add' : 'gap-add';
  button.textContent = ADD_SLOT_BUTTON;
  button.dataset.gapKey = row.key;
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
  if (row.canAdd) item.append(createAddButton(page, row, options));
  if (options.notice) item.append(text(page, 'p', 'route-refusal gap-notice', options.notice));
  return item;
}
