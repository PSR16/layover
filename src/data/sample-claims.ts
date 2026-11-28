/**
 * Sample claimants (spec 3 R8, R33) so every slot state can be seen: one slot partly filled and
 * one full. The people are made up, their IDs start with `sample-`, and every claim built from
 * them is sample data. They are never saved and a person cannot release them. Plain data.
 */
import type { Claim, Person } from '../lib/patrol-types.ts';

export const SAMPLE_PERSON_PREFIX = 'sample-';

export const SAMPLE_PEOPLE: Person[] = [
  { id: 'sample-person-1', displayName: 'Sample volunteer A', trained: true },
  { id: 'sample-person-2', displayName: 'Sample volunteer B', trained: false },
];

/** Which sample person holds a place on which route's slot for tonight. */
const SAMPLE_HOLDS = [
  { routeId: 'lakefront-south', personId: 'sample-person-1' },
  { routeId: 'museum-campus', personId: 'sample-person-2' },
];

/** The sample claims for the night that counts as tonight. Slot IDs are `routeId:nightOf`. */
export function sampleClaimsFor(tonight: string): Claim[] {
  return SAMPLE_HOLDS.map(({ routeId, personId }) => ({
    slotId: `${routeId}:${tonight}`,
    personId,
    claimedAt: `${tonight}T12:00:00.000Z`,
  }));
}

export function isSamplePerson(personId: string): boolean {
  return personId.startsWith(SAMPLE_PERSON_PREFIX);
}
