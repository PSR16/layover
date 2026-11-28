/**
 * The one person per device (spec 3 R23 to R28). No account, no email. The Trained flag is
 * self-declared and gates nothing (R26). Pure: the ID generator is passed in.
 */
import type { Person } from './patrol-types.ts';
import { NAME_REQUIRED, NAME_TOO_LONG, TRAINED_LABEL } from './patrol-copy.ts';

export const NAME_MAX_LENGTH = 40;

export type NameCheck = { valid: true; name: string } | { valid: false; reason: string };

function characterCount(text: string): number {
  return Array.from(text).length;
}

/** Trims, then needs 1 to 40 characters (R24, R28). Control characters are not allowed. */
export function validateName(raw: unknown): NameCheck {
  if (typeof raw !== 'string') return { valid: false, reason: NAME_REQUIRED };
  const name = raw.trim();
  if (name.length === 0) return { valid: false, reason: NAME_REQUIRED };
  if (characterCount(name) > NAME_MAX_LENGTH) {
    return { valid: false, reason: NAME_TOO_LONG };
  }
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(name)) return { valid: false, reason: NAME_REQUIRED };
  return { valid: true, name };
}

let fallbackCounter = 0;

function fallbackUnique(): string {
  fallbackCounter += 1;
  return `${Date.now()}-${fallbackCounter}`;
}

export function randomPersonId(): string {
  const cryptoApi = globalThis.crypto;
  const unique =
    typeof cryptoApi?.randomUUID === 'function' ? cryptoApi.randomUUID() : fallbackUnique();
  return `person-${unique}`;
}

/** Returns null when the name is not valid. The flag starts off (R23). */
export function makePerson(
  rawName: unknown,
  trained = false,
  makeId: () => string = randomPersonId,
): Person | null {
  const check = validateName(rawName);
  if (!check.valid) return null;
  return { id: makeId(), displayName: check.name, trained };
}

/** The name, and the word "Trained" next to it only when the flag is on (R25). */
export function nameLabel(person: Pick<Person, 'displayName' | 'trained'>): string {
  return person.trained ? `${person.displayName}, ${TRAINED_LABEL}` : person.displayName;
}
