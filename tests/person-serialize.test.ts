import { describe, it, expect } from 'vitest';
import { parsePerson, serializePerson } from '../src/lib/person.ts';

describe('person serialize', () => {
  it('writes only id, name and flag even when the object has more fields', () => {
    const person = { id: 'a', displayName: 'Ann', trained: true, email: 'a@b.c' };
    expect(JSON.parse(serializePerson(person)).person).toEqual({
      id: 'a',
      displayName: 'Ann',
      trained: true,
    });
  });

  it('rejects an oversized saved value even when it is otherwise valid', () => {
    const valid = serializePerson({ id: 'a', displayName: 'Ann', trained: false });
    expect(parsePerson(valid)).not.toBeNull();
    expect(parsePerson(`${valid}${' '.repeat(6000)}`)).toBeNull();
  });

  it('trims a saved name and rejects non-text input', () => {
    const raw = JSON.stringify({
      version: 1,
      person: { id: 'a', displayName: ' Ann ', trained: false },
    });
    expect(parsePerson(raw)?.displayName).toBe('Ann');
    expect(parsePerson(undefined)).toBeNull();
    expect(parsePerson(5)).toBeNull();
  });
});
