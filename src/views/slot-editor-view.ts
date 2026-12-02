/**
 * Draws the open slot form for a target and wires it to the actions (spec 4 R16 to R20). Both
 * sections that can hold a form call `editorFor` with the origin they draw, and get a node only
 * when the one open form belongs there.
 */
import { routeLabelOf } from '../components/org-slot-line.ts';
import { createSlotEditor } from '../components/slot-editor.ts';
import { POST_SLOT_BUTTON } from '../lib/patrol-copy.ts';
import { SAVE_CHANGES_BUTTON, editSlotLegend, newSlotLegend } from '../lib/slot-editor-copy.ts';
import { cancelLine, submitEditor, type EditorHost } from './slot-editor-actions.ts';
import type { EditorTarget } from './org-ui.ts';

function closeEditor(host: EditorHost, target: EditorTarget): void {
  host.orgUi.requestFocus(
    target.mode === 'add' ? `add:${target.origin}` : `edit:${target.line?.id}`,
  );
  host.orgUi.close();
}

function editOptions(host: EditorHost, target: EditorTarget) {
  const { line } = target;
  if (target.mode !== 'edit' || !line) return {};
  return {
    cancelName: { routeName: routeLabelOf(line), windowText: line.windowText },
    onCancelSlot: () => void cancelLine(host, line),
  };
}

/** The form for `origin`, or null when the open form is somewhere else or none is open. */
export function editorFor(page: Document, host: EditorHost, origin: string): HTMLElement | null {
  const target = host.orgUi.editor();
  if (!target || target.origin !== origin) return null;
  const line = target.line;
  return createSlotEditor(page, {
    legend:
      target.mode === 'add' || !line
        ? newSlotLegend(target.routeName)
        : editSlotLegend(line.routeName, line.windowText),
    values: target.values,
    errors: target.errors,
    submitLabel: target.mode === 'add' ? POST_SLOT_BUTTON : SAVE_CHANGES_BUTTON,
    onSubmit: (values) => void submitEditor(host, values),
    onClose: () => closeEditor(host, target),
    ...editOptions(host, target),
  });
}
