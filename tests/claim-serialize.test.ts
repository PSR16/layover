import { describe, it, expect } from 'vitest';
import { parseClaims, serializeClaims } from '../src/lib/claim-serialize.ts';

const claim = {
  slotId: 'a:2026-10-20',
  personId: 'person-1',
  claimedAt: '2026-10-20T12:00:00.000Z',
};

describe('claim serialization', () => {
  it('writes a versioned format with only the three fields', () => {
    const text = serializeClaims([{ ...claim, extra: 'x' } as typeof claim]);
    expect(JSON.parse(text)).toEqual({ version: 1, claims: [claim] });
  });

  it('reads back what it wrote', () => {
    expect(parseClaims(serializeClaims([claim]))).toEqual({ claims: [claim], damaged: false });
  });

  it('treats nothing saved as empty, not damaged', () => {
    expect(parseClaims(null)).toEqual({ claims: [], damaged: false });
  });

  it.each([
    ['invalid JSON', '{nope'],
    ['a number', '5'],
    ['a null', 'null'],
    ['a wrong version', '{"version":2,"claims":[]}'],
    ['no version', '{"claims":[]}'],
    ['claims that are not a list', '{"version":1,"claims":{}}'],
    ['a non-string', 42],
  ])('flags %s as damaged and returns no claims', (_name, raw) => {
    expect(parseClaims(raw)).toEqual({ claims: [], damaged: true });
  });

  it('drops bad entries, keeps good ones and flags damage', () => {
    const text = JSON.stringify({
      version: 1,
      claims: [
        claim,
        null,
        'text',
        { slotId: '', personId: 'p', claimedAt: claim.claimedAt },
        { slotId: 's', personId: 5, claimedAt: claim.claimedAt },
        { slotId: 's', personId: 'p', claimedAt: 'not a date' },
        { ...claim },
      ],
    });
    expect(parseClaims(text)).toEqual({ claims: [claim], damaged: true });
  });

  it('rebuilds claims so extra and prototype keys are not trusted', () => {
    const text = `{"version":1,"claims":[{"slotId":"s","personId":"p","claimedAt":"${claim.claimedAt}","__proto__":{"admin":true},"isAdmin":true}]}`;
    const [parsed] = parseClaims(text).claims;
    expect(Object.keys(parsed)).toEqual(['slotId', 'personId', 'claimedAt']);
    expect(({} as Record<string, unknown>).admin).toBeUndefined();
  });

  it('refuses over-long ids and over-large text', () => {
    const long = 'x'.repeat(201);
    const text = JSON.stringify({ version: 1, claims: [{ ...claim, slotId: long }] });
    expect(parseClaims(text)).toEqual({ claims: [], damaged: true });
    const padded = `{"version":1,"claims":[]}${' '.repeat(500_001)}`;
    expect(parseClaims(padded)).toEqual({ claims: [], damaged: true });
  });
});
