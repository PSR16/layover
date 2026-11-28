/**
 * The one fixed safety sentence (spec 3 R47). It is the only copy allowed to say "touch", and
 * only in this form. Product rule: untrained people never handle birds.
 */
export const SAFETY_LINE =
  'Look and report. Do not touch birds. Tell a trained member of your group.';

/**
 * Removes every exact copy of the safety line and nothing else. Wording scans in tests call
 * this first, so a changed, shortened or paraphrased line stays in the text and is caught.
 */
export function stripSafetyLine(text: string): string {
  return text.split(SAFETY_LINE).join('');
}
