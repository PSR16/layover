// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import fastCheck from 'fast-check';
import {
  validateName,
  makePerson,
  nameLabel,
  randomPersonId,
  NAME_MAX_LENGTH,
} from '../src/lib/person.ts';

function holds(property: Parameters<typeof fastCheck.assert>[0]) {
  expect(() => fastCheck.assert(property)).not.toThrow();
}
describe('validateName (spec 3 R24, R28)', () => {
  it('trims and accepts 1 to 40 characters', () => {
    expect(validateName('  Ana  ')).toEqual({ valid: true, name: 'Ana' });
    expect(validateName('a')).toEqual({ valid: true, name: 'a' });
    const longest = 'x'.repeat(40);
    expect(validateName(longest)).toEqual({ valid: true, name: longest });
  });
  it('rejects empty, blank, too long and non-text values with a reason', () => {
    for (const bad of ['', '   ', '\t\n', 'x'.repeat(41), null, undefined, 5, {}, 'a\u0000b']) {
      const check = validateName(bad);
      expect(check.valid).toBe(false);
      if (!check.valid) expect(check.reason.length).toBeGreaterThan(0);
    }
  });
  it('counts characters, not UTF-16 units', () => {
    expect(validateName('🦉'.repeat(40)).valid).toBe(true);
    expect(validateName('🦉'.repeat(41)).valid).toBe(false);
  });
  it('never throws and a valid name is trimmed and at most 40 characters (property)', () => {
    holds(
      fastCheck.property(fastCheck.anything(), (value) => {
        const check = validateName(value);
        if (!check.valid) return true;
        return (
          check.name === check.name.trim() &&
          check.name.length > 0 &&
          Array.from(check.name).length <= NAME_MAX_LENGTH
        );
      }),
    );
  });
});

describe('makePerson and nameLabel (spec 3 R23, R25, R26)', () => {
  it('starts with the Trained flag off and a fresh ID', () => {
    const person = makePerson(' Ana ', undefined, () => 'person-1');
    expect(person).toEqual({ id: 'person-1', displayName: 'Ana', trained: false });
  });
  it('returns null for an invalid name', () => {
    expect(makePerson('  ')).toBeNull();
    expect(makePerson('x'.repeat(41))).toBeNull();
  });
  it('makes IDs that differ and never look like sample people', () => {
    const first = randomPersonId();
    expect(first).not.toBe(randomPersonId());
    expect(first.startsWith('sample-')).toBe(false);
  });
  it('shows Trained only when the flag is set, never "Untrained"', () => {
    expect(nameLabel({ displayName: 'Ana', trained: true })).toBe('Ana, Trained');
    expect(nameLabel({ displayName: 'Ana', trained: false })).toBe('Ana');
  });
  it('shows Trained next to the name exactly when set (property)', () => {
    holds(
      fastCheck.property(
        fastCheck.string({ minLength: 1 }),
        fastCheck.boolean(),
        (name, trained) => {
          const label = nameLabel({ displayName: name, trained });
          return trained
            ? label === `${name}, Trained`
            : label === name && !/untrained/i.test(label);
        },
      ),
    );
  });
});

describe('hostile names stay inert (spec 3 R28, Property 9)', () => {
  const hostile = ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '"><b>x</b>'];
  it('renders as text with no child elements', () => {
    for (const raw of hostile) {
      const person = makePerson(raw);
      expect(person).not.toBeNull();
      const node = document.createElement('p');
      node.textContent = nameLabel({ ...person!, trained: true });
      expect(node.children).toHaveLength(0);
      expect(node.textContent).toContain(person!.displayName);
    }
  });
  it('is inert for any valid name (property)', () => {
    holds(
      fastCheck.property(fastCheck.string({ maxLength: 60 }), (raw) => {
        const person = makePerson(raw);
        if (!person) return true;
        const node = document.createElement('p');
        node.textContent = nameLabel(person);
        return node.children.length === 0 && Array.from(person.displayName).length <= 40;
      }),
    );
  });
});
