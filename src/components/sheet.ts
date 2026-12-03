/**
 * The bottom sheet of the volunteer view (spec 7 R19, R23): a handle button over a body that holds
 * the routes section unchanged. Three heights, set as `data-height` and sized in CSS. The handle
 * changes the height by tap (cycles), by drag (48 px or more moves one height) and by keyboard
 * (Enter and Space cycle, Arrow Up and Arrow Down move one height, Escape lowers). The body keeps
 * native scrolling.
 */
export type SheetHeight = 'low' | 'half' | 'full';

export const SHEET_HEIGHTS: readonly SheetHeight[] = ['low', 'half', 'full'];
/** How far a drag must go, in px, to count as a move instead of a tap. */
export const DRAG_THRESHOLD = 48;

export interface Sheet {
  element: HTMLElement;
  handle: HTMLButtonElement;
  body: HTMLElement;
  height: () => SheetHeight;
  setHeight: (height: SheetHeight) => void;
  /** Raise to the given height when the sheet is lower than that. Never lowers. */
  raiseTo: (height: SheetHeight) => void;
}

/** The next height when going up or down by one step, stopping at the ends. */
export function stepHeight(height: SheetHeight, direction: 1 | -1): SheetHeight {
  const index = SHEET_HEIGHTS.indexOf(height) + direction;
  return SHEET_HEIGHTS[Math.min(SHEET_HEIGHTS.length - 1, Math.max(0, index))];
}

/** The next height when tapping: low, half, full, then back to low. */
export function cycleHeight(height: SheetHeight): SheetHeight {
  return SHEET_HEIGHTS[(SHEET_HEIGHTS.indexOf(height) + 1) % SHEET_HEIGHTS.length];
}

function createHandle(page: Document, bodyId: string): HTMLButtonElement {
  const handle = page.createElement('button');
  handle.type = 'button';
  handle.className = 'sheet-handle';
  handle.setAttribute('aria-controls', bodyId);
  const bar = page.createElement('span');
  bar.className = 'sheet-grip';
  bar.setAttribute('aria-hidden', 'true');
  const label = page.createElement('span');
  label.className = 'sheet-label';
  label.textContent = 'Routes';
  handle.append(bar, label);
  return handle;
}

/** Drag on the handle: one height per drag of 48 px or more, up raises. */
function watchDrag(handle: HTMLElement, move: (direction: 1 | -1) => void) {
  let startY: number | null = null;
  let moved = false;
  handle.addEventListener('pointerdown', (event) => {
    startY = event.clientY;
    moved = false;
    handle.setPointerCapture?.(event.pointerId);
  });
  handle.addEventListener('pointerup', (event) => {
    if (startY === null) return;
    const distance = startY - event.clientY;
    startY = null;
    if (Math.abs(distance) < DRAG_THRESHOLD) return;
    moved = true;
    move(distance > 0 ? 1 : -1);
  });
  handle.addEventListener('pointercancel', () => {
    startY = null;
  });
  // The click that follows a drag is not a tap.
  return () => {
    const wasDrag = moved;
    moved = false;
    return wasDrag;
  };
}

function watchKeys(handle: HTMLElement, element: HTMLElement, actions: KeyActions) {
  handle.addEventListener('keydown', (event) => {
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  });
  // A key press on a button also clicks it on release (Space). The keydown already acted.
  handle.addEventListener('keyup', (event) => {
    if (event.key === ' ') event.preventDefault();
  });
  element.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.target === handle) return;
    actions.Escape?.();
  });
}

interface KeyActions {
  [key: string]: (() => void) | undefined;
}

interface HeightControl {
  get: () => SheetHeight;
  set: (height: SheetHeight) => void;
}

function wireHandle(handle: HTMLButtonElement, element: HTMLElement, control: HeightControl) {
  const { get, set } = control;
  const consumeDrag = watchDrag(handle, (direction) => set(stepHeight(get(), direction)));
  handle.addEventListener('click', () => {
    if (!consumeDrag()) set(cycleHeight(get()));
  });
  watchKeys(handle, element, {
    Enter: () => set(cycleHeight(get())),
    ' ': () => set(cycleHeight(get())),
    ArrowUp: () => set(stepHeight(get(), 1)),
    ArrowDown: () => set(stepHeight(get(), -1)),
    Escape: () => {
      if (get() === 'low') return;
      set('low');
      handle.focus();
    },
  });
}

export function createSheet(page: Document, bodyId = 'sheet-body'): Sheet {
  const element = page.createElement('div');
  element.className = 'sheet';
  const handle = createHandle(page, bodyId);
  const body = page.createElement('div');
  body.className = 'sheet-body';
  body.id = bodyId;
  element.append(handle, body);
  let current: SheetHeight = 'low';
  const setHeight = (height: SheetHeight) => {
    current = height;
    element.dataset.height = height;
    handle.setAttribute('aria-expanded', String(height !== 'low'));
  };
  setHeight('low');
  wireHandle(handle, element, { get: () => current, set: setHeight });
  const raiseTo = (height: SheetHeight) => {
    if (SHEET_HEIGHTS.indexOf(height) > SHEET_HEIGHTS.indexOf(current)) setHeight(height);
  };
  return {
    element,
    handle,
    body,
    height: () => current,
    setHeight,
    raiseTo,
  };
}
