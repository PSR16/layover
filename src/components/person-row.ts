/**
 * One person on the People list (spec 4 R24): the name, a "Sample data" label for demo people, the
 * Trained checkbox as a 44 px labelled tap target and one line per held slot. A person whose flag
 * cannot be changed here (a fixed sample volunteer) shows the word "Trained" instead of a box.
 * Everything is set with textContent.
 */
import { SAMPLE_LABEL, TRAINED_CHECKBOX_LABEL, TRAINED_LABEL } from '../lib/patrol-copy.ts';
import { trainedBoxName } from '../lib/people-copy.ts';
import { createBadge } from './badge.ts';
export interface PersonRowModel {
  personId: string;
  name: string;
  trained: boolean;
  sample: boolean;
  /** False when no store can save this person's flag. */
  canChangeTrained: boolean;
  /** One text per held slot: the route and the window. */
  lines: string[];
}
function text(page: Document, tag: string, className: string, content: string): HTMLElement {
  const element = page.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}
function createTrainedBox(page: Document, model: PersonRowModel, onToggle: (on: boolean) => void) {
  const label = page.createElement('label');
  label.className = 'trained-box';
  const box = page.createElement('input');
  box.type = 'checkbox';
  box.checked = model.trained;
  box.dataset.focusKey = `trained:${model.personId}`;
  box.setAttribute('aria-label', trainedBoxName(model.name));
  box.addEventListener('change', () => onToggle(box.checked));
  label.append(box, page.createTextNode(TRAINED_CHECKBOX_LABEL));
  return label;
}
export function createPersonRow(
  page: Document,
  model: PersonRowModel,
  onToggle: (trained: boolean) => void,
): HTMLElement {
  const item = page.createElement('li');
  item.className = 'person-row';
  item.dataset.personId = model.personId;
  item.append(text(page, 'span', 'person-name', model.name));
  if (model.sample) item.append(createBadge(page, { text: SAMPLE_LABEL, tone: 'sample' }));
  if (model.canChangeTrained) item.append(createTrainedBox(page, model, onToggle));
  else if (model.trained) item.append(text(page, 'span', 'person-trained', TRAINED_LABEL));
  const lines = page.createElement('ul');
  lines.className = 'person-slots';
  for (const line of model.lines) lines.append(text(page, 'li', 'person-slot', line));
  item.append(lines);
  return item;
}
