/**
 * The claim flow of the routes section (spec 3 R24, R37, R38). One tap on "Claim slot" claims
 * when a name is saved. Without one, the same row opens the name step and the claim follows its
 * button. After a claim the row shows "Claimed", focus moves to the new boarding pass and the
 * live region says so. Any other result keeps the list as it is, refreshes the claims and says
 * why. Release and undo are in routes-release.ts.
 */
import { claimedAnnouncement } from '../lib/patrol-copy.ts';
import { describeSlot, refusalText } from '../lib/claim-message.ts';
import type { ClaimResult, Person, Slot } from '../lib/patrol-types.ts';
import { noteDamage } from './routes-notices.ts';
import type { Drawing } from './routes-state.ts';
export function findSlot(drawing: Drawing, slotId: string): Slot | null {
  const { slots, night } = drawing.state;
  const slot = slots?.slots.find((entry) => entry.id === slotId);
  return slot && slot.nightOf === night?.nightOf ? slot : null;
}
export function announce(drawing: Drawing, message: string): void {
  drawing.state.live.textContent = message;
}
/** Re-reads the claims for the chosen night. A failed read keeps what is on screen. */
export async function refreshClaims(drawing: Drawing): Promise<void> {
  const { claimStore } = drawing.context;
  const { night } = drawing.state;
  if (!claimStore || !night) return;
  try {
    const claims = await claimStore.list(night.nightOf);
    noteDamage(drawing.state, drawing.context);
    if (!drawing.state.stopped && drawing.state.night?.nightOf === night.nightOf) {
      drawing.state.claims = claims;
    }
  } catch {
    // Keep the claims already shown.
  }
}
export function lookupOf(drawing: Drawing) {
  const { state, context } = drawing;
  return {
    slots: state.slots?.slots ?? [],
    routes: state.slots?.routes ?? [],
    timeZone: context.city.timeZone,
  };
}
export function showClaimed(drawing: Drawing, slot: Slot): void {
  const what = describeSlot(lookupOf(drawing), slot.id);
  drawing.state.notice = null;
  drawing.state.focus = [{ kind: 'pass', id: slot.id }];
  announce(drawing, what ? claimedAnnouncement(what.routeName, what.windowText) : 'Claimed.');
}
function showRefusal(drawing: Drawing, slot: Slot, refusal: string | null): void {
  drawing.state.notice = refusal ? { routeId: slot.routeId, text: refusal } : null;
  drawing.state.focus = [
    { kind: 'claim', id: slot.id },
    { kind: 'route', id: slot.routeId },
  ];
  announce(drawing, refusal ?? '');
}
function showResult(drawing: Drawing, slot: Slot, result: ClaimResult): void {
  if (result.status === 'claimed') showClaimed(drawing, slot);
  else showRefusal(drawing, slot, refusalText(result, lookupOf(drawing)));
}
async function runClaim(drawing: Drawing, slot: Slot, person: Person): Promise<void> {
  const { claimStore, now } = drawing.context;
  if (!claimStore) return;
  const result = await claimStore.claim(slot, person, now?.() ?? new Date());
  if (drawing.state.stopped) return;
  drawing.state.nameStep = null;
  await refreshClaims(drawing);
  showResult(drawing, slot, result);
  drawing.redraw();
}
/** "Claim slot" was pressed on a slot row. */
export function startClaim(drawing: Drawing, slotId: string): void {
  const slot = findSlot(drawing, slotId);
  if (!slot) return;
  const person = drawing.context.personStore?.get() ?? null;
  drawing.state.notice = null;
  drawing.state.released = null;
  if (person) {
    void runClaim(drawing, slot, person);
    return;
  }
  drawing.state.nameStep = { slotId, draft: '', trained: false, error: null };
  drawing.state.focus = [{ kind: 'name', id: slotId }];
  drawing.redraw();
}
/** The name step was submitted: save the person, then claim. A bad name stays in the step. */
export function submitName(drawing: Drawing, slotId: string, name: string, trained: boolean) {
  const slot = findSlot(drawing, slotId);
  const { personStore } = drawing.context;
  if (!slot || !personStore) return;
  const saved = personStore.save(name, trained);
  if (!saved.saved) {
    drawing.state.nameStep = { slotId, draft: name, trained, error: saved.reason };
    drawing.state.focus = [{ kind: 'name', id: slotId }];
    drawing.redraw();
    return;
  }
  void runClaim(drawing, slot, saved.person);
}
/** Escape in the name step: close it and put focus back on the button. */
export function cancelName(drawing: Drawing, slotId: string): void {
  drawing.state.nameStep = null;
  drawing.state.focus = [{ kind: 'claim', id: slotId }];
  drawing.redraw();
}
