// Helpers for the org slot management DOM tests. Not a test file.
import { settle } from './app-context.ts';
import { TONIGHT } from './routes-section.ts';

export const NIGHT = TONIGHT;

export function routeOf(container: HTMLElement, routeId: string): HTMLElement {
  return container.querySelector(`.org-route[data-route-id="${routeId}"]`) as HTMLElement;
}

export function field(container: HTMLElement, name: 'start' | 'end' | 'needed') {
  return container.querySelector(`#slot-editor-${name}`) as HTMLInputElement;
}

export function button(scope: ParentNode, label: string): HTMLButtonElement {
  const found = [...scope.querySelectorAll<HTMLButtonElement>('button')].find(
    (candidate) => candidate.textContent === label,
  );
  return found as HTMLButtonElement;
}

export async function tap(element: HTMLElement | null) {
  (element as HTMLElement).click();
  await settle();
  await settle();
}

export function type(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

export async function submit(container: HTMLElement) {
  const form = container.querySelector('form.slot-editor') as HTMLFormElement;
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  await settle();
  await settle();
}

/** A slot the store holds, posted through the store as the add form would. */
export async function post(
  store: { create: (draft: never, now: Date) => Promise<{ status: string; slot?: unknown }> },
  routeId: string,
  now: Date,
  times = { startClock: '05:30', endClock: '06:30' },
) {
  const result = await store.create(
    { routeId, ...times, needed: 2, kind: 'regular' } as never,
    now,
  );
  await settle();
  await settle();
  return result.slot as { id: string };
}
