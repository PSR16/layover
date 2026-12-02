// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mountOrg } from './helpers/org-gaps.ts';
import { settle } from './helpers/app-context.ts';
import { NIGHT, button, field, routeOf, submit, tap, type } from './helpers/org-slots.ts';

let container: HTMLElement;
let stops: Array<() => void> = [];
beforeEach(() => {
  document.body.innerHTML = '<main id="app"></main>';
  container = document.querySelector('#app') as HTMLElement;
});
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
});
async function mount(options?: Options) {
  const mounted = await mountOrg(container, options);
  stops.push(mounted.stop);
  return mounted;
}
const ONLY_MUSEUM = { sampleRoutes: ['museum-campus'] };

describe('add slot from a gap (R16)', () => {
  it('opens the form in the row, prefilled, and posts in 2 taps', async () => {
    const { slotStore } = await mount(ONLY_MUSEUM);
    const gap = container.querySelector('.gap-row[data-gap-kind="no-slot"]') as HTMLElement;
    const routeId = gap.dataset.routeId as string;
    await tap(gap.querySelector('.gap-add'));
    const opened = container.querySelector(`.gap-row[data-route-id="${routeId}"]`) as HTMLElement;
    expect(opened.querySelector('form.slot-editor')).not.toBeNull();
    expect(opened.querySelector('.gap-add')).toBeNull();
    expect(field(container, 'start').value).toMatch(/^\d\d:\d\d$/);
    expect(field(container, 'end').value).toMatch(/^\d\d:\d\d$/);
    expect(field(container, 'needed').value).toBe('2');
    expect(document.activeElement).toBe(field(container, 'start'));
    await tap(button(opened, 'Post slot'));
    const saved = await slotStore.list(NIGHT);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ routeId, needed: 2, source: 'coordinator' });
    expect(
      container.querySelector(`.gap-row[data-route-id="${routeId}"][data-gap-kind="no-slot"]`),
    ).toBeNull();
    expect(routeOf(container, routeId).textContent).toContain('0 of 2 filled');
    expect(container.querySelectorAll('.live-region')[0].textContent).toMatch(/^Posted slot for /);
    expect((document.activeElement as HTMLElement).getAttribute('aria-label')).toMatch(
      /^Edit slot: /,
    );
  });

  it('shows no dialog and keeps one form open at a time', async () => {
    await mount(ONLY_MUSEUM);
    const adds = [...container.querySelectorAll<HTMLElement>('.gap-add')];
    await tap(adds[0]);
    await tap(container.querySelector('.gap-add'));
    expect(container.querySelectorAll('form.slot-editor')).toHaveLength(1);
    expect(container.querySelector('dialog, [role="dialog"]')).toBeNull();
  });
});

describe('form errors and duplicates (R16, R17)', () => {
  async function openRouteForm() {
    const mounted = await mount(ONLY_MUSEUM);
    await tap(routeOf(container, 'lakefront-south').querySelector('.route-add'));
    return mounted;
  }

  it('says the rule beside the end field and focuses it', async () => {
    const { slotStore } = await openRouteForm();
    type(field(container, 'start'), '06:30');
    type(field(container, 'end'), '06:00');
    await submit(container);
    const error = container.querySelector('#slot-editor-error-end') as HTMLElement;
    expect(error.textContent).toBe('End time: choose a time after the start.');
    expect(field(container, 'end').getAttribute('aria-invalid')).toBe('true');
    expect(field(container, 'end').getAttribute('aria-describedby')).toBe(error.id);
    expect(document.activeElement).toBe(field(container, 'end'));
    expect(await slotStore.list(NIGHT)).toHaveLength(0);
  });

  it('focuses the first bad field when several are wrong, and keeps what was typed', async () => {
    await openRouteForm();
    type(field(container, 'start'), '');
    type(field(container, 'needed'), '0');
    await submit(container);
    expect(container.querySelector('#slot-editor-error-start')?.textContent).toBe(
      'Start time: enter a time like 05:45.',
    );
    expect(document.activeElement).toBe(field(container, 'start'));
    expect(field(container, 'needed').value).toBe('0');
  });

  it('refuses a number needed that is not a whole number from 1 to 20', async () => {
    await openRouteForm();
    for (const bad of ['21', '1.5', 'abc', '']) {
      type(field(container, 'needed'), bad);
      await submit(container);
      expect(container.querySelector('#slot-editor-error-needed')?.textContent).toBe(
        'People needed: enter a whole number from 1 to 20.',
      );
      expect(document.activeElement).toBe(field(container, 'needed'));
    }
  });

  it('refuses a window under 15 minutes and over 4 hours', async () => {
    await openRouteForm();
    type(field(container, 'start'), '06:00');
    type(field(container, 'end'), '06:10');
    await submit(container);
    expect(container.querySelector('#slot-editor-error-end')?.textContent).toBe(
      'Window: use at least 15 minutes.',
    );
    type(field(container, 'end'), '10:30');
    await submit(container);
    expect(container.querySelector('#slot-editor-error-end')?.textContent).toBe(
      'Window: use 4 hours or less.',
    );
  });

  it('refuses a duplicate and says so on the form', async () => {
    const { slotStore, context } = await openRouteForm();
    const draft = {
      routeId: 'lakefront-south',
      startClock: field(container, 'start').value,
      endClock: field(container, 'end').value,
      needed: 1,
      kind: 'regular' as const,
    };
    await slotStore.create(draft, context.now?.() as Date);
    await settle();
    await settle();
    // The new slot redraws the board; the form stays open on its route.
    expect(container.querySelector('form.slot-editor')).not.toBeNull();
    await submit(container);
    const message = container.querySelector('.editor-form-error') as HTMLElement;
    expect(message.textContent).toBe('This slot is already posted.');
    expect(document.activeElement).toBe(message);
    expect(await slotStore.list(NIGHT)).toHaveLength(1);
  });
});

describe('one amber primary (R1)', () => {
  const primaries = () => [...container.querySelectorAll('button.primary')];

  it('is the first Add slot in reading order, then the form, then back', async () => {
    await mount(ONLY_MUSEUM);
    expect(primaries()).toHaveLength(1);
    expect(primaries()[0].classList.contains('gap-add')).toBe(true);
    await tap(primaries()[0]);
    expect(primaries()).toHaveLength(1);
    expect(primaries()[0].textContent).toBe('Post slot');
    await tap(button(container, 'Close'));
    expect(primaries()).toHaveLength(1);
    expect(primaries()[0].classList.contains('gap-add')).toBe(true);
  });

  it('falls to the first route Add slot when no gap offers one', async () => {
    await mount();
    expect(container.querySelector('.gap-add')).toBeNull();
    expect(primaries()).toHaveLength(1);
    expect(primaries()[0].classList.contains('route-add')).toBe(true);
  });
});
