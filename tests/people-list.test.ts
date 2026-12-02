import fastCheck from 'fast-check';
import { describe, it, expect } from 'vitest';
import { buildPeople } from '../src/lib/people-list.ts';
import type { Person } from '../src/lib/patrol-types.ts';
import { gapClaim, gapSlot } from './helpers/gaps.ts';

const first = gapSlot('s1', 'a', [0, 60]);
const second = gapSlot('s2', 'b', [70, 120]);
const otherNight = gapSlot('s3', 'c', [0, 60], { nightOf: '2026-10-19' });
const slotsById = new Map([first, second, otherNight].map((slot) => [slot.id, slot]));
const owner: Person = { id: 'person-1', displayName: 'Robin', trained: true };
const roster: Person[] = [{ id: 'demo-1', displayName: 'Mara', trained: false }];

describe('buildPeople (spec 4 R24)', () => {
  const input = {
    claims: [
      gapClaim('s2', 'person-1'),
      gapClaim('s1', 'person-1'),
      gapClaim('s1', 'demo-1'),
      gapClaim('s3', 'person-9'),
      gapClaim('s1', 'person-7'),
    ],
    slotsById,
    person: owner,
    roster,
    nightOf: '2026-10-20',
  };
  it('lists each person once with their slots in start order', () => {
    const rows = buildPeople(input);
    const mine = rows.find((row) => row.personId === 'person-1');
    expect(mine?.slots.map((line) => line.slotId)).toEqual(['s1', 's2']);
    expect(rows.map((row) => row.personId).sort()).toEqual(['demo-1', 'person-1', 'person-7']);
  });
  it('carries the Trained flag and the sample mark', () => {
    const rows = buildPeople(input);
    expect(rows.find((row) => row.personId === 'person-1')).toMatchObject({
      trained: true,
      sample: false,
    });
    expect(rows.find((row) => row.personId === 'demo-1')).toMatchObject({
      trained: false,
      sample: true,
    });
  });
  it('names an unknown person generically and skips other nights', () => {
    const rows = buildPeople(input);
    expect(rows.find((row) => row.personId === 'person-7')?.name).toBe('Volunteer');
    expect(rows.some((row) => row.personId === 'person-9')).toBe(false);
  });
  it('does not merge people with the same name', () => {
    const twin: Person = { id: 'demo-2', displayName: 'Robin', trained: false };
    const rows = buildPeople({
      ...input,
      roster: [twin],
      claims: [gapClaim('s1', 'demo-2'), gapClaim('s1', 'person-1')],
    });
    expect(rows).toHaveLength(2);
  });
});

// Feature: 04-coordinator-tools, Property 11: Names are text
describe('person names', () => {
  it('stay as typed, at most 40 characters, or fall back', () => {
    // **Validates: Requirements 24**
    fastCheck.assert(
      fastCheck.property(fastCheck.string({ maxLength: 80 }), (raw) => {
        const person: Person = { id: 'person-1', displayName: raw, trained: false };
        const [row] = buildPeople({
          claims: [gapClaim('s1', 'person-1')],
          slotsById,
          person,
          roster: [],
          nightOf: '2026-10-20',
        });
        expect(Array.from(row.name).length).toBeLessThanOrEqual(40);
        expect([raw.trim(), 'Volunteer']).toContain(row.name);
      }),
      { numRuns: 200 },
    );
  });
});
