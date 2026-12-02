// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import { CHICAGO_RISK_OVERRIDES } from '../src/config/chicago-risk.ts';
import { SAMPLE_LEVELS } from '../src/lib/night-model.ts';
import { assessNight } from '../src/lib/risk.ts';
import { SAMPLE_WEATHER_LABEL, withSampleWeather } from '../src/lib/sample-weather.ts';
import type { WeatherResult } from '../src/lib/types.ts';
import { mountNightSection } from '../src/views/night-section.ts';
import { fakeContext, fakeLoaders, settle } from './helpers/app-context.ts';

const CALM = { windFromDegrees: 0, windSpeedMps: 1, lowCloudPercent: 0, visibilityKm: 16 };
const forecast: WeatherResult = {
  night: '2026-07-10',
  weather: { early: CALM, middle: CALM, late: CALM },
  source: 'live',
  label: 'Weather from weather.gov',
  notes: [],
};

describe('sample rough weather level (spec 4 R22 demo path)', () => {
  it('leaves the forecast alone for every other level', () => {
    for (const level of ['light', 'moderate', 'heavy', 'nonsense', '__proto__']) {
      expect(withSampleWeather(forecast, level)).toBe(forecast);
    }
  });
  it('rates tonight high in any season, which no other sample level does on calm weather', () => {
    for (const night of ['2026-05-10', '2026-07-10', '2026-10-10', '2026-12-01']) {
      const rated = (level: string) => {
        const result = withSampleWeather({ ...forecast, night }, level);
        const migration = { level: SAMPLE_LEVELS[level].level, source: 'sample' as const };
        const conditions = { night, migration, weather: result.weather };
        return assessNight(conditions, CHICAGO_RISK_OVERRIDES).level;
      };
      expect(rated('rough')).toBe('high');
      expect(rated('heavy')).not.toBe('high');
    }
  });
  it('is labelled Sample weather, never live', () => {
    const result = withSampleWeather(forecast, 'rough');
    expect(result.source).toBe('sample');
    expect(result.label).toBe(SAMPLE_WEATHER_LABEL);
  });
  describe('in the night panel', () => {
    let container: HTMLElement;
    beforeEach(() => {
      document.body.innerHTML = '<section id="slot"></section>';
      container = document.querySelector('#slot') as HTMLElement;
    });
    it('offers the level in the picker, then shows High with a Sample weather badge', async () => {
      const loaders = fakeLoaders();
      loaders.loadTonightWeather = async () => ({ ...forecast, night: '2026-11-26' });
      const context = fakeContext(loaders);
      const stop = mountNightSection(container, { ...context, idPrefix: 'test' });
      await settle();
      const labels = [...container.querySelectorAll('#test-level option')].map(
        (option) => option.textContent,
      );
      expect(labels).toContain('Heavy, with rough weather');
      expect(container.textContent).toContain('Weather from weather.gov');
      context.store.set({ sampleLevel: 'rough' });
      await settle();
      expect(container.textContent).toContain('High');
      expect(container.textContent).toContain('Sample weather');
      expect(container.textContent).not.toContain('Weather from weather.gov');
      stop();
    });
  });
});
