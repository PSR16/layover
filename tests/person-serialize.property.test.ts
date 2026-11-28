import { describe, it, expect } from 'vitest';
import fastCheck from 'fast-check';
import { parsePerson, serializePerson, NAME_MAX_LENGTH } from '../src/lib/person.ts';

// Names already trimmed and free of control characters, so a round trip must give them back.
const plainName = fastCheck.stringMatching(/^[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9 <>&'"]{0,18}[A-Za-z0-9]$/);

describe('person serialize', () => {
  it('round trips any valid person', () => {
    fastCheck.assert(
      fastCheck.property(
        fastCheck.string({ minLength: 1, maxLength: 50 }),
        plainName,
        fastCheck.boolean(),
        (id, displayName, trained) => {
          const person = { id, displayName, trained };
          expect(parsePerson(serializePerson(person))).toEqual(person);
        },
      ),
    );
  });

  it('never throws and never returns a name over the limit for any text', () => {
    const anyText = fastCheck.oneof(
      fastCheck.string(),
      fastCheck.json(),
      fastCheck.anything().map((value) => JSON.stringify(value)),
    );
    fastCheck.assert(
      fastCheck.property(anyText, (raw) => {
        const person = parsePerson(raw);
        if (person) {
          expect(Array.from(person.displayName).length).toBeLessThanOrEqual(NAME_MAX_LENGTH);
        }
      }),
    );
  });
});
