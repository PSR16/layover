/**
 * Slot lines for the routes section: which one gets the amber primary button (spec 3 R39), and
 * the renderer that gives each line its claim button or its name step (R36, R37).
 */
import { createSlotRow } from '../components/slot-row.ts';
import { isClaimable } from '../lib/route-claimable.ts';
import type { RouteRow, SlotLine } from '../lib/route-rows.ts';
import { createNameStep } from './name-field.ts';
import type { Drawing } from './routes-state.ts';
export { isClaimable };
/**
 * The first claimable slot of the preferred route (spec 7 R22), else the first claimable slot in
 * the order the rows are drawn.
 */
export function firstClaimableId(
  rows: readonly RouteRow[],
  preferredRouteId?: string | null,
): string | null {
  const preferred = rows.filter((row) => row.route.id === preferredRouteId);
  for (const row of [...preferred, ...rows]) {
    const found = row.slotLines.find((line) => isClaimable(line));
    if (found) return found.id;
  }
  return null;
}
/** The first route, in drawing order, that has a slot to claim, else null (spec 7 R22). */
export function firstClaimableRouteId(rows: readonly RouteRow[]): string | null {
  return rows.find((row) => row.slotLines.some((line) => isClaimable(line)))?.route.id ?? null;
}
/** The first open slot in the order the rows are drawn, else the first line. */
export function firstDetailsId(rows: readonly RouteRow[]): string | null {
  const lines = rows.flatMap((row) => row.slotLines);
  return (lines.find((line) => line.state === 'open') ?? lines[0])?.id ?? null;
}
function nameStepFor(drawing: Drawing, line: SlotLine, primary: boolean): HTMLElement | null {
  const step = drawing.state.nameStep;
  if (!step || step.slotId !== line.id) return null;
  return createNameStep(drawing.page, {
    slotId: line.id,
    draft: step.draft,
    trained: step.trained,
    error: step.error,
    primary,
    onSubmit: (name, trained) => drawing.submitName(line.id, name, trained),
    onCancel: () => drawing.cancelName(line.id),
  });
}
export function createSlotRenderer(
  drawing: Drawing,
  primaryId: string | null,
  canClaim: boolean,
  detailsId: string | null,
): (line: SlotLine) => HTMLElement {
  return (line) => {
    const primary = line.id === primaryId;
    return createSlotRow(drawing.page, line, {
      canClaim,
      primary,
      showDetailsWord: line.id === detailsId,
      onClaim: () => drawing.claim(line.id),
      nameStep: nameStepFor(drawing, line, primary),
    });
  };
}
