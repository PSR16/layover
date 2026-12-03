// Accessibility checks for the org view scans. Not a test file.
import { expect } from 'vitest';
export {
  expectHeadingsInOrder,
  expectLabelledFields,
  expectSentenceCase,
  isShouting,
} from './volunteer-a11y.ts';

const BUTTON_VERBS =
  /^(Add|Post|Edit|Cancel|Restore|Close|Load|Clear|Retry|Save|Show|Hide|Details|Claim|Release|Undo)\b/;

/** Place rows (spec 2) are disclosure rows named by the place, not action buttons. */
export function expectVerbButtons(root: HTMLElement) {
  for (const button of root.querySelectorAll('button')) {
    if (button.parentElement?.classList.contains('place-row')) continue;
    const label = button.getAttribute('aria-label') ?? button.textContent ?? '';
    expect(BUTTON_VERBS.test(label.trim()), label).toBe(true);
  }
}

/** The name a screen reader reads for a control: its label, or its own text. */
export function accessibleName(node: Element): string {
  const own = node.getAttribute('aria-label');
  if (own) return own.trim();
  const labelled = (node as HTMLInputElement).labels?.[0]?.textContent;
  return (labelled ?? node.textContent ?? '').trim();
}

export function expectUniqueNames(root: HTMLElement) {
  const names = [...root.querySelectorAll('button, input, select, summary, a')].map((node) =>
    accessibleName(node),
  );
  const repeated = names.filter((name, index) => names.indexOf(name) !== index);
  expect([...new Set(repeated)]).toEqual([]);
}
