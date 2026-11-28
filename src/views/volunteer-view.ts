/**
 * volunteer view (#volunteer): the night's risk now, then the routes ranked for that night with
 * their open slots, and each route's places on request (spec 3 R34, R44). Claiming and boarding
 * passes are added with the claim flow. Credits sit in the night panel and under the routes.
 */
import type { AppContext } from '../context.ts';
import { mountNightSection } from './night-section.ts';
import { mountRoutesSection } from './routes-section.ts';
function makeSection(page: Document, label: string): HTMLElement {
  const section = page.createElement('section');
  section.setAttribute('aria-label', label);
  return section;
}
/** @returns {() => void} cleanup */
export function renderVolunteerView(container: HTMLElement, context: AppContext): () => void {
  const page = container.ownerDocument;
  const night = makeSection(page, 'Tonight');
  const routes = makeSection(page, 'Routes');
  container.replaceChildren(night, routes);
  const section = mountRoutesSection(routes, context);
  const stopNight = mountNightSection(night, {
    ...context,
    idPrefix: 'volunteer',
    onScoring: section.update,
  });
  return () => {
    stopNight();
    section.stop();
  };
}
