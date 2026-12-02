/**
 * One route on the organization board (spec 4 R1, R16): name and level word, the plain reasons
 * from its riskiest place, its slots (built by the caller) or "No slots posted", and "Add slot".
 * The open add form takes the place of the button. All text is set with textContent.
 */
import { ADD_SLOT_BUTTON, ROUTE_NO_SLOTS } from '../lib/patrol-copy.ts';
import type { OrgRouteRow } from '../lib/org-routes-model.ts';
import { createRiskBadge } from './badge.ts';

export interface OrgRouteRowOptions {
  /** Slot lines, already built. */
  slotNodes: HTMLElement[];
  /** The add form for this route, when it is open. */
  editor: HTMLElement | null;
  /** False on a replay night and once the patrol window has ended. */
  canAdd: boolean;
  onAdd: () => void;
}

function text(page: Document, tag: string, className: string, content: string): HTMLElement {
  const element = page.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}

function createHead(page: Document, entry: OrgRouteRow): HTMLElement {
  const head = page.createElement('div');
  head.className = 'route-head';
  head.append(text(page, 'h3', 'route-name', entry.row.route.name));
  if (entry.row.level) head.append(createRiskBadge(page, entry.row.level));
  return head;
}

function createNotes(page: Document, entry: OrgRouteRow): HTMLElement[] {
  const { row } = entry;
  const notes: HTMLElement[] = [];
  if (row.reasons.length > 0) {
    const reasons = page.createElement('ul');
    reasons.className = 'board-reasons';
    reasons.append(...row.reasons.map((reason) => text(page, 'li', '', reason)));
    notes.push(reasons);
  }
  for (const note of [row.fromTonightText, row.notRatedText]) {
    if (note) notes.push(text(page, 'p', 'route-note', note));
  }
  return notes;
}

function createAddButton(page: Document, entry: OrgRouteRow, options: OrgRouteRowOptions) {
  const button = page.createElement('button');
  button.type = 'button';
  button.className = 'route-add';
  button.textContent = ADD_SLOT_BUTTON;
  button.setAttribute('aria-label', `${ADD_SLOT_BUTTON}: ${entry.row.route.name}`);
  button.dataset.primaryId = `route:${entry.row.route.id}`;
  button.dataset.focusKey = `add:route:${entry.row.route.id}`;
  button.addEventListener('click', options.onAdd);
  return button;
}

export function createOrgRouteRow(page: Document, entry: OrgRouteRow, options: OrgRouteRowOptions) {
  const item = page.createElement('li');
  item.className = 'route-row org-route';
  item.dataset.routeId = entry.row.route.id;
  item.append(createHead(page, entry), ...createNotes(page, entry));
  if (options.slotNodes.length > 0) {
    const list = page.createElement('ul');
    list.className = 'slot-lines org-slots';
    list.append(...options.slotNodes);
    item.append(list);
  } else {
    item.append(text(page, 'p', 'route-status', ROUTE_NO_SLOTS));
  }
  if (options.editor) item.append(options.editor);
  else if (options.canAdd) item.append(createAddButton(page, entry, options));
  return item;
}
