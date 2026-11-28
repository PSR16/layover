/**
 * Slot windows from sunrise and clock text in the city time zone (spec 3 R5, R6).
 * Times are instants; only the display uses the time zone. Pure logic.
 */
import { getNightTimes } from './night-times.ts';
import type { Location } from './types.ts';

const MILLISECONDS_PER_MINUTE = 60_000;

/** How far the window reaches around sunrise. The app passes the values from `config/slots.ts`. */
export interface WindowOffsets {
  minutesBefore: number;
  minutesAfter: number;
}

/**
 * The patrol window for a night: `offsets` before to after the sunrise that ends it (90 and 30 minutes in `config/slots.ts`).
 * @throws {RangeError} when the sun does not rise (polar conditions), from `getNightTimes`
 */
export function slotWindow(
  nightOf: string,
  location: Pick<Location, 'latitude' | 'longitude'>,
  offsets: WindowOffsets,
): { startsAt: string; endsAt: string } {
  const { sunrise } = getNightTimes(nightOf, location.latitude, location.longitude);
  const sunriseTime = sunrise.getTime();
  return {
    startsAt: new Date(sunriseTime - offsets.minutesBefore * MILLISECONDS_PER_MINUTE).toISOString(),
    endsAt: new Date(sunriseTime + offsets.minutesAfter * MILLISECONDS_PER_MINUTE).toISOString(),
  };
}

function clockParts(instant: string, timeZone: string, locale?: string): Intl.DateTimeFormatPart[] {
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
  }).formatToParts(new Date(instant));
}

function partText(parts: Intl.DateTimeFormatPart[], skipDayPeriod: boolean): string {
  return parts
    .filter((part) => !(skipDayPeriod && part.type === 'dayPeriod'))
    .map((part) => part.value)
    .join('')
    .trim();
}

function dayPeriodOf(parts: Intl.DateTimeFormatPart[]): string | undefined {
  return parts.find((part) => part.type === 'dayPeriod')?.value;
}

/**
 * "5:45 to 7:15" in the city time zone, in the device's hour cycle. On a 12-hour clock the
 * morning marker is written once, after the end, when both times share it.
 * @param locale only for tests; the app leaves it out so the device setting applies
 */
export function formatWindow(
  startsAt: string,
  endsAt: string,
  timeZone: string,
  locale?: string,
): string {
  const start = clockParts(startsAt, timeZone, locale);
  const end = clockParts(endsAt, timeZone, locale);
  const shared = dayPeriodOf(start) === dayPeriodOf(end);
  return `${partText(start, shared)} to ${partText(end, false)}`;
}
