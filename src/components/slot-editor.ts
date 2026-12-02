/**
 * The inline slot form (spec 4 R16 to R20): three labelled native fields (start, end, people
 * needed), a message beside each field that is wrong, one submit button, and optionally "Cancel
 * slot" and "Close". It is drawn in place, never as a dialog. Enter submits, Escape closes. All
 * text is set with textContent.
 */
import { CANCEL_SLOT_BUTTON } from '../lib/patrol-copy.ts';
import {
  CLOSE_BUTTON,
  END_LABEL,
  NEEDED_LABEL,
  START_LABEL,
  slotControlName,
} from '../lib/slot-editor-copy.ts';
import {
  focusKeyForField,
  type EditorErrors,
  type EditorField,
  type EditorValues,
} from '../lib/slot-editor-model.ts';

export interface SlotEditorOptions {
  legend: string;
  values: EditorValues;
  errors: EditorErrors;
  submitLabel: string;
  /** Names the "Cancel slot" button by its route and window. Omit for a new slot. */
  cancelName?: { routeName: string; windowText: string };
  onSubmit: (values: EditorValues) => void;
  onCancelSlot?: () => void;
  onClose: () => void;
}

const FIELDS: { field: EditorField; label: string; type: string }[] = [
  { field: 'start', label: START_LABEL, type: 'time' },
  { field: 'end', label: END_LABEL, type: 'time' },
  { field: 'needed', label: NEEDED_LABEL, type: 'number' },
];

function createError(page: Document, field: EditorField | 'form', message: string): HTMLElement {
  const note = page.createElement('p');
  note.className = field === 'form' ? 'editor-error editor-form-error' : 'editor-error';
  note.id = `slot-editor-error-${field}`;
  note.textContent = message;
  if (field === 'form') {
    note.tabIndex = -1;
    note.dataset.focusKey = focusKeyForField('form');
  }
  return note;
}

function createInput(page: Document, field: EditorField, type: string, options: SlotEditorOptions) {
  const input = page.createElement('input');
  input.type = type;
  input.id = `slot-editor-${field}`;
  input.name = field;
  input.value = options.values[field];
  input.dataset.focusKey = focusKeyForField(field);
  if (type === 'time') input.step = '60';
  if (type === 'number') input.inputMode = 'numeric';
  if (options.errors[field]) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', `slot-editor-error-${field}`);
  }
  return input;
}

function createField(page: Document, spec: (typeof FIELDS)[number], options: SlotEditorOptions) {
  const wrapper = page.createElement('div');
  wrapper.className = 'editor-field';
  const label = page.createElement('label');
  label.htmlFor = `slot-editor-${spec.field}`;
  label.textContent = spec.label;
  wrapper.append(label, createInput(page, spec.field, spec.type, options));
  const message = options.errors[spec.field];
  if (message) wrapper.append(createError(page, spec.field, message));
  return wrapper;
}

function createButton(page: Document, label: string, className: string, type: 'button' | 'submit') {
  const button = page.createElement('button');
  button.type = type;
  button.className = className;
  button.textContent = label;
  return button;
}

function createActions(page: Document, options: SlotEditorOptions): HTMLElement {
  const actions = page.createElement('div');
  actions.className = 'editor-actions';
  const submit = createButton(page, options.submitLabel, 'editor-submit', 'submit');
  submit.dataset.primaryId = 'editor';
  actions.append(submit);
  if (options.onCancelSlot && options.cancelName) {
    const cancel = createButton(page, CANCEL_SLOT_BUTTON, 'editor-cancel', 'button');
    const { routeName, windowText } = options.cancelName;
    cancel.setAttribute('aria-label', slotControlName(CANCEL_SLOT_BUTTON, routeName, windowText));
    cancel.addEventListener('click', options.onCancelSlot);
    actions.append(cancel);
  }
  const close = createButton(page, CLOSE_BUTTON, 'editor-close', 'button');
  close.addEventListener('click', options.onClose);
  actions.append(close);
  return actions;
}

function readValues(form: HTMLFormElement): EditorValues {
  const read = (field: EditorField) =>
    form.querySelector<HTMLInputElement>(`#slot-editor-${field}`)?.value ?? '';
  return { start: read('start'), end: read('end'), needed: read('needed') };
}

export function createSlotEditor(page: Document, options: SlotEditorOptions): HTMLFormElement {
  const form = page.createElement('form');
  form.className = 'slot-editor';
  form.noValidate = true;
  const group = page.createElement('fieldset');
  const legend = page.createElement('legend');
  legend.textContent = options.legend;
  const fields = page.createElement('div');
  fields.className = 'editor-fields';
  fields.append(...FIELDS.map((spec) => createField(page, spec, options)));
  group.append(legend, fields);
  if (options.errors.form) group.append(createError(page, 'form', options.errors.form));
  group.append(createActions(page, options));
  form.append(group);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    options.onSubmit(readValues(form));
  });
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') options.onClose();
  });
  return form;
}
