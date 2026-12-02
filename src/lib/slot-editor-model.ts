/**
 * The slot form as plain data (spec 4 R16 to R18): what the fields hold, how a refused change
 * maps to a field, and which fields an edit actually changed. Pure logic, no DOM, network or
 * storage.
 */
import { slotRefusalText } from './patrol-copy.ts';
import type { SlotChange, SlotChangeResult, SlotDraft } from './patrol-types.ts';

export type EditorField = 'start' | 'end' | 'needed';
export interface EditorValues {
  start: string;
  end: string;
  needed: string;
}
/** A message beside a field, or `form` for one that belongs to the whole form. */
export type EditorErrors = Partial<Record<EditorField | 'form', string>>;

/** The `data-focus-key` of a form field, so a redraw can put focus back on it. */
export function focusKeyForField(field: EditorField | 'form'): string {
  return `field:${field}`;
}

export const FIELD_ORDER: readonly EditorField[] = ['start', 'end', 'needed'];

/** The field a refusal belongs beside. A window problem is shown beside the end time. */
const FIELD_OF: Record<string, EditorField | 'form'> = {
  start: 'start',
  end: 'end',
  needed: 'needed',
  window: 'end',
  night: 'form',
};

/** Errors for a change that did not save. An empty object means it saved. */
export function errorsFor(result: SlotChangeResult): EditorErrors {
  if (result.status === 'saved') return {};
  if (result.status === 'invalid') return { [FIELD_OF[result.field] ?? 'form']: result.reason };
  // Moving a held slot is a time problem; beside the start time is where the person looks.
  if (result.status === 'has-claims') return { start: slotRefusalText(result.status) };
  return { form: slotRefusalText(result.status) };
}

/** The first field with an error, in reading order, or `form`, or null. */
export function firstBadField(errors: EditorErrors): EditorField | 'form' | null {
  const field = FIELD_ORDER.find((name) => errors[name]);
  if (field) return field;
  return errors.form ? 'form' : null;
}

/** Whole number from the text, or NaN so the rules refuse it with the "People needed" sentence. */
export function neededFromText(text: string): number {
  const trimmed = text.trim();
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

export function draftFromValues(routeId: string, values: EditorValues): SlotDraft {
  return {
    routeId,
    startClock: values.start,
    endClock: values.end,
    needed: neededFromText(values.needed),
    kind: 'regular',
  };
}

/** The rules read an empty clock text as "unchanged", so a cleared field is sent as text they refuse. */
const BLANK_CLOCK = '--:--';

/**
 * Only what changed, so raising the number needed on a held slot is not read as a time change
 * (a sample slot starts at a time that is not on a whole minute).
 */
export function changeFromValues(initial: EditorValues, values: EditorValues): SlotChange {
  const change: SlotChange = { needed: neededFromText(values.needed) };
  if (values.start !== initial.start) change.startClock = values.start || BLANK_CLOCK;
  if (values.end !== initial.end) change.endClock = values.end || BLANK_CLOCK;
  return change;
}
