import { describe, it, expect } from 'vitest';
import fastCheck from 'fast-check';
import { formatWindow, slotWindow } from '../src/lib/slot-windows.ts';
import { getNightTimes } from '../src/lib/night-times.ts';
import { WINDOW_OFFSETS } from '../src/config/slots.ts';

const CHICAGO = { latitude: 41.88, longitude: -87.63 };
const ZONE = 'America/Chicago';
const MINUTE = 60_000;
const ZONE_KEY = 'TZ';

describe('slotWindow (spec 3 R5)', () => {
  it('runs from 90 minutes before to 30 minutes after the next sunrise', () => {
    const { sunrise } = getNightTimes('2026-10-16', CHICAGO.latitude, CHICAGO.longitude);
    const window = slotWindow('2026-10-16', CHICAGO, WINDOW_OFFSETS);
    expect(Date.parse(window.startsAt)).toBe(sunrise.getTime() - 90 * MINUTE);
    expect(Date.parse(window.endsAt)).toBe(sunrise.getTime() + 30 * MINUTE);
  });

  it('sits on the morning after the night it belongs to', () => {
    const window = slotWindow('2026-10-16', CHICAGO, WINDOW_OFFSETS);
    expect(formatWindow(window.startsAt, window.endsAt, ZONE, 'en-GB')).toMatch(
      /^[5-7]:\d\d to [6-8]:\d\d$/,
    );
    expect(window.startsAt.slice(0, 10)).toBe('2026-10-17');
  });

  it('throws RangeError when the sun does not rise', () => {
    expect(() => slotWindow('2026-06-21', { latitude: 80, longitude: 0 }, WINDOW_OFFSETS)).toThrow(
      RangeError,
    );
  });

  it('ends after it starts on every night of the year', () => {
    const dayNumbers = fastCheck.integer({ min: 0, max: 364 });
    fastCheck.assert(
      fastCheck.property(dayNumbers, (day) => {
        const nightOf = new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10);
        const window = slotWindow(nightOf, CHICAGO, WINDOW_OFFSETS);
        expect(Date.parse(window.endsAt) - Date.parse(window.startsAt)).toBe(120 * MINUTE);
      }),
    );
  });
});

describe('formatWindow (spec 3 R6)', () => {
  const startsAt = '2026-10-17T10:45:00Z';
  const endsAt = '2026-10-17T12:15:00Z';

  it('uses the city zone on a 12-hour clock, writing the morning marker once', () => {
    expect(formatWindow(startsAt, endsAt, ZONE, 'en-US').replace(/\s/g, ' ')).toBe(
      '5:45 to 7:15 AM',
    );
  });

  it('uses a 24-hour clock when the device does', () => {
    expect(formatWindow(startsAt, endsAt, ZONE, 'en-GB')).toBe('5:45 to 7:15');
  });

  it('keeps both markers when the window crosses noon', () => {
    const text = formatWindow('2026-10-17T16:45:00Z', '2026-10-17T18:15:00Z', ZONE, 'en-US');
    expect(text.replace(/\s/g, ' ')).toBe('11:45 AM to 1:15 PM');
  });

  it('does not depend on the device time zone', () => {
    const original = process.env[ZONE_KEY];
    try {
      process.env[ZONE_KEY] = 'Asia/Tokyo';
      expect(formatWindow(startsAt, endsAt, ZONE, 'en-GB')).toBe('5:45 to 7:15');
      process.env[ZONE_KEY] = 'Pacific/Honolulu';
      expect(formatWindow(startsAt, endsAt, ZONE, 'en-GB')).toBe('5:45 to 7:15');
    } finally {
      if (original === undefined) {
        delete process.env[ZONE_KEY];
      } else {
        process.env[ZONE_KEY] = original;
      }
    }
  });

  it('shows a different clock for a different city zone', () => {
    expect(formatWindow(startsAt, endsAt, 'America/Los_Angeles', 'en-GB')).toBe('3:45 to 5:15');
  });
});
