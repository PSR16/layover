/**
 * The answer for one night: the risk word first and largest, then the plain reasons, the
 * conditions in words, and the two labels that say what is sample, replayed, saved or live.
 * Takes plain data from src/lib/night-model.ts. DOM calls and textContent only (R5).
 */
import { createBadge } from '../components/badge.ts';
import { riskWord } from '../lib/data-labels.ts';
import type { NightModel } from '../lib/night-model.ts';
import { shortNightTitle } from '../lib/night-label.ts';
import type { Badge } from '../lib/types.ts';
function riskAnswer(page: Document, model: NightModel) {
  const answer = page.createElement('p');
  answer.className = 'risk-answer';
  const word = page.createElement('span');
  word.className = `risk-word risk-${model.level}`;
  word.textContent = riskWord(model.level);
  answer.append(word, ' risk');
  return answer;
}
function reasonList(page: Document, reasons: string[]) {
  const list = page.createElement('ul');
  list.className = 'board-reasons';
  for (const reason of reasons) {
    const item = page.createElement('li');
    item.textContent = reason;
    list.append(item);
  }
  return list;
}
function conditionList(page: Document, rows: NightModel['rows']) {
  const list = page.createElement('dl');
  list.className = 'conditions';
  for (const { label, value } of rows) {
    const term = page.createElement('dt');
    term.textContent = label;
    const detail = page.createElement('dd');
    detail.textContent = value;
    list.append(term, detail);
  }
  return list;
}
function missingNote(page: Document, missing: string[]) {
  const note = page.createElement('p');
  note.className = 'board-missing';
  note.textContent = `Not known tonight: ${missing.join(', ')}. The level uses what is known.`;
  return note;
}
/**
 * @param {HTMLElement} container
 * @param {NightModel} model
 */
export function renderNightBoard(container: HTMLElement, model: NightModel): void {
  const page = container.ownerDocument;
  const heading = page.createElement('h2');
  heading.className = 'board-title';
  heading.textContent = model.title;
  const board = page.createElement('div');
  board.className = 'board';
  board.append(
    riskAnswer(page, model),
    reasonList(page, model.reasons),
    conditionList(page, model.rows),
  );
  const badges = page.createElement('div');
  badges.className = 'board-badges';
  badges.append(...model.badges.map((badge: Badge) => createBadge(page, badge)));
  container.replaceChildren(heading, board, badges);
  if (model.missing.length > 0) {
    container.append(missingNote(page, model.missing));
  }
}

function barHead(page: Document, model: NightModel) {
  const head = page.createElement('p');
  head.className = 'night-head';
  const word = page.createElement('span');
  word.className = `risk-word risk-${model.level}`;
  word.textContent = riskWord(model.level);
  const date = page.createElement('span');
  date.className = 'night-date';
  // The word "risk" has its own span so a very narrow screen can show it and hide the date.
  const label = page.createElement('span');
  label.className = 'night-risk-label';
  label.textContent = 'risk';
  const when = page.createElement('span');
  when.className = 'night-when';
  when.textContent = shortNightTitle(model.title);
  date.append(label, when);
  head.append(word, ' ', date);
  return head;
}
/**
 * The compact night bar (spec 7 R34): the risk word on one line with the date, then the first
 * reason. Everything else goes into the Night details control (see fillCompactBody).
 */
export function renderCompactBoard(container: HTMLElement, model: NightModel): void {
  const page = container.ownerDocument;
  const bar = page.createElement('div');
  bar.className = 'night-bar';
  bar.append(barHead(page, model));
  if (model.reasons.length > 0) {
    const reason = page.createElement('p');
    reason.className = 'night-reason';
    reason.textContent = model.reasons[0];
    bar.append(reason);
  }
  container.replaceChildren(bar);
}
/** The bar's reason again, shown only where CSS hides it from the bar (screens under 640 px tall). */
function shortScreenReason(page: Document, reason: string) {
  const line = page.createElement('p');
  line.className = 'night-reason-short';
  line.textContent = reason;
  return line;
}
/** The rest of the night for the Night details control: other reasons, conditions, missing inputs. */
export function fillCompactBody(body: HTMLElement, model: NightModel): void {
  const page = body.ownerDocument;
  const rest = model.reasons.slice(1);
  body.replaceChildren(
    ...(model.reasons.length > 0 ? [shortScreenReason(page, model.reasons[0])] : []),
    ...(rest.length > 0 ? [reasonList(page, rest)] : []),
    conditionList(page, model.rows),
    ...(model.missing.length > 0 ? [missingNote(page, model.missing)] : []),
  );
}
