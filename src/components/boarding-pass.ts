/**
 * One boarding pass (spec 3 R40, R47): the slot the person claimed, with the route, the night,
 * the window, where the patrol starts, the risk word with reasons, the person's name and the
 * safety line. The "Release slot" button is added when the view passes `onRelease`, except on a
 * cancelled pass, which says "Cancelled" and "This patrol was cancelled." and has no button. All text is set
 * with textContent. The title takes focus after a claim, so it is focusable by script.
 */
import type { Pass } from '../lib/passes.ts';
import {
  CANCELLED_LABEL,
  PASS_CANCELLED,
  RELEASE_BUTTON,
  SAMPLE_LABEL,
  SURGE_LABEL,
} from '../lib/patrol-copy.ts';
import { SAFETY_LINE } from '../lib/safety-line.ts';
import { createBadge, createRiskBadge } from './badge.ts';
function text(page: Document, tag: string, className: string, content: string): HTMLElement {
  const element = page.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}
function createHead(page: Document, pass: Pass): HTMLElement {
  const head = page.createElement('div');
  head.className = 'pass-head';
  const title = text(page, 'h3', 'pass-title', pass.routeName);
  title.tabIndex = -1;
  head.append(title);
  if (pass.cancelled) head.append(createBadge(page, { text: CANCELLED_LABEL, tone: 'notice' }));
  else if (pass.level) head.append(createRiskBadge(page, pass.level));
  if (pass.isSample) head.append(createBadge(page, { text: SAMPLE_LABEL, tone: 'sample' }));
  return head;
}
function createFacts(page: Document, pass: Pass, personLabel: string): HTMLElement {
  const facts = page.createElement('ul');
  facts.className = 'pass-facts';
  const lines = [
    ...(pass.surge ? [SURGE_LABEL] : []),
    `${pass.nightText}, ${pass.windowText}`,
    ...(pass.cancelled ? [PASS_CANCELLED] : [pass.startText, ...pass.reasons]),
    personLabel,
  ];
  facts.append(...lines.map((line) => text(page, 'li', '', line)));
  return facts;
}
function createReleaseButton(page: Document, pass: Pass, onRelease: () => void) {
  const button = page.createElement('button');
  button.type = 'button';
  button.className = 'release-button';
  button.textContent = RELEASE_BUTTON;
  button.setAttribute('aria-label', `${RELEASE_BUTTON}: ${pass.routeName}, ${pass.windowText}`);
  button.addEventListener('click', onRelease);
  return button;
}
export function createBoardingPass(
  page: Document,
  pass: Pass,
  personLabel: string,
  onRelease?: () => void,
): HTMLLIElement {
  const item = page.createElement('li');
  item.className = 'boarding-pass';
  item.dataset.slotId = pass.slotId;
  if (pass.cancelled) item.dataset.state = 'cancelled';
  item.append(
    createHead(page, pass),
    createFacts(page, pass, personLabel),
    text(page, 'p', 'safety-line', SAFETY_LINE),
    ...(onRelease && !pass.cancelled ? [createReleaseButton(page, pass, onRelease)] : []),
  );
  return item;
}
