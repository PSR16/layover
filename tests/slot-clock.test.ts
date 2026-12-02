import { describe, it, expect } from 'vitest';
import { clockToInstant, instantToClock, localDateOf } from '../src/lib/slot-clock.ts';

const ZONE = 'America/Chicago';

describe('slot clock', () => {
  it('reads a clock time in the city zone', () => {
    expect(clockToInstant('2026-10-21', '05:45', ZONE)).toBe('2026-10-21T10:45:00.000Z');
    expect(clockToInstant('2026-12-01', '05:45', ZONE)).toBe('2026-12-01T11:45:00.000Z');
  });

  it('picks the earlier instant when a clock change repeats the time', () => {
    expect(clockToInstant('2026-11-01', '01:30', ZONE)).toBe('2026-11-01T06:30:00.000Z');
  });

  it('picks the earlier reading when a clock change skips the time', () => {
    expect(clockToInstant('2026-03-08', '02:30', ZONE)).toBe('2026-03-08T07:30:00.000Z');
  });

  it('returns null for malformed text', () => {
    expect(clockToInstant('2026-10-21', '5:45', ZONE)).toBeNull();
    expect(clockToInstant('2026-10-21', '24:00', ZONE)).toBeNull();
    expect(clockToInstant('21-10-2026', '05:45', ZONE)).toBeNull();
  });

  it('writes the clock and the local date back', () => {
    expect(instantToClock('2026-10-21T10:45:00.000Z', ZONE)).toBe('05:45');
    expect(localDateOf('2026-10-21T03:00:00.000Z', ZONE)).toBe('2026-10-20');
  });
});
