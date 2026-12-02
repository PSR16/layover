/**
 * org view (#org), top to bottom: the night's risk, the demo line, coverage gaps, the routes with
 * their slots, People with the demo buttons, then the ranked places for that night (spec 4 R1).
 */
import type { AppContext } from '../context.ts';
import { DEMO_DEVICE_LINE } from '../lib/patrol-copy.ts';
import { mountGapsSection } from './gaps-section.ts';
import { createOrgUi } from './org-ui.ts';
import { mountOrgRoutesSection } from './org-routes-section.ts';
import { mountNightSection } from './night-section.ts';
import { mountPeopleSection } from './people-section.ts';
import { mountPlacesSection } from './places-section.ts';
function makeSection(page: Document, label: string): HTMLElement {
  const section = page.createElement('section');
  section.setAttribute('aria-label', label);
  return section;
}
function makeDemoLine(page: Document): HTMLElement {
  const line = page.createElement('p');
  line.className = 'demo-line';
  line.textContent = DEMO_DEVICE_LINE;
  return line;
}
/** @returns {() => void} cleanup */
export function renderOrgView(container: HTMLElement, context: AppContext): () => void {
  const page = container.ownerDocument;
  const night = makeSection(page, 'Tonight');
  const gaps = makeSection(page, 'Coverage gaps');
  const routes = makeSection(page, 'Routes');
  const people = makeSection(page, 'People');
  const places = makeSection(page, 'Places');
  container.replaceChildren(night, makeDemoLine(page), gaps, routes, people, places);
  const orgUi = createOrgUi(container);
  const peopleList = mountPeopleSection(people, context);
  const list = mountPlacesSection(places, context);
  const gapList = mountGapsSection(gaps, context, orgUi);
  const routeList = mountOrgRoutesSection(routes, context, orgUi);
  const stopNight = mountNightSection(night, {
    ...context,
    idPrefix: 'org',
    onScoring(scoring) {
      list.update(scoring);
      gapList.update(scoring);
      routeList.update(scoring);
    },
  });
  return () => {
    stopNight();
    gapList.stop();
    routeList.stop();
    peopleList.stop();
    list.stop();
  };
}
