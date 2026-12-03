/**
 * One route in the routes section (spec 3 R35): name, level word, reasons, what is not known,
 * its open slots (built by the caller, with their claim controls) or a status word, and a
 * "Show places" control that opens the route's places. All text is set with textContent.
 */
import type { RouteRow, SlotLine } from '../lib/route-rows.ts';
import { HIDE_PLACES, SHOW_PLACES } from '../lib/patrol-copy.ts';
import { createRiskBadge } from './badge.ts';
export interface RouteRowOptions {
  /** Holds the route's places. It outlives redraws so an open list is not rebuilt. */
  placesBox: HTMLElement;
  open: boolean;
  onToggle: () => void;
  /** Builds one slot line. The view decides what buttons it has. */
  renderSlot: (line: SlotLine) => HTMLElement;
  /** Why the last claim on this route did not happen. Null when there is nothing to say. */
  notice: string | null;
  /** When given, the route name is a button that selects the route (spec 7 R20). */
  onSelect?: () => void;
}
function text(page: Document, tag: string, className: string, content: string): HTMLElement {
  const element = page.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}
function createName(page: Document, row: RouteRow, onSelect?: () => void): HTMLElement {
  if (!onSelect) {
    const plain = text(page, 'h3', 'route-name', row.route.name);
    plain.tabIndex = -1;
    return plain;
  }
  const heading = page.createElement('h3');
  heading.className = 'route-name';
  const button = text(page, 'button', 'route-select', row.route.name) as HTMLButtonElement;
  button.type = 'button';
  button.addEventListener('click', onSelect);
  heading.append(button);
  return heading;
}
function createHead(page: Document, row: RouteRow, onSelect?: () => void): HTMLElement {
  const head = page.createElement('div');
  head.className = 'route-head';
  const name = createName(page, row, onSelect);
  head.append(name);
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
  if (row.fromTonightText) {
    nodes.push(text(page, 'p', 'route-note', row.fromTonightText));
  }
  if (row.notRatedText) {
    nodes.push(text(page, 'p', 'route-note', row.notRatedText));
  }
  if (row.missing.length > 0) {
    nodes.push(text(page, 'p', 'route-note', `Not known: ${row.missing.join(', ')}.`));
  }
  return nodes;
}
function createNotice(page: Document, { notice }: RouteRowOptions): HTMLElement[] {
  return notice ? [text(page, 'p', 'route-refusal', notice)] : [];
}
function createSlots(page: Document, row: RouteRow, options: RouteRowOptions): HTMLElement[] {
  const nodes: HTMLElement[] = [];
  if (row.slotLines.length > 0) {
    const list = page.createElement('ul');
    list.className = 'slot-lines';
    list.append(...row.slotLines.map((line) => options.renderSlot(line)));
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
    createHead(page, row, options.onSelect),
    ...createNotes(page, row),
    ...createNotice(page, options),
    ...createSlots(page, row, options),
    createToggle(page, options),
    options.placesBox,
  );
  return item;
}
