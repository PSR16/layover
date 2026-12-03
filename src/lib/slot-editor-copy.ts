/**
 * Sentences and labels of the slot editor and the org routes list (spec 4 R16 to R20). Kept apart
 * from `patrol-copy.ts` (file size) and included in `allPatrolCopy()` so the copy scan covers them.
 */
export const START_LABEL = 'Start';
export const END_LABEL = 'End';
export const NEEDED_LABEL = 'People needed';
export const SAVE_CHANGES_BUTTON = 'Save changes';
export const CLOSE_BUTTON = 'Close';
export const EDIT_SLOT_BUTTON = 'Edit slot';
export const OPEN_LABEL = 'Open';
export const FULL_LABEL = 'Full';
export const NO_SLOTS_TONIGHT = 'No slots posted tonight. Add one under a route.';

export function newSlotLegend(routeName: string): string {
  return `New slot for ${routeName}`;
}
export function editSlotLegend(routeName: string, windowText: string): string {
  return `Edit slot: ${routeName}, ${windowText}`;
}
/** The accessible name of a per-slot control, so no two controls share a name (R20). */
export function slotControlName(verb: string, routeName: string, windowText: string): string {
  return `${verb}: ${routeName}, ${windowText}`;
}
export function slotChangedAnnouncement(routeName: string, windowText: string): string {
  return `Saved slot for ${routeName}, ${windowText}.`;
}
export function slotCancelledAnnouncement(routeName: string, windowText: string): string {
  return `Cancelled slot for ${routeName}, ${windowText}.`;
}
export function slotRestoredAnnouncement(routeName: string, windowText: string): string {
  return `Restored slot for ${routeName}, ${windowText}.`;
}

export function slotEditorCopy(): string[] {
  return [
    START_LABEL,
    END_LABEL,
    NEEDED_LABEL,
    SAVE_CHANGES_BUTTON,
    CLOSE_BUTTON,
    EDIT_SLOT_BUTTON,
    OPEN_LABEL,
    FULL_LABEL,
    NO_SLOTS_TONIGHT,
    newSlotLegend('Lakefront south'),
    editSlotLegend('Lakefront south', '5:45 to 7:15'),
    slotControlName('Cancel slot', 'Lakefront south', '5:45 to 7:15'),
    slotChangedAnnouncement('Lakefront south', '5:45 to 7:15'),
    slotCancelledAnnouncement('Lakefront south', '5:45 to 7:15'),
    slotRestoredAnnouncement('Lakefront south', '5:45 to 7:15'),
  ];
}
/** Both sections show a Retry button when slots fail to load, so each one is named (R28). */
export const RETRY_GAPS_NAME = 'Retry loading coverage gaps';
export const RETRY_ROUTES_NAME = 'Retry loading routes';
