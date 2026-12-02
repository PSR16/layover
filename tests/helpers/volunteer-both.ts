// Shared setup for the volunteer view after coordinator changes. Not a test file.
import { mountOrg } from './org-gaps.ts';
import { settle } from './app-context.ts';
import { renderVolunteerView } from '../../src/views/volunteer-view.ts';
import { EVENING, TONIGHT } from './routes-section.ts';

export const views = {
  org: null as unknown as HTMLElement,
  volunteer: null as unknown as HTMLElement,
  stops: [] as Array<() => void>,
};
export function resetViews() {
  document.body.innerHTML = '<main id="org"></main><main id="volunteer"></main>';
  views.org = document.querySelector('#org') as HTMLElement;
  views.volunteer = document.querySelector('#volunteer') as HTMLElement;
}
export function stopViews() {
  for (const stop of views.stops) stop();
  views.stops = [];
}
/** The org view and the volunteer view on one context, as the app builds them on one device. */
export async function both(name = 'Ann') {
  const mounted = await mountOrg(views.org);
  views.stops.push(mounted.stop);
  mounted.context.personStore?.save(name, false);
  views.stops.push(renderVolunteerView(views.volunteer, mounted.context));
  await settle();
  await settle();
  return mounted;
}
export const passes = () => [...views.volunteer.querySelectorAll<HTMLElement>('.boarding-pass')];
export const slotLine = (id: string) =>
  views.volunteer.querySelector(`.slot-line[data-slot-id="${id}"]`);
export const summaries = () => [
  ...views.volunteer.querySelectorAll<HTMLElement>('.slot-details > summary'),
];
export async function hold(mounted: Awaited<ReturnType<typeof both>>, slotId: string) {
  const slots = await mounted.context.loadSlots?.(TONIGHT);
  const slot = slots?.slots.find((entry: { id: string }) => entry.id === slotId);
  await mounted.claimStore.claim(slot, mounted.context.personStore?.get(), EVENING);
  await settle();
  await settle();
}
