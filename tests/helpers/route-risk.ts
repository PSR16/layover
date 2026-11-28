import type { RankedCandidate } from '../../src/lib/place-ranking.ts';
import type { RiskLevel } from '../../src/lib/types.ts';

export function fakeRanked(id: string, level: RiskLevel, reasons: string[] = []): RankedCandidate {
  return {
    candidate: { place: { id }, name: `Place ${id}`, usesSampleValues: false },
    level,
    reasons,
    missingInputs: [],
    assumesLit: false,
  } as unknown as RankedCandidate;
}
