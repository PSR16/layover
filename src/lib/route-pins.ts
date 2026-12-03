/**
 * Map pins for patrol routes (spec 7 R6, R9): where a pin sits, what it says, and which routes
 * get one. Pure logic, no DOM, network or storage.
 */
import { riskWord } from './data-labels.ts';
import { markerBounds, type MapBounds, type MarkerSpec } from './map-markers.ts';
import type { Route } from './patrol-types.ts';
import { isClaimable } from './route-claimable.ts';
import type { RouteRow } from './route-rows.ts';
import type { Coordinate } from './types.ts';

const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;
const MIN_PATH_POINTS = 2;

export interface PinSpec extends MarkerSpec {
  routeId: string;
}

function isUsablePoint(latitude: unknown, longitude: unknown): boolean {
  return (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= MAX_LATITUDE &&
    Math.abs(longitude) <= MAX_LONGITUDE
  );
}

function isUsablePair(point: unknown): point is [number, number] {
  return Array.isArray(point) && point.length === 2 && isUsablePoint(point[0], point[1]);
}

/** The path, or undefined when it has fewer than 2 points or any unusable point (R5). */
export function cleanPath(path: unknown): [number, number][] | undefined {
  if (!Array.isArray(path) || path.length < MIN_PATH_POINTS) return undefined;
  return path.every(isUsablePair)
    ? path.map(([latitude, longitude]) => [latitude, longitude])
    : undefined;
}

/** First point of the path, else the given place centre, else null (R6). */
export function pinPoint(route: Route, placeCentre?: Coordinate | null): Coordinate | null {
  const path = cleanPath(route.path);
  if (path) return { latitude: path[0][0], longitude: path[0][1] };
  if (placeCentre && isUsablePoint(placeCentre.latitude, placeCentre.longitude)) {
    return { latitude: placeCentre.latitude, longitude: placeCentre.longitude };
  }
  return null;
}

/** Slots that still count: ended and cancelled ones do not. */
function activeLines(row: RouteRow): RouteRow['slotLines'] {
  return row.slotLines.filter((line) => line.state === 'open' || line.state === 'full');
}

function openCountOf(row: RouteRow): number {
  return row.slotLines.filter((line) => isClaimable(line)).length;
}

/** The part after the level word, in the order of R9. Null when there is nothing to add. */
function slotNote(row: RouteRow): string | null {
  if (row.slotLines.some((line) => line.mine)) return 'Claimed';
  const openCount = openCountOf(row);
  if (openCount > 0) return `${openCount} open`;
  return activeLines(row).length > 0 ? 'Full' : null;
}

/** "High · 2 open", "Low · Full", "Elevated · Claimed" or the level word alone. Null when not rated. */
export function pinLabel(row: RouteRow): string | null {
  if (row.level === null) return null;
  const note = slotNote(row);
  return note ? `${riskWord(row.level)} · ${note}` : riskWord(row.level);
}

/** What a screen reader says: route name, level, and the slot state. */
function speakable(row: RouteRow, level: string): string {
  const base = `${row.route.name}, ${level} risk`;
  const note = slotNote(row);
  if (note === null) return base;
  const openCount = openCountOf(row);
  if (note.endsWith('open'))
    return `${base}, ${openCount} ${openCount === 1 ? 'slot' : 'slots'} open`;
  return `${base}, ${note.toLowerCase()}`;
}

/** One pin per row that has a level and a pin point, in row order (R9). */
export function buildPinSpecs(
  rows: readonly RouteRow[],
  centreOf: (route: Route) => Coordinate | null | undefined,
): PinSpec[] {
  const specs: PinSpec[] = [];
  for (const row of rows) {
    const text = pinLabel(row);
    const point = pinPoint(row.route, centreOf(row.route));
    if (row.level === null || text === null || point === null) continue;
    specs.push({
      id: row.route.id,
      routeId: row.route.id,
      latitude: point.latitude,
      longitude: point.longitude,
      level: row.level,
      text,
      label: speakable(row, row.level),
    });
  }
  return specs;
}

export function pinBounds(specs: PinSpec[]): MapBounds | null {
  return markerBounds(specs);
}
/** South-west and north-east corners of a path, or null when it has no points. */
export function pathBounds(points: readonly [number, number][]): MapBounds | null {
  if (points.length === 0) return null;
  const latitudes = points.map(([latitude]) => latitude);
  const longitudes = points.map(([, longitude]) => longitude);
  return [
    [Math.min(...latitudes), Math.min(...longitudes)],
    [Math.max(...latitudes), Math.max(...longitudes)],
  ];
}
