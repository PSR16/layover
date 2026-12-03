/**
 * The People section of the organization view (spec 4 R24, R25): everyone who holds a claim
 * tonight, with the Trained checkbox and their slots, then the quiet demo buttons. The list
 * reloads whenever the claim, slot, person or roster store changes, so a claim in the volunteer
 * view or a demo load shows without a reload. No network.
 */
import { SAMPLE_PEOPLE } from '../data/sample-claims.ts';
import type { AppContext } from '../context.ts';
import { createPersonRow, type PersonRowModel } from '../components/person-row.ts';
import { locationOf } from '../lib/city-config.ts';
import { createBadge } from '../components/badge.ts';
import { CLEAR_DEMO_BUTTON, LOAD_DEMO_BUTTON, SAMPLE_LABEL } from '../lib/patrol-copy.ts';
import {
  DEMO_CLEARED_TEXT,
  DEMO_NOTE,
  demoLoadedText,
  PEOPLE_FAILED,
  PEOPLE_HEADING,
  PEOPLE_NONE,
} from '../lib/people-copy.ts';
import { buildPeople, type PersonRow } from '../lib/people-list.ts';
import type { Claim, Route, Slot } from '../lib/patrol-types.ts';
import { formatWindow } from '../lib/slot-windows.ts';
import { nightOfTonight } from '../lib/tonight.ts';
import { clearDemoClaims, hasDemo, loadDemoClaims } from './people-demo.ts';
export interface PeopleSection {
  stop: () => void;
}
interface Loaded {
  slots: Slot[];
  routes: Route[];
  claims: Claim[];
}
function tonightOf(context: AppContext): string {
  const now = context.now?.() ?? new Date();
  return nightOfTonight(now, locationOf(context.city));
}
function modelOf(row: PersonRow, loaded: Loaded, context: AppContext): PersonRowModel {
  const routeNames = new Map(loaded.routes.map((route) => [route.id, route.name]));
  const own = context.personStore?.get()?.id === row.personId;
  const inRoster = context.rosterStore?.list().some((entry) => entry.id === row.personId) ?? false;
  const zone = context.city.timeZone;
  return {
    personId: row.personId,
    name: row.name,
    trained: row.trained,
    sample: row.sample,
    canChangeTrained: own || inRoster,
    lines: row.slots.map(
      (line) =>
        `${routeNames.get(line.routeId) ?? line.routeId}, ${formatWindow(line.startsAt, line.endsAt, zone)}`,
    ),
  };
}
function peopleOf(loaded: Loaded, context: AppContext): PersonRow[] {
  return buildPeople({
    claims: loaded.claims,
    slotsById: new Map(loaded.slots.map((slot) => [slot.id, slot])),
    person: context.personStore?.get() ?? null,
    roster: [...(context.rosterStore?.list() ?? []), ...SAMPLE_PEOPLE],
    nightOf: tonightOf(context),
  });
}
function changeTrained(context: AppContext, personId: string, trained: boolean): void {
  const own = context.personStore?.get();
  if (own?.id === personId) context.personStore?.save(own.displayName, trained);
  else context.rosterStore?.setTrained(personId, trained);
}
function line(page: Document, tag: string, className: string, content: string): HTMLElement {
  const element = page.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}
interface View {
  page: Document;
  body: HTMLElement;
  announce: (text: string) => void;
  context: AppContext;
  loaded: Loaded | null;
  failed: boolean;
  busy: boolean;
  stopped: boolean;
  runDemo: () => void;
}
function createDemoButton(view: View, demoLoaded: boolean): HTMLButtonElement {
  const button = view.page.createElement('button');
  button.type = 'button';
  button.className = 'demo-button';
  button.textContent = demoLoaded ? CLEAR_DEMO_BUTTON : LOAD_DEMO_BUTTON;
  button.dataset.focusKey = 'demo';
  button.addEventListener('click', view.runDemo);
  return button;
}
/** When everyone listed is sample data the heading says so once; a mixed list labels each sample person. */
function allSample(rows: readonly PersonRow[]): boolean {
  return rows.length > 0 && rows.every((row) => row.sample);
}
function drawList(view: View, loaded: Loaded): HTMLElement {
  const rows = peopleOf(loaded, view.context);
  const labelledOnce = allSample(rows);
  if (rows.length === 0) return line(view.page, 'p', 'board-status', PEOPLE_NONE);
  const list = view.page.createElement('ul');
  list.className = 'people-list';
  for (const row of rows) {
    const model = { ...modelOf(row, loaded, view.context), sample: row.sample && !labelledOnce };
    list.append(
      createPersonRow(view.page, model, (trained) =>
        changeTrained(view.context, row.personId, trained),
      ),
    );
  }
  return list;
}
function restoreFocus(view: View, key: string | undefined): void {
  if (!key) return;
  const again = [...view.body.querySelectorAll<HTMLElement>('[data-focus-key]')].find(
    (element) => element.dataset.focusKey === key,
  );
  again?.focus();
}
function drawDemo(view: View, loaded: Loaded): HTMLElement[] {
  const { context, page } = view;
  if (!context.claimStore || !context.rosterStore) return [];
  const demoLoaded = hasDemo(loaded.claims, context.rosterStore.list().length);
  return [createDemoButton(view, demoLoaded), line(page, 'p', 'demo-note', DEMO_NOTE)];
}
function draw(view: View): void {
  const { page, loaded } = view;
  const keep = (page.activeElement as HTMLElement | null)?.dataset?.focusKey;
  const header = page.createElement('div');
  header.className = 'routes-header';
  header.append(line(page, 'h2', 'board-title', PEOPLE_HEADING));
  if (loaded && allSample(peopleOf(loaded, view.context))) {
    header.append(createBadge(page, { text: SAMPLE_LABEL, tone: 'sample' }));
  }
  const parts: HTMLElement[] = [header];
  if (view.failed) parts.push(line(page, 'p', 'board-status', PEOPLE_FAILED));
  if (loaded) parts.push(drawList(view, loaded), ...drawDemo(view, loaded));
  view.body.replaceChildren(...parts);
  restoreFocus(view, keep);
}
async function fetchLoaded(context: AppContext): Promise<Loaded | null> {
  const nightOf = tonightOf(context);
  const [slots, claims] = await Promise.all([
    context.loadSlots?.(nightOf).catch(() => null) ?? Promise.resolve(null),
    context.claimStore?.list(nightOf).catch(() => null) ?? Promise.resolve([] as Claim[]),
  ]);
  if (!slots || !claims) return null;
  return { slots: slots.slots, routes: slots.routes, claims };
}
function createReloader(view: View) {
  let request = 0;
  return async () => {
    request += 1;
    const mine = request;
    const result = await fetchLoaded(view.context);
    if (mine !== request || view.stopped) return;
    view.failed = result === null;
    view.loaded = result ?? view.loaded;
    draw(view);
  };
}
async function toggleDemo(view: View, reload: () => Promise<void>): Promise<void> {
  const { context } = view;
  if (view.busy || !context.rosterStore) return;
  view.busy = true;
  const fresh = (await fetchLoaded(context)) ?? view.loaded;
  if (fresh) await applyDemo(view, fresh);
  view.busy = false;
  await reload();
}
async function applyDemo(view: View, fresh: Loaded): Promise<void> {
  const { context } = view;
  if (hasDemo(fresh.claims, context.rosterStore?.list().length ?? 0)) {
    await clearDemoClaims(context, fresh.claims);
    view.announce(DEMO_CLEARED_TEXT);
    return;
  }
  const outcome = await loadDemoClaims(context, fresh.slots, fresh.claims);
  view.announce(demoLoadedText(outcome.claimed));
}
export function mountPeopleSection(container: HTMLElement, context: AppContext): PeopleSection {
  const page = container.ownerDocument;
  const body = page.createElement('div');
  const live = line(page, 'div', 'live-region', '');
  live.setAttribute('aria-live', 'polite');
  live.setAttribute('aria-atomic', 'true');
  container.replaceChildren(body, live);
  const view: View = {
    page,
    body,
    context,
    announce: (text) => (live.textContent = text),
    loaded: null,
    failed: false,
    busy: false,
    stopped: false,
    runDemo: () => void toggleDemo(view, reload),
  };
  const reload = createReloader(view);
  const stops = [
    context.claimStore?.subscribe(() => void reload()),
    context.slotStore?.subscribe(() => void reload()),
    context.personStore?.subscribe(() => void reload()),
    context.rosterStore?.subscribe(() => void reload()),
  ];
  draw(view);
  void reload();
  return {
    stop() {
      view.stopped = true;
      for (const stop of stops) stop?.();
    },
  };
}
