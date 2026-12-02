/** Words for the extra-patrol line (spec 4 R23). No death or bird counts (research rule 9). */
import { POST_EXTRA_PATROL_BUTTON } from './patrol-copy.ts';

export function surgeButtonName(routeName: string): string {
  return `${POST_EXTRA_PATROL_BUTTON} for ${routeName}`;
}
export function surgePostedText(routeName: string): string {
  return `Posted. Extra patrol for ${routeName} is open to volunteers.`;
}
export function surgeFailedText(reason: string): string {
  return `Not posted. ${reason}`;
}
