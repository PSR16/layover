import { describe, it, expect } from 'vitest';
import { stripSafetyLine } from '../src/lib/safety-line.ts';
import { CHICAGO } from '../src/config/city.ts';
import { HOTSPOTS } from '../src/data/hotspots.ts';
import { SAMPLE_ROUTES } from '../src/data/routes.ts';
import { findReplayNight } from '../src/data/replay-nights.ts';
import { SAMPLE_PEOPLE, isSamplePerson, sampleClaimsFor } from '../src/data/sample-claims.ts';
import { effectiveSource } from '../src/lib/data-source.ts';
import { nightBadge } from '../src/lib/data-labels.ts';
import { keepValidRoutes } from '../src/lib/patrol-validate.ts';
import { buildPlaceCandidates } from '../src/lib/place-builder.ts';
import { rankCandidates } from '../src/lib/place-ranking.ts';
import { realBuildings } from './helpers/buildings.ts';

const buildings = realBuildings();
const buildingIds = new Set(buildings.map((building) => building.id));

describe('sample routes (spec 3 R1, R33)', () => {
  it('has at least 3 routes that pass validation', () => {
    expect(SAMPLE_ROUTES.length).toBeGreaterThanOrEqual(3);
    expect(keepValidRoutes(SAMPLE_ROUTES).dropped).toBe(0);
  });
  it('has unique route IDs and unique names', () => {
    expect(new Set(SAMPLE_ROUTES.map((route) => route.id)).size).toBe(SAMPLE_ROUTES.length);
    expect(new Set(SAMPLE_ROUTES.map((route) => route.name)).size).toBe(SAMPLE_ROUTES.length);
  });
  it('labels every route as sample data', () => {
    for (const route of SAMPLE_ROUTES) {
      expect(route.source).toBe('sample');
      expect(effectiveSource(route)).toBe('sample');
      expect(nightBadge(route)).toEqual({ text: 'Sample data', tone: 'sample' });
    }
  });
  it('lists only places that exist in the building extract', () => {
    for (const route of SAMPLE_ROUTES) {
      expect(route.placeIds.length).toBeGreaterThanOrEqual(2);
      for (const placeId of route.placeIds) {
        expect(buildingIds.has(placeId), `${route.id}: ${placeId}`).toBe(true);
      }
    }
  });
  it('starts each route at a hotspot building', () => {
    const hotspotBuildingIds = HOTSPOTS.map((hotspot) => hotspot.match.buildingId);
    for (const route of SAMPLE_ROUTES) {
      expect(hotspotBuildingIds).toContain(route.placeIds[0]);
    }
  });
  it('gives each route at least one scored place on the 2023 news night', () => {
    const night = findReplayNight('news-2023-10-04');
    const ranked = rankCandidates(
      buildPlaceCandidates(buildings, HOTSPOTS, CHICAGO),
      { night: night.night, migration: night.migration, weather: night.weather },
      CHICAGO.riskOverrides,
    );
    const scoredIds = new Set(ranked.map((entry) => entry.candidate.place.id));
    for (const route of SAMPLE_ROUTES) {
      const scored = route.placeIds.filter((placeId) => scoredIds.has(placeId));
      expect(scored.length, route.id).toBe(route.placeIds.length);
    }
  });
  it('uses no existing group name and no touch wording', () => {
    const text = SAMPLE_ROUTES.map((route) => route.name).join(' ');
    expect(stripSafetyLine(text)).not.toMatch(
      /monitors|audubon|lights out|touch|catch|handle|pick up|transport/i,
    );
  });
});

describe('sample claims (spec 3 R8, R33)', () => {
  it('uses made-up people whose IDs start with sample-', () => {
    for (const person of SAMPLE_PEOPLE) {
      expect(isSamplePerson(person.id)).toBe(true);
      expect(person.displayName).toMatch(/^Sample /);
    }
    expect(isSamplePerson('person-1')).toBe(false);
  });
  it('builds claims for existing sample people on routes that exist', () => {
    const claims = sampleClaimsFor('2026-10-20');
    const routeIds = SAMPLE_ROUTES.map((route) => route.id);
    expect(claims.length).toBeGreaterThanOrEqual(2);
    for (const claim of claims) {
      expect(isSamplePerson(claim.personId)).toBe(true);
      expect(SAMPLE_PEOPLE.some((person) => person.id === claim.personId)).toBe(true);
      expect(routeIds).toContain(claim.slotId.split(':')[0]);
      expect(claim.slotId.endsWith(':2026-10-20')).toBe(true);
      expect(Number.isFinite(Date.parse(claim.claimedAt))).toBe(true);
    }
  });
});
