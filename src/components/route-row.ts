/**
 * One route in the routes section (spec 3 R35): name, level word, reasons, what is not known,
 * its open slots (no buttons yet, claiming comes with the claim flow) or a status word, and a
 * "Show places" control that opens the route's places. All text is set with textContent.
 */
import type { RouteRow, SlotLine } from '../lib/route-rows.ts';
import { HIDE_PLACES, SHOW_PLACES, SURGE_LABEL } from '../lib/patrol-copy.ts';
import { createRiskBadge } from './badge.ts';
export interface RouteRowOptions {
  /** Holds the route's places. It outlives redraws so an open list is not rebuilt. */
  placesBox: HTMLElement;
  open: boolean;
  onToggle: () => void;
}
function text(page: Document, tag: string, className: string, content: string): HTMLElement {
  const element = page.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}
function slotItem(page: Document, line: SlotLine): HTMLElement {
  const item = page.createElement('li');
  item.className = 'slot-line';
  item.dataset.slotId = line.id;
  item.append(text(page, 'span', 'slot-window', line.windowText));
  item.append(text(page, 'span', 'slot-filled', line.filledText));
  if (line.surge) {
    item.append(text(page, 'span', 'slot-kind', SURGE_LABEL));
  }
  return item;
}
function createHead(page: Document, row: RouteRow): HTMLElement {
  const head = page.createElement('div');
  head.className = 'route-head';
  head.append(text(page, 'h3', 'route-name', row.route.name));
  if (row.level) {
    head.append(createRiskBadge(page, row.level));
  }
  return head;
}
function createNotes(page: Document, row: RouteRow): HTMLElement[] {
  const nodes: HTMLElement[] = [];
  if (row.reasons.length > 0) {
    const reasons = page.createElement('ul');
    reasons.className = 'board-reasons';
    for (const reason of row.reasons) {
      reasons.append(text(page, 'li', '', reason));
    }
    nodes.push(reasons);
  }
  if (row.notRatedText) {
    nodes.push(text(page, 'p', 'route-note', row.notRatedText));
  }
  if (row.missing.length > 0) {
    nodes.push(text(page, 'p', 'route-note', `Not known: ${row.missing.join(', ')}.`));
  }
  return nodes;
}
function createSlots(page: Document, row: RouteRow): HTMLElement[] {
  const nodes: HTMLElement[] = [];
  if (row.slotLines.length > 0) {
    const list = page.createElement('ul');
    list.className = 'slot-lines';
    list.append(...row.slotLines.map((line) => slotItem(page, line)));
    nodes.push(list);
  }
  if (row.statusText) {
    nodes.push(text(page, 'p', 'route-status', row.statusText));
  }
  return nodes;
}
function createToggle(page: Document, { open, onToggle, placesBox }: RouteRowOptions) {
  const button = page.createElement('button');
  button.type = 'button';
  button.className = 'route-places-button';
  button.textContent = open ? HIDE_PLACES : SHOW_PLACES;
  button.setAttribute('aria-expanded', String(open));
  button.addEventListener('click', onToggle);
  placesBox.hidden = !open;
  return button;
}
export function createRouteRow(
  page: Document,
  row: RouteRow,
  options: RouteRowOptions,
): HTMLLIElement {
  const item = page.createElement('li');
  item.className = 'route-row';
  item.dataset.routeId = row.route.id;
  item.append(
    createHead(page, row),
    ...createNotes(page, row),
    ...createSlots(page, row),
    createToggle(page, options),
    options.placesBox,
  );
  return item;
}
