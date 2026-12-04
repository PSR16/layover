import { describe, it, expect } from 'vitest';
import {
  buildPinSpecs,
  cleanPath,
  pathBounds,
  pinBounds,
  pinLabel,
  pinPoint,
} from '../src/lib/route-pins.ts';
import { line, route, rowOf } from './helpers/route-pin-rows.ts';

describe('pinLabel (spec 7 R9)', () => {
  it('shows the open count when slots are open', () => {
    const row = rowOf('high', [line({ id: 'a' }), line({ id: 'b' })]);
    expect(pinLabel(row)).toBe('High · 2 open');
  });
  it('shows Full when slots exist and none is open to the person', () => {
    expect(pinLabel(rowOf('low', [line({ state: 'full' })]))).toBe('Low · Full');
    expect(pinLabel(rowOf('low', [line({ holdText: 'Overlaps' })]))).toBe('Low · Full');
  });
  it('shows Claimed before the open count', () => {
    const row = rowOf('elevated', [line({ mine: true }), line({ id: 'b' })]);
    expect(pinLabel(row)).toBe('Elevated · Claimed');
  });
  it('shows the level word alone with no slots, or only ended or cancelled slots', () => {
    expect(pinLabel(rowOf('high'))).toBe('High');
    expect(pinLabel(rowOf('high', [line({ state: 'ended' }), line({ state: 'cancelled' })]))).toBe(
      'High',
    );
  });
  it('has no label when the route is not rated', () => {
    expect(pinLabel(rowOf(null, [line()]))).toBeNull();
  });
});

describe('pinPoint and cleanPath (R5, R6)', () => {
  const centre = { latitude: 41.9, longitude: -87.6 };
  it('uses the first path point, else the place centre, else nothing', () => {
    const withPath = route('a', {
      path: [
        [41.1, -87.1],
        [41.2, -87.2],
      ],
    });
    expect(pinPoint(withPath, centre)).toEqual({ latitude: 41.1, longitude: -87.1 });
    expect(pinPoint(route('b'), centre)).toEqual(centre);
    expect(pinPoint(route('c'), null)).toBeNull();
  });
  it('ignores a bad path and falls back to the centre', () => {
    const bad = route('a', { path: [[41.1, -87.1]] });
    expect(pinPoint(bad, centre)).toEqual(centre);
  });
  it('accepts points on the edge of the globe', () => {
    const edge: [number, number][] = [
      [90, 180],
      [-90, -180],
    ];
    expect(cleanPath(edge)).toEqual(edge);
  });
  it('rejects short, non-finite and out-of-range paths', () => {
    expect(cleanPath([[1, 2]])).toBeUndefined();
    expect(
      cleanPath([
        [1, 2],
        [Number.NaN, 3],
      ]),
    ).toBeUndefined();
    expect(
      cleanPath([
        [1, 2],
        [91, 3],
      ]),
    ).toBeUndefined();
    expect(
      cleanPath([
        [1, 2],
        [3, 181],
      ]),
    ).toBeUndefined();
    expect(cleanPath('x')).toBeUndefined();
    expect(
      cleanPath([
        [1, 2],
        [3, 4],
      ]),
    ).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });
});

describe('buildPinSpecs', () => {
  const centres = new Map([['a', { latitude: 41.8, longitude: -87.6 }]]);
  const centreOf = (value: { id: string }) => centres.get(value.id);
  it('makes one pin per rated route with a point, in row order', () => {
    const rows = [
      rowOf('high', [line()], route('a')),
      rowOf(
        null,
        [line()],
        route('b', {
          path: [
            [41, -87],
            [42, -88],
          ],
        }),
      ),
      rowOf('low', [], route('c')),
      rowOf(
        'low',
        [],
        route('d', {
          path: [
            [42, -87],
            [43, -88],
          ],
        }),
      ),
    ];
    const specs = buildPinSpecs(rows, centreOf);
    expect(specs.map((spec) => spec.routeId)).toEqual(['a', 'd']);
    expect(specs[0]).toMatchObject({ id: 'a', level: 'high', text: 'High · 1 open' });
    expect(specs[0].label).toBe('Route a, high risk, 1 slot open');
  });
  it('words the screen reader label for several open, full and claimed', () => {
    const [many, full, mine] = buildPinSpecs(
      [
        rowOf('high', [line({ id: 'a' }), line({ id: 'b' })], route('a')),
        rowOf('low', [line({ state: 'full' })], route('a')),
        rowOf('low', [line({ mine: true })], route('a')),
      ],
      centreOf,
    );
    expect(many.label).toBe('Route a, high risk, 2 slots open');
    expect(full.label).toBe('Route a, low risk, full');
    expect(mine.label).toBe('Route a, low risk, claimed');
  });
  it('gives bounds around all pins, and none for no pins', () => {
    const specs = buildPinSpecs(
      [
        rowOf(
          'low',
          [],
          route('a', {
            path: [
              [41, -88],
              [41.5, -88],
            ],
          }),
        ),
        rowOf(
          'low',
          [],
          route('b', {
            path: [
              [42, -87],
              [42.5, -87],
            ],
          }),
        ),
      ],
      centreOf,
    );
    expect(pinBounds(specs)).toEqual([
      [41, -88],
      [42, -87],
    ]);
    expect(pinBounds([])).toBeNull();
  });
});
describe('pathBounds', () => {
  it('returns the south-west and north-east corners of a path', () => {
    expect(
      pathBounds([
        [41.85, -87.61],
        [41.86, -87.63],
        [41.84, -87.62],
      ]),
    ).toEqual([
      [41.84, -87.63],
      [41.86, -87.61],
    ]);
  });
  it('returns null for no points', () => {
    expect(pathBounds([])).toBeNull();
  });
});
