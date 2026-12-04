import { describe, expect, it } from 'vitest';
import * as fastCheck from 'fast-check';
import { shortNightTitle } from '../src/lib/night-label.ts';

describe('shortNightTitle', () => {
  it('shortens tonight and replay titles', () => {
    expect(shortNightTitle('Tonight, 2026-12-03')).toBe('Tonight, 3 Dec');
    expect(shortNightTitle('Night of 2026-10-16')).toBe('Night of 16 Oct');
  });
  it('leaves other text alone', () => {
    expect(shortNightTitle('Tonight')).toBe('Tonight');
    expect(shortNightTitle('Tonight, 2026-13-01')).toBe('Tonight, 2026-13-01');
  });
  it('never throws and never adds a leading zero', () => {
    const neverThrows = (text: string) => shortNightTitle(text) !== undefined;
    fastCheck.assert(fastCheck.property(fastCheck.string(), neverThrows));
    expect(shortNightTitle('Tonight, 2026-01-05')).toBe('Tonight, 5 Jan');
  });
});
