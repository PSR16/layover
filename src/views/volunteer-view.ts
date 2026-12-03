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
import { createRouteSelection } from '../lib/route-selection.ts';
import { mountNightSection } from './night-section.ts';
import { mountPersonDetails } from './person-details.ts';
import { createRouteMapPanel } from './route-map-panel.ts';
import { mountRoutesSection } from './routes-section.ts';
import type { RowsUpdate } from './routes-state.ts';
function makeSection(page: Document, label: string): HTMLElement {
  const section = page.createElement('section');
  section.setAttribute('aria-label', label);
  return section;
}
function markSelectedRow(routes: HTMLElement, routeId: string | null) {
  for (const row of routes.querySelectorAll<HTMLElement>('.route-row')) {
    row.classList.toggle('route-row-selected', row.dataset.routeId === routeId);
  }
}
function mountMap(page: Document, mapSection: HTMLElement, context: AppContext) {
  const selection = createRouteSelection();
  const { latitude, longitude } = context.city.center;
  const map = createRouteMapPanel(page, {
    center: [latitude, longitude],
    onSelect: selection.select,
    loadLeafletModule: context.loadLeafletModule,
  });
  mapSection.append(map.element);
  const onRows = ({ rows, centreOf, levelOnly }: RowsUpdate) => {
    selection.reconcile(rows.map((row) => row.route.id));
    const shown = levelOnly ? rows.map((row) => ({ ...row, slotLines: [] })) : rows;
    const paths = new Map(rows.map((row) => [row.route.id, cleanPath(row.route.path)]));
    map.setPins(buildPinSpecs(shown, centreOf), (id) => paths.get(id));
    map.select(selection.get());
  };
  return { selection, map, onRows };
}
/** @returns {() => void} cleanup */
export function renderVolunteerView(container: HTMLElement, context: AppContext): () => void {
  const page = container.ownerDocument;
  const night = makeSection(page, 'Tonight');
  const mapSection = makeSection(page, 'Route map');
  const routes = makeSection(page, 'Routes');
  const details = makeSection(page, DETAILS_LABEL);
  container.replaceChildren(night, mapSection, routes, ...(context.personStore ? [details] : []));
  const { selection, map, onRows } = mountMap(page, mapSection, context);
  const section = mountRoutesSection(routes, context, {
    selectedRouteId: selection.get,
    onRows,
    onSelectRoute: selection.select,
  });
  const stopSelection = selection.subscribe((id) => {
    map.select(id);
    markSelectedRow(routes, id);
  });
  const person = context.personStore ? mountPersonDetails(details, context.personStore) : null;
  const stopNight = mountNightSection(night, {
    ...context,
    idPrefix: 'volunteer',
    compact: true,
    onScoring: section.update,
  });
  return () => {
    stopNight();
    stopSelection();
    section.stop();
    map.stop();
    person?.stop();
  };
}
