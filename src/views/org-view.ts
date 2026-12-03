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
/** A section whose body folds under its heading. The summary is the heading for sighted users. */
function makeFold(
  page: Document,
  label: string,
  title: string,
): { section: HTMLElement; body: HTMLElement } {
  const section = makeSection(page, label);
  const fold = page.createElement('details');
  fold.className = 'fold';
  const summary = page.createElement('summary');
  summary.textContent = title;
  const body = page.createElement('div');
  body.className = 'fold-body';
  fold.append(summary, body);
  section.append(fold);
  return { section, body };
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
  const people = makeFold(page, 'People', 'People');
  const places = makeFold(page, 'Places', 'Places to check first');
  container.replaceChildren(
    night,
    makeDemoLine(page),
    gaps,
    routes,
    people.section,
    places.section,
  );
  const orgUi = createOrgUi(container);
  const peopleList = mountPeopleSection(people.body, context);
  const list = mountPlacesSection(places.body, context);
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
