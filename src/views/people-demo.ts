/**
 * "Load demo claims" and "Clear demo claims" (spec 4 R25). Loading adds the demo people to the
 * roster, then claims each planned slot through the ClaimStore, so capacity and overlap hold.
 * Clearing releases exactly the demo claims, then empties the roster. Both are safe to repeat.
 */
import type { AppContext } from '../context.ts';
import { isDemoPerson, planDemoClaims, planDemoClear } from '../lib/demo-seed.ts';
import type { Claim, Person, Slot } from '../lib/patrol-types.ts';
export interface DemoOutcome {
  /** Claims that were saved. */
  claimed: number;
}
async function claimOne(
  context: AppContext,
  entry: Claim,
  slotsById: ReadonlyMap<string, Slot>,
  people: readonly Person[],
): Promise<boolean> {
  const slot = slotsById.get(entry.slotId);
  const person = people.find((candidate) => candidate.id === entry.personId);
  if (!slot || !person) return false;
  const result = await context.claimStore?.claim(slot, person, context.now?.() ?? new Date());
  return result?.status === 'claimed';
}
async function claimPlanned(
  context: AppContext,
  plan: readonly Claim[],
  slots: readonly Slot[],
  people: readonly Person[],
): Promise<number> {
  const slotsById = new Map(slots.map((slot) => [slot.id, slot]));
  let claimed = 0;
  for (const entry of plan) {
    if (await claimOne(context, entry, slotsById, people)) claimed += 1;
  }
  return claimed;
}
export async function loadDemoClaims(
  context: AppContext,
  slots: readonly Slot[],
  claims: readonly Claim[],
): Promise<DemoOutcome> {
  if (!context.claimStore || !context.rosterStore) return { claimed: 0 };
  const now = context.now?.() ?? new Date();
  const people: Person[] = context.rosterStore.addDemoPeople();
  const plan = planDemoClaims({ slots, claims, now, people });
  return { claimed: await claimPlanned(context, plan, slots, people) };
}
export async function clearDemoClaims(
  context: AppContext,
  claims: readonly Claim[],
): Promise<void> {
  const { claimStore, rosterStore } = context;
  if (!claimStore || !rosterStore) return;
  for (const entry of planDemoClear(claims)) {
    await claimStore.release(entry.slotId, entry.personId);
  }
  rosterStore.clear();
}
export function hasDemo(claims: readonly Claim[], rosterSize: number): boolean {
  return rosterSize > 0 || claims.some((claim) => isDemoPerson(claim.personId));
}
