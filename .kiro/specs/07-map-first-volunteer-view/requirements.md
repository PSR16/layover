# Requirements Document
Spec 7: Map-first volunteer view.
Status: DRAFT, reconciled on 2026-11-28 with main after spec 3 follow-ups and spec 4. Evidence IDs refer to `docs/research.md`. Requirement numbers start at R1 inside this spec and are stable; dropped numbers are listed in the Dropped table. Other specs are cited as "spec 3 R35". Requirements marked **[assumption]** have no direct evidence. Requirements marked **[stretch]** are built only if the core tasks are done.
## Introduction
Spec 3 gave volunteers routes, slots and boarding passes as a list. This spec changes the volunteer screen into a map-first screen for a hackathon demo that must look good and work. At 390 px the screen is a full-width dark map with one labelled pin per route, a compact night bar above it, and a bottom sheet holding the selected route and its slots. At 1280 px the map is the left column and the same content is the right column. The first route is selected on load, so a volunteer claims a slot in one tap.
Nothing about claiming changes. The sheet holds the existing route rows (`createRouteRow`), the existing slot rows with the existing claim flow, and the existing boarding passes. This spec adds a map layer, a sheet container, a selection store and a compact night bar around them. The organization view is not changed.
## Scope
In: three hand-set route paths, route pins with text labels, a selection store, auto-loading map with list-first fallback, the bottom sheet (three heights), the compact night bar, the two-column layout at 1280 px, an update of `docs/demo-script.md`, and "Near me" as a **[stretch]** task.
Out: a route source interface and loader (spec 3 already loads routes through `loadSlots`), route merging, derived paths, clustering of many pins, place markers along a route, a live or coordinator route source, a hosted tile style, a coordinator route editor, shared claims (spec 5), turn-by-turn directions, any change to the organization view.
## Glossary
- **App**: the Layover single-page web app.
- **Route**: spec 3 record `{ id, name, placeIds, source }`, extended with an optional `path`.
- **Path**: an ordered list of 2 or more `[latitude, longitude]` points drawn by hand for a route.
- **Pin point**: the first point of the path, or the centre of the route's first found place when the route has no path.
- **Pin**: the map marker for one route, a button showing the pin label.
- **Pin label**: the route level word plus an open count, "Full", or "Claimed" (R9).
- **Route row**: the spec 3 `RouteRow` model drawn by `createRouteRow` (name, level, reasons, slot lines, "Show places").
- **Selected route**: the one route whose row the sheet shows at its lowest height and whose path the map draws.
- **Sheet**: the bottom panel on narrow screens holding the passes and the route rows. On wide screens it is the right column.
- **Night bar**: the compact form of the night panel (R34).
- **Open count**: the number of slot lines on a route in state `open` that the person does not already hold (spec 3 R7).
- **Route level**: spec 3 R29.
## Requirements
### A. Route data
- **R4.** THE App SHALL give each of the three sample routes in `src/data/routes.ts` a hand-set `path` of 3 to 8 points that starts within 300 m of the route's first place. The routes keep `source` `sample`.
- **R5.** THE route validator (`validateRoute`, spec 3) SHALL accept a route with no `path`. IF a route has a `path` with fewer than 2 points or any non-finite or out-of-range coordinate, THEN THE validator SHALL treat the path as absent and keep the route, so a bad path never removes a route from the list.
- **R6.** THE pin point of a route SHALL be the first point of its path. WHEN the route has no path, THE pin point SHALL be the centre of the first place of the route that the building data can find. IF neither exists, THEN THE route SHALL have no pin and SHALL still appear in the list.
### B. The map-first view
- **R8.** WHEN the hash is `#volunteer`, THE App SHALL show the compact night bar, then the map as the largest element, then the sheet. THE map SHALL start loading when the view opens and SHALL NOT need a "Show map" press.
- **R9.** THE App SHALL show one pin per route that has a pin point and a route level, labelled with the level word and, in this order of precedence: "Claimed" when the person holds a slot on the route, "N open" when N is 1 or more, "Full" when slots exist and none is open to the person, otherwise the level word alone (no slots, a replay night, or ended or cancelled slots only). A pin label SHALL contain exactly one of the words low, elevated or high, and its only number SHALL be the open count.
- **R10.** THE selected pin SHALL differ from the others by more than colour (larger size and a filled amber outline). **[assumption]**
- **R11.** WHEN a route is selected, THE map SHALL draw that route's path as one line. Paths of routes that are not selected SHALL NOT be drawn. A route with no path SHALL draw no line.
- **R12.** WHEN the view first shows routes, THE App SHALL select the first route that has a row in the spec 3 R31 order, so its row is visible in the sheet without a tap. WHEN the selected route leaves the list, THE App SHALL select the first remaining route.
- **R13.** THE map SHALL fit all pins on first draw and SHALL fit the selected route's path (or pin) when a route is selected. IF reduced motion is requested, THEN THE fit SHALL not animate.
- **R14.** THE App SHALL keep the OpenStreetMap attribution visible on the map, and SHALL list OpenStreetMap in the page credits whenever the map is shown. The sheet SHALL NOT cover the attribution. The spec 1 R36 and spec 2 R5 credits stay on the page (spec 3 R45).
- **R15.** THE App SHALL load the map code only by dynamic import, in its own chunk (spec 2 R26). WHILE the map code loads, THE page SHALL show the night bar and the sheet and be fully usable.
- **R16.** THE map SHALL use public OpenStreetMap tiles with a CSS dark filter on the tile pane so the map matches the night-airport theme. Pin and attribution text SHALL keep the contrast of spec 1. **[assumption]**
### C. The sheet and the rows
- **R17.** THE sheet SHALL show the selected route's row, built by the existing `createRouteRow` with the existing slot renderer. The row shows the route name, the level word, the reasons, the slot lines with their staffing counts, the "Extra patrol" and "Sample data" labels and the claim control exactly as in spec 3. No second copy of the row, the slot line or the claim flow SHALL exist.
- **R18.** THE safety line (spec 3 R47) SHALL stay in each slot line's Details, unchanged. THE sheet and the pins SHALL show no touch, catch or transport wording outside that line, and no bird count or casualty figure (spec 3 R30).
- **R19.** THE sheet SHALL have three heights below 48rem: the selected row only (low), about half the screen with the ranked route list (half), and nearly the full screen (full). THE handle SHALL change the height by touch drag, by tap (cycles low, half, full, low) and by keyboard (Enter and Space cycle; Arrow Up and Arrow Down move one height). THE handle SHALL be a button at least 44 px tall with an accessible name and `aria-expanded`.
- **R20.** THE route row SHALL be selectable: pressing the route name SHALL select the route and move the map to it, and pressing a pin SHALL select the route and bring its row into view in the sheet, raising the sheet to half when it is low. The name control SHALL be at least 44 px tall.
- **R21.** WHEN a name is saved, a person SHALL be able to claim the first open slot of the first route in 1 tap on "Claim slot", and a slot on any other route in 2 taps (the pin, then "Claim slot"). WHEN no name is saved, the name step of spec 3 R24 SHALL open in the same row and the claim SHALL take 3 taps in all. This SHALL satisfy spec 3 R38.
- **R22.** THE one amber primary button of the screen (`ux.md`, spec 3 R39) SHALL be the first claimable slot of the selected route. WHEN the selected route has no claimable slot, THE primary SHALL fall back to the first claimable slot in list order.
- **R23.** THE person's boarding passes SHALL stay at the top of the sheet's list as in spec 3, and WHEN a claim succeeds, THE sheet SHALL rise to half so the new pass is visible and focus SHALL move to it (spec 3 R37). A route the person holds a slot on SHALL show the "Claimed" pin label.
### D. States and fallbacks
- **R24.** WHEN the sheet has no routes to show, THE App SHALL show the spec 3 status line and Retry control and SHALL show the map without pins. THE map SHALL NOT be hidden for this.
- **R25.** IF the map code fails to load or the map cannot be created, THEN THE App SHALL hide the map area, show the sheet as an ordinary full list (no handle) and show the line "Could not load the map. Routes are listed below. Reload the page to try again." THE claim flow SHALL still work.
- **R25a.** IF 3 or more tiles fail to load, THEN THE App SHALL show the line "Map tiles did not load. Pins and routes still work." over the map's top edge and SHALL keep the pins.
- **R26.** WHEN a replay night is chosen, THE pins SHALL show the level word only and the "Replay night" label SHALL stay on the route list (spec 3 R42).
- **R27.** WHILE slots load, THE sheet SHALL show the spec 3 loading line and the map SHALL show no pins. WHEN slots fail to load, THE sheet SHALL show the spec 3 failure line and Retry, and the pins SHALL show level words only.
- **R37.** THE map SHALL NOT block the claim flow: no claim, release or name step SHALL wait for the map code, the tiles or a map event, and a thrown map error SHALL NOT stop the sheet from drawing.
### E. Layout, structure, accessibility and safety
- **R28.** Pin point, pin label, pin specs, bounds and the selection store SHALL be pure functions in `src/lib` with no DOM, `window` or network, each with a test file. Views SHALL pass the map plain `RouteRow` data and never import a route data module directly.
- **R29.** Every pin, the sheet handle, the route name control and each existing slot control SHALL be at least 44 by 44 px and reachable by keyboard. Each pin SHALL be named with the route name, level word and open count for a screen reader. THE page SHALL have no horizontal scroll from 320 px. THE sheet SHALL be the keyboard alternative to the map.
- **R30.** Every route name and every error text SHALL be set with `textContent` (spec 1 R5).
- **R34.** THE night bar SHALL show the risk word at display size on one line with the night's date, the first night reason, and one "Night details" control. The remaining reasons, the conditions, the night selector, the sample migration level selector and the two labels (sample data, sample weather and season) SHALL be inside the Night details control. THE organization view SHALL keep the full night panel.
- **R35.** WHEN the viewport is 64rem or wider, THE volunteer view SHALL be two columns: the map on the left at full height under the header, and the night bar, passes and route list on the right. The sheet handle SHALL be hidden and the list SHALL show all routes. The selected route's row SHALL be marked and scrolled into view.
- **R38.** THE document `docs/demo-script.md` SHALL describe the new volunteer screen, with its steps and screenshots checked against a browser run.
- **R39.** THE organization view and the spec 4 tests SHALL keep passing unchanged. Spec 3 and spec 4 tests that pin the old volunteer layout SHALL be updated, and each change SHALL be logged.
### F. Near me **[stretch]**
- **R31.** WHERE the person taps "Near me" in the sheet, THE App SHALL ask for the device location once, sort the routes by distance from each pin point to the person (ties by spec 3 R31 order) and show the distance on each route name line ("1.2 km"). THE App SHALL NOT ask for location before the tap, SHALL NOT send the location anywhere and SHALL NOT save it.
- **R32.** IF the person denies location or it is unavailable, THEN THE App SHALL keep the current order and say "Location is off. Routes stay in risk order.", and the button SHALL stay usable.
## Dropped requirements
| ID | Why dropped |
|---|---|
| R1, R2, R3, R7 | A `RouteSource` interface, loader and merge. Spec 3 already loads and validates routes in `loadSlots` (`src/api/slot-sources.ts`, `keepValidRoutes`) and has one route list. A second route source is not shown in the demo. |
| R6 (derived path) | Replaced by the pin point rule. Paths are hand-set on the three routes. |
| R11 (place markers) | Only the path line is drawn. Place markers along the route are not shown in the demo. |
| R33 | A reusable action area for the org view. Spec 4 built its own org route rows, and this spec does not touch the org view. |
## Property-based tests (planned)
| Property | Requirement |
|---|---|
| A route with a bad path passes validation with the path ignored, and a route with a good path keeps it | R5 |
| The pin point is always finite and in range, or absent | R6 |
| The pin label contains exactly one of the three level words and no number except the open count | R9 |
| Pin specs: one per route with a pin point and a level, same order as the rows, never a pin for an unrated route | R9 |
| Selection: the selected ID is always in the list when it is not empty, and removing it selects the first remaining route | R12 |
| The primary slot is the selected route's first claimable slot, else the first claimable in list order, and there is at most one | R22 |
| Sorting by distance returns the same routes, nearest first, ties in the original order **[stretch]** | R31 |
## Decided
- Spec 3 owns routes, slots, claims and passes. This spec adds a view layer and does not fork any of them.
- The map opens on its own on the volunteer view. The list is the fallback and works without the map.
- Paths are hand-set on three routes. There is no route source interface until a second source exists.
- Public OpenStreetMap tiles with a dark filter. User decision, kept.
- "Near me" is a stretch task, off until tapped. Earlier user decision, kept.
- The organization view is not changed.
## Update 2026-11-28 reconcile
Spec 7 was drafted before the spec 3 follow-ups and spec 4 landed. Changes made on 2026-11-28, after reading the current code:
1. Removed the `RouteSource` interface, loader, merge and derived path (R1, R2, R3, R6 old, R7). `loadSlots` already returns validated `routes`, and `keepValidRoutes` exists.
2. Removed the reusable action area (R33). Spec 4 shipped its own org route rows and the org view is untouched.
3. Replaced the new route card (R17) with the existing `createRouteRow`, slot rows and claim flow. The card, "Details" naming, reason split, cancelled-slot handling and the primary-button rule are already in spec 3 and spec 4.
4. R5 now extends the existing `validateRoute` and ignores a bad path instead of dropping the route.
5. R9 gained "Claimed" and a precedence order. R12 selects the first route with a row.
6. R14 adds OpenStreetMap to the page credits when the map shows. R16 keeps the dark tile filter.
7. R19 and R20 reworked for the real DOM: the sheet clips the existing list with CSS, and the route name becomes the select control.
8. R22 now says which slot is amber, because spec 3 picks the first claimable slot in list order and the selected route may not be first.
9. R23 raises the sheet after a claim, because passes sit at the top of the route list in `routes-draw.ts`.
10. R24, R25, R27 reuse the spec 3 status lines and Retry. R25a is new (tile failure).
11. New: R34 compact night bar, R35 two columns at 1280 px, R37 map never blocks claims, R38 demo script, R39 test changes.
12. R31, R32 marked stretch. Clustering above 15 routes, a live source and a hosted tile style are out.
13. The polished type scale and tokens in `tokens.css` are reused. No new colours.
