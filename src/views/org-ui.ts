/**
 * State the org sections share (spec 4 R1, R16, R20, R28): the one open slot form, where focus
 * goes after the next redraw, per-slot notices, and the one amber primary button. The gaps
 * section and the routes section both read it and redraw when it changes, so only one form is
 * ever open and only one button is amber. Plain data and listeners, no network.
 */
import { choosePrimary } from '../lib/primary-action.ts';
import {
  focusKeyForField,
  type EditorErrors,
  type EditorValues,
} from '../lib/slot-editor-model.ts';
import type { OrgSlotLine } from '../lib/org-routes-model.ts';

export interface EditorTarget {
  mode: 'add' | 'edit';
  /** Where the form is drawn: `gap:<key>`, `route:<id>` or `slot:<id>`. */
  origin: string;
  routeId: string;
  routeName: string;
  /** The slot being edited, for `edit`. */
  line?: OrgSlotLine;
  initial: EditorValues;
  values: EditorValues;
  errors: EditorErrors;
}

export interface OrgUi {
  editor: () => EditorTarget | null;
  open: (target: EditorTarget) => void;
  update: (patch: Partial<Pick<EditorTarget, 'values' | 'errors'>>) => void;
  close: () => void;
  /** Asks for focus on the element with this `data-focus-key` after the next draw. */
  requestFocus: (key: string) => void;
  /** Focuses the requested element when it is inside `container`, then forgets the request. */
  applyFocus: (container: HTMLElement) => void;
  /** Why the last restore did not save, by slot ID. */
  lineNotice: (slotId: string) => string | null;
  setLineNotice: (slotId: string, text: string | null) => void;
  subscribe: (listener: () => void) => () => void;
  /** "Retry" in any section reloads slots in every section, so one tap clears every failure line. */
  retryAll: () => void;
  onRetry: (listener: () => void) => () => void;
  /** Call at the end of every draw: it sets the one amber button. */
  afterDraw: () => void;
}

/** Gives `primary` to the one winning button among all `data-primary-id` buttons on the screen. */
export function syncPrimary(root: HTMLElement): void {
  const buttons = [...root.querySelectorAll<HTMLElement>('[data-primary-id]')];
  const winner = choosePrimary(buttons.map((button) => button.dataset.primaryId ?? ''));
  // Several buttons may share one ID (one "Post extra patrol" per route); only the first is amber.
  const first = buttons.find((button) => button.dataset.primaryId === winner);
  for (const button of buttons) button.classList.toggle('primary', button === first);
}

/** The `data-focus-key` of the focused element inside `container`, so a redraw can give it back. */
export function focusKeyIn(container: HTMLElement): string | null {
  const active = container.ownerDocument.activeElement;
  return active instanceof HTMLElement && container.contains(active)
    ? (active.dataset.focusKey ?? null)
    : null;
}
export function restoreFocus(container: HTMLElement, key: string | null): void {
  const active = container.ownerDocument.activeElement;
  if (!key || (active && active !== container.ownerDocument.body)) return;
  const found = [...container.querySelectorAll<HTMLElement>('[data-focus-key]')].find(
    (element) => element.dataset.focusKey === key,
  );
  found?.focus();
}
/** Listeners with one call that tells them all; */
function createEmitter() {
  const listeners = new Set<() => void>();
  return {
    notify() {
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Finds the element a redraw should focus, by its `data-focus-key`. */
function findFocusTarget(container: HTMLElement, key: string): HTMLElement | undefined {
  return [...container.querySelectorAll<HTMLElement>('[data-focus-key]')].find(
    (element) => element.dataset.focusKey === key,
  );
}

/** Why the last restore did not save, by slot ID. Setting a notice tells the listeners. */
function createLineNotices(notify: () => void) {
  const notices = new Map<string, string>();
  return {
    get: (slotId: string) => notices.get(slotId) ?? null,
    set(slotId: string, text: string | null) {
      if (text) notices.set(slotId, text);
      else notices.delete(slotId);
      notify();
    },
  };
}

export function createOrgUi(root: HTMLElement): OrgUi {
  let target: EditorTarget | null = null;
  let focusKey: string | null = null;
  const { notify, subscribe } = createEmitter();
  const notices = createLineNotices(notify);
  const retries = createEmitter();
  return {
    editor: () => target,
    open(next) {
      target = next;
      focusKey = focusKeyForField('start');
      notify();
    },
    update(patch) {
      if (target) target = { ...target, ...patch };
      notify();
    },
    close() {
      target = null;
      notify();
    },
    requestFocus(key) {
      focusKey = key;
    },
    applyFocus(container) {
      const found = focusKey ? findFocusTarget(container, focusKey) : undefined;
      if (!found) return;
      focusKey = null;
      found.focus();
    },
    lineNotice: notices.get,
    setLineNotice: notices.set,
    subscribe,
    retryAll: retries.notify,
    onRetry: retries.subscribe,
    afterDraw: () => syncPrimary(root),
  };
}
