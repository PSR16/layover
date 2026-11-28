// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import { mountRoutes, TONIGHT } from './helpers/routes-section.ts';
import { settle } from './helpers/app-context.ts';
import { realBuildings } from './helpers/buildings.ts';
let container;
beforeEach(() => {
  document.body.innerHTML = '<section id="slot"></section>';
  container = document.querySelector('#slot');
});
const mount = (options) => mountRoutes(container, options);
const names = () => [...container.querySelectorAll('.route-name')].map((node) => node.textContent);
describe('routes section: places and text', () => {
  it("opens a route's places with Show places and closes them with Hide places", async () => {
    const { section } = await mount();
    const row = container.querySelector('.route-row');
    const button = row.querySelector('.route-places-button');
    expect(button.textContent).toBe('Show places');
    expect(row.querySelector('.route-places').hidden).toBe(true);
    button.click();
    await settle();
    await settle();
    const opened = container.querySelector('.route-row');
    expect(opened.querySelector('.route-places-button').textContent).toBe('Hide places');
    expect(opened.querySelector('.route-places-button').getAttribute('aria-expanded')).toBe('true');
    expect(opened.querySelectorAll('.place-row').length).toBeGreaterThan(0);
    opened.querySelector('.route-places-button').click();
    expect(container.querySelector('.route-row .route-places').hidden).toBe(true);
    section.stop();
  });
  it('shows hostile route and place text as text', async () => {
    const hostile = '<img src=x onerror="window.pwned=1">';
    const route = { id: 'bad', name: hostile, placeIds: ['nowhere-1'], source: 'sample' };
    const loaded = {
      routes: [route],
      slots: [],
      loaded: [{ id: 's', savedOn: TONIGHT }],
      failed: [],
      dropped: 0,
    };
    const { section } = await mount({
      loadSlots: async () => loaded,
      buildings: [{ ...realBuildings()[0], id: 'nowhere-1', name: hostile }],
    });
    expect(names()).toEqual([hostile]);
    expect(container.querySelector('img')).toBeNull();
    const notes = [...container.querySelectorAll('.route-note')].map((node) => node.textContent);
    expect(notes.join(' ')).toContain(hostile);
    section.stop();
  });
});
