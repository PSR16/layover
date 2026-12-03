/**
 * volunteer view (#volunteer): the night's risk now, then the routes ranked for that night with
 * their open slots, and each route's places on request (spec 3 R34, R44). Boarding passes sit above
 * the routes. Details (name, Trained, where claims are kept) closes the view. Credits sit in the
 * night panel and under the routes.
 */
import type { AppContext } from '../context.ts';
import { DETAILS_LABEL } from '../lib/patrol-copy.ts';
import { mountNightSection } from './night-section.ts';
import { mountPersonDetails } from './person-details.ts';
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
  const details = makeSection(page, DETAILS_LABEL);
  container.replaceChildren(night, routes, ...(context.personStore ? [details] : []));
  const section = mountRoutesSection(routes, context);
  const person = context.personStore ? mountPersonDetails(details, context.personStore) : null;
  const stopNight = mountNightSection(night, {
    ...context,
    idPrefix: 'volunteer',
    compact: true,
    onScoring: section.update,
  });
  return () => {
    stopNight();
    section.stop();
    person?.stop();
  };
}
