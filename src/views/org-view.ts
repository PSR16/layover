/**
 * org view (#org), top to bottom: the night's risk, the demo line, coverage gaps, then the ranked
 * places for that night (spec 4 R1). Routes with slots and People follow in later tasks.
 */
import type { AppContext } from '../context.ts';
import { DEMO_DEVICE_LINE } from '../lib/patrol-copy.ts';
import { mountGapsSection } from './gaps-section.ts';
import { mountNightSection } from './night-section.ts';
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
  const places = makeSection(page, 'Places');
  container.replaceChildren(night, makeDemoLine(page), gaps, places);
  const list = mountPlacesSection(places, context);
  const gapList = mountGapsSection(gaps, context);
  const stopNight = mountNightSection(night, {
    ...context,
    idPrefix: 'org',
    onScoring(scoring) {
      list.update(scoring);
      gapList.update(scoring);
    },
  });
  return () => {
    stopNight();
    gapList.stop();
    list.stop();
  };
}
