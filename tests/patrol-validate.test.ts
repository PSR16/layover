import { describe, it, expect } from 'vitest';
import {
  keepValidRoutes,
  keepValidSlots,
  validateRoute,
  validateSlot,
} from '../src/lib/patrol-validate.ts';

const known = new Set(['lakefront-south']);
const route = {
  id: 'lakefront-south',
  name: 'Lakefront south',
  placeIds: ['a', 'b'],
  source: 'sample',
};
const slot = {
  id: 'lakefront-south:2026-10-16',
  routeId: 'lakefront-south',
  nightOf: '2026-10-16',
  startsAt: '2026-10-17T10:45:00.000Z',
  endsAt: '2026-10-17T12:15:00.000Z',
  needed: 2,
  kind: 'regular',
  source: 'sample',
};

describe('validateRoute (spec 3 R2)', () => {
  it('accepts a good route, including one with no places yet', () => {
    expect(validateRoute(route)).toEqual([]);
    expect(validateRoute({ ...route, placeIds: [] })).toEqual([]);
  });

  it.each([
    ['not an object', null],
    ['an array', []],
    ['missing id', { ...route, id: '' }],
    ['missing name', { ...route, name: undefined }],
    ['place IDs not a list', { ...route, placeIds: 'a' }],
    ['a blank place ID', { ...route, placeIds: ['a', ''] }],
    ['unknown source', { ...route, source: 'live' }],
  ])('rejects %s', (_label, input) => {
    expect(validateRoute(input).length).toBeGreaterThan(0);
  });
});

describe('validateSlot (spec 3 R2)', () => {
  it('accepts a good slot and one with createdBy', () => {
    expect(validateSlot(slot, known)).toEqual([]);
    expect(validateSlot({ ...slot, createdBy: 'coordinator' }, known)).toEqual([]);
    const posted = {
      ...slot,
      source: 'coordinator',
      cancelledAt: slot.startsAt,
      updatedAt: slot.startsAt,
    };
    expect(validateSlot(posted, known)).toEqual([]);
  });

  it.each([
    ['not an object', 'slot'],
    ['missing id', { ...slot, id: '' }],
    ['unknown route', { ...slot, routeId: 'nowhere' }],
    ['missing route', { ...slot, routeId: undefined }],
    ['missing night', { ...slot, nightOf: undefined }],
    ['window ends at the start', { ...slot, endsAt: slot.startsAt }],
    ['window ends before the start', { ...slot, endsAt: '2026-10-17T09:00:00.000Z' }],
    ['start not a date', { ...slot, startsAt: 'dawn' }],
    ['end missing', { ...slot, endsAt: undefined }],
    ['needed zero', { ...slot, needed: 0 }],
    ['needed fractional', { ...slot, needed: 1.5 }],
    ['needed text', { ...slot, needed: '2' }],
    ['needed not finite', { ...slot, needed: Infinity }],
    ['unknown kind', { ...slot, kind: 'extra' }],
    ['unknown source', { ...slot, source: 'live' }],
    ['cancelledAt not a date', { ...slot, cancelledAt: 'later' }],
    ['updatedAt not a date', { ...slot, updatedAt: 7 }],
  ])('rejects %s', (_label, input) => {
    expect(validateSlot(input, known).length).toBeGreaterThan(0);
  });
});

describe('keepValid* (spec 3 R2)', () => {
  it('keeps valid records in order and counts the dropped ones', () => {
    const other = { ...slot, id: 'lakefront-south:2026-10-17', nightOf: '2026-10-17' };
    const result = keepValidSlots([slot, { ...slot, needed: 0 }, null, other], known);
    expect(result.slots).toEqual([slot, other]);
    expect(result.dropped).toBe(2);
  });

  it('keeps valid routes and counts the dropped ones', () => {
    const result = keepValidRoutes([route, { id: 'x' }, route]);
    expect(result.routes).toEqual([route, route]);
    expect(result.dropped).toBe(1);
  });
});

describe('route paths (spec 7 R5)', () => {
  const base = { id: 'r', name: 'R', placeIds: ['p'], source: 'sample' };
  it('accepts a route with no path and keeps the same object', () => {
    expect(validateRoute(base)).toEqual([]);
    expect(keepValidRoutes([base]).routes[0]).toBe(base);
  });
  it('keeps a route with a bad path but drops the path', () => {
    const result = keepValidRoutes([{ ...base, path: [[41, -87]] }]);
    expect(result).toEqual({ routes: [base], dropped: 0 });
    expect('path' in result.routes[0]).toBe(false);
  });
  it('keeps a good path', () => {
    const path = [
      [41, -87],
      [42, -88],
    ];
    expect(keepValidRoutes([{ ...base, path }]).routes[0].path).toEqual(path);
  });
});
