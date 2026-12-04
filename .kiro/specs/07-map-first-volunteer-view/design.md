# Spec 7: Map-first volunteer view (design)
Status: DRAFT, reconciled on 2026-11-28. Requirement IDs refer to `requirements.md` in this folder. Other specs are cited as "spec 3 R31".
## Overview
The volunteer view becomes a map with one labelled pin per route, a compact night bar above it and a bottom sheet below. The sheet is not a new component tree for routes. It is a container around the output of the existing routes section: the passes, the route list built by `createRouteRow`, the slot rows and the claim flow. A selection store says which route is selected. CSS decides how much of the list the sheet shows. Specs 1 to 4 are reused without change except for the small additive hooks listed in "Changes to existing files".
Decisions made for the hackathon demo, as a principal engineer would:
- **One DOM for the list.** The selected row is not copied into a card. At the low height, CSS hides every row except the selected one. This keeps the claim flow, focus handling, name step and tests of spec 3 working as they are. Cost: the row is as tall as a spec 3 row (about 140 to 220 px with a slot line), so the low height is content-sized, capped at 45% of the viewport and scrolls inside.
- **Reuse `createMapView`.** The places map already makes text-labelled button markers, selection, fit, reduced motion and attribution. The route map adds a polyline and a tile-error callback to it. It is not a second map module.
- **No route source layer.** Spec 3 already returns validated `routes` from `loadSlots`. Paths are plain optional data.
- **No place markers, no clustering, no live routes, no hosted tiles.** Not shown in the demo.
## Architecture
```
src/
  lib/                          pure, no DOM
    patrol-types.ts             changed: Route gains `path?: [number, number][]`
    patrol-validate.ts          changed: validateRoute and keepValidRoutes ignore a bad path (R5)
    route-pins.ts               new: pinPoint, pinLabel, buildPinSpecs, pinBounds (R6, R9)
    route-selection.ts          new: selection store (R12), like place-selection.ts
    route-distance.ts           new [stretch]: distanceMeters, sortByDistance (R31)
    credits.ts                  changed: `usesMap` adds OpenStreetMap (R14)
  data/routes.ts                changed: three hand-set paths (R4)
  map/
    leaflet-types.ts            changed: polyline, tile `on('tileerror')`
    map-view.ts                 changed: setPath(points | null), fit(bounds), onTileErrors (R11, R13, R25a)
  components/
    sheet.ts                    new: container with handle, three heights, drag, tap, keys (R19)
    route-row.ts                changed: optional `onSelect` makes the route name a button (R20)
  views/
    route-map-panel.ts          new: auto-loading map for the volunteer view, fallback states (R8, R15, R25, R25a, R37)
    night-section.ts            changed: `compact` option (R34)
    night-board.ts              changed: compact rendering
    routes-section.ts           changed: `onRows` callback, `selectedRouteId` getter, `onSelectRoute` (R12, R20, R22, R23)
    routes-draw.ts, routes-slots.ts   changed: selected-route-first primary, selected class (R22)
    volunteer-view.ts           changed: layout, wiring, fallback (R8, R35)
  styles/components.css         changed: stage, sheet, pin, dark tile filter, two columns
tests/                          one file per new lib module, DOM tests for sheet, panel, view; map-bundle.test.ts unchanged
```
Dependencies point inward as before. `lib` imports only `lib`. The map and the sheet receive `RouteRow[]` and callbacks. A test fails if a file under `views/`, `map/` or `components/` imports `data/routes.ts` (R28); `api/slot-sources.ts` stays the only importer.
Reused as is: `rankRoutes`, `routeLevel`, `buildRouteRows`, `createRouteRow`, `createSlotRow`, `createBoardingPass`, `createPassesSection`, the claim flow (`routes-claim.ts`, `routes-release.ts`, `name-field.ts`), `SAFETY_LINE`, `createMapView`, `loadLeaflet`, `createCredits`, `nightOfTonight`, `SLOTS_LOAD_FAILED` and the other spec 3 status copy, the tokens and type scale in `tokens.css`.
## Data Models
```ts
interface Route { id: string; name: string; placeIds: string[]; source: PatrolSource;
  path?: [number, number][]; }           // [lat, lon], 2 or more points
interface PinSpec extends MarkerSpec { routeId: string; }   // id = route ID, text = pin label
interface RouteSelection { get(): string | null; select(id: string): void; reconcile(ids: string[]): void; subscribe(l: () => void): () => void; }
type SheetHeight = 'low' | 'half' | 'full';
```
`MarkerSpec` (spec 2) already has `id`, `latitude`, `longitude`, `level`, `text`, `label`. The pin's `text` is the pin label ("High · 2 open") and its `label` is the screen reader name ("Evanston lakefront, high risk, 2 slots open").
## Components and Interfaces
Sections 1 to 7 below describe each component and its interface, in the order a volunteer meets them.
### 1. Route paths and pins (R4 to R6, R9)
`validateRoute` keeps its current checks and adds nothing that fails a route for its path. A new `cleanPath(path)` in `route-pins.ts` returns the path or `undefined` when it has fewer than 2 points or any non-finite or out-of-range coordinate, and `keepValidRoutes` applies it, so a bad path is dropped and the route stays.
`pinPoint(route, centreOfFirstFoundPlace)` returns `path[0]`, else the supplied place centre, else `null`. The view supplies place centres from `state.candidates`, which already hold coordinates. `pinLabel(row, now)` builds the text in the order of R9 from `RouteRow.level` and `slotLines`. `buildPinSpecs(rows, centreOf)` returns one spec per row with a level and a pin point, in row order, and `pinBounds` reuses `markerBounds`.
Sample paths (hand-set, from the building coordinates in the extract and checked by a test against the first place): Lakefront south (McCormick Place to the Hyatt Regency Garage to the Marriott Marquis), Museum Campus (Soldier Field to Museum Tower to 1400 Museum Park), Evanston lakefront (Kellogg Global Hub to Pancoe-ENH to Cook Hall). A straight line between points is not a walking route; the screen calls it "Route", never "directions".
### 2. Selection (R12, R20)
`createRouteSelection()` is a small store like `place-selection.ts`. `reconcile(ids)` runs after each redraw: it keeps the selection when the ID is still listed and otherwise selects the first ID, or null. Pressing a pin, pressing a route name and the initial default all call `select`. Subscribers are the map panel (restyle pin, draw path, fit) and the routes section (mark the row, scroll it into view).
### 3. The map (R8, R10, R11, R13 to R16, R25, R25a, R37)
`route-map-panel.ts` mounts a div that is always visible, calls `loadLeaflet()` on mount (no button) and then `createMapView` with the route pins. It never awaits anything the claim flow needs. `MapView` gains `setPath(points | null)` (one polyline, replaced on each call, amber, 4 px) and `fit(bounds)`. Selection restyles with the existing `map-marker-selected` class, larger (`min-width` 56 px) with a filled amber background and dark text, so selection is not colour alone.
Tiles are public OpenStreetMap tiles. `CSS filter: invert(1) hue-rotate(180deg) brightness(0.8) contrast(0.9)` on `.leaflet-tile-pane` makes them dark, and the map background is `--color-bg`. The attribution control stays at the bottom right of the map, which sits above the sheet in the layout (see section 5) so the sheet cannot cover it. At the full sheet height the map collapses and the OpenStreetMap credit in the page credits is the visible one (R14, `usesMap`).
Failure handling: `loadLeaflet` rejecting or `createMapView` throwing sets `data-map="failed"` on the stage and shows the R25 line. Three `tileerror` events show the R25a line once and keep the pins. Map errors are caught at the panel boundary, so they cannot reach the routes section (R37).
### 4. The sheet (R17 to R23)
`sheet.ts` creates `<div class="sheet" data-height="low">` with a handle button, then a body slot that receives the routes section container unchanged. Heights are classes. CSS below 48rem:
| Height | Body shows | Max height |
|---|---|---|
| low | the selected row only (`.route-row:not(.route-row-selected) { display: none }`), the passes section, the status line | 45dvh |
| half | all rows, passes | 60dvh |
| full | all rows, passes, credits | 88dvh |
The handle is a `<button aria-expanded>` with the visible text "Routes" and a short bar. Pointer events: a drag of 48 px or more up or down moves one height, a tap cycles. `touch-action: none` applies to the handle only, so the body keeps native scroll. Keys: Enter and Space cycle, ArrowUp and ArrowDown move one height. Reduced motion removes the height transition (otherwise 160 ms).
Changes to the routes section, all additive and defaulted so the org view and old tests are unaffected:
- `mountRoutesSection(container, context, hooks?)`, `hooks = { selectedRouteId(): string | null; onRows(rows, passCount): void; onSelectRoute(id): void }`.
- `routes-draw.ts` calls `hooks.onRows` after each redraw, marks the selected row (`route-row-selected`) and passes `onSelect` to `createRouteRow`.
- `firstClaimableId(rows, preferredRouteId?)` returns the first claimable slot of the preferred route, else of the list (R22). With no preferred ID it behaves as today.
- `onRows` gives the view the pass count. When the count rises, the view calls `sheet.setHeight('half')` (R23). Focus still goes to the new pass through the existing `focus` targets.
`createRouteRow` takes an optional `onSelect`. When given, the route name becomes a `<button class="route-name">` of 44 px minimum height containing the same `h3` text. Without it the row is unchanged.
### 5. Layout and the compact night bar (R8, R14, R34, R35)
Narrow (390 px), top to bottom inside `.app-main.volunteer-stage` (full width, no padding, `height: calc(100dvh - header)`):
1. Night bar (auto height, about 96 px): risk word at `--font-size-large` in the board font, the date, the first reason, and the "Night details" control. Night details contains the rest of the reasons, the conditions, the night selector, the sample level selector and the two labels.
2. Map (flex 1, min height 0).
3. Sheet (auto, capped by the heights above), with the page credits at the end of its body.
The map shrinks as the sheet grows, so nothing overlays the attribution or the zoom buttons. Wide (64rem and up): CSS grid `minmax(0, 1.2fr) minmax(24rem, 1fr)`. Left: map at full stage height. Right: night bar, then the sheet body with the handle hidden, all rows shown, internal scroll. The selected row has a 4 px amber left edge and `scrollIntoView({ block: 'nearest' })` on selection.
`night-section.ts` gets `compact?: boolean`. The compact board is a new `renderCompactBoard(container, model)` in `night-board.ts`; the details content is the existing `createDetails` plus the reasons not shown in the bar, the selector and the labels. `volunteer-view.ts` removes `.app-main`'s padding by adding a modifier class and removes it on cleanup.
Amber budget (`ux.md`): the one amber button is the selected route's first claimable slot. The selected pin's amber outline and the path are not buttons. The selected pin uses the amber outline only (no amber fill) if a screenshot check shows it competing with the claim button.
### 6. States (R24 to R27, R37)
| State | Night bar | Map | Sheet |
|---|---|---|---|
| Slots loading | shown | no pins | "Loading slots." |
| Slots failed | shown | no pins | spec 3 failure line and Retry |
| No routes | shown | no pins | spec 3 status line and Retry |
| Replay night | shown | level-word pins | rows, "Replay night" label, no counts |
| Map loading | shown | empty dark area | fully usable |
| Map code failed | shown | hidden, R25 line | full list, no handle |
| Tiles failed | shown | pins on dark background, R25a line | usable |
### 7. Near me [stretch] (R31, R32)
`distanceMeters(a, b)` (haversine) and `sortByDistance(rows, point, pinPointOf)` are pure. A "Near me" button sits in the sheet's body above the list. One `getCurrentPosition` call with a 10 s timeout on tap; the point lives in a closure for the session, is never stored and is never sent. Rows are reordered in the view only (a sort over the already ranked `RouteRow[]` before drawing), distances shown in the name line.
## Correctness Properties
*A property is a characteristic or behavior that should hold true across all valid executions of a system. Properties bridge human-readable requirements and machine-verifiable guarantees.*
### Property 1: Bad paths never remove routes
For any route and any `path` value (valid, short, non-finite, out of range), `keepValidRoutes` keeps the route when its other fields are valid, and every kept route's path is absent or has 2 or more finite, in-range points.
**Validates: Requirements 5**
### Property 2: Pin point is finite and in range, or absent
For any route and any place centre, `pinPoint` returns `path[0]` when a clean path exists, else the centre when it is finite and in range, else null.
**Validates: Requirements 6**
### Property 3: Pin label shape
For any route row, `pinLabel` contains exactly one of "Low", "Elevated" or "High" (case as drawn) and its only digits are the open count. When the person holds a slot on the route it ends with "Claimed".
**Validates: Requirements 9**
### Property 4: One pin per eligible route, in row order
For any list of rows, `buildPinSpecs` returns one spec for each row that has a level and a pin point, in row order, and none for unrated rows.
**Validates: Requirements 6, 9**
### Property 5: Selection stays valid
For any sequence of `select` and `reconcile` calls, the selected ID is in the last reconciled list whenever that list is not empty, and removing the selected ID selects the first remaining one.
**Validates: Requirements 12**
### Property 6: One primary slot
For any rows and any preferred route, `firstClaimableId` returns a claimable slot of the preferred route when it has one, else the first claimable slot in list order, else null, and exactly one slot is marked primary on the screen.
**Validates: Requirements 22**
### Property 7: Distance sort keeps every route [stretch]
For any rows and point, `sortByDistance` returns the same rows, nearest first, with ties in the original order.
**Validates: Requirements 31**
## Error Handling
A bad path is ignored. A map error never reaches the routes section. A source or slot error uses the spec 3 lines. Geolocation errors (stretch) show the R32 line. All text is set with `textContent`.
## Testing Strategy
fast-check for properties 1 to 7 in `tests/*.property.test.ts` (100 or more runs each, tagged with the property number). Unit tests for each pin label case (open, full, claimed, none, replay, not rated). DOM tests with the fake Leaflet from `tests/helpers/fake-leaflet.ts` (extended with `polyline` and `on`) for the panel, the sheet (heights, drag with pointer events, keys), the compact night bar and the whole volunteer view with no network. A test keeps `views/`, `map/` and `components/` from importing `data/routes.ts`. `map-bundle.test.ts` keeps passing. Playwright runs at 390 and 1280 px for screenshots, overflow, 44 px targets and one amber button. Mutation checks at closeout on pin label, selection, primary choice, path cleaning and (if built) distance sort.
## Changes to existing files (to update tests deliberately)
Tests that pin the old volunteer layout (`volunteer-tabs`, `volunteer-coordinator`, `volunteer-safety`, `volunteer-styles`, `app-shell` for the volunteer route, and any that count "Details" or look for the "Routes" and "Tonight" sections) change in Task 5 and Task 6. Org tests (`org-*`, `gaps-*`, `people-*`, `surge-*`) must pass unchanged. Each test change is logged.
## Risks and open points
1. Three routes make a sparse map. Hand-set paths and a fit to the pins keep it readable. It is the demo's data, not a real group's.
2. Sheet drag on iOS Safari (toolbars, rubber banding). The handle is the only drag target and the body scrolls natively. Verified only in Playwright touch emulation, not on a phone.
3. The low sheet is one spec 3 row. With the name step open the row grows and scrolls inside the 45dvh cap. The name field must stay visible when the on-screen keyboard opens; checked in Playwright with a reduced viewport, not on a device.
4. Public OSM tiles are for demo use. A hosted style is needed before real use.
5. The dark filter inverts tile colours, so water and parks lose their meaning. Acceptable for a night theme; pins and the path carry the information.
6. Spec 3 R44 (night panel first, routes below) changes meaning: the night bar is still first, but the routes are in the sheet.
## Requirement coverage
| Requirements | Section |
|---|---|
| R4, R5, R6 | 1 |
| R8, R14, R34, R35 | 5 |
| R9, R10, R11, R13, R15, R16, R25, R25a, R37 | 3 |
| R12, R20 | 2, 4 |
| R17 to R19, R21 to R23 | 4 |
| R24, R26, R27 | 6 |
| R28 to R30, R38, R39 | Architecture, Testing strategy |
| R31, R32 | 7 |

## Close-out notes (Task 8)
### Changes made after the demo run
1. At half height the sheet is capped so the map keeps `min-height: 40dvh`. The sheet shrinks and scrolls inside. A keyboard-open screen (under 31rem tall) lifts the rule.
2. Only the pin label takes taps. Leaflet's 44 px icon box has `pointer-events: none`, and the attribution text has `pointer-events: none` while its links keep a hit area. The fit leaves the measured height of the attribution (32 px if not yet drawn) under the pins.
3. When the view opens with a saved pass, the sheet opens at half and the selected route is scrolled into view (so a slot posted from the organization view is seen without a tap). With no valid selection the first route that has a claimable slot is selected (`firstClaimableRouteId`), else the first route. Not changed: a pin tap still zooms the map to that route, so other pins are off screen until the sheet or zoom is used.
4. Under 40rem tall the night bar hides its reason line (the same line sits first in Night details as `.night-reason-short`), the map strip is 5rem and the low sheet may grow to 20rem, so Claim slot is on screen at 320 by 568.
5. In a slot line, the "Extra patrol" label has its own line and the time and count do not wrap.

### What spec 5 and later work must reuse
- Selection: `createRouteSelection` (`src/lib/route-selection.ts`) is the one source of truth for the selected route. A shared-claims screen should subscribe to it, not keep its own.
- Pins: `buildPinSpecs`, `pinLabel`, `pinPoint`, `cleanPath` (`src/lib/route-pins.ts`) turn rows into pins. Any new slot state (for example "someone else is on the way") enters through `RouteRow` and `pinLabel`, not through the map code. Keep the precedence in R9.
- Map: `createRouteMapPanel` (`src/views/route-map-panel.ts`) takes pins and a path function and never throws. A second map screen should use it instead of calling Leaflet. Leaflet stays behind `loadLeaflet` (see `tests/map-bundle.test.ts`).
- Sheet: `createSheet` (`src/components/sheet.ts`) with `raiseTo` and `setHeight`. It never lowers by itself; callers raise it when something new should be seen (a pass, a pin press).
- Claim flow: slot rows, the name step and passes are unchanged spec 3 code. Shared claims (spec 5) replace the `ClaimStore`, not these views. After a store change the view redraws and `onRows` reconciles the selection.
- Pin spread: `spreadPins` (`src/lib/pin-spread.ts`) is pure and takes pixel boxes. More than about 15 routes needs clustering, which is out of scope here.
- Tests to keep: `volunteer-sheet.dom.test.ts` (selection, one amber button, pass behaviour), `volunteer-stage-styles.test.ts` (layout rules read from the CSS) and the Playwright flow in `docs/demo-script.md`. Computed layout (40 percent map, claim button on screen at 320 by 568) is not covered by an automated test; only the CSS rules are.
