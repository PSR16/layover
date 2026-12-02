/**
 * Saved format of the demo roster (spec 4 R24, R25): the demo people and their Trained flags.
 * Reads are defensive: bad text gives an empty roster, a bad entry is dropped and only IDs that
 * start with `demo-` are accepted. Pure, no DOM, network or storage.
 */
import { isDemoPerson } from './demo-seed.ts';
import { validateName } from './person.ts';
import type { Person } from './patrol-types.ts';

export const ROSTER_FORMAT_VERSION = 1;
const MAX_SAVED_ROSTER_CHARACTERS = 20_000;

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function toPerson(entry: unknown): Person | null {
  if (typeof entry !== 'object' || entry === null) return null;
  const { id, displayName, trained } = entry as Record<string, unknown>;
  const check = validateName(displayName);
  if (typeof id !== 'string' || !isDemoPerson(id) || !check.valid) return null;
  if (typeof trained !== 'boolean') return null;
  return { id, displayName: check.name, trained };
}

function savedList(raw: string): unknown[] | null {
  const value = parseJson(raw) as { version?: unknown; people?: unknown } | null | undefined;
  if (typeof value !== 'object' || value === null) return null;
  if (value.version !== ROSTER_FORMAT_VERSION) return null;
  return Array.isArray(value.people) ? value.people : null;
}

function uniqueById(candidates: (Person | null)[]): Person[] {
  const people: Person[] = [];
  for (const person of candidates) {
    if (person && !people.some((kept) => kept.id === person.id)) people.push(person);
  }
  return people;
}

export function parseRoster(raw: unknown): { people: Person[]; damaged: boolean } {
  if (raw === null || raw === undefined) return { people: [], damaged: false };
  const list =
    typeof raw === 'string' && raw.length <= MAX_SAVED_ROSTER_CHARACTERS ? savedList(raw) : null;
  if (!list) return { people: [], damaged: true };
  const people = uniqueById(list.map(toPerson));
  return { people, damaged: people.length !== list.length };
}

export function serializeRoster(people: readonly Person[]): string {
  const clean = people.map(({ id, displayName, trained }) => ({ id, displayName, trained }));
  return JSON.stringify({ version: ROSTER_FORMAT_VERSION, people: clean });
}
