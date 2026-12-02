/**
 * Demo people and the plan to load or clear their claims (spec 4 R25). Demo people have IDs that
 * start with `demo-` (the claim store keeps these claims; it drops `sample-` ones) and are always
 * shown as sample data. The plan is a pure function over the slots and claims; the view applies it
 * through the ClaimStore, so capacity and overlap hold. Pure, no DOM, network or storage.
 */
import { applyClaim } from './claim-rules.ts';
import type { Claim, Person, Slot } from './patrol-types.ts';
import { hasEnded } from './slot-state.ts';

export const DEMO_PERSON_PREFIX = 'demo-';
/** Mirrors `SAMPLE_PERSON_PREFIX` in `data/sample-claims.ts` (a test keeps them equal). */
export const SAMPLE_ID_PREFIX = 'sample-';

/** Invented first names. The first two start as trained so both states show. */
export const DEMO_PEOPLE: readonly Person[] = [
  { id: 'demo-1', displayName: 'Mara', trained: true },
  { id: 'demo-2', displayName: 'Teo', trained: false },
  { id: 'demo-3', displayName: 'Ines', trained: true },
  { id: 'demo-4', displayName: 'Jonah', trained: false },
  { id: 'demo-5', displayName: 'Priya', trained: false },
];

export function isDemoPerson(personId: string): boolean {
  return personId.startsWith(DEMO_PERSON_PREFIX);
}

/** Demo and sample people are both sample data. */
export function isSamplePersonId(personId: string): boolean {
  return isDemoPerson(personId) || personId.startsWith(SAMPLE_ID_PREFIX);
}

export interface DemoPlanInput {
  slots: readonly Slot[];
  claims: readonly Claim[];
  now: Date;
  /** Defaults to `DEMO_PEOPLE`. Pass the roster's people to keep their Trained flags. */
  people?: readonly Person[];
}

function compareSlots(first: Slot, second: Slot): number {
  if (first.startsAt !== second.startsAt) return first.startsAt < second.startsAt ? -1 : 1;
  if (first.id === second.id) return 0;
  return first.id < second.id ? -1 : 1;
}

/**
 * The claims to add. Each open slot, in start order, gets at most one demo person (people are
 * tried in turn, starting after the one used last). If any demo claim exists the plan is empty, so
 * loading twice equals loading once.
 */
export function planDemoClaims(input: DemoPlanInput): Claim[] {
  const people = input.people ?? DEMO_PEOPLE;
  if (input.claims.some((claim) => isDemoPerson(claim.personId))) return [];
  const slotsById = new Map(input.slots.map((slot) => [slot.id, slot]));
  const open = input.slots
    .filter((slot) => !slot.cancelledAt && !hasEnded(slot, input.now))
    .sort(compareSlots);
  let working: Claim[] = [...input.claims];
  const added: Claim[] = [];
  let turn = 0;
  for (const slot of open) {
    for (let offset = 0; offset < people.length; offset += 1) {
      const person = people[(turn + offset) % people.length];
      const outcome = applyClaim(working, slot, person, { now: input.now, slotsById });
      if (outcome.result.status !== 'claimed') continue;
      working = outcome.claims;
      added.push(outcome.result.claim);
      turn = (turn + offset + 1) % people.length;
      break;
    }
  }
  return added;
}

/** The claims to release: exactly those held by demo people. */
export function planDemoClear(claims: readonly Claim[]): Claim[] {
  return claims.filter((claim) => isDemoPerson(claim.personId));
}
