import { describe, it, expect } from 'vitest';
import fastCheck from 'fast-check';
import { SAFETY_LINE, stripSafetyLine } from '../src/lib/safety-line.ts';
import { allPatrolCopy } from '../src/lib/patrol-copy.ts';

const TOUCH_WORDING =
  /\b(touch|touched|touching|handle|handling|pick up|picking up|catch|catching|take|taking|transport|transporting)\b/i;
// ux.md banned words. "just" is allowed only inside the fixed R11 sentence "was just filled".
const BANNED_WORDS =
  /\b(seamless|empower|unlock|elevate|journey|delve|leverage|robust|let's|simply|welcome to)\b|\bjust\b(?! filled)/i;

function holds(property: Parameters<typeof fastCheck.assert>[0]) {
  expect(() => fastCheck.assert(property)).not.toThrow();
}
describe('safety line (spec 3 R47)', () => {
  it('is the exact fixed sentence', () => {
    expect(SAFETY_LINE).toBe(
      'Look and report. Do not touch birds. Tell a trained member of your group.',
    );
  });
  it('is removed by exact match and nothing else', () => {
    expect(stripSafetyLine(`A ${SAFETY_LINE} B`)).toBe('A  B');
    expect(stripSafetyLine(`${SAFETY_LINE}${SAFETY_LINE}`)).toBe('');
    expect(stripSafetyLine('Plain text.')).toBe('Plain text.');
  });
  it('leaves a changed, shortened or paraphrased line in place', () => {
    const variants = [
      SAFETY_LINE.replace('Do not touch', 'Never touch'),
      SAFETY_LINE.slice(0, -1),
      SAFETY_LINE.toLowerCase(),
      SAFETY_LINE.replace('Look and report.', 'Look and report .'),
      'Do not touch birds.',
    ];
    for (const variant of variants) expect(stripSafetyLine(variant)).toBe(variant);
  });
  it('lets touch wording be found again once the line is altered', () => {
    expect(TOUCH_WORDING.test(stripSafetyLine(SAFETY_LINE))).toBe(false);
    const altered = SAFETY_LINE.replace('Do not touch', 'Do touch');
    expect(TOUCH_WORDING.test(stripSafetyLine(altered))).toBe(true);
  });
  it('does not hide touch wording placed next to the line', () => {
    const text = `Pick up the bird. ${SAFETY_LINE}`;
    expect(TOUCH_WORDING.test(stripSafetyLine(text))).toBe(true);
  });
  it('only ever removes the constant (property)', () => {
    holds(
      fastCheck.property(fastCheck.string(), fastCheck.string(), (before, after) => {
        fastCheck.pre(!`${before}${after}`.includes(SAFETY_LINE));
        const stripped = stripSafetyLine(`${before}${SAFETY_LINE}${after}`);
        return stripped === `${before}${after}` && stripSafetyLine(stripped) === stripped;
      }),
    );
  });
  it('removes nothing from text that does not contain it (property)', () => {
    holds(
      fastCheck.property(fastCheck.string(), (text) => {
        fastCheck.pre(!text.includes(SAFETY_LINE));
        return stripSafetyLine(text) === text;
      }),
    );
  });
});

describe('patrol copy scan (spec 3 R43, R47, R50)', () => {
  const copy = allPatrolCopy();
  it('has no touch wording outside the safety line', () => {
    for (const sentence of copy) {
      expect(TOUCH_WORDING.test(stripSafetyLine(sentence)), sentence).toBe(false);
    }
  });
  it('has no banned words and no exclamation marks', () => {
    for (const sentence of copy) {
      expect(BANNED_WORDS.test(sentence), sentence).toBe(false);
      expect(sentence, sentence).not.toContain('!');
    }
  });
  it('has no placeholder wording, risk numbers or bird counts', () => {
    for (const sentence of copy) {
      expect(sentence).not.toMatch(
        /coming soon|will appear here|lorem|\bbirds? at risk\b|\bscore\b/i,
      );
    }
  });
  it('uses digits only in times, staffing numbers and slot limits', () => {
    for (const sentence of copy) {
      const withoutAllowed = sentence
        .replace(/\d{1,2}:\d{2}/g, '')
        .replace(/\d{1,3} of \d{1,3} filled/g, '')
        .replace(/\b40 characters\b/g, '')
        // Spec 4 slot limits and staffing numbers (R16, R18, R19, R27).
        .replace(/\b(15 minutes|4 hours|from 1 to 20)\b/g, '')
        .replace(/\b\d{1,2} (people hold|person holds)\b/g, '')
        .replace(/\bChoose \d{1,2} or more\b/g, '')
        .replace(/\b\d{1,2} more needed\b/g, '');
      expect(withoutAllowed, sentence).not.toMatch(/\d/);
    }
  });
  it('uses no em dash and starts each sentence with a capital letter', () => {
    for (const sentence of copy) {
      expect(sentence).not.toContain('\u2014');
      expect(/^[A-Z0-9]/.test(sentence), sentence).toBe(true);
    }
  });
  it('keeps the required sentences word for word', () => {
    expect(copy).toContain('This slot was just filled. Pick another.');
    expect(copy).toContain('No slots posted for this night. Check back later.');
    expect(copy).toContain('All slots are filled. Check back later.');
    expect(copy).toContain("Tonight's patrols have ended.");
    expect(copy).toContain('Could not load slots. Showing none. Retry.');
    expect(copy).toContain('Someone else took this slot. Pick another.');
    expect(copy).toContain('Saved claims could not be read. Starting empty.');
    expect(copy).toContain('Claims are not saved on this device.');
    expect(copy).toContain('You already have Lakefront south, 5:45 to 7:15.');
  });
  it('never uses the safety line wording in any other sentence', () => {
    for (const sentence of copy) expect(sentence).not.toContain(SAFETY_LINE);
  });
});
