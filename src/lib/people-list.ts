/**
 * The People list (spec 4 R24): one row per person who holds a claim on the night, with the
 * Trained flag and slot lines. People are keyed by ID, never by name. Names are cut to the
 * 40 character rule and rendered as text by the view. Pure, no DOM, network or storage.
 */
import { UNKNOWN_PERSON_NAME } from './patrol-copy.ts';
import type { Claim, Person, Slot } from './patrol-types.ts';
import { isSamplePersonId } from './demo-seed.ts';
import { validateName } from './person.ts';

export interface PersonSlotLine {
  slotId: string;
  routeId: string;
  startsAt: string;
  endsAt: string;
}

export interface PersonRow {
  personId: string;
  name: string;
  trained: boolean;
  /** Demo and sample people. */
  sample: boolean;
  slots: PersonSlotLine[];
}

export interface PeopleInput {
  claims: readonly Claim[];
  slotsById: ReadonlyMap<string, Slot>;
  /** This device's person, if saved. */
  person: Person | null;
  /** Demo and sample people with their flags. */
  roster: readonly Person[];
  nightOf: string;
}

function knownPeople(input: PeopleInput): Map<string, Person> {
  const known = new Map<string, Person>();
  for (const entry of input.roster) known.set(entry.id, entry);
  if (input.person) known.set(input.person.id, input.person);
  return known;
}

function displayName(person: Person | undefined): string {
  const check = validateName(person?.displayName);
  return check.valid ? check.name : UNKNOWN_PERSON_NAME;
}

function lineOf(slot: Slot): PersonSlotLine {
  return {
    slotId: slot.id,
    routeId: slot.routeId,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
  };
}

function compareLines(first: PersonSlotLine, second: PersonSlotLine): number {
  if (first.startsAt !== second.startsAt) return first.startsAt < second.startsAt ? -1 : 1;
  if (first.slotId === second.slotId) return 0;
  return first.slotId < second.slotId ? -1 : 1;
}

function groupByPerson(input: PeopleInput): Map<string, PersonSlotLine[]> {
  const lines = new Map<string, PersonSlotLine[]>();
  for (const claim of input.claims) {
    const slot = input.slotsById.get(claim.slotId);
    if (!slot || slot.nightOf !== input.nightOf) continue;
    const own = lines.get(claim.personId) ?? [];
    if (!own.some((line) => line.slotId === slot.id)) own.push(lineOf(slot));
    lines.set(claim.personId, own);
  }
  return lines;
}

function compareRows(first: PersonRow, second: PersonRow): number {
  const byStart = compareLines(first.slots[0], second.slots[0]);
  if (byStart !== 0) return byStart;
  if (first.personId === second.personId) return 0;
  return first.personId < second.personId ? -1 : 1;
}

export function buildPeople(input: PeopleInput): PersonRow[] {
  const known = knownPeople(input);
  const rows: PersonRow[] = [];
  for (const [personId, lines] of groupByPerson(input)) {
    const person = known.get(personId);
    rows.push({
      personId,
      name: displayName(person),
      trained: person?.trained === true,
      sample: isSamplePersonId(personId),
      slots: lines.sort(compareLines),
    });
  }
  return rows.sort(compareRows);
}
