/**
 * Which route is selected (spec 7 R12, R20). Pins, route rows and the map read and write this one
 * value. `reconcile` runs after each redraw so the selection is always a listed route. Pure
 * logic, no DOM.
 */
export type RouteSelectionListener = (id: string | null) => void;
export interface RouteSelection {
  get: () => string | null;
  select: (id: string) => void;
  /** Keep the selection when still listed, else pick the first listed ID, else clear it. */
  reconcile: (ids: readonly string[]) => void;
  subscribe: (listener: RouteSelectionListener) => () => void;
}
export function createRouteSelection(): RouteSelection {
  let current: string | null = null;
  const listeners = new Set<RouteSelectionListener>();
  const set = (id: string | null) => {
    if (id === current) return;
    current = id;
    for (const listener of [...listeners]) listener(current);
  };
  return {
    get: () => current,
    select: (id) => set(id),
    reconcile(ids) {
      if (current !== null && ids.includes(current)) return;
      set(ids[0] ?? null);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
