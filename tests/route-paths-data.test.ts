import { readFileSync, readdirSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { SAMPLE_ROUTES } from '../src/data/routes.ts';
import { distanceMeters } from '../src/lib/geo.ts';
import { keepValidRoutes } from '../src/lib/patrol-validate.ts';
import { pinPoint } from '../src/lib/route-pins.ts';
import { realBuildings } from './helpers/buildings.ts';

const centroids = new Map(realBuildings().map((building) => [building.id, building.centroid]));

describe('sample route paths (spec 7 R4)', () => {
  it('gives each route 3 to 8 points that all survive cleaning', () => {
    const { routes } = keepValidRoutes(SAMPLE_ROUTES);
    for (const route of routes) {
      expect(route.path?.length, route.id).toBeGreaterThanOrEqual(3);
      expect(route.path?.length, route.id).toBeLessThanOrEqual(8);
    }
  });
  it('starts each path within 300 m of the first place', () => {
    for (const route of SAMPLE_ROUTES) {
      const first = centroids.get(route.placeIds[0]);
      const start = pinPoint(route, null);
      expect(first, route.id).toBeDefined();
      expect(start, route.id).not.toBeNull();
      expect(distanceMeters(start!, first!), route.id).toBeLessThan(300);
    }
  });
  it('keeps the routes labelled as sample', () => {
    for (const route of SAMPLE_ROUTES) expect(route.source).toBe('sample');
  });
});

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.ts'))
    .map((name) => `${directory}/${name}`);
}

describe('route data stays behind the slot source (spec 7 R28)', () => {
  it('is not imported by any view, map or component file', () => {
    for (const directory of ['src/views', 'src/map', 'src/components']) {
      for (const file of sourceFiles(directory)) {
        expect(readFileSync(file, 'utf8'), file).not.toMatch(/data\/routes(\.ts)?['"]/);
      }
    }
  });
});
