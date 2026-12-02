import type { CoordinatorLimits } from '../lib/patrol-types.ts';

/** Limits for coordinator slots (spec 4 R16, R22). All values are assumptions for the demo. */
export const COORDINATOR_LIMITS: CoordinatorLimits = {
  minMinutes: 15,
  maxMinutes: 240,
  minNeeded: 1,
  maxNeeded: 20,
  defaultNeeded: 2,
  surgeCap: 3,
};
