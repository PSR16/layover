# Implementation Plan: Spec 7, Map-first volunteer view

## Overview

Status: Tasks 1 to 8 done on 2026-12-03, Task 9 (stretch) not built. Each task is sized for one sub-agent run. Branch per task: `feat/spec7-task-NN-short-name`, cut from the latest `main` (or from the previous unmerged task branch, noted in the log). Run `npm test` before each commit and `npm run check` at the end of each task. Each task ends with a `docs/kiro-log.md` entry with the branch and commit hashes. Every UI task (2 to 6) also does the `ux.md` check: screenshots at 390 px and 1280 px under `docs/screenshots/spec7-task-NN-*.png`, no horizontal overflow, targets at least 44 px, one amber button, and the "signs a screen looks machine-made" list read against the screenshots. Product rules hold in every task: risk is only low, elevated or high, sample data is labelled, the safety line stays in slot details, nothing suggests touching birds, Leaflet is imported only dynamically (`tests/map-bundle.test.ts`), and the organization view and its tests do not change.

## Tasks

- [x] 1. Route paths, pins and selection (pure logic)
  - Done on branch `feat/spec7-task-01-route-paths-pins`, commits 5d2dff4, 9a79c6a, c22ee8c (log entry has details).
  - Add `path?: [number, number][]` to `Route` in `src/lib/patrol-types.ts`. Add `cleanPath` and apply it in `keepValidRoutes` in `src/lib/patrol-validate.ts` so a bad path is dropped and the route is kept.
  - Add hand-set paths to the three routes in `src/data/routes.ts`, starting within 300 m of the first place (from the building coordinates in `src/data/buildings-*.json` and the hotspots).
  - Create `src/lib/route-pins.ts` (`pinPoint`, `pinLabel`, `buildPinSpecs`, `pinBounds`) and `src/lib/route-selection.ts` (`createRouteSelection` with `select`, `reconcile`, `subscribe`). Extend `firstClaimableId` in `src/views/routes-slots.ts` with the optional preferred route argument (default behaviour unchanged).
  - Tests: unit tests for each pin label case (open, full, claimed, none, replay, not rated), each sample path starts within 300 m of its first place, a test that no file in `src/views/`, `src/map/` or `src/components/` imports `src/data/routes.ts`. Property tests tagged with the design property number: Property 1 (bad paths never remove routes), 2 (pin point), 3 (pin label shape), 4 (one pin per eligible route), 5 (selection stays valid), 6 (one primary slot).
  - _Requirements: R4, R5, R6, R9, R12, R22, R28_

- [x] 2. Compact night bar on the volunteer view
  - Done on branch `feat/spec7-task-02-compact-night-bar`, commits e53e89a, 5b1d7b3, 0dda9e7, 52dec0f (log entry has details).
  - Add `compact?: boolean` to `mountNightSection` and `renderCompactBoard` to `src/views/night-board.ts`: risk word at display size in the board font on one line with the date, the first reason, and one "Night details" control that holds the remaining reasons, conditions, night selector, sample migration level selector and the two labels. The org view keeps the full panel.
  - Pass `compact: true` from `src/views/volunteer-view.ts`. Keep credits where they are for now.
  - Update the tests that pin the old volunteer night panel (`volunteer-tabs`, `volunteer-safety`, `volunteer-styles`, `night-section`, `sample-season` as needed) and log each change. Org tests must pass unchanged.
  - Tests: DOM tests for the compact bar (risk word, first reason, one Details control, labels inside it, selector inside it, the sample level picker still changes the night), a test that the org view still shows the full panel.
  - Screenshots: `spec7-task-02-volunteer-390px.png`, `spec7-task-02-volunteer-1280px.png`, plus `ux.md` check.
  - _Requirements: R34, R39_

- [x] 3. Auto-loading route map with labelled pins
  - Done on branch `feat/spec7-task-03-route-map-panel`, commits a9f3c2a, 4cc3d2d, 58345d7, cd3a84e, 19f4d4d (log entry has details).
  - Extend `src/map/leaflet-types.ts` and `src/map/map-view.ts` with `setPath(points | null)`, `fit(bounds)` and a tile-error callback. Extend `tests/helpers/fake-leaflet.ts` with `polyline` and `on`.
  - Create `src/views/route-map-panel.ts`: mounts without a button, dynamic import through `loadLeaflet`, draws the pins from `buildPinSpecs`, restyles the selected pin (larger, filled outline, `aria-pressed`), draws the selected route's path, fits pins first and the path on selection (no animation under reduced motion). Catch all map errors at the panel boundary and show the R25 and R25a lines.
  - Add `mountRoutesSection` hooks (`selectedRouteId`, `onRows`, `onSelectRoute`) in `src/views/routes-section.ts` and `routes-draw.ts`, additive and defaulted. Add `usesMap` to `src/lib/credits.ts` so OpenStreetMap appears in the page credits when the map shows.
  - Wire the panel into `src/views/volunteer-view.ts` between the night bar and the existing routes section (list unchanged below it for now). Add the dark tile filter and pin styles in `src/styles/components.css`. First route selected on load.
  - Tests: DOM with the fake Leaflet: one pin per eligible route, pin text, selected style differs by more than colour, only the selected route has a path, 44 px pins, fit calls and reduced motion, map code failure shows the line and the list and claim flow still work, three tile errors show the R25a line, replay night pins show level words only, hostile route name is text. `map-bundle.test.ts` passes.
  - Screenshots: `spec7-task-03-map-390px.png`, `spec7-task-03-map-1280px.png`, plus `ux.md` check.
  - _Requirements: R8, R9, R10, R11, R13, R14, R15, R16, R25, R25a, R26, R27, R29, R30, R37_

- [x] 4. Bottom sheet around the routes section
  - Done on branch `feat/spec7-task-04-bottom-sheet`, commits 55ed802, 14bac50, fca3ea9, da394d7, 22667eb (log entry has details).
  - Create `src/components/sheet.ts`: handle button (44 px, `aria-expanded`, text "Routes"), three heights as `data-height` low, half, full, pointer drag (48 px threshold), tap to cycle, Enter, Space, ArrowUp and ArrowDown. The routes section container goes into the sheet body unchanged.
  - Add `onSelect` to `createRouteRow` in `src/components/route-row.ts` (route name becomes a 44 px button) and the `route-row-selected` class. Selecting by row or by pin updates the selection store, the map and the sheet: a pin press raises a low sheet to half and scrolls the row into view. Prefer the selected route's first claimable slot for the amber button (Property 6). Raise the sheet to half when the pass count rises after a claim.
  - CSS: sheet heights, low height shows only the selected row (`.route-row:not(.route-row-selected)`), 45dvh, 60dvh and 88dvh caps, internal scroll, safe-area padding, transitions under 200 ms and none under reduced motion.
  - Tests: DOM for the sheet (heights, drag with pointer events, tap, keys, `aria-expanded`, handle at least 44 px), pin press selects and scrolls, row name press selects and pans, claim in 1 tap on the first route with a saved name and in 2 taps on another, 3 taps with no saved name, claimed route pin shows "Claimed", the sheet rises after a claim and focus lands on the new pass, only one amber button, spec 3 claim and release tests still pass, Property 6 end to end. Update the spec 3 tests that pin the old list layout and log each change.
  - Screenshots at each height: `spec7-task-04-sheet-low-390px.png`, `spec7-task-04-sheet-half-390px.png`, `spec7-task-04-sheet-full-390px.png`, `spec7-task-04-sheet-1280px.png`, plus `ux.md` check.
  - _Requirements: R12, R17, R18, R19, R20, R21, R22, R23, R29, R30, R39_

- [x] 5. Layout, wide screen and fallback states
  - Done on branch `feat/spec7-task-05-stage-layout`, commits 781b81a, 64626d4, 296c52e, 777b96b (log entry has details).
  - Build the stage layout in `src/views/volunteer-view.ts` and `src/styles/components.css`: at 390 px night bar, map (flex 1), sheet, with no overlay on the attribution, and `.app-main` padding removed for this view and restored on cleanup. At 64rem and wider: two columns, map on the left at full height, night bar and list on the right, no handle, all routes shown, selected row marked and scrolled into view.
  - Fallback state `data-map="failed"`: map area hidden, sheet is an ordinary full list with no handle, the R25 line says what to do. Loading, failed slots, no routes and replay states as in the design section 6, with Retry from spec 3.
  - Tests: DOM and style tests for each row of the design state table, handle hidden and all rows shown in the wide layout (class and attribute based, since happy-dom has no layout), no claim or release waits for the map (map loader never resolves and a claim still completes), 320 px no horizontal overflow is checked in Playwright and logged.
  - Playwright run at 390, 320 and 1280 px, with a reduced viewport height for the name step and keyboard, and with Leaflet and tile requests blocked for the fallback. Screenshots: `spec7-task-05-wide-1280px.png`, `spec7-task-05-fallback-390px.png`, `spec7-task-05-name-step-390px.png`, `spec7-task-05-claimed-390px.png`, plus `ux.md` check.
  - _Requirements: R8, R14, R24, R25, R25a, R26, R27, R29, R35, R37, R39_

- [x] 6. Polish pass for the demo
  - Done on branch `feat/spec7-task-06-demo-polish`, commits 08b6430, 83e9e54, 43bbb54, 536b902 (log entry has details).
  - Look at the 390 px and 1280 px screens as a viewer would and fix what looks unfinished: pin sizes and spacing, amber budget (selected pin outline versus the claim button), path weight, dark tile filter strength, night bar spacing, handle affordance, empty and loading looks, focus rings on dark map, `prefers-reduced-motion`. Use only existing tokens and the existing type scale. No new hues, no glow, no gradients.
  - Read all copy aloud against `ux.md` (no restated headings, no banned words). Run the "signs a screen looks machine-made" list against both screenshots.
  - Tests: change or add style tests (`tests/styles-tokens.test.ts` stays green, hard-coded colours test stays green) only for what the polish changes. Fix any bug found with a test first.
  - Screenshots: `spec7-task-06-volunteer-390px.png`, `spec7-task-06-volunteer-1280px.png`, `spec7-task-06-high-night-390px.png` (sample level Heavy, with rough weather), and retake `hero-volunteer-390px.png` and `hero-volunteer-1280px.png`.
  - _Requirements: R10, R16, R29, R34, R35_

- [x] 7. Update the demo script and screenshots
  - Done on branch `docs/spec7-task-07-demo-script`, commits 3ff4e1a (script), 4e49c81 (screenshots), plus the log commit (log entry has details).
  - Rewrite steps 1 to 3 and step 6 of `docs/demo-script.md` for the map-first screen: open `#volunteer`, the map with pins, tap a pin, claim in one tap, the pass in the sheet, the same slot seen from the organization view, the fallback line if the map is blocked. Keep the safety, labels and known limits sections and add the map limits (public tiles, three sample routes, straight-line paths).
  - Run every step in a browser at 390 px against `npm run dev`, with the clock at two dates as in spec 4 Task 12, and retake `docs/screenshots/demo-step-*.png` for the changed steps. Update `README.md` only if it describes the volunteer screen.
  - Tests: none (document); the browser run is the check. Note anything that differs from the plan in the log.
  - _Requirements: R38_

- [x] 8. Review and close-out
  - Done on branch `fix/spec7-task-08-closeout`, commits b7ce8d3, 23e846b, a8c91cc, d35468a, 3da053e, b4db8a8, d0a1ff6 (docs) (log entry has details). Step 1 fixed five demo defects; 47 mutation checks (45 caught, 1 equivalent, 1 survived); requirement coverage in the log. Requirements with no automated test: R38, R10 as written, R31, R32.
  - Mutation checks, one edit at a time with the full suite and `git checkout` of only that file, on: `pinLabel` precedence, `buildPinSpecs` (pin for unrated route), `route-selection` reconcile, `cleanPath`, `firstClaimableId` preference, sheet height cycle, the R25 fallback, "map never blocks a claim", the compact bar's Details content. Add a test for any mutant that survives.
  - Requirement coverage check against the table below. Run `npm run check`. Fill `docs/kiro-log.md` sections 3, 4 and 7 (Mistakes and fixes, tests and property tests, mutation checks). Update `.kiro/steering/structure.md` for the new files (`route-pins.ts`, `route-selection.ts`, `sheet.ts`, `route-map-panel.ts`) and `docs/data-sources.md` if the credits changed. Mark spec 7 done with the requirement IDs that have no automated test listed.
  - _Requirements: all_

- [ ] 9. Near me (stretch, only if Tasks 1 to 8 are done and time remains)
  - Create `src/lib/route-distance.ts` (`distanceMeters`, `sortByDistance`) and a "Near me" button in the sheet body. One `getCurrentPosition` call on tap with a 10 s timeout, kept in a closure, never stored or sent. Reorder the existing `RouteRow[]` before drawing, show "1.2 km" on the name line, show "Location is off. Routes stay in risk order." on denial or timeout, keep the button usable.
  - Tests: unit against known Chicago distances, Property 7, DOM with a fake geolocation (no request before the tap, sorts on success, denial and timeout keep the order and show the line, no `localStorage` write, no network call). Screenshots: `spec7-task-09-near-me-390px.png`, `spec7-task-09-near-me-1280px.png`, plus `ux.md` check. Add one line to `docs/demo-script.md`.
  - _Requirements: R31, R32_

- [x] 10. Visual redesign: calmer, crisper, less busy (added at the user's request, time is short)
  - The user's words: "needs better modern UI UX design principles, less business, crisp fonts, not overwhelming." Redesign the look of both views from the screenshots, reducing visual noise: fewer boxes, borders, underlines and badges, more whitespace, one clear hierarchy per screen. Crisp modern type: a system UI sans stack (system-ui, -apple-system, Segoe UI, Roboto, Inter) with tabular numerals for times and counts; stop using monospace for the risk word, times and pills (this changes the earlier "monospace for board data" rule in `ux.md`, update `ux.md` and its tests and log the change). Keep navy and amber tokens, contrast tests, 44 px targets, one amber primary, all product rules and all behaviour.
  - Requirements: R10, R16, R34, R35 (look only, no behaviour change). Tests: update tests that pin old CSS or markup, keep every scan and contrast test passing. Screenshots: `redesign-before-*` first, then `hero-volunteer-390px.png`, `hero-volunteer-1280px.png`, `hero-org-gaps-390px.png`, `hero-org-gaps-1280px.png` retaken, and the demo-step screenshots if they changed.
  - Done on branch `feat/spec7-task-10-visual-redesign` (commits listed in `docs/kiro-log.md`). CSS-only; no test needed changing.

- [x] 11. Redesign follow-ups (added at the user's request, time is short)
  - Fix the weak spots Task 10 listed: show "Sample data" once per screen as a quiet caption (not on every section and slot), keep the night bar date from wrapping awkwardly beside the risk word at 390 px, tidy the org view "Edit slot" and "Add slot" stacking, give quiet buttons a visible affordance (a hairline edge or a subtle surface on hover and focus, still 44 px), and retake the hero screenshots with "Night details" closed.
  - Requirements: R10, R16, R34, R35 (look only). Tests: update any that pin the old markup, keep every scan and contrast test passing.
  - Done on branch `feat/spec7-task-11-redesign-followups` (commits 2e2ffbd, c90cff1, log commit below).

- [x] 12. Light modern redesign with open-source kits (added at the user's request, time is short)
  - The user's words: "more like that? like i said follow modern clean, less overwhelming principles, smaller font, any ui kits that make sense (open source)", with two references (Grove and Komoot): light airy UI, white surfaces on a soft pastel map, a floating panel, small refined type, white pill markers, almost no borders, subtle elevation. Principal-engineer decisions: light theme by default, the existing dark navy palette kept for `prefers-color-scheme: dark` (night use), amber stays the single primary colour. Use Inter (self-hosted via `@fontsource-variable/inter`), Radix Colors scales (`@radix-ui/colors`, CSS files only) and Open Props tokens (`open-props`) as plain CSS variables, pinned exactly; no UI framework. Light map tiles (CARTO Positron, OpenStreetMap based, with the CARTO and OpenStreetMap attribution visible) with a dark variant for dark mode.
  - Update `product.md` (theme: light by default, dark navy and amber in dark mode), `ux.md` (body 16 px, secondary 14 px, nothing essential below 13 px, soft elevation allowed on floating panels only) and the tests that pin the old rules, with every change logged. Behaviour, product rules, contrast tests (4.5:1 text, 3:1 controls, both themes), 44 px targets, one amber primary and the safety line do not change.
  - Requirements: R10, R16, R34, R35 (look only). Screenshots: `light-before-*`, then retaken `hero-volunteer-390px.png`, `hero-volunteer-1280px.png`, `hero-org-gaps-390px.png`, `hero-org-gaps-1280px.png`, dark-mode versions `hero-dark-*`, and all `demo-step-*.png`.
  - Done on branch `feat/spec7-task-12-light-redesign` (commits 725af17, 2ad4b2c, 124c8b6, a01db27, log commit below). CARTO tiles need a key since August 2026, so keyless OpenStreetMap tiles are restyled by CSS and CARTO is used when `VITE_CARTO_API_KEY` is set.

- [x] 13. Night summary in the header, compact overlay route cards (added at the user's request, time is short)
  - The user's words: "make the cards a little smaller, the claim slot button smaller, maybe put the Low risk information and stuff at the center top header? not in the card list. make that overlay cards only, easy to scroll through." Move the night summary (risk word with dot, date, top reason, Night details) out of the route panel into a compact bar centred at the top (in the header on wide screens, a floating chip over the map on phones). The panel or sheet becomes route cards only: smaller cards, a smaller Claim slot button (still a 44 px hit area), easy to scroll. Behaviour, product rules and one amber primary unchanged.
  - Requirements: R34, R35, R17 (look and placement only). Screenshots: `compact-before-*`, then retaken hero and demo-step screenshots.
  - Done on branch `feat/spec7-task-13-header-summary-compact-cards` (commits fea3d70, fad2ef9, dd331c9, log commit below).
## Requirement coverage

| Requirement | Task |
|---|---|
| R4, R5, R6 | 1 |
| R8 | 3, 5 |
| R9 | 1, 3 |
| R10 | 3, 6 |
| R11, R13, R15, R16 | 3 |
| R12 | 1, 4 |
| R14 | 3, 5 |
| R17, R18, R19, R20, R21, R23 | 4 |
| R22 | 1, 4 |
| R24, R25, R25a, R26, R27 | 3, 5 |
| R28 | 1 |
| R29, R30 | 3, 4, 5, 6 |
| R31, R32 (stretch) | 9 |
| R34 | 2, 6 |
| R35 | 5, 6 |
| R37 | 3, 5 |
| R38 | 7 |
| R39 | 2, 4, 5 |

## Notes

- Tasks 1 to 8 are the core demo. Task 9 is a stretch task.
- Dropped from the first draft: route source interface and loader, route merge, derived paths, place markers along a route, clustering, a reusable action area for the org view, a live route source, a hosted tile style.
- Dependency order is strict: each task builds on the previous branch, so the waves below are sequential.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3"] },
    { "id": 3, "tasks": ["4"] },
    { "id": 4, "tasks": ["5"] },
    { "id": 5, "tasks": ["6"] },
    { "id": 6, "tasks": ["7"] },
    { "id": 7, "tasks": ["8"] },
    { "id": 8, "tasks": ["9"] }
  ]
}
```
