// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import { mountPersonDetails } from '../src/views/person-details.ts';
import { renderVolunteerView } from '../src/views/volunteer-view.ts';
import { createLocalClaimStore } from '../src/store/local-claim-store.ts';
import { EVENING, sampleSlots } from './helpers/routes-section.ts';
import { fakeContext } from './helpers/app-context.ts';
import { createPersonStore } from '../src/store/person-store.ts';
import { createFakeStorage, createFakeWindow } from './helpers/fake-storage.ts';
import {
  EVANSTON,
  claimButton,
  flow,
  open,
  passes,
  press,
  resetFlow,
} from './helpers/claim-flow.ts';
import { settle } from './helpers/app-context.ts';
/*
 * Spec 3 Task 10: Details (R21, R25, R27). The Details form sits beside the routes section and
 * shares its person store, as the volunteer view wires them.
 */
beforeEach(() => {
  resetFlow();
  document.body.insertAdjacentHTML('beforeend', '<section id="details"></section>');
});
const detailsBox = () => document.querySelector('#details') as HTMLElement;
const field = () => detailsBox().querySelector('input[type="text"]') as HTMLInputElement;
const trainedBox = () => detailsBox().querySelector('input[type="checkbox"]') as HTMLInputElement;
async function save(name: string, trained: boolean) {
  field().value = name;
  trainedBox().checked = trained;
  detailsBox()
    .querySelector('form')!
    .dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await settle();
  await settle();
}
describe('Details', () => {
  it('is collapsed, holds a labelled name field and says claims stay on the device', () => {
    const store = createPersonStore({ storage: null, eventTarget: null });
    mountPersonDetails(detailsBox(), store);
    const details = detailsBox().querySelector('details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')!.textContent).toBe('Your details');
    expect(detailsBox().querySelector(`label[for="${field().id}"]`)!.textContent).toBe('Your name');
    expect(detailsBox().querySelector('.device-note')!.textContent).toBe(
      'Claims are saved on this device only.',
    );
  });
  it('shows the saved name and Trained flag', () => {
    const store = createPersonStore({ storage: null, eventTarget: null });
    store.save('Ann', true);
    mountPersonDetails(detailsBox(), store);
    expect(field().value).toBe('Ann');
    expect(trainedBox().checked).toBe(true);
  });
  it('saves name and Trained, says so in place, and keeps the person id', async () => {
    const { section, personStore } = await open('Ann');
    const before = personStore.get()!.id;
    mountPersonDetails(detailsBox(), personStore);
    await save('  Bea  ', true);
    expect(personStore.get()).toEqual({ id: before, displayName: 'Bea', trained: true });
    expect(detailsBox().querySelector('.details-status')!.textContent).toBe('Saved.');
    section.stop();
  });
  it('refuses a bad name with the reason and leaves the saved person alone', async () => {
    const { section, personStore } = await open('Ann');
    mountPersonDetails(detailsBox(), personStore);
    await save('   ', true);
    expect(detailsBox().querySelector('.details-status')!.textContent).toBe('Enter a name.');
    expect(field().getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(field());
    expect(personStore.get()!.displayName).toBe('Ann');
    await save('x'.repeat(41), false);
    expect(detailsBox().querySelector('.details-status')!.textContent).toBe(
      'Use 40 characters or fewer.',
    );
    section.stop();
  });
});
describe('Trained next to the name', () => {
  it('appears on the boarding pass only while the flag is set, after a save in Details', async () => {
    const { section, personStore } = await open('Ann');
    mountPersonDetails(detailsBox(), personStore);
    await press(claimButton(EVANSTON));
    expect(passes()[0].textContent).toContain('Ann');
    expect(passes()[0].textContent).not.toContain('Trained');
    await save('Ann', true);
    expect(passes()[0].textContent).toContain('Ann, Trained');
    await save('Ann', false);
    expect(passes()[0].textContent).not.toContain('Trained');
    section.stop();
  });
  it('shows a hostile name as text, not markup', async () => {
    const { section, personStore } = await open('Ann');
    mountPersonDetails(detailsBox(), personStore);
    await press(claimButton(EVANSTON));
    await save('<img src=x onerror=alert(1)>', false);
    expect(passes()[0].querySelector('img')).toBeNull();
    expect(passes()[0].textContent).toContain('<img src=x onerror=alert(1)>');
    expect(flow.container.querySelectorAll('img')).toHaveLength(0);
    section.stop();
  });
});
describe('another tab changes the person', () => {
  it('fills the form and redraws the pass', async () => {
    const storage = createFakeStorage();
    const win = createFakeWindow();
    const personStore = createPersonStore({ storage, eventTarget: win });
    personStore.save('Ann', false);
    const { section } = await open(undefined, { personStore });
    mountPersonDetails(detailsBox(), personStore);
    await press(claimButton(EVANSTON));
    const other = createPersonStore({ storage, eventTarget: null });
    other.save('Cleo', true);
    win.fireStorage('layover.person.v1');
    await settle();
    expect(field().value).toBe('Cleo');
    expect(passes()[0].textContent).toContain('Cleo, Trained');
    section.stop();
    expect(win.listeners.size).toBe(1);
  });
});
describe('in the volunteer view', () => {
  it('puts Details last, collapsed, and removes every listener on teardown', async () => {
    const win = createFakeWindow();
    const storage = createFakeStorage();
    const personStore = createPersonStore({ storage, eventTarget: win });
    const claimStore = createLocalClaimStore({ storage, eventTarget: win });
    const context = {
      ...fakeContext(),
      personStore,
      claimStore,
      loadSlots: sampleSlots(),
      now: () => EVENING,
    };
    const stop = renderVolunteerView(flow.container, context);
    await settle();
    const sections = [...flow.container.children];
    expect(sections.at(-1)!.querySelector('details')!.open).toBe(false);
    expect(sections.at(-1)!.textContent).toContain('Claims are saved on this device only.');
    expect(win.listeners.size).toBeGreaterThan(0);
    stop();
    expect(win.listeners.size).toBe(0);
  });
});
