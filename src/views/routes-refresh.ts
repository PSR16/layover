/**
 * The slot store changed, here or in another tab (spec 4 R7). Unlike a night change this keeps
 * what is on screen, so focus, an open name step and the places lists stay put. It redraws only
 * when the slots or claims differ, and says so when a pass the person holds was cancelled.
 */
import type { LoadedSlots } from '../api/slot-sources.ts';
import { PASS_CANCELLED } from '../lib/patrol-copy.ts';
import type { Claim } from '../lib/patrol-types.ts';
import type { Drawing, State } from './routes-state.ts';

const differs = (first: unknown, second: unknown) =>
  JSON.stringify(first) !== JSON.stringify(second);

function newlyCancelledHeld(before: LoadedSlots, after: LoadedSlots, held: Set<string>): boolean {
  const was = new Set(before.slots.filter((slot) => slot.cancelledAt).map((slot) => slot.id));
  return after.slots.some((slot) => slot.cancelledAt && !was.has(slot.id) && held.has(slot.id));
}

/** A name step on a slot that is gone or cancelled has nothing left to claim. */
function dropStaleNameStep(state: State, slots: LoadedSlots): void {
  const step = state.nameStep;
  if (step && !slots.slots.some((slot) => slot.id === step.slotId && !slot.cancelledAt)) {
    state.nameStep = null;
  }
}

function announceCancelled(drawing: Drawing, before: LoadedSlots, after: LoadedSlots): void {
  const person = drawing.context.personStore?.get();
  if (!person) return;
  const held = new Set(
    drawing.state.claims
      .filter((claim) => claim.personId === person.id)
      .map((claim) => claim.slotId),
  );
  if (newlyCancelledHeld(before, after, held)) drawing.state.live.textContent = PASS_CANCELLED;
}

async function readAll(drawing: Drawing, nightOf: string) {
  const { loadSlots, claimStore } = drawing.context;
  const read = (): Promise<Claim[] | null> =>
    claimStore ? claimStore.list(nightOf).catch(() => null) : Promise.resolve(null);
  return Promise.all([loadSlots?.(nightOf).catch(() => null) ?? Promise.resolve(null), read()]);
}

function apply(drawing: Drawing, slots: LoadedSlots, claims: Claim[] | null): void {
  const { state } = drawing;
  const before = state.slots as LoadedSlots;
  const unchanged = !differs(before, slots) && (!claims || !differs(claims, state.claims));
  if (claims) state.claims = claims;
  if (unchanged) return;
  state.slots = slots;
  dropStaleNameStep(state, slots);
  announceCancelled(drawing, before, slots);
  drawing.redraw();
}

export async function refreshSlots(drawing: Drawing): Promise<void> {
  const { state } = drawing;
  if (!drawing.context.loadSlots || !state.night || !state.slots || state.stopped) return;
  state.request += 1;
  const mine = state.request;
  const [slots, claims] = await readAll(drawing, state.night.nightOf);
  if (mine !== state.request || state.stopped || !slots) return;
  apply(drawing, slots, claims);
}
