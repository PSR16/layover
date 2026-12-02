/**
 * Which button on the organization screen is the one amber primary (spec 4 R1, `ux.md`: one
 * primary action). Every section tags its candidate buttons with an ID; this one function picks
 * the winner from all of them, so two sections can never both show amber.
 *
 * Priority, then reading order inside a kind:
 *   1. `editor`: the submit button of an open slot form. Someone is mid-task, so nothing else competes.
 *   2. `surge`: "Post extra patrol", the most urgent offer on a high night (Task 7).
 *   3. `gap:<key>`: the first "Add slot" on a coverage gap.
 *   4. `route:<id>`: the first "Add slot" on a route.
 * Pure logic, no DOM, network or storage.
 */
const PRIORITY = ['editor', 'surge', 'gap:', 'route:'];

function rankOf(id: string): number {
  const rank = PRIORITY.findIndex((prefix) => id === prefix || id.startsWith(prefix));
  return rank === -1 ? PRIORITY.length : rank;
}

/** @param ids candidate IDs in reading order (top of the screen first). @returns the winner or null. */
export function choosePrimary(ids: readonly string[]): string | null {
  let winner: string | null = null;
  for (const id of ids) {
    if (winner === null || rankOf(id) < rankOf(winner)) winner = id;
  }
  return winner !== null && rankOf(winner) < PRIORITY.length ? winner : null;
}
