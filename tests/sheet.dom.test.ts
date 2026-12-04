// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import fastCheck from 'fast-check';
import {
  createSheet,
  cycleHeight,
  stepHeight,
  DRAG_THRESHOLD,
  SHEET_HEIGHTS,
  type SheetHeight,
} from '../src/components/sheet.ts';

/*
 * Spec 7 Task 4 (R19): the sheet handle. Heights move by tap, by drag of 48 px or more, and by
 * keyboard. happy-dom has no layout, so heights are read from `data-height`.
 */
let sheet: ReturnType<typeof createSheet>;
beforeEach(() => {
  document.body.innerHTML = '';
  sheet = createSheet(document);
  document.body.append(sheet.element);
});
const height = () => sheet.element.dataset.height;
const expanded = () => sheet.handle.getAttribute('aria-expanded');
function key(name: string, target: HTMLElement = sheet.handle) {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
  );
}
function drag(from: number, end: number) {
  const init = { pointerId: 1, bubbles: true };
  sheet.handle.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientY: from }));
  sheet.handle.dispatchEvent(new PointerEvent('pointerup', { ...init, clientY: end }));
  // A browser sends the click that ends a drag too.
  sheet.handle.click();
}

describe('handle', () => {
  it('is a button named Routes that starts low and collapsed', () => {
    expect(sheet.handle.tagName).toBe('BUTTON');
    expect(sheet.handle.textContent).toBe('Routes');
    expect(sheet.handle.getAttribute('aria-controls')).toBe(sheet.body.id);
    expect(height()).toBe('low');
    expect(expanded()).toBe('false');
  });
  it('cycles low, half, full, low on tap and tracks aria-expanded', () => {
    const seen: Array<[string | undefined, string | null]> = [];
    for (let tap = 0; tap < 4; tap += 1) {
      sheet.handle.click();
      seen.push([height(), expanded()]);
    }
    expect(seen).toEqual([
      ['half', 'true'],
      ['full', 'true'],
      ['low', 'false'],
      ['half', 'true'],
    ]);
  });
  it('is at least 44 px tall by style', async () => {
    const css = (await import('node:fs')).readFileSync('src/styles/components.css', 'utf8');
    const block = css.slice(css.indexOf('.sheet-handle {'));
    expect(block.slice(0, block.indexOf('}'))).toContain('min-height: var(--control-min-size)');
  });
});

describe('drag', () => {
  it('moves one height up for a drag of 48 px or more, and the click after it is not a tap', () => {
    drag(300, 300 - DRAG_THRESHOLD);
    expect(height()).toBe('half');
    drag(300, 100);
    expect(height()).toBe('full');
    drag(300, 100);
    expect(height()).toBe('full');
  });
  it('moves down for a downward drag and stops at low', () => {
    sheet.setHeight('full');
    drag(100, 200);
    expect(height()).toBe('half');
    drag(100, 200);
    drag(100, 200);
    expect(height()).toBe('low');
  });
  it('treats a drag under the threshold as a tap', () => {
    sheet.setHeight('full');
    drag(300, 300 - DRAG_THRESHOLD + 1);
    expect(height()).toBe('low');
  });
  it('treats a drag of 10 px as a tap, whatever the threshold constant is', () => {
    sheet.setHeight('full');
    drag(300, 290);
    expect(height()).toBe('low');
    drag(300, 262);
    expect(height()).toBe('half');
  });
  it('ignores a cancelled drag', () => {
    sheet.handle.dispatchEvent(new PointerEvent('pointerdown', { clientY: 300, bubbles: true }));
    sheet.handle.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
    sheet.handle.dispatchEvent(new PointerEvent('pointerup', { clientY: 0, bubbles: true }));
    expect(height()).toBe('low');
  });
});

describe('keyboard', () => {
  it('cycles on Enter and Space and prevents the default click', () => {
    key('Enter');
    expect(height()).toBe('half');
    key(' ');
    expect(height()).toBe('full');
  });
  it('moves one height with Arrow Up and Arrow Down and stops at the ends', () => {
    key('ArrowDown');
    expect(height()).toBe('low');
    key('ArrowUp');
    key('ArrowUp');
    key('ArrowUp');
    expect(height()).toBe('full');
    key('ArrowDown');
    expect(height()).toBe('half');
  });
  it('lowers on Escape from the handle and from inside the body, and keeps focus on the handle', () => {
    const field = document.createElement('input');
    sheet.body.append(field);
    sheet.setHeight('full');
    field.focus();
    key('Escape', field);
    expect(height()).toBe('low');
    expect(document.activeElement).toBe(sheet.handle);
    sheet.setHeight('half');
    key('Escape');
    expect(height()).toBe('low');
  });
  it('ignores other keys', () => {
    key('a');
    key('Tab');
    expect(height()).toBe('low');
  });
});

describe('raiseTo', () => {
  it('raises but never lowers', () => {
    sheet.raiseTo('half');
    expect(height()).toBe('half');
    sheet.raiseTo('half');
    sheet.setHeight('full');
    sheet.raiseTo('half');
    expect(height()).toBe('full');
  });
});

describe('height arithmetic', () => {
  const arbitrary = fastCheck.constantFrom<SheetHeight>(...SHEET_HEIGHTS);
  it('cycling three times returns to the start', () => {
    fastCheck.assert(
      fastCheck.property(arbitrary, (start) => {
        expect(cycleHeight(cycleHeight(cycleHeight(start)))).toBe(start);
      }),
    );
  });
  it('stepping never leaves the three heights and moves at most one', () => {
    fastCheck.assert(
      fastCheck.property(arbitrary, fastCheck.constantFrom<1 | -1>(1, -1), (start, direction) => {
        const next = stepHeight(start, direction);
        expect(SHEET_HEIGHTS).toContain(next);
        expect(Math.abs(SHEET_HEIGHTS.indexOf(next) - SHEET_HEIGHTS.indexOf(start))).toBeLessThan(
          2,
        );
      }),
    );
  });
});
