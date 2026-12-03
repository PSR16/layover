/**
 * Sample weather for the "rough weather" sample level on tonight (spec 4 R22 demo path). The live
 * forecast rarely gives a `high` night, so a demo needs a way to see the extra-patrol line. This
 * swaps the forecast for a fixed hand-set reading and labels it "Sample weather and season" (the engine also reads the night as fall, see `scoringNight`). It is a what-if
 * for trying the app, never a forecast and never a prediction. Pure logic, no DOM or network.
 */
import type { ByPart, WeatherReading, WeatherResult } from './types.ts';
import { SAMPLE_LEVELS } from './night-model.ts';

/** South wind, full cloud, poor visibility: the unfavorable pattern in E2 (assumption values). */
const ROUGH_READING: WeatherReading = {
  windFromDegrees: 180,
  windSpeedMps: 5,
  lowCloudPercent: 100,
  visibilityKm: 5,
};
const ROUGH_WEATHER: ByPart<WeatherReading> = {
  early: ROUGH_READING,
  middle: ROUGH_READING,
  late: ROUGH_READING,
};
export const SAMPLE_WEATHER_LABEL = 'Sample weather and season';

/** The weather for tonight: the forecast, or the fixed rough reading when that level is chosen. */
export function withSampleWeather(result: WeatherResult, sampleLevel: string): WeatherResult {
  if (!Object.hasOwn(SAMPLE_LEVELS, sampleLevel) || !SAMPLE_LEVELS[sampleLevel].roughWeather) {
    return result;
  }
  return {
    ...result,
    weather: ROUGH_WEATHER,
    notes: [],
    source: 'sample',
    label: SAMPLE_WEATHER_LABEL,
    error: undefined,
  };
}
