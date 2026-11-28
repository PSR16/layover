import { afterEach, describe, it, expect, vi } from 'vitest';
import { sampleClaimsFor } from '../src/data/sample-claims.ts';
import { parseClaims } from '../src/lib/claim-serialize.ts';
import type { Person, Slot } from '../src/lib/patrol-types.ts';
import {
  createLocalClaimStore,
  createMemoryClaimStore,
  CLAIMS_STORAGE_KEY,
} from '../src/store/local-claim-store.ts';
import { createFakeStorage, createFakeWindow } from './helpers/fake-storage.ts';

const NIGHT = '2026-10-20';
const makeSlot = (id: string, start: string, end: string, needed = 2): Slot => ({
  id,
  routeId: id,
  nightOf: NIGHT,
  startsAt: `2026-10-21T${start}:00.000Z`,
  endsAt: `2026-10-21T${end}:00.000Z`,
  needed,
  kind: 'regular',
  source: 'sample',
});
const early = makeSlot('early', '10:00', '11:00');
const middle = makeSlot('middle', '10:30', '11:30');
const late = makeSlot('late', '11:00', '12:00');
const single = makeSlot('single', '13:00', '14:00', 1);
const ann: Person = { id: 'ann', displayName: 'Ann', trained: false };
const bob: Person = { id: 'bob', displayName: 'Bob', trained: true };
const cyrus: Person = { id: 'cyrus', displayName: 'Cy', trained: false };
const now = new Date('2026-10-21T08:00:00Z');

afterEach(() => vi.restoreAllMocks());

const factories = {
  memory: () => createMemoryClaimStore(),
  local: () =>
    createLocalClaimStore({ storage: createFakeStorage(), eventTarget: createFakeWindow() }),
};

describe.each(Object.entries(factories))('ClaimStore shared rules (%s)', (_name, create) => {
  it('claims, lists, and returns the same claim when asked again', async () => {
    const store = create();
    const first = await store.claim(early, ann, now);
    expect(first).toMatchObject({ status: 'claimed', claim: { slotId: 'early', personId: 'ann' } });
    expect(await store.claim(early, ann, now)).toEqual(first);
    expect(await store.list(NIGHT)).toHaveLength(1);
  });

  it('refuses a full slot, an ended slot and an overlap, and changes nothing', async () => {
    const store = create();
    await store.claim(single, ann, now);
    expect(await store.claim(single, bob, now)).toEqual({ status: 'full' });
    expect(await store.claim(early, ann, new Date('2026-10-21T11:00:00Z'))).toEqual({
      status: 'ended',
    });
    await store.claim(early, ann, now);
    expect(await store.claim(middle, ann, now)).toEqual({ status: 'overlap', heldSlotId: 'early' });
    expect(await store.claim(late, ann, now)).toMatchObject({ status: 'claimed' });
    expect(await store.list(NIGHT)).toHaveLength(3);
  });

  it('never goes over the number needed', async () => {
    const store = create();
    const results = [];
    for (const person of [ann, bob, cyrus]) results.push(await store.claim(early, person, now));
    expect(results.map((result) => result.status)).toEqual(['claimed', 'claimed', 'full']);
  });

  it('release removes only that person claim and is safe to repeat', async () => {
    const store = create();
    await store.claim(early, ann, now);
    await store.claim(early, bob, now);
    expect(await store.release('early', 'ann')).toEqual({ status: 'released' });
    expect(await store.release('early', 'ann')).toEqual({ status: 'released' });
    expect((await store.list(NIGHT)).map((claim) => claim.personId)).toEqual(['bob']);
  });

  it('claim then release leaves the claims as they were', async () => {
    const store = create();
    await store.claim(late, bob, now);
    const before = await store.list(NIGHT);
    await store.claim(early, ann, now);
    await store.release('early', 'ann');
    expect(await store.list(NIGHT)).toEqual(before);
  });

  it('returns unknown-slot for a slot without an id', async () => {
    const store = create();
    expect(await store.claim({ ...early, id: '' }, ann, now)).toEqual({ status: 'unknown-slot' });
  });

  it('notifies subscribers after a change, not after a refusal, until unsubscribed', async () => {
    const store = create();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    await store.claim(single, ann, now);
    await store.claim(single, bob, now);
    await store.claim(single, ann, now);
    expect(listener).toHaveBeenCalledTimes(1);
    await store.release('single', 'ann');
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    await store.claim(single, ann, now);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('does not notify when releasing a claim that is not held', async () => {
    const store = create();
    const listener = vi.fn();
    store.subscribe(listener);
    await store.release('early', 'ann');
    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps working when a listener throws', async () => {
    const store = create();
    store.subscribe(() => {
      throw new Error('bad listener');
    });
    expect(await store.claim(early, ann, now)).toMatchObject({ status: 'claimed' });
  });

  it('makes no network request', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const store = create();
    await store.claim(early, ann, now);
    await store.release('early', 'ann');
    await store.list(NIGHT);
    vi.unstubAllGlobals();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('sample claimants', () => {
  const sampleClaims = (night: string) => sampleClaimsFor(night);
  const lakefront = makeSlot(`lakefront-south:${NIGHT}`, '10:00', '11:00', 2);

  it('are listed, count toward capacity and are never saved or released', async () => {
    const storage = createFakeStorage();
    const store = createLocalClaimStore({ storage, eventTarget: null, sampleClaims });
    expect(await store.list(NIGHT)).toHaveLength(2);
    expect(await store.claim(lakefront, ann, now)).toMatchObject({ status: 'claimed' });
    expect(await store.claim(lakefront, bob, now)).toEqual({ status: 'full' });
    expect(await store.release(lakefront.id, 'sample-person-1')).toEqual({ status: 'released' });
    const saved = parseClaims(storage.data.get(CLAIMS_STORAGE_KEY)).claims;
    expect(saved.map((claim) => claim.personId)).toEqual(['ann']);
    expect(await store.list(NIGHT)).toHaveLength(3);
  });

  it('are dropped when found in saved data', async () => {
    const storage = createFakeStorage();
    const forged = { slotId: 'x', personId: 'sample-person-9', claimedAt: now.toISOString() };
    storage.data.set(CLAIMS_STORAGE_KEY, JSON.stringify({ version: 1, claims: [forged] }));
    const store = createLocalClaimStore({ storage, eventTarget: null });
    expect(await store.list(NIGHT)).toEqual([]);
    expect(store.consumeDamageNotice()).toBe(true);
  });
});
