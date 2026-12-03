/** What the routes section keeps between redraws, and the handle every part of it shares. */
import type { AppContext } from '../context.ts';
import type { NightScoring } from '../lib/night-conditions.ts';
import type { ReleasedView } from '../components/released-pass.ts';
import type { PlaceCandidate } from '../lib/place-builder.ts';
import type { Claim, Route } from '../lib/patrol-types.ts';
import type { RouteRow } from '../lib/route-rows.ts';
import type { Coordinate } from '../lib/types.ts';
import type { MergedBuildings } from '../lib/source-types.ts';
import type { LoadedSlots } from '../api/slot-sources.ts';
import type { PlacesSection } from './places-section.ts';
export interface Night {
  nightOf: string;
  isReplay: boolean;
}
export interface PlacesBox {
  box: HTMLElement;
  section: PlacesSection | null;
  open: boolean;
}
/** The name step is open on one slot row (spec 3 R24). */
export interface NameStepState {
  slotId: string;
  draft: string;
  trained: boolean;
  error: string | null;
}
/** Where focus goes after the next redraw: the first target that exists wins (R37, R49). */
export interface FocusTarget {
  kind: 'pass' | 'name' | 'claim' | 'route' | 'release' | 'undo' | 'released';
  id: string;
}
export interface State {
  scoring: NightScoring | null;
  buildings: MergedBuildings | null;
  /** The one building load, shared with each route's places list. */
  buildingsLoad: Promise<MergedBuildings>;
  candidates: PlaceCandidate[] | null;
  night: Night | null;
  slots: LoadedSlots | null;
  /** The slot loader itself threw. */
  slotsFailed: boolean;
  claims: Claim[];
  boxes: Map<string, PlacesBox>;
  request: number;
  stopped: boolean;
  nameStep: NameStepState | null;
  /** Why the last claim did not happen, shown on its route until the next action. */
  notice: { routeId: string; text: string } | null;
  focus: FocusTarget[];
  /** The slot just released, with Undo on offer, and where its pass sat (R16). */
  released: { view: ReleasedView; index: number } | null;
  /** Saved claims were damaged and discarded; said once, kept for the session (R18). */
  damaged: boolean;
  /** The polite live region. It sits outside the redrawn part so it is never rebuilt. */
  live: HTMLElement;
}
/** What the map needs from each redraw (spec 7 R12, R20). Plain data, no DOM. */
export interface RowsUpdate {
  rows: RouteRow[];
  /** Centre of the first of the route's places that the building data can find. */
  centreOf: (route: Route) => Coordinate | null;
  /** Pins show the level word only: a replay night, or slots that failed to load (R26, R27). */
  levelOnly: boolean;
  /** Boarding passes the person holds now. Null while the slots are still loading (R23). */
  passCount: number | null;
}
/** Optional, additive hooks so the volunteer view can sit a map beside the list (spec 7). */
export interface RoutesHooks {
  selectedRouteId?: () => string | null;
  onRows?: (update: RowsUpdate) => void;
  onSelectRoute?: (routeId: string) => void;
}
export interface Drawing {
  hooks: RoutesHooks;
  page: Document;
  /** The part that is redrawn. */
  container: HTMLElement;
  context: AppContext;
  state: State;
  redraw: () => void;
  retry: () => void;
  toggle: (routeId: string, placeIds: string[]) => void;
  claim: (slotId: string) => void;
  submitName: (slotId: string, name: string, trained: boolean) => void;
  cancelName: (slotId: string) => void;
  release: (slotId: string) => void;
  undo: () => void;
}
export function ensureBox(page: Document, state: State, routeId: string): PlacesBox {
  const known = state.boxes.get(routeId);
  if (known) {
    return known;
  }
  const entry: PlacesBox = { box: page.createElement('div'), section: null, open: false };
  entry.box.className = 'route-places';
  state.boxes.set(routeId, entry);
  return entry;
}
