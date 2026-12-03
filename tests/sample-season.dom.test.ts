// @vitest-environment happy-dom
import fastCheck from 'fast-check';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { scoringNight, SAMPLE_LEVELS } from '../src/lib/night-model.ts';
import { nightScoring } from '../src/lib/night-conditions.ts';
import { withSampleWeather } from '../src/lib/sample-weather.ts';
import { settle } from './helpers/app-context.ts';
import { mountOrg } from './helpers/org-gaps.ts';

/*
 * Spec 4 Task 12 (demo robustness): the "Heavy, with rough weather" sample level is scored as a
 * fall night, so the demo shows a high route and "Post extra patrol" in any month.
 */
let container: HTMLElement;
let stops: Array<() => void> = [];
beforeEach(() => {
  document.body.innerHTML = '<main id="app"></main>';
  container = document.querySelector('#app') as HTMLElement;
});
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
});

async function openOn(night: string, hoursAfterMidnightUtc: number, level: string) {
  const [year, month, day] = night.split('-').map(Number);
  const now = new Date(Date.UTC(year, month - 1, day + 1, hoursAfterMidnightUtc));
  const mounted = await mountOrg(container, { now, weatherNight: night });
  stops.push(mounted.stop);
  mounted.context.store.set({ sampleLevel: level });
  for (let round = 0; round < 6; round += 1) await settle();
  return mounted;
}

describe('the rough sample level reads as a fall night', () => {
  it.each(['2026-12-02', '2026-07-01', '2026-04-15'])(
    'shows a high night, a high route and a surge line on %s',
    async (night) => {
      await openOn(night, 3, 'rough');
      expect(container.textContent).toContain('High');
      expect(container.querySelectorAll('.surge-post').length).toBeGreaterThan(0);
      expect(container.querySelector('.surge-text')?.textContent).toContain(
        'Tonight is rated high',
      );
    },
  );

  it('shows the real date and a "Sample weather and season" label, never a made-up date', async () => {
    await openOn('2026-12-02', 3, 'rough');
    expect(container.textContent).toContain('Tonight, 2026-12-02');
    expect(container.textContent).toContain('Sample weather and season');
    expect(container.textContent).not.toContain('2026-10-15');
  });

  it('leaves the other levels alone out of season: no surge line at light or moderate, no sample label at heavy', async () => {
    for (const level of ['light', 'moderate', 'heavy']) {
      await openOn('2026-12-02', 3, level);
      if (level !== 'heavy') expect(container.querySelector('.surge-list'), level).toBeNull();
      expect(container.textContent).not.toContain('Sample weather and season');
      for (const stop of stops) stop();
      stops = [];
    }
  });

  it('does not touch a replay night', async () => {
    const { context } = await openOn('2026-12-02', 3, 'rough');
    context.store.set({ nightId: 'news-2023-10-04' });
    for (let round = 0; round < 6; round += 1) await settle();
    expect(container.querySelector('.surge-list')).toBeNull();
    expect(container.textContent).toContain('Night of');
  });
});

describe('scoringNight and nightScoring', () => {
  const forecast = { night: '2026-12-02', source: 'live', weather: null } as never;
  it('moves only the rough level on tonight into fall, keeping the year', () => {
    expect(scoringNight('2026-12-02', 'rough', false)).toBe('2026-10-15');
    expect(scoringNight('2026-07-01', 'rough', false)).toBe('2026-10-15');
    expect(scoringNight('2026-12-02', 'rough', true)).toBe('2026-12-02');
    for (const level of ['light', 'moderate', 'heavy', 'nonsense', '__proto__']) {
      expect(scoringNight('2026-12-02', level, false)).toBe('2026-12-02');
    }
    expect(scoringNight('', 'rough', false)).toBe('');
  });

  it('feeds the engine the fall night for tonight but not for a replay record', () => {
    const tonight = nightScoring({ record: null, weatherResult: forecast, sampleLevel: 'rough' });
    expect(tonight.conditions.night).toBe('2026-10-15');
    const record = { night: '2023-10-04', migration: { level: 0.5 } } as never;
    const replay = nightScoring({ record, weatherResult: forecast, sampleLevel: 'rough' });
    expect(replay.conditions.night).toBe('2023-10-04');
  });

  // Property: only the rough level on tonight changes the date, and then only month and day.
  it('changes nothing except the month and day of the rough level', () => {
    const level = fastCheck.constantFrom(...Object.keys(SAMPLE_LEVELS));
    const date = fastCheck
      .date({ min: new Date('2000-01-01'), max: new Date('2100-12-31'), noInvalidDate: true })
      .map((value) => value.toISOString().slice(0, 10));
    fastCheck.assert(
      fastCheck.property(date, level, fastCheck.boolean(), (night, sampleLevel, isReplay) => {
        const result = scoringNight(night, sampleLevel, isReplay);
        const changed = sampleLevel === 'rough' && !isReplay;
        expect(result).toBe(changed ? `${night.slice(0, 4)}-10-15` : night);
      }),
      { numRuns: 200 },
    );
  });

  it('labels the weather as sample for the rough level only', () => {
    expect(withSampleWeather({ ...forecast }, 'rough').source).toBe('sample');
    expect(withSampleWeather({ ...forecast }, 'heavy').source).toBe('live');
  });
});
