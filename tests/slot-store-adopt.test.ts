import { describe, it, expect } from 'vitest';
import { CHICAGO } from '../src/config/city.ts';
import type { Slot } from '../src/lib/patrol-types.ts';
import { createMemorySlotStore } from '../src/store/local-slot-store.ts';

const EVENING = new Date('2026-11-27T03:00:00Z');
const AFTER_DAWN = new Date('2026-11-27T14:00:00Z');
const location = { ...CHICAGO.center, timeZone: CHICAGO.timeZone };
const sample: Slot = {
  id: 'lakefront-south:2026-11-26',
  routeId: 'lakefront-south',
  nightOf: '2026-11-26',
  startsAt: '2026-11-27T11:45:12.000Z',
  endsAt: '2026-11-27T13:15:12.000Z',
  needed: 3,
  kind: 'regular',
  source: 'sample',
};
const make = () => createMemorySlotStore({ location, newId: () => 'new-id' });

describe('adopt (spec 4 R7)', () => {
  it('keeps a copy with the same ID and tells nobody', async () => {
    const store = make();
    let calls = 0;
    store.subscribe(() => (calls += 1));
    const result = await store.adopt(sample, EVENING);
    expect(result.status).toBe('saved');
    const [kept] = await store.list(sample.nightOf);
    expect(kept).toMatchObject({ id: sample.id, startsAt: sample.startsAt, needed: 3 });
    expect(kept.source).toBe('coordinator');
    expect(calls).toBe(0);
  });
  it('lets the copy be cancelled and restored', async () => {
    const store = make();
    await store.adopt(sample, EVENING);
    expect((await store.cancel(sample.id, EVENING)).status).toBe('saved');
    expect((await store.list(sample.nightOf))[0].cancelledAt).toBeTruthy();
    expect((await store.restore(sample.id, EVENING)).status).toBe('saved');
    expect((await store.list(sample.nightOf))[0].cancelledAt).toBeUndefined();
  });
  it('keeps the first copy when adopted twice, and refuses a slot that has ended', async () => {
    const store = make();
    await store.adopt(sample, EVENING);
    await store.update(sample.id, { needed: 5 }, EVENING);
    await store.adopt(sample, EVENING);
    expect(await store.list(sample.nightOf)).toHaveLength(1);
    expect((await store.list(sample.nightOf))[0].needed).toBe(5);
    const other = make();
    expect((await other.adopt(sample, AFTER_DAWN)).status).toBe('ended');
    expect(await other.list(sample.nightOf)).toHaveLength(0);
  });
});
