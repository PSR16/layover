import { describe, it, expect } from 'vitest';
import {
  changeFromValues,
  draftFromValues,
  errorsFor,
  firstBadField,
  neededFromText,
} from '../src/lib/slot-editor-model.ts';

const values = { start: '05:45', end: '07:15', needed: '2' };

describe('errorsFor', () => {
  it('maps each refusal to the field it belongs beside', () => {
    expect(errorsFor({ status: 'saved', slot: {} as never })).toEqual({});
    expect(errorsFor({ status: 'invalid', field: 'start', reason: 'a' })).toEqual({ start: 'a' });
    expect(errorsFor({ status: 'invalid', field: 'window', reason: 'b' })).toEqual({ end: 'b' });
    expect(errorsFor({ status: 'invalid', field: 'night', reason: 'c' })).toEqual({ form: 'c' });
    expect(errorsFor({ status: 'has-claims' }).start).toMatch(/^People hold this slot/);
    expect(errorsFor({ status: 'duplicate' })).toEqual({ form: 'This slot is already posted.' });
    expect(errorsFor({ status: 'storage-failed' }).form).toBe(
      'Could not save the slot. Try again.',
    );
  });
});

describe('firstBadField', () => {
  it('picks the first field in reading order, then the form, then nothing', () => {
    expect(firstBadField({ needed: 'x', end: 'y' })).toBe('end');
    expect(firstBadField({ form: 'z', needed: 'x' })).toBe('needed');
    expect(firstBadField({ form: 'z' })).toBe('form');
    expect(firstBadField({})).toBeNull();
  });
});

describe('values to a draft or change', () => {
  it('reads only whole numbers', () => {
    expect(neededFromText(' 3 ')).toBe(3);
    for (const bad of ['', '1.5', '-1', 'x', '1e1']) expect(neededFromText(bad)).toBeNaN();
  });
  it('builds a draft', () => {
    expect(draftFromValues('r', values)).toEqual({
      routeId: 'r',
      startClock: '05:45',
      endClock: '07:15',
      needed: 2,
      kind: 'regular',
    });
  });
  it('sends only the times that changed, and a cleared time as text the rules refuse', () => {
    expect(changeFromValues(values, { ...values, needed: '3' })).toEqual({ needed: 3 });
    expect(changeFromValues(values, { ...values, start: '06:00' })).toMatchObject({
      startClock: '06:00',
    });
    expect(changeFromValues(values, { ...values, end: '' }).endClock).toBe('--:--');
  });
});
