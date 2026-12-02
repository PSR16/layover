import { describe, it, expect } from 'vitest';
import { parseSlots, serializeSlots } from '../src/lib/slot-serialize.ts';
import { makeSlot } from './helpers/slot-rules.ts';

describe('saved slots', () => {
  it('treats nothing saved as not damaged', () => {
    expect(parseSlots(null)).toEqual({ slots: [], damaged: false });
  });

  it('round trips a slot with every optional field', () => {
    const slot = makeSlot({ cancelledAt: '2026-10-21T08:00:00.000Z' });
    expect(parseSlots(serializeSlots([slot]))).toEqual({ slots: [slot], damaged: false });
  });

  it.each([
    ['not json', 'nope'],
    ['wrong version', '{"version":2,"slots":[]}'],
    ['no slots list', '{"version":1}'],
    ['a number', 7],
  ])('discards %s as damaged', (_name, raw) => {
    expect(parseSlots(raw)).toEqual({ slots: [], damaged: true });
  });

  it('drops bad entries, keeps good ones in order and reports damage', () => {
    const good = makeSlot();
    const other = makeSlot({ id: 'slot-2' });
    const bad = [
      { ...good, id: 'bad-1', needed: 0 },
      { ...good, id: 'bad-2', source: 'sample' },
      { ...good, id: 'bad-3', endsAt: good.startsAt },
      { ...good, id: 'bad-4', cancelledAt: 'yesterday' },
      { ...good, id: '' },
      'text',
      null,
    ];
    const raw = JSON.stringify({ version: 1, slots: [good, ...bad, other, good] });
    expect(parseSlots(raw)).toEqual({ slots: [good, other], damaged: true });
  });

  it('drops unknown fields', () => {
    const raw = JSON.stringify({ version: 1, slots: [{ ...makeSlot(), secret: 'x' }] });
    expect(parseSlots(raw).slots[0]).toEqual(makeSlot());
  });
});
