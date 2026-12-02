# Spec 7: Map-first volunteer view and route sources (design)

Status: DRAFT. Requirement IDs (R1 to R33) refer to `requirements.md` in this folder. Other specs are cited as "spec 3 R31".

## Overview

The volunteer view becomes a map with route pins, a card for the selected route and a pull-up list. Routes arrive through a `RouteSource` list, so the view never knows whether a route was hand-drawn, derived from buildings or fetched. The claim flow, slot rules, risk ranking and credits from specs 1 to 3 are reused without change. This spec adds a route layer in front of them and replaces the layout of `volunteer-view.ts`.

## Architecture

```
src/
  lib/                            pure
    patrol-types.ts               changed: Route gains `path?: [number, number][]`; new RouteSource interface (R1)
    route-validate.ts             validateRoute, keepValidRoutes with drop counts (R5, R7)
    route-path.ts                 derivePath(route, placesById), startPoint(route) (R6)
    route-merge.ts                mergeRouteLists, earlier source wins (R3)
    route-pins.ts                 pinSpecs(entries, slotsByRoute, selectedId), pinLabel (R9, R10, R26)
    route-selection.ts            select, default selection, reselect when a route disappears (R12, R20)
    route-distance.ts             haversine distance, sortByDistance (R31)
  data/
    routes.ts                     changed: sample routes gain hand-set paths (R4)
  api/
    route-sources.ts              ROUTE_SOURCES = [sampleRouteSource], loadRoutes (R1 to R3, R27)
  map/
    route-map.ts                  pins, selected path, place markers, fit (R9 to R13); takes the Leaflet module as an argument like map-view.ts
  components/
    route-card.ts                 the selected route's card (R17, R18, R22)
    sheet.ts                      three-height pull-up sheet, touch, tap and keyboard (R19)
  store/
    (none: location is never saved, R31)
  views/
    volunteer-view.ts             changed: compact night bar, map, sheet, passes, credits (R8, R14, R23)
    routes-section.ts             reused as the sheet list, no behavior change (R20)
tests/                            one file per lib module, plus route-merge and route-pins property tests, DOM tests for card, sheet, view
```

Dependencies point inward as before. `map/route-map.ts` and the views receive `Route[]`, slot counts and ranked levels as arguments. A test fails if any file under `views/`, `map/` or `components/` imports `api/route-sources.ts` or `data/routes.ts` directly. Only `app.ts` and `context.ts` wire the source list.

Reused as is: `rankRoutes` and `routeLevel` (`route-risk.ts`), `slotState`, the claim flow (`routes-claim.ts`, `routes-release.ts`, `name-field.ts`), `SAFETY_LINE`, `places-map.ts` and `load-leaflet.ts`, `credits.ts`, `nightOfTonight`.

## Data models

```ts
interface Route {
  id: string; name: string; placeIds: string[]; source: PatrolSource;
  path?: [number, number][];            // [lat, lon], 2 or more points; derived when missing
}
interface RouteSource { load(): Promise<{ routes: Route[]; savedOn: string }> }
interface LoadedRoutes { routes: Route[]; failed: { source: string; reason: string }[]; dropped: number }
interface PinSpec { routeId: string; point: [number, number]; level: RiskLevel | null; label: string; selected: boolean; ariaLabel: string }
```

`PatrolSource` stays `'sample' | 'map'`. A new source type is added to that union only when a module needs it.

## 1. Route sources (R1 to R7)

`loadRoutes(sources)` runs every source with `Promise.allSettled`, validates each result with `keepValidRoutes`, merges with `mergeRouteLists` (list order is precedence, ties by ID) and returns `LoadedRoutes`. A rejected source adds an entry to `failed` and nothing else. The sample source returns `SAMPLE_ROUTES` after validation, so the sample data goes through the same gate as any other source. Paths are optional on the stored route. `derivePath` joins the centres of the places that the extract or hotspot list can find, in order.

Example of what a future source looks like (not built): a generated source that takes scored buildings, groups those within 600 m, orders them nearest-neighbour and returns `Route[]` with `source: 'map'`. It is a pure function plus a `RouteSource` wrapper. No view changes.

## 2. Pins and selection (R9 to R13, R26)

`pinSpecs` is pure. For each route it returns the start point, the label and the aria label. Label rules: level word plus "N open" when the night has open slots, level word plus "Full" when slots exist and none have room, level word alone otherwise (no slots, or a replay night). A route with no level shows "Not rated" and no word from the three. Selection is a small store like `place-selection.ts`: first route by default, reselect the first remaining route when the selected one disappears.

`route-map.ts` takes the Leaflet module as an argument, as `map-view.ts` does, so DOM tests use the fake Leaflet. Pins are `divIcon` buttons with the label as text. The selected route draws one polyline and small place markers; others draw nothing. `fitBounds` all pins on first draw and the selected path on selection, with animation off under reduced motion.

## 3. Card and sheet (R17 to R23)

The card reuses the slot row and claim button from spec 3 and adds no new claim logic. The sheet is a container with three heights (card, half, full) set by CSS classes. Drag uses pointer events, tap on the handle cycles heights, and the handle is a button with `aria-expanded` and arrow-key handling. The sheet list is the existing `routes-section` content. Only the card's button is amber. The slot count text in the card is a staffing count (spec 3 R30).

## 3a. Near me and reuse (R31 to R33)

`sortByDistance(entries, point)` is pure (haversine, ties by the spec 3 order). The button calls `navigator.geolocation.getCurrentPosition` once with a 10 second timeout, keeps the point in memory for the session of that tap, and never stores or sends it. Denial and timeout show the R32 line. `route-card.ts`, `sheet.ts` and `route-map.ts` take a `renderAction(route)` argument so spec 4 can pass management controls. The volunteer view passes the claim action.

## 4. States and fallbacks (R15, R24 to R27)

| State | What shows |
|---|---|
| Routes loading | Loading line, no pins, list area empty |
| Map chunk loading | Sheet list shown at full height, map appears when ready |
| Map or tiles fail | "Could not load the map. Routes are listed below." plus the list, claim flow still works |
| No routes | "No routes available. Check back later." and Retry |
| Some sources failed | Loaded routes and one line naming the failure |
| Replay night | Level words only, "Replay night" label, no counts |

## Correctness properties

1. **Valid routes have a usable path** (R5, R6): any route that passes validation has 2 or more finite, in-range path points, from `path` or the derivation.
2. **Merge keeps every ID once** (R1, R3): the merged list has each input ID exactly once, and the earlier source's copy wins.
3. **Source isolation** (R2): the result for the other sources is the same with or without a failing source.
4. **Derived path order** (R6): one point per found place, in route order, and missing places are skipped.
5. **Pin label** (R9): exactly one of the three level words, or "Not rated", and the only number is the open count.
6. **Selection stays valid** (R12, R20): the selected ID is always in the route list when the list is not empty.
7. **Names are text** (R30): a hostile route name appears as text and creates no element.

## Error handling

A bad route is dropped and counted. A source error becomes a short reason string, never a stack. Tile errors do not clear the pins. If the map module throws on creation, the view shows the fallback in section 4 and still renders the list.

## Requirement coverage

| Requirements | Section |
|---|---|
| R1 to R7 | 1 |
| R8 to R16 | 2, Architecture |
| R17 to R23 | 3 |
| R24 to R27 | 4 |
| R28 to R30 | Architecture, correctness properties |
| R31 to R33 | 3a |

## Testing strategy

Unit tests per lib module. Property tests for properties 1 to 6 with fast-check. DOM tests with the fake Leaflet for the map, card, sheet and view, with no network. A dependency test checks that no view, map or component imports a concrete route source. Screenshots at 390 px and 1280 px with Playwright, as in spec 2, plus mutation checks on merge, validation and label rules at close-out.

## Risks and open points

1. Three routes make a sparse map. Hand-set paths and a zoom that fits the pins keep it from looking empty, but a real group's data is what makes the screen useful.
2. Bottom sheet drag on touch is easy to get wrong (scroll conflicts, iOS Safari bars). Plan one task to test it in a real browser at 390 px.
3. A straight line between place centres is not a walking route. The card should not call it "directions". Say "Route".
4. Public OpenStreetMap tiles are for demo use only (decided: fine for now). A hosted tile style is needed before real use.
5. Spec 3 R44 and R46 and spec 4 org view layout change meaning once the volunteer view is map-first. Spec 4 needs a note if it reuses the map.
