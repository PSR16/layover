/** Whether a person can claim a slot line right now (spec 3 R36, R39). Pure logic. */
import type { SlotLine } from './route-rows.ts';

export function isClaimable(line: SlotLine): boolean {
  return line.state === 'open' && !line.mine && line.holdText === null;
}
