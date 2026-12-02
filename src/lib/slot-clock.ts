/**
 * Clock text in the city time zone to instants and back (spec 4 R16). Where a clock change
 * repeats a time, the earlier instant is used; where it skips a time, the earlier of the two
 * readings is used too. Pure, no DOM, network or storage.
 */
const MILLISECONDS_PER_MINUTE = 60_000;
const MILLISECONDS_PER_SECOND = 1000;
const MILLISECONDS_PER_DAY = 86_400_000;
const CLOCK_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function wallParts(instantMs: number, timeZone: string): Record<string, number> {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instantMs));
  const values: Record<string, number> = {};
  for (const part of parts) values[part.type] = Number(part.value);
  return values;
}

/** Milliseconds the wall clock is ahead of UTC at that instant. */
function offsetAt(instantMs: number, timeZone: string): number {
  const wall = wallParts(instantMs, timeZone);
  const wallAsUtc = Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
  );
  return wallAsUtc - Math.floor(instantMs / MILLISECONDS_PER_SECOND) * MILLISECONDS_PER_SECOND;
}

/** The instant for 'HH:MM' on a local 'YYYY-MM-DD', or null when either text is malformed. */
export function clockToInstant(localDate: string, clock: string, timeZone: string): string | null {
  const day = DATE_PATTERN.exec(localDate);
  const time = CLOCK_PATTERN.exec(clock);
  if (!day || !time) return null;
  const guess = Date.UTC(
    Number(day[1]),
    Number(day[2]) - 1,
    Number(day[3]),
    Number(time[1]),
    Number(time[2]),
  );
  const offsets = [
    offsetAt(guess - MILLISECONDS_PER_DAY, timeZone),
    offsetAt(guess + MILLISECONDS_PER_DAY, timeZone),
  ];
  const candidates = offsets.map((offset) => ({ offset, instant: guess - offset }));
  const matching = candidates.filter((entry) => offsetAt(entry.instant, timeZone) === entry.offset);
  const pool = matching.length > 0 ? matching : candidates;
  return new Date(Math.min(...pool.map((entry) => entry.instant))).toISOString();
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** 'HH:MM' on the local clock. */
export function instantToClock(instant: string, timeZone: string): string {
  const wall = wallParts(Date.parse(instant), timeZone);
  return `${pad(wall.hour)}:${pad(wall.minute)}`;
}

/** 'YYYY-MM-DD' of the local calendar day. */
export function localDateOf(instant: string, timeZone: string): string {
  const wall = wallParts(Date.parse(instant), timeZone);
  return `${wall.year}-${pad(wall.month)}-${pad(wall.day)}`;
}

export function minutesBetween(startsAt: string, endsAt: string): number {
  return (Date.parse(endsAt) - Date.parse(startsAt)) / MILLISECONDS_PER_MINUTE;
}
