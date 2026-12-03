// Accessibility checks shared by the volunteer view scans. Not a test file.
import { expect } from 'vitest';
const BUTTON_VERBS = /^(Claim|Release|Undo|Retry|Save|Show|Hide|Details)\b/;
const STARTS_LOWERCASE = /^[a-z]/;
export const isShouting = (label: string) =>
  label.split(' ').filter((word) => word.length > 1 && word === word.toUpperCase()).length >= 2;
export function expectLabelledFields(root: HTMLElement) {
  for (const input of root.querySelectorAll<HTMLInputElement>('input, select')) {
    const labelled = input.labels?.length || input.getAttribute('aria-label');
    expect(labelled, `${input.tagName} ${input.id}`).toBeTruthy();
  }
}
/**
 * Place rows (spec 2) are disclosure rows named by the place, and map pins (spec 7) are named by
 * the route and its risk, so neither is an action button. The same goes for the sheet handle and
 * the route name control.
 */
const NAMED_BY_TARGET = ['map-marker', 'sheet-handle', 'route-select'];
const isNamedByTarget = (button: Element) =>
  NAMED_BY_TARGET.some((name) => button.classList.contains(name)) ||
  Boolean(button.parentElement?.classList.contains('place-row'));
export function expectVerbButtons(root: HTMLElement) {
  for (const button of root.querySelectorAll('button')) {
    if (isNamedByTarget(button)) continue;
    const label = button.getAttribute('aria-label') ?? button.textContent ?? '';
    expect(BUTTON_VERBS.test(label.trim()), label).toBe(true);
  }
}
export function expectHeadingsInOrder(root: HTMLElement) {
  const levels = [...root.querySelectorAll('h1, h2, h3, h4')].map((node) =>
    Number(node.tagName[1]),
  );
  for (let index = 1; index < levels.length; index += 1) {
    expect(levels[index] - levels[index - 1]).toBeLessThanOrEqual(1);
  }
}
export function expectSentenceCase(root: HTMLElement) {
  for (const node of root.querySelectorAll('button, summary, label, .claim-button')) {
    const label = (node.textContent ?? '').trim();
    if (!label) continue;
    expect(label, label).not.toMatch(STARTS_LOWERCASE);
    expect(isShouting(label), label).toBe(false);
  }
}
