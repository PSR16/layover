import fastCheck from 'fast-check';
import { describe, it, expect } from 'vitest';
import { COORDINATOR_LIMITS } from '../src/config/coordinator.ts';
import type { Gap } from '../src/lib/coverage-gaps.ts';
import { suggestSurge, suggestionText, type SurgeInput } from '../src/lib/surge-suggestions.ts';
import type { RiskLevel } from '../src/lib/types.ts';
import { gapSlot, WINDOW } from './helpers/gaps.ts';

const levelArb = fastCheck.constantFrom<RiskLevel | null>('low', 'elevated', 'high', null);
const routeIds = ['a', 'b', 'c', 'd', 'e', 'f'];
const scenarioArb = fastCheck.record({
  isTonight: fastCheck.boolean(),
  nightLevel: levelArb,
  gapRoutes: fastCheck.array(fastCheck.constantFrom(...routeIds), { maxLength: 12 }),
  levels: fastCheck.array(levelArb, { minLength: 6, maxLength: 6 }),
  surgeRoutes: fastCheck.array(fastCheck.constantFrom(...routeIds), { maxLength: 3 }),
});
interface Scenario {
  isTonight: boolean;
  nightLevel: RiskLevel | null;
  gapRoutes: string[];
  levels: (RiskLevel | null)[];
  surgeRoutes: string[];
}

const gapFor = (routeId: string): Gap => ({
  routeId,
  kind: 'no-slot',
  startsAt: WINDOW.startsAt,
  endsAt: WINDOW.endsAt,
});

function build(scenario: Scenario): SurgeInput {
  return {
    isTonight: scenario.isTonight,
    nightLevel: scenario.nightLevel,
    nightSample: true,
    gaps: scenario.gapRoutes.map(gapFor),
    routeLevels: new Map(routeIds.map((id, index) => [id, scenario.levels[index]])),
    slots: scenario.surgeRoutes.map((routeId, index) =>
      gapSlot(`s${index}`, routeId, [0, 120], { kind: 'surge' }),
    ),
    window: WINDOW,
    config: COORDINATOR_LIMITS,
  };
}

function expectSuggestionsAllowed(input: SurgeInput): void {
  const found = suggestSurge(input);
  if (!input.isTonight || input.nightLevel !== 'high') {
    expect(found).toEqual([]);
    return;
  }
  const ids = found.map((entry) => entry.routeId);
  const gapIds = new Set(input.gaps.map((gap) => gap.routeId));
  expect(found.length).toBeLessThanOrEqual(3);
  expect(new Set(ids).size).toBe(ids.length);
  for (const id of ids) {
    expect(gapIds.has(id)).toBe(true);
    expect(input.routeLevels.get(id)).toBe('high');
  }
}

// Feature: 04-coordinator-tools, Property 4: Suggestions only on tonight when rated high
describe('suggestion gate', () => {
  it('is empty unless tonight and high, then capped, high routes with a gap, no repeats', () => {
    // **Validates: Requirements 22**
    fastCheck.assert(
      fastCheck.property(scenarioArb, (scenario) => {
        expectSuggestionsAllowed(build(scenario));
      }),
      { numRuns: 200 },
    );
  });
});

function textFor(name: string, startMinutes: number): string {
  const startsAt = new Date(Date.parse(WINDOW.startsAt) + startMinutes * 60_000).toISOString();
  const endsAt = new Date(Date.parse(startsAt) + 90 * 60_000).toISOString();
  const suggestion = { routeId: 'a', startsAt, endsAt, needed: 2, sample: false };
  return suggestionText(suggestion, name, 'America/Chicago');
}

// Feature: 04-coordinator-tools, Property 5: Suggestion text is safe
describe('suggestion text', () => {
  it('holds no digit outside the window and no risk word other than high', () => {
    // **Validates: Requirements 23, 27**
    const nameArb = fastCheck.constantFrom('Lakefront south', 'Museum campus', 'North pier');
    fastCheck.assert(
      fastCheck.property(nameArb, fastCheck.integer({ min: 0, max: 600 }), (name, start) => {
        const text = textFor(name, start);
        expect(text.replace(/\d{1,2}:\d{2}/g, '')).not.toMatch(/\d/);
        const words = text.match(/\b(low|elevated|high|critical|severe|extreme)\b/gi) ?? [];
        expect(words).toEqual(['high']);
      }),
      { numRuns: 200 },
    );
  });
});
