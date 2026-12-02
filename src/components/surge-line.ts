/**
 * One extra-patrol suggestion as a departures-board line (spec 4 R23): the sentence, a "Sample
 * data" label while the night is sample, and one "Post extra patrol" button. After a post the
 * button is replaced in place by a "Posted" line, no pop-up. Everything is set with textContent.
 */
import { POST_EXTRA_PATROL_BUTTON, SAMPLE_LABEL } from '../lib/patrol-copy.ts';
import { surgeButtonName } from '../lib/surge-copy.ts';
import { createBadge } from './badge.ts';

export interface SurgeLineModel {
  routeId: string;
  routeName: string;
  /** The suggestion sentence, or the posted sentence once posted. */
  text: string;
  sample: boolean;
  state: 'ready' | 'posted';
  /** Why the last tap did not post. Shown under the line, button kept. */
  failure?: string;
}

function textNode(page: Document, tag: string, className: string, content: string): HTMLElement {
  const node = page.createElement(tag);
  node.className = className;
  node.textContent = content;
  return node;
}

function createPostButton(page: Document, model: SurgeLineModel, onPost: () => void) {
  const button = page.createElement('button');
  button.type = 'button';
  button.className = 'surge-post';
  button.textContent = POST_EXTRA_PATROL_BUTTON;
  // The one amber button is chosen across the whole screen (lib/primary-action.ts).
  button.dataset.primaryId = 'surge';
  button.dataset.focusKey = `surge:${model.routeId}`;
  button.setAttribute('aria-label', surgeButtonName(model.routeName));
  button.addEventListener('click', onPost);
  return button;
}

function createPostedLine(page: Document, model: SurgeLineModel): HTMLElement {
  const posted = textNode(page, 'p', 'surge-posted', model.text);
  posted.setAttribute('role', 'status');
  posted.tabIndex = -1;
  posted.dataset.focusKey = `surge:${model.routeId}`;
  return posted;
}

export function createSurgeLine(
  page: Document,
  model: SurgeLineModel,
  onPost: () => void,
): HTMLElement {
  const item = page.createElement('li');
  item.className = 'surge-line';
  item.dataset.routeId = model.routeId;
  if (model.state === 'posted') {
    item.append(createPostedLine(page, model));
    return item;
  }
  item.append(textNode(page, 'p', 'surge-text', model.text));
  if (model.sample) item.append(createBadge(page, { text: SAMPLE_LABEL, tone: 'sample' }));
  item.append(createPostButton(page, model, onPost));
  if (model.failure) {
    const failure = textNode(page, 'p', 'surge-failure', model.failure);
    failure.setAttribute('role', 'status');
    item.append(failure);
  }
  return item;
}
