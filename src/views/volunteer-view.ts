/**
 * volunteer view (#volunteer): the night's risk now, then a map with one pin per route, then the
 * routes ranked for that night with their open slots, and each route's places on request (spec 3
 * R34, R44; spec 7 R8). Boarding passes sit above the routes. The map loads on its own and never
 * blocks the list or a claim (spec 7 R37). Details (name, Trained, where claims are kept) closes
 * the view. Credits sit in the night panel and under the routes.
 */
import type { AppContext } from '../context.ts';
import { DETAILS_LABEL } from '../lib/patrol-copy.ts';
import { cleanPath, buildPinSpecs } from '../lib/route-pins.ts';
import { createSheet, type Sheet } from '../components/sheet.ts';
import { createRouteSelection, type RouteSelection } from '../lib/route-selection.ts';
import { mountNightSection } from './night-section.ts';
import { mountPersonDetails } from './person-details.ts';
import { createRouteMapPanel, type MapStatus } from './route-map-panel.ts';
import { mountRoutesSection, type RoutesSection } from './routes-section.ts';
import { isClaimable } from './routes-slots.ts';
import type { RowsUpdate } from './routes-state.ts';
/** Wait for the on-screen keyboard to finish opening before scrolling a field into view. */
const KEYBOARD_DELAY_MS = 250;
function makeSection(page: Document, label: string): HTMLElement {
  const section = page.createElement('section');
  section.setAttribute('aria-label', label);
  return section;
}
/** Pins and rows share one selection. A pin press also brings the row into view (R20). */
function mountMap(page: Document, mapSection: HTMLElement, context: AppContext, wiring: Wiring) {
  const { selection, sheet } = wiring;
  const { latitude, longitude } = context.city.center;
  const map = createRouteMapPanel(page, {
    center: [latitude, longitude],
    onSelect: (id) => {
      selection.select(id);
      sheet.raiseTo('half');
      scrollRowIntoView(wiring.routes, id);
    },
    loadLeafletModule: context.loadLeafletModule,
    onStatus: wiring.onMapStatus,
  });
  mapSection.append(map.element);
  let lastPassCount: number | null = null;
  const onRows = ({ rows, centreOf, levelOnly, passCount }: RowsUpdate) => {
    wiring.reconciling = true;
    // With no valid selection, start on the first route that has a slot to claim (R22).
    const claimable = rows.find((row) => row.slotLines.some(isClaimable));
    selection.reconcile(
      rows.map((row) => row.route.id),
      claimable?.route.id ?? null,
    );
    wiring.reconciling = false;
    const shown = levelOnly ? rows.map((row) => ({ ...row, slotLines: [] })) : rows;
    const paths = new Map(rows.map((row) => [row.route.id, cleanPath(row.route.path)]));
    map.setPins(buildPinSpecs(shown, centreOf), (id) => paths.get(id));
    map.select(selection.get());
    showNewPass(sheet, wiring, passCount, lastPassCount);
    lastPassCount = passCount;
  };
  return { map, onRows };
}
/**
 * A new pass is shown at once (R23). On the first draw with a saved pass (coming back from the
 * organization view), the sheet also opens to half and brings the selected route into view, so a
 * slot posted meanwhile is seen without a tap. With no pass the sheet stays low.
 */
function showNewPass(sheet: Sheet, wiring: Wiring, passCount: number | null, last: number | null) {
  if (passCount === null) return;
  if (last !== null && passCount > last) return sheet.raiseTo('half');
  if (last !== null || passCount === 0) return;
  sheet.raiseTo('half');
  // The list is replaced right after this call, so wait for the new rows.
  wiring.routes.ownerDocument.defaultView?.setTimeout(() => {
    const id = wiring.selection.get();
    if (id) scrollRowIntoView(wiring.routes, id);
  }, 0);
}
function scrollRowIntoView(routes: HTMLElement, routeId: string) {
  for (const row of routes.querySelectorAll<HTMLElement>('.route-row')) {
    if (row.dataset.routeId === routeId) row.scrollIntoView?.({ block: 'nearest' });
  }
}
/** A field in the sheet must stay in view when the on-screen keyboard opens. */
function keepFieldVisible(sheet: Sheet, page: Document): () => void {
  const reveal = () => {
    const active = page.activeElement;
    if (active instanceof HTMLInputElement && sheet.body.contains(active)) {
      active.scrollIntoView?.({ block: 'center' });
    }
  };
  const onFocus = (event: FocusEvent) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    sheet.raiseTo('half');
    page.defaultView?.setTimeout(reveal, KEYBOARD_DELAY_MS);
  };
  const viewport = page.defaultView?.visualViewport;
  sheet.body.addEventListener('focusin', onFocus);
  viewport?.addEventListener('resize', reveal);
  return () => {
    sheet.body.removeEventListener('focusin', onFocus);
    viewport?.removeEventListener('resize', reveal);
  };
}
function followSelection(
  wiring: Wiring,
  map: { select: (id: string | null) => void },
  section: RoutesSection,
) {
  return wiring.selection.subscribe((id) => {
    map.select(id);
    if (wiring.reconciling) return;
    section.redraw();
    if (id) scrollRowIntoView(wiring.routes, id);
  });
}
interface Wiring {
  selection: RouteSelection;
  sheet: Sheet;
  routes: HTMLElement;
  reconciling: boolean;
  onMapStatus: (status: MapStatus) => void;
}
function buildFrame(page: Document, context: AppContext, container: HTMLElement) {
  const night = makeSection(page, 'Tonight');
  const mapSection = makeSection(page, 'Route map');
  const routes = makeSection(page, 'Routes');
  const details = makeSection(page, DETAILS_LABEL);
  const sheet = createSheet(page);
  // Details (name, Trained) sits at the end of the sheet so the stage keeps its height (R8).
  details.classList.add('sheet-extra');
  sheet.body.append(routes, ...(context.personStore ? [details] : []));
  container.replaceChildren(night, mapSection, sheet.element);
  return { night, mapSection, routes, details, sheet };
}
/**
 * The view fills the screen under the header (spec 7 R8, R35). `data-map` says whether the map is
 * loading, drawn or failed. When it failed, CSS drops the stage and shows an ordinary list (R25).
 */
function enterStage(container: HTMLElement) {
  container.classList.add('volunteer-stage');
  container.dataset.map = 'loading';
  return {
    setMap: (status: MapStatus) => {
      container.dataset.map = status;
    },
    leave: () => {
      container.classList.remove('volunteer-stage');
      delete container.dataset.map;
    },
  };
}
/** @returns {() => void} cleanup */
export function renderVolunteerView(container: HTMLElement, context: AppContext): () => void {
  const page = container.ownerDocument;
  const { night, mapSection, routes, details, sheet } = buildFrame(page, context, container);
  const stage = enterStage(container);
  const wiring: Wiring = {
    selection: createRouteSelection(),
    sheet,
    routes,
    reconciling: false,
    onMapStatus: stage.setMap,
  };
  const { map, onRows } = mountMap(page, mapSection, context, wiring);
  const { selection } = wiring;
  const section = mountRoutesSection(routes, context, {
    selectedRouteId: selection.get,
    onRows,
    onSelectRoute: selection.select,
  });
  // A selection made while drawing is read by that same draw. Any other change redraws, so the
  // amber button moves to the selected route (R22).
  const stopSelection = followSelection(wiring, map, section);
  const stopField = keepFieldVisible(sheet, page);
  const person = context.personStore ? mountPersonDetails(details, context.personStore) : null;
  const stopNight = mountNightSection(night, {
    ...context,
    idPrefix: 'volunteer',
    compact: true,
    onScoring: section.update,
  });
  return () => {
    stopNight();
    stage.leave();
    stopSelection();
    stopField();
    section.stop();
    map.stop();
    person?.stop();
  };
}
