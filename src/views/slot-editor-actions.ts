/**
 * What the slot form and the slot lines do (spec 4 R16 to R21): create, edit, cancel and restore
 * through the `SlotStore`, then say what happened, close the form and move focus. A refusal stays
 * on the form beside the field it belongs to, with focus on the first bad field. The store
 * decides every rule; this module only translates its answer. Claims are never touched (R21).
 */
import type { AppContext } from '../context.ts';
import { slotPostedAnnouncement, slotRefusalText } from '../lib/patrol-copy.ts';
import type { OrgSlotLine } from '../lib/org-routes-model.ts';
import type { Slot, SlotChangeResult } from '../lib/patrol-types.ts';
import {
  changeFromValues,
  draftFromValues,
  errorsFor,
  firstBadField,
  focusKeyForField,
  type EditorValues,
} from '../lib/slot-editor-model.ts';
import {
  slotCancelledAnnouncement,
  slotChangedAnnouncement,
  slotRestoredAnnouncement,
} from '../lib/slot-editor-copy.ts';
import { formatWindow } from '../lib/slot-windows.ts';
import type { EditorTarget, OrgUi } from './org-ui.ts';

export interface EditorHost {
  context: AppContext;
  orgUi: OrgUi;
  /** Says a result in the section's polite live region. */
  announce: (text: string) => void;
}

function clockNow(host: EditorHost): Date {
  return host.context.now?.() ?? new Date();
}

/** A slot from the sample source has no saved copy yet. Keep one so it can be changed (R7). */
async function ensureKept(host: EditorHost, slot: Slot): Promise<void> {
  if (slot.source !== 'coordinator') await host.context.slotStore?.adopt?.(slot, clockNow(host));
}

function windowOf(host: EditorHost, slot: Slot): string {
  return formatWindow(slot.startsAt, slot.endsAt, host.context.city.timeZone);
}

function showRefusal(host: EditorHost, result: SlotChangeResult): void {
  const errors = errorsFor(result);
  const field = firstBadField(errors);
  if (field) host.orgUi.requestFocus(focusKeyForField(field));
  host.orgUi.update({ errors });
}

function runSave(host: EditorHost, target: EditorTarget): Promise<SlotChangeResult> {
  const store = host.context.slotStore;
  const now = clockNow(host);
  if (!store) return Promise.resolve({ status: 'storage-failed' });
  if (target.mode === 'add')
    return store.create(draftFromValues(target.routeId, target.values), now);
  const line = target.line as OrgSlotLine;
  return ensureKept(host, line.slot).then(() =>
    store.update(line.id, changeFromValues(target.initial, target.values), now),
  );
}

function saved(host: EditorHost, target: EditorTarget, slot: Slot): void {
  const text = windowOf(host, slot);
  host.orgUi.requestFocus(`edit:${slot.id}`);
  host.orgUi.close();
  host.announce(
    target.mode === 'add'
      ? slotPostedAnnouncement(target.routeName, text)
      : slotChangedAnnouncement(target.routeName, text),
  );
}

/** Saves the form. `values` are what the fields held when the person submitted. */
export async function submitEditor(host: EditorHost, values: EditorValues): Promise<void> {
  const first = host.orgUi.editor();
  if (!first) return;
  const target = { ...first, values };
  host.orgUi.update({ values, errors: {} });
  const result = await runSave(host, target);
  if (result.status === 'saved') saved(host, target, result.slot);
  else showRefusal(host, result);
}

/** Soft cancel: no dialog, the slot stays and shows "Restore slot" in place (R19). */
export async function cancelLine(host: EditorHost, line: OrgSlotLine): Promise<void> {
  const store = host.context.slotStore;
  if (!store) return;
  await ensureKept(host, line.slot);
  const result = await store.cancel(line.id, clockNow(host));
  if (result.status !== 'saved') return showRefusal(host, result);
  host.orgUi.requestFocus(`restore:${line.id}`);
  host.orgUi.close();
  host.announce(slotCancelledAnnouncement(line.routeName, line.windowText));
}

export async function restoreLine(host: EditorHost, line: OrgSlotLine): Promise<void> {
  const result = await host.context.slotStore?.restore(line.id, clockNow(host));
  if (result?.status !== 'saved') {
    host.orgUi.requestFocus(`restore:${line.id}`);
    host.orgUi.setLineNotice(line.id, slotRefusalText(result?.status ?? 'storage-failed'));
    return;
  }
  host.orgUi.setLineNotice(line.id, null);
  host.orgUi.requestFocus(`edit:${line.id}`);
  host.announce(slotRestoredAnnouncement(line.routeName, line.windowText));
}
