/**
 * Every sentence of the slot flow (spec 3 design section 8). Kept in one place so a test can
 * scan all of it: no touch wording outside the safety line, no banned words, no exclamation
 * marks (ux.md). Functions take already formatted times so this file stays pure.
 */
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

export const REPLAY_NIGHT_SLOTS = 'Slots are offered for tonight and the next two nights only.';
export const ROUTE_NOT_RATED = 'Not rated: no building data for this route yet.';
export const ROUTE_FULLY_STAFFED = 'Fully staffed';
export const ROUTE_NO_SLOTS = 'No slots posted';
export const ROUTE_ENDED = 'Patrol ended';
export const REPLAY_NIGHT_LABEL = 'Replay night';
export const ROUTES_HEADING = 'Routes';
export const SHOW_PLACES = 'Show places';
export const HIDE_PLACES = 'Hide places';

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
    REPLAY_NIGHT_SLOTS,
    ROUTE_NOT_RATED,
    ROUTE_FULLY_STAFFED,
    ROUTE_NO_SLOTS,
    ROUTE_ENDED,
  ];
}
/** Everything that is plain text above, for scans. Functions are called with sample values. */
export function allPatrolCopy(): string[] {
  return [...labelsAndButtons(), ...statesAndRefusals(), ...sampleSentences()];
}
