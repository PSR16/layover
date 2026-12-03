// The org view in every state, for the safety and accessibility scans. Not a test file.
import { createSampleSlotSource, loadSlots } from '../../src/api/slot-sources.ts';
import { CHICAGO } from '../../src/config/city.ts';
import { findReplayNight } from '../../src/data/replay-nights.ts';
import { SAMPLE_ROUTES } from '../../src/data/routes.ts';
import { SLOTS_STORAGE_KEY } from '../../src/store/local-slot-store.ts';
import { settle } from './app-context.ts';
import { createFakeStorage } from './fake-storage.ts';
import { mountOrg, person, slotOn, type Options } from './org-gaps.ts';
import { button, field, routeOf, submit, tap, type } from './org-slots.ts';
import { AFTER_DAWN, EVENING, TONIGHT } from './routes-section.ts';

type Mounted = Awaited<ReturnType<typeof mountOrg>>;
export interface Scene {
  root: HTMLElement;
  mounted: Mounted;
}
export const scene = { stops: [] as Array<() => void> };
export function resetScene(): HTMLElement {
  document.body.innerHTML = '<main id="app"></main>';
  return document.querySelector('#app') as HTMLElement;
}
export function stopScene() {
  for (const stop of scene.stops) stop();
  scene.stops = [];
}
export async function open(options?: Options): Promise<Scene> {
  const root = resetScene();
  const mounted = await mountOrg(root, options);
  scene.stops.push(mounted.stop);
  return { root, mounted };
}
async function busy() {
  for (let round = 0; round < 6; round += 1) await settle();
}
export async function press(element: Element | null) {
  (element as HTMLElement).click();
  await busy();
}
export const ONLY_MUSEUM = { sampleRoutes: ['museum-campus'] };
const demoButton = (root: HTMLElement) => root.querySelector<HTMLElement>('.demo-button');
async function chooseLevel(mounted: Mounted, level: string) {
  mounted.context.store.set({ sampleLevel: level });
  await busy();
}
async function openHigh(options?: Options): Promise<Scene> {
  const made = await open(options);
  await chooseLevel(made.mounted, 'heavy');
  return made;
}
async function everyRouteCovered(): Promise<Scene> {
  const sample = await createSampleSlotSource(() => EVENING, CHICAGO).load(TONIGHT);
  const slots = sample.slots.filter((slot) => slot.kind === 'regular');
  const made = await open({
    loadSlots: async () => ({
      routes: SAMPLE_ROUTES,
      slots: slots.map((slot) => ({ ...slot, needed: 1 })),
      loaded: [{ id: 'x', savedOn: TONIGHT }],
      failed: [],
      dropped: 0,
    }),
  });
  for (const [index, slot] of slots.entries()) {
    await made.mounted.claimStore.claim(slot as never, { ...person, id: `p${index}` }, EVENING);
  }
  await busy();
  return made;
}
async function failedLoad(): Promise<Scene> {
  return open({
    loadSlots: async () => {
      throw new Error('down');
    },
  });
}
async function cancelledSlot(): Promise<Scene> {
  const made = await open(ONLY_MUSEUM);
  const result = await made.mounted.slotStore.create(
    {
      routeId: 'lakefront-south',
      startClock: '05:30',
      endClock: '06:30',
      needed: 2,
      kind: 'regular',
    },
    EVENING,
  );
  await busy();
  const id = (result as { slot: { id: string } }).slot.id;
  await press(made.root.querySelector(`.org-slot[data-slot-id="${id}"] .slot-control`));
  await press(made.root.querySelector('.editor-cancel'));
  return made;
}
async function formErrors(): Promise<Scene> {
  const made = await open(ONLY_MUSEUM);
  await tap(routeOf(made.root, 'lakefront-south').querySelector('.route-add'));
  type(field(made.root, 'start'), '');
  type(field(made.root, 'needed'), '0');
  await submit(made.root);
  return made;
}
async function duplicateRefused(): Promise<Scene> {
  const made = await open(ONLY_MUSEUM);
  await made.mounted.slotStore.create(
    {
      routeId: 'lakefront-south',
      startClock: '05:30',
      endClock: '06:30',
      needed: 2,
      kind: 'regular',
    },
    EVENING,
  );
  await busy();
  await tap(routeOf(made.root, 'lakefront-south').querySelector('.route-add'));
  type(field(made.root, 'start'), '05:30');
  type(field(made.root, 'end'), '06:30');
  await submit(made.root);
  return made;
}
async function patrolsEnded(): Promise<Scene> {
  const made = await open();
  made.mounted.clock.now = AFTER_DAWN;
  await made.mounted.claimStore.claim(slotOn('museum-campus') as never, person, EVENING);
  await busy();
  return made;
}
async function replayNight(): Promise<Scene> {
  const made = await open();
  made.mounted.context.store.set({ nightId: findReplayNight('news-2023-10-04').id });
  await busy();
  return made;
}
async function peopleList(): Promise<Scene> {
  const made = await open();
  const slots = (await loadSlots(TONIGHT, [createSampleSlotSource(() => EVENING, CHICAGO)])).slots;
  made.mounted.context.personStore?.save('Sam', false);
  await made.mounted.claimStore.claim(
    slots[0],
    made.mounted.context.personStore?.get() as never,
    EVENING,
  );
  await busy();
  return made;
}
async function damagedStorage(): Promise<Scene> {
  const storage = createFakeStorage();
  storage.data.set(SLOTS_STORAGE_KEY, '{not json');
  return open({ slotStorage: storage });
}
async function postedSurge(): Promise<Scene> {
  const made = await openHigh();
  await press(made.root.querySelector('.surge-post'));
  return made;
}
async function demoLoaded(): Promise<Scene> {
  const made = await open();
  await press(demoButton(made.root));
  return made;
}
async function demoCleared(): Promise<Scene> {
  const made = await demoLoaded();
  await press(demoButton(made.root));
  return made;
}
async function formOpenFromGap(): Promise<Scene> {
  const made = await open(ONLY_MUSEUM);
  await tap(made.root.querySelector('.gap-add'));
  return made;
}
async function formPosted(): Promise<Scene> {
  const made = await formOpenFromGap();
  await press(button(made.root, 'Post slot'));
  return made;
}
export const ORG_STATES: Record<string, () => Promise<Scene>> = {
  loading: () => open({ loadSlots: () => new Promise(() => {}) }),
  'tonight with gaps': () => open(),
  'no gaps': everyRouteCovered,
  'patrols ended': patrolsEnded,
  'failed with retry': failedLoad,
  'replay night': replayNight,
  'add form open': formOpenFromGap,
  'slot posted': formPosted,
  'form errors': formErrors,
  'duplicate refused': duplicateRefused,
  'slot cancelled': cancelledSlot,
  'extra patrol ready': () => openHigh(),
  'extra patrol posted': postedSurge,
  'people list': peopleList,
  'demo loaded': demoLoaded,
  'demo cleared': demoCleared,
  'damaged storage': damagedStorage,
  'unsaved storage': () => open({ slotStorage: null }),
};
/** What proves each state is on screen, so a scan never runs on the wrong view. */
export const ORG_PROOF: Record<string, (root: HTMLElement) => boolean> = {
  loading: (root) => root.textContent?.includes('Loading slots.') === true,
  'tonight with gaps': (root) => root.querySelectorAll('.gap-row').length === 3,
  'no gaps': (root) => root.textContent?.includes('No gaps tonight.') === true,
  'patrols ended': (root) => root.textContent?.includes("Tonight's patrols have ended.") === true,
  'failed with retry': (root) =>
    root.textContent?.includes('Could not load slots. Showing none. Retry.') === true &&
    root.querySelector('.routes-retry') !== null,
  'replay night': (root) =>
    root.textContent?.includes('Replay night') === true &&
    root.textContent.includes('Slots are offered for tonight only.'),
  'add form open': (root) => root.querySelectorAll('.gap-row form.slot-editor').length === 1,
  'slot posted': (root) => root.textContent?.includes('Posted slot for') === true,
  'form errors': (root) => root.querySelector('#slot-editor-error-start') !== null,
  'duplicate refused': (root) => root.querySelector('.editor-form-error') !== null,
  'slot cancelled': (root) =>
    root.querySelector('.org-slot[data-state="cancelled"] .slot-control') !== null,
  'extra patrol ready': (root) => root.querySelector('.surge-post') !== null,
  'extra patrol posted': (root) => root.querySelector('.surge-posted') !== null,
  'people list': (root) => root.querySelectorAll('.person-row').length > 0,
  'demo loaded': (root) => demoButton(root)?.textContent === 'Clear demo claims',
  'demo cleared': (root) => demoButton(root)?.textContent === 'Load demo claims',
  'damaged storage': (root) =>
    root.textContent?.includes('Saved slots could not be read. Starting empty.') === true,
  'unsaved storage': (root) =>
    root.textContent?.includes('Slots are not saved on this device.') === true,
};
