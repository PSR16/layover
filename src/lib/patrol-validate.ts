/**
 * Checks for routes and slots from any source (spec 3 R2). A record that fails is dropped and
 * counted, never shown. Pure logic, no DOM or network.
 */
import type { Route, Slot } from './patrol-types.ts';
import { cleanPath } from './route-pins.ts';

type Loose = Record<string, unknown>;

function isRecord(value: unknown): value is Loose {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value !== '';
}

function isInstant(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isKnownSource(value: unknown): boolean {
  return value === 'sample' || value === 'map';
}

/** The reasons a route cannot be used. An empty list means it is fine. */
export function validateRoute(input: unknown): string[] {
  if (!isRecord(input)) {
    return ['route is not an object'];
  }
  const problems: string[] = [];
  if (!isNonEmptyText(input.id)) {
    problems.push('id is missing');
  }
  if (!isNonEmptyText(input.name)) {
    problems.push('name is missing');
  }
  const { placeIds } = input;
  if (!Array.isArray(placeIds) || !placeIds.every(isNonEmptyText)) {
    problems.push('placeIds must be a list of IDs');
  }
  if (!isKnownSource(input.source)) {
    problems.push('source must be sample or map');
  }
  return problems;
}

function windowProblems(slot: Loose): string[] {
  if (!isInstant(slot.startsAt) || !isInstant(slot.endsAt)) {
    return ['startsAt and endsAt must be ISO instants'];
  }
  return Date.parse(slot.endsAt) > Date.parse(slot.startsAt)
    ? []
    : ['endsAt must be after startsAt'];
}

function identityProblems(slot: Loose, knownRouteIds: ReadonlySet<string>): string[] {
  const problems: string[] = [];
  if (!isNonEmptyText(slot.id)) {
    problems.push('id is missing');
  }
  if (!isNonEmptyText(slot.routeId) || !knownRouteIds.has(slot.routeId)) {
    problems.push('routeId is not a known route');
  }
  if (!isNonEmptyText(slot.nightOf)) {
    problems.push('nightOf is missing');
  }
  return problems;
}

function countProblems(slot: Loose): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(slot.needed) || (slot.needed as number) < 1) {
    problems.push('needed must be a whole number of at least 1');
  }
  if (slot.kind !== 'regular' && slot.kind !== 'surge') {
    problems.push('kind must be regular or surge');
  }
  if (!isKnownSource(slot.source) && slot.source !== 'coordinator') {
    problems.push('source must be sample, map or coordinator');
  }
  return problems;
}

function optionalInstantProblems(slot: Loose): string[] {
  const problems: string[] = [];
  for (const key of ['cancelledAt', 'updatedAt']) {
    if (slot[key] !== undefined && !isInstant(slot[key]))
      problems.push(`${key} must be an ISO instant`);
  }
  return problems;
}

/** The reasons a slot cannot be used, given the IDs of the routes that exist. */
export function validateSlot(input: unknown, knownRouteIds: ReadonlySet<string>): string[] {
  if (!isRecord(input)) {
    return ['slot is not an object'];
  }
  return [
    ...identityProblems(input, knownRouteIds),
    ...windowProblems(input),
    ...countProblems(input),
    ...optionalInstantProblems(input),
  ];
}

/** A route with its path cleaned: a bad path is left out and the route stays (spec 7 R5). */
function withCleanPath(route: Route): Route {
  if (!('path' in route)) return route;
  const { path, ...rest } = route;
  const clean = cleanPath(path);
  return clean ? { ...rest, path: clean } : rest;
}
/** Keep the valid routes, in order, and say how many were dropped. */
export function keepValidRoutes(inputs: unknown[]): { routes: Route[]; dropped: number } {
  const routes = inputs
    .filter((input): input is Route => validateRoute(input).length === 0)
    .map(withCleanPath);
  return { routes, dropped: inputs.length - routes.length };
}

/** Keep the valid slots, in order, and say how many were dropped. */
export function keepValidSlots(
  inputs: unknown[],
  knownRouteIds: ReadonlySet<string>,
): { slots: Slot[]; dropped: number } {
  const slots = inputs.filter(
    (input): input is Slot => validateSlot(input, knownRouteIds).length === 0,
  );
  return { slots, dropped: inputs.length - slots.length };
}
