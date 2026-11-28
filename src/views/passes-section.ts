/**
 * "My boarding passes" (spec 3 R34, R41): shown only when the person holds a slot for the chosen
 * night, above the routes. Passes arrive already ordered by start time, then slot ID.
 */
import { createBoardingPass } from '../components/boarding-pass.ts';
import { BOARDING_PASSES_HEADING } from '../lib/patrol-copy.ts';
import type { Pass } from '../lib/passes.ts';
export function createPassesSection(
  page: Document,
  passes: readonly Pass[],
  personLabel: string,
): HTMLElement | null {
  if (passes.length === 0) return null;
  const section = page.createElement('section');
  section.className = 'passes';
  section.setAttribute('aria-labelledby', 'passes-heading');
  const heading = page.createElement('h2');
  heading.id = 'passes-heading';
  heading.className = 'board-title';
  heading.textContent = BOARDING_PASSES_HEADING;
  const list = page.createElement('ul');
  list.className = 'pass-list';
  list.append(...passes.map((pass) => createBoardingPass(page, pass, personLabel)));
  section.append(heading, list);
  return section;
}
