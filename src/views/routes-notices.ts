/**
 * The storage lines of the volunteer view (spec 3 R18, R19): saved claims that could not be read,
 * and claims or the person that are only kept in memory. Plain text, set with textContent.
 */
import type { AppContext } from '../context.ts';
import { CLAIMS_DAMAGED, CLAIMS_NOT_PERSISTENT } from '../lib/patrol-copy.ts';
import type { State } from './routes-state.ts';
/** Reads the one-time "damaged" flag after a read and keeps it for the session. */
export function noteDamage(state: State, context: AppContext): void {
  if (context.claimStore?.consumeDamageNotice?.()) state.damaged = true;
}
function notStoredOnDevice(context: AppContext): boolean {
  const { claimStore, personStore } = context;
  return claimStore?.isPersistent?.() === false || personStore?.isPersistent() === false;
}
export function noticeTexts(state: State, context: AppContext): string[] {
  return [
    ...(state.damaged ? [CLAIMS_DAMAGED] : []),
    ...(notStoredOnDevice(context) ? [CLAIMS_NOT_PERSISTENT] : []),
  ];
}
export function createNotices(page: Document, state: State, context: AppContext): HTMLElement[] {
  return noticeTexts(state, context).map((content) => {
    const line = page.createElement('p');
    line.className = 'storage-notice';
    line.textContent = content;
    return line;
  });
}
