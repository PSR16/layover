import { vi } from 'vitest';
import { sampleClaimsFor } from '../../src/data/sample-claims.ts';
import { createPersonStore } from '../../src/store/person-store.ts';
import { createMemoryClaimStore } from '../../src/store/local-claim-store.ts';
import { mountRoutes, TONIGHT } from './routes-section.ts';
import { settle } from './app-context.ts';
// Shared setup for the claim flow DOM tests. Not a test file.

export const EVANSTON = `evanston-lakefront:${TONIGHT}`;
export const LAKEFRONT = `lakefront-south:${TONIGHT}`;
export const person = (id: string) => ({ id, displayName: id, trained: false });
export const flow = { container: null as any, taps: 0 };
export function resetFlow() {
  document.body.innerHTML = '<section id="slot"></section>';
  flow.container = document.querySelector('#slot');
  flow.taps = 0;
  flow.container.addEventListener('click', () => (flow.taps += 1), true);
}
export function stores(name?: string) {
  const personStore = createPersonStore({ storage: null, eventTarget: null });
  if (name) personStore.save(name, false);
  const claimStore = createMemoryClaimStore({
    sampleClaims: (nightOf) => (nightOf === TONIGHT ? sampleClaimsFor(nightOf) : []),
  });
  return { personStore, claimStore };
}
export async function open(name?: string, overrides = {}) {
  const made = stores(name);
  const mounted = await mountRoutes(flow.container, { ...made, ...overrides });
  return { ...made, ...mounted };
}
export const row = (slotId: string) =>
  flow.container.querySelector(`.slot-line[data-slot-id="${slotId}"]`);
export const claimButton = (slotId: string) => row(slotId).querySelector('.claim-button');
export const live = () => flow.container.querySelector('.live-region').textContent;
export const passes = () => [...flow.container.querySelectorAll('.boarding-pass')];
export async function press(button: HTMLElement) {
  button.click();
  await settle();
  await settle();
}
export async function typeName(slotId: string, name: string) {
  const form = row(slotId).querySelector('.name-step');
  form.querySelector('input[type="text"]').value = name;
  await press(form.querySelector('button'));
}
export const unstub = () => vi.unstubAllGlobals();
