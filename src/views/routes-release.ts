/**
 * Release and undo (spec 3 R15, R16). "Release slot" acts at once, with no confirmation, because
 * Undo is one tap away. The pass is replaced in place by "Released." and an Undo button, and focus
 * moves to that button. Undo claims the slot again through the same store call as any claim, so a
 * slot that filled meanwhile (or ended, or now overlaps) says so and stays as it is.
 */
import { passPosition } from '../lib/passes.ts';
import { describeSlot, refusalText } from '../lib/claim-message.ts';
import {
  CLAIM_NOT_SAVED,
  RELEASED,
  UNDO_FILLED,
  releasedAnnouncement,
} from '../lib/patrol-copy.ts';
import type { ClaimResult, Person, Slot } from '../lib/patrol-types.ts';
import { announce, findSlot, lookupOf, refreshClaims, showClaimed } from './routes-claim.ts';
import type { Drawing, State } from './routes-state.ts';
type Released = NonNullable<State['released']>;
function positionOf(drawing: Drawing, person: Person, slotId: string): number {
  const { state } = drawing;
  const held = { routes: state.slots?.routes ?? [], slots: state.slots?.slots ?? [] };
  return passPosition({ ...held, claims: state.claims, personId: person.id }, slotId);
}
function showReleased(drawing: Drawing, slotId: string, index: number): void {
  const what = describeSlot(lookupOf(drawing), slotId);
  const view = { slotId, routeName: what?.routeName ?? '', windowText: what?.windowText ?? '' };
  drawing.state.notice = null;
  drawing.state.released = { view: { ...view, failure: null }, index };
  drawing.state.focus = [{ kind: 'undo', id: slotId }];
  announce(drawing, what ? releasedAnnouncement(what.routeName, what.windowText) : RELEASED);
}
function showNotReleased(drawing: Drawing, slot: Slot): void {
  drawing.state.notice = { routeId: slot.routeId, text: CLAIM_NOT_SAVED };
  drawing.state.focus = [{ kind: 'release', id: slot.id }];
  announce(drawing, CLAIM_NOT_SAVED);
}
/** "Release slot" was pressed on a boarding pass. */
export async function releaseSlot(drawing: Drawing, slotId: string): Promise<void> {
  const { claimStore, personStore } = drawing.context;
  const slot = findSlot(drawing, slotId);
  const person = personStore?.get();
  if (!claimStore || !slot || !person) return;
  const index = positionOf(drawing, person, slotId);
  const result = await claimStore.release(slotId, person.id);
  if (drawing.state.stopped) return;
  await refreshClaims(drawing);
  if (result.status === 'storage-failed') showNotReleased(drawing, slot);
  else showReleased(drawing, slotId, index);
  drawing.redraw();
}
function failureText(drawing: Drawing, result: ClaimResult): string {
  if (result.status === 'full') return UNDO_FILLED;
  return refusalText(result, lookupOf(drawing)) ?? CLAIM_NOT_SAVED;
}
function showUndoFailed(drawing: Drawing, released: Released, text: string): void {
  const { view } = released;
  drawing.state.released = { ...released, view: { ...view, failure: text } };
  drawing.state.focus = [{ kind: 'released', id: view.slotId }];
  announce(drawing, text);
}
function tryClaimAgain(drawing: Drawing, slot: Slot | null, person: Person): Promise<ClaimResult> {
  const { claimStore, now } = drawing.context;
  if (!claimStore || !slot) return Promise.resolve({ status: 'unknown-slot' });
  return claimStore.claim(slot, person, now?.() ?? new Date());
}
function finishUndo(drawing: Drawing, released: Released, slot: Slot | null, result: ClaimResult) {
  if (slot && result.status === 'claimed') {
    drawing.state.released = null;
    showClaimed(drawing, slot);
  } else {
    showUndoFailed(drawing, released, failureText(drawing, result));
  }
  drawing.redraw();
}
/** "Undo" was pressed on a released pass. */
export async function undoRelease(drawing: Drawing): Promise<void> {
  const { released } = drawing.state;
  const person = drawing.context.personStore?.get();
  if (!drawing.context.claimStore || !released || !person) return;
  const slot = findSlot(drawing, released.view.slotId);
  const result = await tryClaimAgain(drawing, slot, person);
  if (drawing.state.stopped) return;
  await refreshClaims(drawing);
  finishUndo(drawing, released, slot, result);
}
