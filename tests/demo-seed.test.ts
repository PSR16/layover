import { describe, it, expect } from 'vitest';
import { SAMPLE_PERSON_PREFIX } from '../src/data/sample-claims.ts';
import {
  DEMO_PEOPLE,
  SAMPLE_ID_PREFIX,
  isSamplePersonId,
  planDemoClaims,
  planDemoClear,
} from '../src/lib/demo-seed.ts';
import { applyClaim } from '../src/lib/claim-rules.ts';
import { gapClaim, gapSlot, minuteAt } from './helpers/gaps.ts';

const now = new Date(minuteAt(-30));
const slots = [
  gapSlot('s1', 'a', [0, 120]),
  gapSlot('s2', 'b', [0, 120]),
  gapSlot('s3', 'c', [0, 120], { needed: 1 }),
  gapSlot('gone', 'd', [0, 120], { cancelledAt: minuteAt(-60) }),
  gapSlot('old', 'e', [-300, -240]),
];

describe('demo people', () => {
  it('use demo- IDs and the sample prefix matches the sample claims data', () => {
    expect(DEMO_PEOPLE.every((person) => person.id.startsWith('demo-'))).toBe(true);
    expect(SAMPLE_ID_PREFIX).toBe(SAMPLE_PERSON_PREFIX);
    expect(isSamplePersonId('demo-3')).toBe(true);
    expect(isSamplePersonId('sample-person-1')).toBe(true);
    expect(isSamplePersonId('person-1')).toBe(false);
  });
  it('are never saved under a prefix the claim store drops', () => {
    expect(DEMO_PEOPLE.some((person) => person.id.startsWith(SAMPLE_PERSON_PREFIX))).toBe(false);
  });
});

describe('planDemoClaims (spec 4 R25)', () => {
  it('claims open slots only, one demo person each', () => {
    const plan = planDemoClaims({ slots, claims: [], now });
    expect(plan.map((claim) => claim.slotId)).toEqual(['s1', 's2', 's3']);
    expect(new Set(plan.map((claim) => claim.personId)).size).toBe(3);
  });
  it('respects capacity and overlap', () => {
    const claims = [gapClaim('s3', 'real-1')];
    const plan = planDemoClaims({ slots, claims, now });
    expect(plan.map((claim) => claim.slotId)).toEqual(['s1', 's2']);
    const lookup = new Map(slots.map((slot) => [slot.id, slot]));
    const again = applyClaim([...claims, ...plan], slots[0], DEMO_PEOPLE[0], {
      now,
      slotsById: lookup,
    });
    expect(again.result.status).toBe('claimed');
  });
  it('plans nothing once demo claims exist', () => {
    const first = planDemoClaims({ slots, claims: [], now });
    expect(planDemoClaims({ slots, claims: first, now })).toEqual([]);
  });
  it('plans nothing without slots', () => {
    expect(planDemoClaims({ slots: [], claims: [], now })).toEqual([]);
  });
});

describe('planDemoClear', () => {
  it('returns exactly the demo claims', () => {
    const claims = [
      gapClaim('s1', 'demo-1'),
      gapClaim('s1', 'person-x'),
      gapClaim('s2', 'sample-person-1'),
    ];
    expect(planDemoClear(claims)).toEqual([claims[0]]);
  });
});
