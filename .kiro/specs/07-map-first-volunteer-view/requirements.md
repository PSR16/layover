# Requirements Document

Spec 7: Map-first volunteer view and route sources.

Status: DRAFT. Evidence IDs refer to `docs/research.md`. Requirement numbers start at R1 inside this spec. Other specs are cited as "spec 3 R35". Requirements marked **[assumption]** have no direct evidence and say so.

## Introduction

Spec 3 gave volunteers routes, slots and boarding passes in a list. This spec changes how a volunteer finds a shift. The volunteer view opens on a map with one pin per route. A pin shows the route's risk word and how many slots are open. Tapping a pin opens a card with one action, "Claim slot". Pulling the card up turns it into the ranked list. The pattern is the one used by rental and surplus-food apps: the map shows what is available, and the card at the bottom is the decision.

The map and sheet must not know where routes come from. They read a `Route` record that can carry a drawn path. Routes arrive through a `RouteSource` interface, the same seam idea as `BuildingSource` (spec 2) and `SlotSource` (spec 3). A static sample source ships first. A coordinator source, a generated source or a remote API is a new module and one list entry, with no view changes.

## Scope

In: the `RouteSource` interface and loader, route paths (drawn or derived from places), a map-first volunteer view with pins, a selection card and a pull-up list, reuse of the spec 3 claim flow, and the empty, loading and failed states.

Out (later work): the organization view (spec 4), a coordinator screen to draw or edit routes, generating routes from building data (only the interface is built, with one pure example in the design), shared claims (spec 5), the user's own location (an optional "Near me" is listed under Open questions), turn-by-turn directions, clustering of many pins.

## Glossary

- **App**: the Layover single-page web app.
- **Route**: spec 3 record `{ id, name, placeIds, source }`, extended with an optional `path`.
- **Path**: an ordered list of 2 or more `[latitude, longitude]` points drawn for a route. When a route has no path, the path is the centres of its places in order (the derived path).
- **Start point**: the first point of the path. The pin sits here.
- **RouteSource**: `load() -> Promise<{ routes, savedOn }>`. Several sources can be listed.
- **Pin**: the map marker for one route. **Card**: the panel for the selected route. **Sheet**: the pull-up list of all routes.
- **Open count**: the number of open slots on a route for the chosen night (spec 3 R7).
- **Route level**: spec 3 R29.

## Requirements

### A. Route sources

- **R1.** The App SHALL load routes only through a `RouteSource` interface, `load() -> Promise<{ routes, savedOn }>`. Adding a source SHALL need no change to any view, map or ranking module.
- **R2.** The App SHALL keep a list of route sources and load all of them at once. WHEN a source fails, THE App SHALL skip it, report which source failed and why, and SHALL NOT block another source (as `loadBuildings`, spec 2 R32).
- **R3.** WHEN two sources give a route with the same ID, the App SHALL keep the one from the earlier source in the list. **[assumption]**
- **R4.** The App SHALL ship one source, the sample source, which returns the three spec 3 sample routes. Each route SHALL have a hand-set path and a `source` of `sample`.
- **R5.** The App SHALL validate each route on load. A route with a missing ID or name, an empty `placeIds` and no `path`, a path with fewer than 2 points, or any non-finite or out-of-range coordinate SHALL be dropped, and the dropped count SHALL be reported. One bad route SHALL NOT drop another.
- **R6.** WHEN a route has no `path`, THE App SHALL derive one from the centres of its places in order. Places that cannot be found SHALL be skipped. IF fewer than 2 points remain, THEN the route SHALL be dropped as in R5.
- **R7.** A route that comes from a source with no `source` field SHALL be treated as sample (spec 3 R33).

### B. The map-first view

- **R8.** WHEN the hash is `#volunteer`, THE App SHALL show the map as the first and largest element, with the night panel in a compact bar above it. The map SHALL open without a "Show map" press.
- **R9.** The App SHALL show one pin per route, at the route's start point. Each pin SHALL show the route level word and the open count (for example "High · 2 open"), or the level word and "Full" when no slot has room, or the level word alone when the night has no slots.
- **R10.** The selected pin SHALL look different from the others by more than colour (for example a filled style and a larger size). **[assumption]**
- **R11.** WHEN a route is selected, THE App SHALL draw its path on the map and show its places as small markers. Paths of routes that are not selected SHALL NOT be drawn.
- **R12.** WHEN the volunteer view opens, THE App SHALL select the first route in the spec 3 R31 order, so a card is visible without a tap.
- **R13.** The map SHALL fit all pins on first draw and SHALL fit the selected route's path when it is selected. IF reduced motion is requested, THEN the fit SHALL not animate.
- **R14.** The App SHALL keep the OpenStreetMap attribution visible on the map and the spec 1 R36 and spec 2 R5 credits on the page (spec 3 R45).
- **R15.** The map code SHALL be loaded only when the volunteer view opens, in its own chunk, as in spec 2 R26. WHILE it loads, THE App SHALL show the list view (R20) so the page is usable.
- **R16.** The map SHALL use the night-airport theme (dark tiles or a dark tile filter, amber selection) and SHALL keep text and control contrast as in spec 1. **[assumption]**

### C. The card and the sheet

- **R17.** The card SHALL show the route name, the route level word, one reason (the first of spec 3 R35), the next open window ("5:45 to 7:15"), "1 of 2 filled", the "Extra patrol" label when it applies, a "Sample data" label when the route or slot is sample, and one "Claim slot" button, using the spec 3 claim flow unchanged (R9 to R16 and R37 of spec 3).
- **R18.** The card SHALL show the safety line (spec 3 R47) in its details, and SHALL show no touch, catch or transport wording and no number, bird count or casualty figure (spec 3 R30).
- **R19.** The sheet SHALL have three heights: the card only, half the screen with the ranked route list, and nearly full. The handle SHALL work by touch drag, by tap (cycles the heights) and by keyboard (Enter and arrow keys), and SHALL be at least 44 px tall.
- **R20.** The sheet's list SHALL be the spec 3 route rows in spec 3 R31 order. Tapping a row SHALL select the route and move the map to it. Selecting a pin SHALL scroll the list to its row.
- **R21.** WHEN a name is saved, a person SHALL be able to claim a slot on the first route in 1 tap ("Claim slot", since that route is already selected) and a slot on any other route in 2 taps (its pin, then "Claim slot"). This SHALL satisfy spec 3 R38.
- **R22.** Only the "Claim slot" button on the card SHALL use the amber primary style (`ux.md`).
- **R23.** My boarding passes SHALL stay on the volunteer view, below the sheet list, and a claimed slot SHALL show its pin as "Claimed" with the route level. **[assumption]**

### D. States

- **R24.** WHEN no route loads from any source, THE App SHALL show "No routes available. Check back later." with a Retry button, and no empty map.
- **R25.** WHEN the map cannot load or the tiles fail, THE App SHALL show the sheet list at the top of the page with the message "Could not load the map. Routes are listed below." The list and claim flow SHALL still work.
- **R26.** WHEN a replay night is chosen, THE App SHALL show the pins with level words, no open counts, and the "Replay night" label (spec 3 R42).
- **R27.** WHILE routes load, THE App SHALL show a loading line and no pins. WHEN some sources failed and others loaded, THE App SHALL show the loaded routes and one line naming the failure.

### E. Structure, accessibility and safety

- **R28.** Pin placement, path derivation, route validation, route merging and the pin label SHALL be pure functions in `src/lib` with no DOM, `window` or network, each with a test file. Views and the map SHALL import only the `Route` type and the loader result, never a specific source.
- **R29.** Every pin, the handle, the card button and each list row SHALL be at least 44 by 44 px, reachable by keyboard, and named for a screen reader with the route name, level word and open count. The page SHALL have no horizontal scroll from 320 px, and the map SHALL have a keyboard-reachable list alternative (the sheet).
- **R30.** Every route name, path-derived text and source error SHALL be set with `textContent` or escaped (spec 1 R5).

### F. Near me and the organization view

- **R31.** The sheet SHALL have a "Near me" button. WHEN the person taps it, THE App SHALL ask for the device location once, and on success SHALL sort the routes by distance from the start point to the person (ties by spec 3 R31 order) and show the distance on each card ("1.2 km"). The App SHALL NOT ask for location before the tap, SHALL NOT send the location anywhere, and SHALL NOT save it. **(User decision.)**
- **R32.** IF the person denies location or it is unavailable, THEN THE App SHALL keep the current order and say "Location is off. Routes stay in risk order." and the button SHALL stay usable for another try. **[assumption]**
- **R33.** The map, pins, card and sheet components SHALL take their action area as an argument, so the organization view (spec 4) can reuse them with management controls in place of "Claim slot". This spec SHALL NOT change the organization view. **(User decision.)**

## Property-based tests (planned)

| Property | Requirement |
|---|---|
| A validated route always has a path of 2 or more finite, in-range points | R5, R6 |
| Merging route lists never loses a route ID and keeps the earlier source's copy | R1, R3 |
| Merge is deterministic, and a failing source never changes the result of the others | R2 |
| Derived path has one point per found place, in order | R6 |
| The pin label always contains exactly one of the three level words, or none when not rated, and never a number other than the open count | R9, R17 |
| Sorting by distance returns the same routes, nearest first, and never needs a stored location | R31 |
| Selecting a route then reading the selection gives that route, and removing the selected route from the list selects the first remaining one | R12, R20 |

## Decided

- Routes come only through `RouteSource`. A coordinator editor and generated routes are later modules, not views.
- A route's path is optional data. The derived path is straight lines between place centres, not street routing. **[assumption]**
- The map is the default view. The list is both the sheet and the fallback.
- "Near me" is in this spec, off until tapped (R31, R32). User decision.
- The organization view will reuse the map and sheet through an action-area argument (R33). User decision.
- Public OpenStreetMap tiles with a dark filter are fine for now. User decision.

## Open questions

1. **Pins for many routes.** Three routes need no clustering. A real group may have dozens. Proposed: no clustering until a source gives more than 15 routes. **[assumption]**
