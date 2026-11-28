import fastCheck from 'fast-check';
import { describe, it, expect } from 'vitest';
import { parseClaims, serializeClaims } from '../src/lib/claim-serialize.ts';

// Feature: slots-and-volunteer-journey, Property 6: saved claims round trip, damage never throws.
// **Validates: Requirements 18**
const idArbitrary = fastCheck.string({ minLength: 1, maxLength: 30 });
const claimArbitrary = fastCheck.record({
  slotId: idArbitrary,
  personId: idArbitrary,
  claimedAt: fastCheck
    .date({ min: new Date('2020-01-01'), max: new Date('2040-01-01'), noInvalidDate: true })
    .map((date) => date.toISOString()),
});
const claimsArbitrary = fastCheck.uniqueArray(claimArbitrary, {
  maxLength: 30,
  selector: (claim) => `${claim.slotId}\u0000${claim.personId}`,
});

describe('Property 6: saved claims', () => {
  it('serialize then parse returns the same claims and no damage', () => {
    fastCheck.assert(
      fastCheck.property(claimsArbitrary, (claims) => {
        expect(parseClaims(serializeClaims(claims))).toEqual({ claims, damaged: false });
      }),
      { numRuns: 200 },
    );
  });

  it('parse never throws on arbitrary text and keeps only well-formed claims', () => {
    fastCheck.assert(
      fastCheck.property(fastCheck.string({ maxLength: 200 }), (text) => {
        const { claims } = parseClaims(text);
        for (const claim of claims) {
          expect(typeof claim.slotId).toBe('string');
          expect(Number.isNaN(Date.parse(claim.claimedAt))).toBe(false);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('parse never throws on arbitrary JSON values wrapped in the format', () => {
    const wrapped = fastCheck
      .array(fastCheck.anything(), { maxLength: 10 })
      .map((entries) => ({ entries, text: JSON.stringify({ version: 1, claims: entries }) }));
    fastCheck.assert(
      fastCheck.property(wrapped, ({ entries, text }) => {
        expect(parseClaims(text).claims.length).toBeLessThanOrEqual(entries.length);
      }),
      { numRuns: 200 },
    );
  });

  it('parse never throws on non-string input', () => {
    fastCheck.assert(
      fastCheck.property(fastCheck.anything(), (value) => {
        expect(parseClaims(value).claims).toBeInstanceOf(Array);
      }),
      { numRuns: 200 },
    );
  });
});
