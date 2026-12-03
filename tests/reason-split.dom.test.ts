// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import { startApp } from '../src/app.ts';
import { findReplayNight } from '../src/data/replay-nights.ts';
import { fakeLoaders, settle } from './helpers/app-context.ts';
import { realBuildings } from './helpers/buildings.ts';
import { fakeLeafletLoader } from './helpers/fake-leaflet.ts';

/*
 * Spec 4 R26 (spec 3 follow-up B): the night panel states the night-wide reasons once, and a route
 * row adds only what is specific to its riskiest place.
 */
let root: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = '<main id="app"></main>';
  root = document.querySelector('#app') as HTMLElement;
  window.location.hash = '';
});

async function openVolunteer() {
  const stop = startApp({
    root,
    browserWindow: window,
    deps: {
      loadLeafletModule: fakeLeafletLoader,
      loaders: fakeLoaders(),
      loadBuildings: async () => ({ buildings: realBuildings(), loaded: [], failed: [] }),
      now: () => new Date('2026-11-27T03:00:00Z'),
    },
  });
  window.location.hash = '#volunteer';
  await settle();
  await settle();
  const select = root.querySelector('select') as HTMLSelectElement;
  select.value = findReplayNight('news-2023-10-04').id;
  select.dispatchEvent(new window.Event('change', { bubbles: true }));
  await settle();
  await settle();
  return stop;
}

const texts = (selector: string) =>
  [...root.querySelectorAll(selector)].map((node) => node.textContent);

describe('volunteer view reasons', () => {
  it('states night-wide reasons once, in the night panel, and not again on any route row', async () => {
    const stop = await openVolunteer();
    const night = texts('section[aria-label="Tonight"] .board-reasons li');
    const routes = texts('.route-row .board-reasons li');
    expect(night.length).toBeGreaterThan(0);
    for (const reason of routes) expect(night).not.toContain(reason);
    stop();
  });
  it('says a route is rated from tonight when it has no reason of its own', async () => {
    const stop = await openVolunteer();
    for (const row of root.querySelectorAll('.route-row')) {
      const own = row.querySelectorAll('.board-reasons li').length;
      const fallback = row.textContent?.includes("Rated from tonight's conditions.") ?? false;
      expect(own > 0 || fallback || row.querySelector('.risk-badge') === null).toBe(true);
      expect(own > 0 && fallback).toBe(false);
    }
    stop();
  });
});
