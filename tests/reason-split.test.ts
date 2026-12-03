import { describe, it, expect } from 'vitest';
import { splitReasons, withoutRepeatedReasons } from '../src/lib/reason-split.ts';
describe('splitReasons', () => {
  it('drops route reasons the night panel already states', () => {
    const result = splitReasons(
      ['Heavy migration', 'Wind from the south'],
      ['Wind from the south', 'Lit glass'],
    );
    expect(result).toEqual({
      night: ['Heavy migration', 'Wind from the south'],
      route: ['Lit glass'],
    });
  });
  it('keeps at most two place-specific reasons', () => {
    expect(splitReasons([], ['a', 'b', 'c']).route).toEqual(['a', 'b']);
  });
  it('returns an empty route list when every reason is night-wide', () => {
    expect(splitReasons(['a'], ['a']).route).toEqual([]);
  });
  it('does not change its inputs', () => {
    const night = ['a'];
    const route = ['a', 'b'];
    splitReasons(night, route);
    expect([night, route]).toEqual([['a'], ['a', 'b']]);
  });
});

describe('withoutRepeatedReasons', () => {
  it('writes each reason once, on the first route that has it', () => {
    expect(withoutRepeatedReasons([['glass', 'trees'], ['glass'], ['glass', 'stadium']])).toEqual([
      ['glass', 'trees'],
      [],
      ['stadium'],
    ]);
  });
});
