import { describe, it, expect } from 'vitest';
import { DEMO_PEOPLE } from '../src/lib/demo-seed.ts';
import { parseRoster, serializeRoster } from '../src/lib/roster-serialize.ts';
import { ROSTER_STORAGE_KEY, createRosterStore } from '../src/store/roster-store.ts';
import { createFakeStorage, createFakeWindow } from './helpers/fake-storage.ts';

function makeStore() {
  const storage = createFakeStorage();
  const eventTarget = createFakeWindow();
  return { storage, eventTarget, store: createRosterStore({ storage, eventTarget }) };
}

describe('roster store (spec 4 R24, R25)', () => {
  it('starts empty, adds the demo people and keeps flags when added again', () => {
    const { store } = makeStore();
    expect(store.list()).toEqual([]);
    expect(store.addDemoPeople()).toHaveLength(DEMO_PEOPLE.length);
    expect(store.setTrained('demo-2', true)).toBe(true);
    store.addDemoPeople();
    expect(store.list().find((person) => person.id === 'demo-2')?.trained).toBe(true);
  });
  it('round trips through storage and a new store instance', () => {
    const { storage, store } = makeStore();
    store.addDemoPeople();
    store.setTrained('demo-1', false);
    const other = createRosterStore({ storage, eventTarget: null });
    expect(other.list()).toEqual(store.list());
  });
  it('refuses an unknown person and clears the roster', () => {
    const { store } = makeStore();
    store.addDemoPeople();
    expect(store.setTrained('person-1', true)).toBe(false);
    store.clear();
    expect(store.list()).toEqual([]);
  });
  it('reads damaged or hostile data as an empty roster without throwing', () => {
    const { storage, store } = makeStore();
    for (const raw of ['not json', '{"version":2,"people":[]}', '[]', 'null', '{"version":1}']) {
      storage.data.set(ROSTER_STORAGE_KEY, raw);
      expect(store.list()).toEqual([]);
    }
  });
  it('drops bad entries, non-demo IDs and keeps the valid ones', () => {
    const good = { id: 'demo-1', displayName: 'Mara', trained: true };
    const raw = JSON.stringify({
      version: 1,
      people: [
        good,
        { id: 'person-1', displayName: 'X', trained: false },
        { id: 'demo-2', displayName: '', trained: false },
        5,
      ],
    });
    expect(parseRoster(raw)).toEqual({ people: [good], damaged: true });
  });
  it('keeps working in memory when storage blocks writes or reads', () => {
    const { storage, store } = makeStore();
    storage.failWrites = true;
    store.addDemoPeople();
    expect(store.isPersistent()).toBe(false);
    expect(store.list()).toHaveLength(DEMO_PEOPLE.length);
    storage.failReads = true;
    expect(store.list()).toHaveLength(DEMO_PEOPLE.length);
  });
  it('notifies on changes and on a storage event, and stops after unsubscribe', () => {
    const { store, eventTarget } = makeStore();
    let calls = 0;
    const stop = store.subscribe(() => (calls += 1));
    store.addDemoPeople();
    eventTarget.fireStorage(ROSTER_STORAGE_KEY);
    expect(calls).toBe(2);
    stop();
    store.clear();
    expect(calls).toBe(2);
    expect(eventTarget.listeners.size).toBe(0);
  });
  it('does not notify when adding the demo people changes nothing', () => {
    const { store } = makeStore();
    store.addDemoPeople();
    let calls = 0;
    store.subscribe(() => (calls += 1));
    store.addDemoPeople();
    expect(calls).toBe(0);
  });
  it('serialize then parse is the identity', () => {
    expect(parseRoster(serializeRoster(DEMO_PEOPLE)).people).toEqual(DEMO_PEOPLE);
  });
});
