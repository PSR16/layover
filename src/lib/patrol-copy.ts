/**
 * Every sentence of the slot flow (spec 3 design section 8). Kept in one place so a test can
 * scan all of it: no touch wording outside the safety line, no banned words, no exclamation
 * marks (ux.md). Functions take already formatted times so this file stays pure.
 */
import { slotEditorCopy } from './slot-editor-copy.ts';

export const TRAINED_LABEL = 'Trained';
export const SAMPLE_LABEL = 'Sample data';
export const SURGE_LABEL = 'Extra patrol';

export const CLAIM_BUTTON = 'Claim slot';
export const RELEASE_BUTTON = 'Release slot';
export const UNDO_BUTTON = 'Undo';
export const RETRY_BUTTON = 'Retry';

export const NAME_FIELD_LABEL = 'Your name';
export const BOARDING_PASSES_HEADING = 'My boarding passes';
export const DETAILS_LABEL = 'Details';
/** The name step's fold says what it holds, so two folds in one row never share a word. */
export const NAME_STEP_FOLD_LABEL = 'Trained member?';
/** The two other Details controls say what they open, so no screen repeats the bare word. */
export const PERSON_DETAILS_LABEL = 'Your details';
export const NIGHT_DETAILS_LABEL = 'Night details';
/** The name of a slot's Details control: what it opens, so no two share a name (spec 4 R20). */
export function slotDetailsName(routeName: string, windowText: string, surge: boolean): string {
  const route = surge ? `${routeName}, extra patrol` : routeName;
  return `Slot details, ${route}, ${windowText}`;
}

export const LOADING_SLOTS = 'Loading slots.';
export const NO_SLOTS_POSTED = 'No slots posted for this night. Check back later.';
export const ALL_SLOTS_FULL = 'All slots are filled. Check back later.';
export const ALL_SLOTS_ENDED = "Tonight's patrols have ended.";
export const SLOTS_LOAD_FAILED = 'Could not load slots. Showing none. Retry.';
export const SLOTS_LOAD_FAILED_KEPT = 'Could not load slots. Showing the last list. Retry.';

export const SLOTS_PARTIAL = 'Some slots could not be loaded. Retry.';
export const CLAIM_FULL = 'This slot was just filled. Pick another.';
export const CLAIM_ENDED = 'This slot has ended.';
export const CLAIM_UNKNOWN = 'This slot is no longer listed. Pick another.';
export const CLAIM_NOT_SAVED = 'Could not save your claim. Try again.';
export const CLAIM_OVERLAP_UNKNOWN = 'You already have another slot at this time.';
export const CLAIMED_LABEL = 'Claimed';
export const PASS_START_LABEL = 'Start';
export const TRAINED_CHECKBOX_LABEL = 'Trained';
export const UNDO_FILLED = 'Someone else took this slot. Pick another.';
export const RELEASED = 'Released.';
export const SAVE_DETAILS_BUTTON = 'Save details';
export const DETAILS_SAVED = 'Saved.';
export const NAME_REQUIRED = 'Enter a name.';
export const NAME_TOO_LONG = 'Use 40 characters or fewer.';

export const CLAIMS_DAMAGED = 'Saved claims could not be read. Starting empty.';
export const CLAIMS_NOT_PERSISTENT = 'Claims are not saved on this device.';
export const CLAIMS_DEVICE_ONLY = 'Claims are saved on this device only.';

export const ROUTE_NOT_RATED = 'Not rated: no building data for this route yet.';
export const ROUTE_FROM_TONIGHT = "Rated from tonight's conditions.";
export const ROUTE_FULLY_STAFFED = 'Fully staffed';
export const ROUTE_NO_SLOTS = 'No slots posted';
export const ROUTE_ENDED = 'Patrol ended';
export const REPLAY_NIGHT_LABEL = 'Replay night';
export const ROUTES_HEADING = 'Routes';
export const SHOW_PLACES = 'Show places';
export const HIDE_PLACES = 'Hide places';

export const CLAIM_CANCELLED = 'This slot was cancelled.';
export const PASS_CANCELLED = 'This patrol was cancelled.';
export const CANCELLED_LABEL = 'Cancelled';
export const ENDED_LABEL = 'Ended';
export const POST_SLOT_BUTTON = 'Post slot';
export const CANCEL_SLOT_BUTTON = 'Cancel slot';
export const RESTORE_SLOT_BUTTON = 'Restore slot';
export const SLOT_DUPLICATE = 'This slot is already posted.';
export const SLOT_ENDED = 'This slot has ended.';
export const SLOT_NOT_FOUND = 'This slot is no longer listed.';
export const SLOT_NOT_SAVED = 'Could not save the slot. Try again.';
export const SLOT_TIME_HELD =
  'People hold this slot. Cancel it and post a new one, or change the number needed.';
export const SLOT_START_INVALID = 'Start time: enter a time like 05:45.';
export const SLOT_END_INVALID = 'End time: enter a time like 07:15.';
export const SLOT_END_BEFORE_START = 'End time: choose a time after the start.';
export const SLOT_TOO_SHORT = 'Window: use at least 15 minutes.';
export const SLOT_TOO_LONG = 'Window: use 4 hours or less.';
export const SLOT_NEEDED_INVALID = 'People needed: enter a whole number from 1 to 20.';
export const SLOT_WINDOW_PASSED = 'Window: this time has already passed.';
export const SLOTS_TONIGHT_ONLY = 'Slots are offered for tonight only.';
export const SLOTS_DAMAGED = 'Saved slots could not be read. Starting empty.';
export const SLOTS_NOT_PERSISTENT = 'Slots are not saved on this device.';
export const POST_EXTRA_PATROL_BUTTON = 'Post extra patrol';
export const LOAD_DEMO_BUTTON = 'Load demo claims';
export const CLEAR_DEMO_BUTTON = 'Clear demo claims';
export const UNKNOWN_PERSON_NAME = 'Volunteer';
export const GAPS_HEADING = 'Coverage gaps';
export const ADD_SLOT_BUTTON = 'Add slot';
export const GAP_NO_SLOT = 'No slot posted';
export const GAP_NO_VOLUNTEER = 'No volunteer';
export const GAPS_NONE = 'No gaps tonight. Every route has someone.';
export const DEMO_DEVICE_LINE =
  'Demo: this device is both coordinator and volunteer. Slots and claims are saved on this device.';
/** The "N more needed" sentence of a short slot (spec 4 R14). A staffing number, not a bird count. */
export function moreNeeded(count: number): string {
  return `${count} more needed`;
}
/** Extra-patrol suggestion (spec 4 R23). Only the risk word, the route and the window. */
export function surgeSuggestionSentence(routeName: string, windowText: string): string {
  return `Tonight is rated high. Extra patrol for ${routeName}, ${windowText}.`;
}
export function slotPostedAnnouncement(routeName: string, windowText: string): string {
  return `Posted slot for ${routeName}, ${windowText}.`;
}
export function neededBelowClaims(count: number): string {
  const holders = count === 1 ? '1 person holds' : `${count} people hold`;
  return `${holders} this slot. Choose ${count} or more.`;
}
export function cancelledHeld(count: number): string {
  const holders = count === 1 ? '1 person holds' : `${count} people hold`;
  return `${holders} this slot. They see it as cancelled.`;
}
/** The sentence for a slot change that did not save and has no reason of its own. */
export function slotRefusalText(status: string): string {
  const texts: Record<string, string> = {
    duplicate: SLOT_DUPLICATE,
    ended: SLOT_ENDED,
    'has-claims': SLOT_TIME_HELD,
    'not-found': SLOT_NOT_FOUND,
    'storage-failed': SLOT_NOT_SAVED,
  };
  return texts[status] ?? SLOT_NOT_SAVED;
}
export function overlapMessage(routeName: string, windowText: string): string {
  return `You already have ${routeName}, ${windowText}.`;
}

export function claimedAnnouncement(routeName: string, windowText: string): string {
  return `Claimed ${routeName}, ${windowText}.`;
}

export function releasedAnnouncement(routeName: string, windowText: string): string {
  return `Released ${routeName}, ${windowText}.`;
}

/** A staffing count, not a bird count (R30). */
export function filledCount(filled: number, needed: number): string {
  return `${filled} of ${needed} filled`;
}

function sampleSentences(): string[] {
  return [
    overlapMessage('Lakefront south', '5:45 to 7:15'),
    claimedAnnouncement('Lakefront south', '5:45 to 7:15'),
    releasedAnnouncement('Lakefront south', '5:45 to 7:15'),
    filledCount(1, 2),
  ];
}
function labelsAndButtons(): string[] {
  return [
    TRAINED_LABEL,
    SAMPLE_LABEL,
    SURGE_LABEL,
    CLAIM_BUTTON,
    RELEASE_BUTTON,
    UNDO_BUTTON,
    RETRY_BUTTON,
    SAVE_DETAILS_BUTTON,
    NAME_FIELD_LABEL,
    BOARDING_PASSES_HEADING,
    DETAILS_LABEL,
    NAME_STEP_FOLD_LABEL,
    CLAIMED_LABEL,
    PASS_START_LABEL,
    ROUTES_HEADING,
    SHOW_PLACES,
    HIDE_PLACES,
    REPLAY_NIGHT_LABEL,
  ];
}
function statesAndRefusals(): string[] {
  return [
    LOADING_SLOTS,
    NO_SLOTS_POSTED,
    ALL_SLOTS_FULL,
    ALL_SLOTS_ENDED,
    SLOTS_LOAD_FAILED,
    SLOTS_LOAD_FAILED_KEPT,
    SLOTS_PARTIAL,
    CLAIM_FULL,
    CLAIM_ENDED,
    CLAIM_UNKNOWN,
    CLAIM_NOT_SAVED,
    CLAIM_OVERLAP_UNKNOWN,
    UNDO_FILLED,
    RELEASED,
    DETAILS_SAVED,
    CLAIMS_DAMAGED,
    CLAIMS_NOT_PERSISTENT,
    CLAIMS_DEVICE_ONLY,
    ROUTE_NOT_RATED,
    ROUTE_FROM_TONIGHT,
    ROUTE_FULLY_STAFFED,
    ROUTE_NO_SLOTS,
    ROUTE_ENDED,
  ];
}
function coordinatorSentences(): string[] {
  return [
    CLAIM_CANCELLED,
    PASS_CANCELLED,
    CANCELLED_LABEL,
    ENDED_LABEL,
    POST_SLOT_BUTTON,
    CANCEL_SLOT_BUTTON,
    RESTORE_SLOT_BUTTON,
    SLOT_DUPLICATE,
    SLOT_ENDED,
    SLOT_NOT_FOUND,
    SLOT_NOT_SAVED,
    SLOT_TIME_HELD,
    SLOT_START_INVALID,
    SLOT_END_INVALID,
    SLOT_END_BEFORE_START,
    SLOT_TOO_SHORT,
    SLOT_TOO_LONG,
    SLOT_NEEDED_INVALID,
    SLOT_WINDOW_PASSED,
    SLOTS_TONIGHT_ONLY,
    SLOTS_DAMAGED,
    SLOTS_NOT_PERSISTENT,
    neededBelowClaims(1),
    neededBelowClaims(2),
    cancelledHeld(1),
    cancelledHeld(2),
    POST_EXTRA_PATROL_BUTTON,
    LOAD_DEMO_BUTTON,
    CLEAR_DEMO_BUTTON,
    UNKNOWN_PERSON_NAME,
    surgeSuggestionSentence('Lakefront south', '5:45 to 7:15'),
  ];
}

function gapSentences(): string[] {
  return [
    GAPS_HEADING,
    ADD_SLOT_BUTTON,
    GAP_NO_SLOT,
    GAP_NO_VOLUNTEER,
    GAPS_NONE,
    DEMO_DEVICE_LINE,
    moreNeeded(1),
    moreNeeded(2),
    slotPostedAnnouncement('Lakefront south', '5:45 to 7:15'),
  ];
}

/** Everything that is plain text above, for scans. Functions are called with sample values. */
export function allPatrolCopy(): string[] {
  return [
    ...labelsAndButtons(),
    ...statesAndRefusals(),
    ...sampleSentences(),
    ...coordinatorSentences(),
    ...gapSentences(),
    ...slotEditorCopy(),
  ];
}
