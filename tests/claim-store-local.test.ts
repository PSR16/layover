import { afterEach, describe, it, expect, vi } from 'vitest';
import { parseClaims } from '../src/lib/claim-serialize.ts';
import type { Person, Slot } from '../src/lib/patrol-types.ts';
import { createLocalClaimStore, CLAIMS_STORAGE_KEY } from '../src/store/local-claim-store.ts';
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
const single = makeSlot('single', '13:00', '14:00', 1);
const ann: Person = { id: 'ann', displayName: 'Ann', trained: false };
const bob: Person = { id: 'bob', displayName: 'Bob', trained: true };
const cyrus: Person = { id: 'cyrus', displayName: 'Cy', trained: false };
const now = new Date('2026-10-21T08:00:00Z');

afterEach(() => vi.restoreAllMocks());

describe('LocalClaimStore saved data', () => {
  it('writes on every change under the versioned key', async () => {
    const storage = createFakeStorage();
    const store = createLocalClaimStore({ storage, eventTarget: null });
    await store.claim(early, ann, now);
    expect(CLAIMS_STORAGE_KEY).toBe('layover.claims.v1');
    expect(JSON.parse(storage.data.get(CLAIMS_STORAGE_KEY) ?? '')).toMatchObject({ version: 1 });
    expect(store.isPersistent()).toBe(true);
  });

  it('keeps claims across a reload (a new store on the same storage)', async () => {
    const storage = createFakeStorage();
    await createLocalClaimStore({ storage, eventTarget: null }).claim(early, ann, now);
    const reloaded = createLocalClaimStore({
      storage,
      eventTarget: null,
      knownSlots: () => [early],
    });
    expect(await reloaded.list(NIGHT)).toHaveLength(1);
    expect(await reloaded.claim(middle, ann, now)).toEqual({
      status: 'overlap',
      heldSlotId: 'early',
    });
  });

  it.each([
    ['invalid JSON', '{{{'],
    ['a wrong version', '{"version":9,"claims":[]}'],
    ['claims that are not a list', '{"version":1,"claims":"x"}'],
  ])('drops damaged saved data (%s), starts empty and says so once', async (_name, text) => {
    const storage = createFakeStorage();
    storage.data.set(CLAIMS_STORAGE_KEY, text);
    const store = createLocalClaimStore({ storage, eventTarget: null });
    expect(await store.list(NIGHT)).toEqual([]);
    expect(store.consumeDamageNotice()).toBe(true);
    expect(store.consumeDamageNotice()).toBe(false);
    await store.list(NIGHT);
    expect(store.consumeDamageNotice()).toBe(false);
    expect(await store.claim(early, ann, now)).toMatchObject({ status: 'claimed' });
  });

  it('keeps the good claims when only some entries are bad', async () => {
    const storage = createFakeStorage();
    const good = { slotId: 'early', personId: 'ann', claimedAt: now.toISOString() };
    storage.data.set(CLAIMS_STORAGE_KEY, JSON.stringify({ version: 1, claims: [good, 7] }));
    const store = createLocalClaimStore({ storage, eventTarget: null });
    expect(await store.list(NIGHT)).toEqual([good]);
    expect(store.consumeDamageNotice()).toBe(true);
  });

  it('does not say damaged when nothing was saved yet', async () => {
    const store = createLocalClaimStore({ storage: createFakeStorage(), eventTarget: null });
    await store.list(NIGHT);
    expect(store.consumeDamageNotice()).toBe(false);
  });
});

describe('LocalClaimStore blocked or full storage (R19)', () => {
  it('keeps claims in memory when writes fail (storage full)', async () => {
    const storage = createFakeStorage();
    storage.failWrites = true;
    const store = createLocalClaimStore({ storage, eventTarget: null });
    expect(await store.claim(early, ann, now)).toMatchObject({ status: 'claimed' });
    expect(store.isPersistent()).toBe(false);
    expect(await store.list(NIGHT)).toHaveLength(1);
    expect(await store.claim(early, bob, now)).toMatchObject({ status: 'claimed' });
    expect(await store.claim(early, cyrus, now)).toEqual({ status: 'full' });
    expect(await store.release('early', 'ann')).toEqual({ status: 'released' });
    expect(await store.list(NIGHT)).toHaveLength(1);
  });

  it('keeps working when reads throw (storage blocked)', async () => {
    const storage = createFakeStorage();
    storage.failReads = true;
    storage.failWrites = true;
    const store = createLocalClaimStore({ storage, eventTarget: null });
    expect(await store.list(NIGHT)).toEqual([]);
    expect(store.isPersistent()).toBe(false);
    expect(await store.claim(early, ann, now)).toMatchObject({ status: 'claimed' });
    expect(await store.list(NIGHT)).toHaveLength(1);
  });

  it('works with no storage object at all', async () => {
    const store = createLocalClaimStore({ storage: null, eventTarget: null });
    expect(store.isPersistent()).toBe(false);
    expect(await store.claim(early, ann, now)).toMatchObject({ status: 'claimed' });
  });
});

describe('LocalClaimStore other tabs (R20)', () => {
  it('notifies subscribers on a storage event for the claims key or a clear', () => {
    const fakeWindow = createFakeWindow();
    const store = createLocalClaimStore({ storage: createFakeStorage(), eventTarget: fakeWindow });
    const listener = vi.fn();
    store.subscribe(listener);
    fakeWindow.fireStorage(CLAIMS_STORAGE_KEY);
    fakeWindow.fireStorage(null);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('ignores storage events for other keys', () => {
    const fakeWindow = createFakeWindow();
    const store = createLocalClaimStore({ storage: createFakeStorage(), eventTarget: fakeWindow });
    const listener = vi.fn();
    store.subscribe(listener);
    fakeWindow.fireStorage('something.else');
    expect(listener).not.toHaveBeenCalled();
  });

  it('shows the other tab claims on the next read', async () => {
    const storage = createFakeStorage();
    const fakeWindow = createFakeWindow();
    const mine = createLocalClaimStore({ storage, eventTarget: fakeWindow });
    const theirs = createLocalClaimStore({ storage, eventTarget: null });
    const listener = vi.fn(async () => {
      expect(await mine.list(NIGHT)).toHaveLength(1);
    });
    mine.subscribe(listener);
    await theirs.claim(early, bob, now);
    fakeWindow.fireStorage(CLAIMS_STORAGE_KEY);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('listens only while there are subscribers', () => {
    const fakeWindow = createFakeWindow();
    const store = createLocalClaimStore({ storage: createFakeStorage(), eventTarget: fakeWindow });
    const first = store.subscribe(() => {});
    const second = store.subscribe(() => {});
    expect(fakeWindow.listeners.size).toBe(1);
    first();
    first();
    expect(fakeWindow.listeners.size).toBe(1);
    second();
    expect(fakeWindow.listeners.size).toBe(0);
  });

  it('re-reads before writing and re-runs the rules when another tab wrote in between', async () => {
    const storage = createFakeStorage();
    const store = createLocalClaimStore({ storage, eventTarget: null });
    await store.claim(single, cyrus, now);
    const other = createLocalClaimStore({ storage, eventTarget: null });
    await other.release('single', 'cyrus');
    // After the first read of ann's claim, bob takes the only place from another tab.
    storage.afterNextRead = () => {
      const rival = { slotId: 'single', personId: 'bob', claimedAt: now.toISOString() };
      storage.data.set(CLAIMS_STORAGE_KEY, JSON.stringify({ version: 1, claims: [rival] }));
    };
    expect(await store.claim(single, ann, now)).toEqual({ status: 'full' });
    expect(
      parseClaims(storage.data.get(CLAIMS_STORAGE_KEY)).claims.map((item) => item.personId),
    ).toEqual(['bob']);
  });

  it('keeps the other tab claim when its write lands between read and write', async () => {
    const storage = createFakeStorage();
    const store = createLocalClaimStore({ storage, eventTarget: null });
    storage.afterNextRead = () => {
      const rival = { slotId: 'early', personId: 'bob', claimedAt: now.toISOString() };
      storage.data.set(CLAIMS_STORAGE_KEY, JSON.stringify({ version: 1, claims: [rival] }));
    };
    expect(await store.claim(early, ann, now)).toMatchObject({ status: 'claimed' });
    const saved = parseClaims(storage.data.get(CLAIMS_STORAGE_KEY)).claims;
    expect(saved.map((claim) => claim.personId).sort()).toEqual(['ann', 'bob']);
  });
});

describe('LocalClaimStore busy storage', () => {
  it('stops re-reading after three attempts when another tab keeps writing', async () => {
    const storage = createFakeStorage();
    let reads = 0;
    const original = storage.getItem.bind(storage);
    storage.getItem = (key: string) => {
      reads += 1;
      const value = original(key);
      const rival = { slotId: 'early', personId: `rival-${reads}`, claimedAt: now.toISOString() };
      storage.data.set(key, JSON.stringify({ version: 1, claims: [rival] }));
      return value;
    };
    const store = createLocalClaimStore({ storage, eventTarget: null });
    const result = await store.claim(single, ann, now);
    expect(result).toMatchObject({ status: 'claimed' });
    expect(reads).toBeLessThanOrEqual(6);
  });
});
