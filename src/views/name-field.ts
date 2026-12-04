/**
 * The name step on a first claim (spec 3 R24): one labelled field, an optional Trained box under
 * Details (R27), and the "Claim slot" button, all in the row where the person tapped. Enter
 * submits. Escape closes the step. Nothing is set as HTML.
 */
import {
  CLAIM_BUTTON,
  NAME_STEP_FOLD_LABEL,
  NAME_FIELD_LABEL,
  TRAINED_CHECKBOX_LABEL,
} from '../lib/patrol-copy.ts';
export interface NameStepOptions {
  slotId: string;
  /** What was typed before an error redrew the step. */
  draft: string;
  trained: boolean;
  error: string | null;
  /** The button copies the row's primary or quiet style. */
  primary: boolean;
  onSubmit: (name: string, trained: boolean) => void;
  onCancel: () => void;
}
function createField(page: Document, options: NameStepOptions): HTMLElement {
  const wrapper = page.createElement('div');
  wrapper.className = 'name-field';
  const label = page.createElement('label');
  label.textContent = NAME_FIELD_LABEL;
  label.htmlFor = `name-${options.slotId}`;
  const input = page.createElement('input');
  input.type = 'text';
  input.id = `name-${options.slotId}`;
  input.value = options.draft;
  input.autocomplete = 'name';
  input.enterKeyHint = 'done';
  if (options.error) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', `name-error-${options.slotId}`);
  }
  wrapper.append(label, input);
  return wrapper;
}
function createError(page: Document, options: NameStepOptions): HTMLElement[] {
  if (!options.error) return [];
  const message = page.createElement('p');
  message.className = 'name-error';
  message.id = `name-error-${options.slotId}`;
  message.textContent = options.error;
  return [message];
}
function createTrainedBox(page: Document, options: NameStepOptions): HTMLElement {
  const details = page.createElement('details');
  details.className = 'name-details';
  details.open = options.trained;
  const summary = page.createElement('summary');
  summary.textContent = NAME_STEP_FOLD_LABEL;
  const label = page.createElement('label');
  label.className = 'trained-box';
  const box = page.createElement('input');
  box.type = 'checkbox';
  box.checked = options.trained;
  label.append(box, page.createTextNode(TRAINED_CHECKBOX_LABEL));
  details.append(summary, label);
  return details;
}
export function createNameStep(page: Document, options: NameStepOptions): HTMLFormElement {
  const form = page.createElement('form');
  form.className = 'name-step';
  form.dataset.slotId = options.slotId;
  form.noValidate = true;
  const button = page.createElement('button');
  button.type = 'submit';
  button.className = options.primary ? 'primary claim-button' : 'claim-button';
  button.textContent = CLAIM_BUTTON;
  form.append(
    createField(page, options),
    ...createError(page, options),
    createTrainedBox(page, options),
    button,
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = form.querySelector<HTMLInputElement>('input[type="text"]')?.value ?? '';
    const trained = form.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked;
    options.onSubmit(name, trained === true);
  });
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') options.onCancel();
  });
  return form;
}
