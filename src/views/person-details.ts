/**
 * Details on the volunteer view (spec 3 R21, R25, R27): the person's name, the self-declared
 * Trained flag and the sentence that claims stay on this device. Collapsed by default. Saving
 * confirms in place ("Saved.") and a bad name says why next to the field. All text is set with
 * textContent. The person store tells the claim list to redraw, so "Trained" shows next to the
 * name wherever it appears.
 */
import type { PersonStore } from '../store/person-store.ts';
import {
  CLAIMS_DEVICE_ONLY,
  PERSON_DETAILS_LABEL,
  DETAILS_SAVED,
  NAME_FIELD_LABEL,
  SAVE_DETAILS_BUTTON,
  TRAINED_CHECKBOX_LABEL,
} from '../lib/patrol-copy.ts';
export interface PersonDetails {
  stop: () => void;
}
interface Parts {
  input: HTMLInputElement;
  box: HTMLInputElement;
  status: HTMLElement;
  form: HTMLFormElement;
}
function createParts(page: Document): Parts {
  const input = page.createElement('input');
  input.type = 'text';
  input.id = 'person-name';
  input.autocomplete = 'name';
  const box = page.createElement('input');
  box.type = 'checkbox';
  const status = page.createElement('p');
  status.className = 'details-status';
  status.setAttribute('role', 'status');
  const form = page.createElement('form');
  form.className = 'person-form';
  form.noValidate = true;
  return { input, box, status, form };
}
function assemble(page: Document, parts: Parts): HTMLElement {
  const nameLabel = page.createElement('label');
  nameLabel.htmlFor = parts.input.id;
  nameLabel.textContent = NAME_FIELD_LABEL;
  const field = page.createElement('div');
  field.className = 'name-field';
  field.append(nameLabel, parts.input);
  const trained = page.createElement('label');
  trained.className = 'trained-box';
  trained.append(parts.box, page.createTextNode(TRAINED_CHECKBOX_LABEL));
  const save = page.createElement('button');
  save.type = 'submit';
  save.textContent = SAVE_DETAILS_BUTTON;
  const note = page.createElement('p');
  note.className = 'device-note';
  note.textContent = CLAIMS_DEVICE_ONLY;
  parts.form.append(field, trained, save, parts.status, note);
  const details = page.createElement('details');
  details.className = 'person-details';
  const summary = page.createElement('summary');
  summary.textContent = PERSON_DETAILS_LABEL;
  details.append(summary, parts.form);
  return details;
}
function fill(parts: Parts, store: PersonStore): void {
  const person = store.get();
  parts.input.value = person?.displayName ?? '';
  parts.box.checked = person?.trained ?? false;
}
function showSaved(parts: Parts, store: PersonStore): void {
  const saved = store.save(parts.input.value, parts.box.checked);
  parts.input.setAttribute('aria-invalid', String(!saved.saved));
  if (saved.saved) parts.input.removeAttribute('aria-describedby');
  else parts.input.setAttribute('aria-describedby', parts.status.id);
  parts.status.textContent = saved.saved ? DETAILS_SAVED : saved.reason;
  if (!saved.saved) parts.input.focus();
}
export function mountPersonDetails(container: HTMLElement, store: PersonStore): PersonDetails {
  const page = container.ownerDocument;
  const parts = createParts(page);
  parts.status.id = 'person-status';
  container.replaceChildren(assemble(page, parts));
  fill(parts, store);
  parts.form.addEventListener('submit', (event) => {
    event.preventDefault();
    showSaved(parts, store);
  });
  const unsubscribe = store.subscribe(() => {
    if (!parts.form.contains(page.activeElement)) fill(parts, store);
  });
  return { stop: unsubscribe };
}
