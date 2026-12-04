// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TONIGHT } from './helpers/routes-section.ts';
import { settle } from './helpers/app-context.ts';
import {
  EVANSTON,
  LAKEFRONT,
  claimButton,
  flow,
  live,
  open,
  passes,
  press,
  resetFlow,
  row,
  typeName,
  unstub,
} from './helpers/claim-flow.ts';
/*
 * Spec 3 Task 9: the claim flow (R24, R36 to R38). Memory stores and a fake clock; no network.
 */
beforeEach(resetFlow);
afterEach(unstub);
describe('claiming with a saved name', () => {
  it('claims in one tap, shows Claimed in place and moves focus to the pass', async () => {
    const { section, claimStore } = await open('Ann');
    await press(claimButton(EVANSTON));
    expect(flow.taps).toBe(1);
    expect((await claimStore.list(TONIGHT)).some((claim) => claim.slotId === EVANSTON)).toBe(true);
    expect(row(EVANSTON).querySelector('.slot-claimed').textContent).toBe('Claimed');
    expect(row(EVANSTON).querySelector('.claim-button')).toBeNull();
    expect(passes()).toHaveLength(1);
    expect(document.activeElement).toBe(passes()[0].querySelector('.pass-title'));
    section.stop();
  });
  it('announces the result in a polite live region', async () => {
    const { section } = await open('Ann');
    const region = flow.container.querySelector('.live-region');
    expect(region.getAttribute('aria-live')).toBe('polite');
    await press(claimButton(EVANSTON));
    expect(live()).toMatch(/^Claimed Evanston lakefront, \d{1,2}:\d{2}(\s?[AP]M)? to \d/);
    section.stop();
  });
  it('shows the other open slots with the reason they cannot be claimed, not a button', async () => {
    const { section } = await open('Ann');
    await press(claimButton(EVANSTON));
    const other = row(LAKEFRONT);
    expect(other.querySelector('.claim-button')).toBeNull();
    expect(other.querySelector('.slot-hold').textContent).toMatch(/^You already have Evanston/);
    section.stop();
  });
  it('never calls fetch during a claim', async () => {
    const spy = vi.fn();
    vi.stubGlobal('fetch', spy);
    const { section } = await open('Ann');
    await press(claimButton(EVANSTON));
    expect(spy).not.toHaveBeenCalled();
    section.stop();
  });
});

describe('claiming for the first time', () => {
  it('asks for a name in the row, then claims: two taps', async () => {
    const { section, personStore } = await open();
    await press(claimButton(EVANSTON));
    const field = row(EVANSTON).querySelector('input[type="text"]');
    expect(field).not.toBeNull();
    expect(row(EVANSTON).querySelector(`label[for="${field.id}"]`).textContent).toBe('Your name');
    expect(document.activeElement).toBe(field);
    expect(passes()).toHaveLength(0);
    await typeName(EVANSTON, '  Ann  ');
    expect(flow.taps).toBe(2);
    expect(personStore.get().displayName).toBe('Ann');
    expect(passes()).toHaveLength(1);
    expect(passes()[0].textContent).toContain('Ann');
    expect(document.activeElement).toBe(passes()[0].querySelector('.pass-title'));
    section.stop();
  });
  it('does not ask again once a name is saved', async () => {
    const { section } = await open();
    await press(claimButton(EVANSTON));
    await typeName(EVANSTON, 'Ann');
    expect(flow.container.querySelector('.name-step')).toBeNull();
    section.stop();
  });
  it('refuses an empty name with a message and keeps focus on the field', async () => {
    const { section, personStore } = await open();
    await press(claimButton(EVANSTON));
    await typeName(EVANSTON, '   ');
    const field = row(EVANSTON).querySelector('input[type="text"]');
    expect(row(EVANSTON).querySelector('.name-error').textContent).toBe('Enter a name.');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(field);
    expect(personStore.get()).toBeNull();
    expect(passes()).toHaveLength(0);
    section.stop();
  });
  it('refuses a name over 40 characters, keeps what was typed, then accepts a fix', async () => {
    const { section } = await open();
    await press(claimButton(EVANSTON));
    await typeName(EVANSTON, 'x'.repeat(41));
    expect(row(EVANSTON).querySelector('.name-error').textContent).toBe(
      'Use 40 characters or fewer.',
    );
    expect(row(EVANSTON).querySelector('input[type="text"]').value).toHaveLength(41);
    await typeName(EVANSTON, 'x'.repeat(40));
    expect(passes()).toHaveLength(1);
    section.stop();
  });
  it('offers Trained under a Trained member? fold and shows the word on the pass only when ticked', async () => {
    const { section, personStore } = await open();
    await press(claimButton(EVANSTON));
    const details = row(EVANSTON).querySelector('.name-details');
    expect(details.querySelector('summary').textContent).toBe('Trained member?');
    details.querySelector('input[type="checkbox"]').checked = true;
    await typeName(EVANSTON, 'Ann');
    expect(personStore.get().trained).toBe(true);
    expect(passes()[0].textContent).toContain('Ann, Trained');
    section.stop();
  });
  it('shows no Trained word when the box is left alone', async () => {
    const { section } = await open();
    await press(claimButton(EVANSTON));
    await typeName(EVANSTON, 'Ann');
    expect(passes()[0].textContent).not.toContain('Trained');
    section.stop();
  });
  it('closes the name step on Escape and returns focus to the button', async () => {
    const { section } = await open();
    await press(claimButton(EVANSTON));
    const field = row(EVANSTON).querySelector('input[type="text"]');
    field.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(row(EVANSTON).querySelector('.name-step')).toBeNull();
    expect(document.activeElement).toBe(claimButton(EVANSTON));
    section.stop();
  });
  it('submits from the keyboard through the form, and every control is a real button', async () => {
    const { section } = await open();
    await press(claimButton(EVANSTON));
    const form = row(EVANSTON).querySelector('.name-step');
    form.querySelector('input[type="text"]').value = 'Ann';
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await settle();
    await settle();
    expect(passes()).toHaveLength(1);
    for (const control of flow.container.querySelectorAll('.claim-button')) {
      expect(control.tagName).toBe('BUTTON');
      expect(control.tabIndex).toBeGreaterThanOrEqual(0);
    }
    section.stop();
  });
});
