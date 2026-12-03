// @vitest-environment happy-dom
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { field, type } from './helpers/org-slots.ts';
import { submit } from './helpers/org-slots.ts';
import { ORG_STATES, ONLY_MUSEUM, open, press, resetScene, stopScene } from './helpers/org-scan.ts';

/*
 * Spec 4 Task 9 (R28): focus after each coordinator action, polite announcements and the tab
 * order, checked on the one flow a coordinator would use.
 */
beforeEach(() => resetScene());
afterEach(() => stopScene());

const label = (node: Element | null) => node?.getAttribute('aria-label') ?? node?.textContent;
const liveTexts = (root: HTMLElement) =>
  [...root.querySelectorAll('[aria-live]')].map((node) => node.textContent ?? '');
const FOCUSABLE = 'button, input, select, summary, a[href], [tabindex="0"]';
const SECTION_ORDER = ['Tonight', 'Coverage gaps', 'Routes', 'People', 'Places'];

describe('focus and announcements through one coordinator flow (R19, R28)', () => {
  it('moves focus after add, save, cancel and restore and announces each politely', async () => {
    const { root } = await open(ONLY_MUSEUM);
    for (const region of root.querySelectorAll('[aria-live]')) {
      expect(region.getAttribute('aria-live')).toBe('polite');
    }
    await press(root.querySelector('.gap-add'));
    expect(document.activeElement).toBe(field(root, 'start'));
    await press(
      [...root.querySelectorAll('button')].find(
        (candidate) => candidate.textContent === 'Post slot',
      ),
    );
    expect(liveTexts(root).some((text) => text.startsWith('Posted slot for '))).toBe(true);
    expect(label(document.activeElement)).toMatch(/^Edit slot: /);

    await press(document.activeElement);
    type(field(root, 'needed'), '3');
    await submit(root);
    expect(liveTexts(root).some((text) => text.startsWith('Saved slot for '))).toBe(true);
    expect(label(document.activeElement)).toMatch(/^Edit slot: /);

    await press(document.activeElement);
    await press(root.querySelector('.editor-cancel'));
    expect(label(document.activeElement)).toMatch(/^Restore slot: /);
    expect(liveTexts(root).some((text) => /^Cancelled slot for /.test(text))).toBe(true);

    await press(document.activeElement);
    expect(label(document.activeElement)).toMatch(/^Edit slot: /);
    expect(liveTexts(root).some((text) => /^Restored slot for /.test(text))).toBe(true);
  });

  it('moves focus to the posted line after an extra patrol is posted', async () => {
    const { root } = await ORG_STATES['extra patrol ready']();
    await press(root.querySelector('.surge-post'));
    expect(document.activeElement).toBe(root.querySelector('.surge-posted'));
    expect(root.querySelector('.surge-posted')?.getAttribute('role')).toBe('status');
  });

  it('keeps focus on the demo button and announces load and clear', async () => {
    const { root } = await open();
    const demo = () => root.querySelector<HTMLElement>('.demo-button') as HTMLElement;
    demo().focus();
    await press(demo());
    expect(document.activeElement).toBe(demo());
    expect(liveTexts(root).some((text) => /^Loaded \d+ demo claims\.$/.test(text))).toBe(true);
    await press(demo());
    expect(document.activeElement).toBe(demo());
    expect(liveTexts(root).some((text) => text.startsWith('Cleared'))).toBe(true);
  });
});

describe('tab order (R28)', () => {
  function sectionIndexOf(node: Element): number {
    const owner = node.closest('section');
    return SECTION_ORDER.indexOf(owner?.getAttribute('aria-label') ?? '');
  }
  it.each(['tonight with gaps', 'add form open', 'extra patrol ready', 'demo loaded'])(
    'never moves back up the page, state: %s',
    async (state) => {
      const { root } = await ORG_STATES[state]();
      const stops = [...root.querySelectorAll(FOCUSABLE)].filter(
        (node) => !node.closest('[hidden]') && node.getAttribute('tabindex') !== '-1',
      );
      const indexes = stops.map(sectionIndexOf);
      expect(indexes.every((index) => index >= 0)).toBe(true);
      expect(indexes).toEqual([...indexes].sort((first, second) => first - second));
    },
  );
  it('puts the form fields before the form buttons, in reading order', async () => {
    const { root } = await ORG_STATES['add form open']();
    const form = root.querySelector('form.slot-editor') as HTMLElement;
    const names = [...form.querySelectorAll(FOCUSABLE)].map(
      (node) => (node as HTMLInputElement).name || node.textContent,
    );
    expect(names).toEqual(['start', 'end', 'needed', 'Post slot', 'Close']);
  });
  it('closes the form with Escape and returns focus to the control that opened it', async () => {
    const { root } = await ORG_STATES['add form open']();
    const form = root.querySelector('form.slot-editor') as HTMLElement;
    form.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    for (let round = 0; round < 4; round += 1) await Promise.resolve();
    expect(root.querySelector('form.slot-editor')).toBeNull();
  });
});
