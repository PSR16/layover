// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import { startApp } from '../src/app.ts';
import { SAMPLE_ROUTES } from '../src/data/routes.ts';
import { findReplayNight } from '../src/data/replay-nights.ts';
import { fakeLoaders, settle } from './helpers/app-context.ts';
import { makeBuilding, realBuildings } from './helpers/buildings.ts';
import { fakeLeafletLoader } from './helpers/fake-leaflet.ts';
/*
 * Spec 3 R44: the volunteer view lists a route's places under "Show places", with the same place
 * rows, labels and detail as the org list. These tests replace the spec 2 checks on the old
 * top-5 list (same label, no handling words and hostile-text checks, now under a route).
 */
let root;
const SECOND_PLACE = 'e9a61b32-6709-4960-9529-0e8d149de1ca';
beforeEach(() => {
  document.body.innerHTML = '<main id="app"></main>';
  root = document.querySelector('#app');
  window.location.hash = '';
});
const ROUTE_NAME = 'Lakefront south';
async function open(hash, buildings = realBuildings()) {
  const stop = startApp({
    root,
    browserWindow: window,
    deps: {
      loadLeafletModule: fakeLeafletLoader,
      loaders: fakeLoaders(),
      loadBuildings: async () => ({ buildings, loaded: [], failed: [] }),
      now: () => new Date('2026-11-27T03:00:00Z'),
    },
  });
  window.location.hash = hash;
  await settle();
  await settle();
  const select = root.querySelector('select');
  if (select) {
    select.value = findReplayNight('news-2023-10-04').id;
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
    await settle();
    await settle();
  }
  return stop;
}
function routeRow(name = ROUTE_NAME) {
  return [...root.querySelectorAll('.route-row')].find(
    (row) => row.querySelector('.route-name').textContent === name,
  );
}
async function showPlaces(name = ROUTE_NAME) {
  routeRow(name).querySelector('.route-places-button').click();
  await settle();
  await settle();
}
describe('volunteer view places under a route (R44)', () => {
  it('replaces the top-5 list: no list until a route is opened, no map, no Show more', async () => {
    const stop = await open('#volunteer');
    expect(root.querySelectorAll('.route-row')).toHaveLength(3);
    expect(root.querySelectorAll('.place-row')).toHaveLength(0);
    await showPlaces();
    expect(root.querySelectorAll('.place-row').length).toBeGreaterThan(0);
    expect(root.querySelector('.map-toggle')).toBeNull();
    expect(root.querySelector('.place-more')).toBeNull();
    stop();
  });
  it('lists only the places of that route, low ones included', async () => {
    const stop = await open('#volunteer');
    await showPlaces();
    const shown = [...routeRow().querySelectorAll('.place-row')].map((row) => row.dataset.placeId);
    const route = SAMPLE_ROUTES.find((entry) => entry.name === ROUTE_NAME);
    expect(shown.toSorted()).toEqual(route.placeIds.toSorted());
    stop();
  });
  it('uses the same labels and detail as the org list', async () => {
    const stop = await open('#volunteer');
    await showPlaces();
    const text = routeRow().querySelector('.place-list').textContent;
    expect(text).toMatch(/Elevated|High|Low/);
    expect(text).toContain('Sample data');
    routeRow().querySelector('.place-row > button').click();
    expect(routeRow().querySelector('.place-detail:not([hidden])').textContent).toMatch(
      /Lighting not known|assum/i,
    );
    stop();
  });
  it('keeps claim controls out of the place rows (the wording scan is in volunteer-safety)', async () => {
    const stop = await open('#volunteer');
    await showPlaces();
    routeRow().querySelector('.place-row > button').click();
    expect(routeRow().querySelector('.place-list .claim-button')).toBeNull();
    stop();
  });
  it('renders hostile building names as text', async () => {
    const hostile = '<img src=x onerror="window.pwned=1"><script>window.pwned=1</script>';
    const buildings = realBuildings().map((building) =>
      building.id === SECOND_PLACE
        ? makeBuilding(SECOND_PLACE, { kind: 'stadium', name: hostile })
        : building,
    );
    const stop = await open('#volunteer', buildings);
    await showPlaces();
    expect(root.querySelector('.route-list img')).toBeNull();
    expect(root.querySelector('.route-list script')).toBeNull();
    const names = [...root.querySelectorAll('.place-name')].map((node) => node.textContent);
    expect(names).toContain(hostile);
    stop();
  });
  it('shows the building credits once, however many routes are open', async () => {
    const stop = await open('#volunteer');
    await showPlaces();
    await showPlaces('Museum Campus');
    expect(root.textContent.match(/Overture Maps Foundation/g)).toHaveLength(1);
    stop();
  });
  it('keeps the org view with its list and map button, and its own slot-managing routes', async () => {
    const stop = await open('#org', realBuildings());
    expect(root.querySelector('.map-toggle')).not.toBeNull();
    // Spec 4 Task 6: the org view now lists the routes with their slots (it used to have none).
    expect(root.querySelector('.route-list.org-routes')).not.toBeNull();
    expect(root.querySelector('.place-list')).not.toBeNull();
    stop();
  });
});
