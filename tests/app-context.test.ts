// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import { createAppContext } from '../src/app.ts';
import { sampleClaimsFor } from '../src/data/sample-claims.ts';
import { createMemoryClaimStore } from '../src/store/local-claim-store.ts';
import { createPersonStore } from '../src/store/person-store.ts';

// 2026-10-21 noon UTC is 7 a.m. in Chicago, so tonight's night started on the 20th.
const NOW = new Date('2026-10-21T17:00:00Z');
const NIGHT = '2026-10-21';
const person = { id: 'ann', displayName: 'Ann', trained: false };

describe('createAppContext defaults (spec 3 R22)', () => {
  it('sets a claim store, person store, slot loader and clock', () => {
    const context = createAppContext({ now: () => NOW });
    expect(typeof context.claimStore?.claim).toBe('function');
    expect(typeof context.personStore?.save).toBe('function');
    expect(typeof context.loadSlots).toBe('function');
    expect(context.now?.()).toEqual(NOW);
  });

  it('uses the injected parts instead of the defaults', async () => {
    const claimStore = createMemoryClaimStore();
    const personStore = createPersonStore({ storage: null, eventTarget: null });
    const loadSlots = vi.fn(async () => ({
      routes: [],
      slots: [],
      loaded: [],
      failed: [],
      dropped: 0,
    }));
    const context = createAppContext({ claimStore, personStore, loadSlots });
    expect(context.claimStore).toBe(claimStore);
    expect(context.personStore).toBe(personStore);
    await context.loadSlots?.('2026-10-21');
    expect(loadSlots).toHaveBeenCalledWith('2026-10-21');
  });

  it('loads sample slots and merges sample claims for tonight only', async () => {
    const context = createAppContext({ now: () => NOW });
    const tonight = await (context.loadSlots as NonNullable<typeof context.loadSlots>)(NIGHT);
    expect(tonight.slots.length).toBeGreaterThan(0);
    const claims = await (context.claimStore as NonNullable<typeof context.claimStore>).list(NIGHT);
    expect(claims).toEqual(expect.arrayContaining(sampleClaimsFor(NIGHT)));
    const tomorrow = await (context.claimStore as NonNullable<typeof context.claimStore>).list(
      '2026-10-22',
    );
    expect(tomorrow).toEqual([]);
  });

  it('passes loaded slots to the claim store so an overlap is refused after a reload', async () => {
    window.localStorage.clear();
    const first = createAppContext({ now: () => NOW });
    const firstLoaded = await (first.loadSlots as NonNullable<typeof first.loadSlots>)(NIGHT);
    const [slotA, slotB] = firstLoaded.slots.filter((slot) => slot.kind === 'regular');
    const claimed = await first.claimStore?.claim(slotA, person, NOW);
    expect(claimed?.status).toBe('claimed');
    // A reload: new context, same saved claims. Views load slots before they offer a claim.
    const second = createAppContext({ now: () => NOW });
    await (second.loadSlots as NonNullable<typeof second.loadSlots>)(NIGHT);
    const refused = await second.claimStore?.claim(slotB, person, NOW);
    expect(refused?.status).toBe('overlap');
  });
});
