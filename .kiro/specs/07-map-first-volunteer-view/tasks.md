# Implementation Plan: Spec 7, Map-first volunteer view and route sources

## Overview

Status: DRAFT, not started. Format: `N. Title`, then requirements, files, tests. Mark done with `[x]` and add the commit hash. One branch per task, `feat/spec7-task-NN-short-name`, cut from the latest `main` (or from the previous unmerged task branch, noted in the log). Run `npm test` before each commit. Each task ends with a log entry in `docs/kiro-log.md`.

## Tasks

### Phase 1: Route data and sources

- [ ] 1. Route type, validation, path and merge. `patrol-types.ts` (`Route.path`, `RouteSource`), `route-validate.ts`, `route-path.ts` (`derivePath`, `startPoint`), `route-merge.ts`.
  Requirements: R1, R3, R5, R6, R7. Tests: unit; properties 1, 2 and 4 (valid routes have a usable path, merge keeps every ID once and the earlier copy, derived path order).
- [ ] 2. Sample source and loader. Hand-set paths on the three routes in `data/routes.ts`, `api/route-sources.ts` (`sampleRouteSource`, `ROUTE_SOURCES`, `loadRoutes` with `Promise.allSettled`, validation, merge, `failed` and `dropped`).
  Requirements: R2, R4, R27. Tests: a failing source does not change the others (property 3); every sample path starts near its first place; a dependency test that no file in `views/`, `map/` or `components/` imports `api/route-sources.ts` or `data/routes.ts`.

### Phase 2: Pins, selection and distance (pure)

- [ ] 3. Pins and selection. `route-pins.ts` (`pinSpecs`, `pinLabel`), `route-selection.ts`.
  Requirements: R9, R10, R12, R20, R26. Tests: unit for each label case (open, full, no slots, replay, not rated); properties 5 and 6 (label has one level word and only the open count as a number; selection stays valid).
- [ ] 4. Distance sort. `route-distance.ts` (`distanceMeters`, `sortByDistance`, `formatDistance`).
  Requirements: R31. Tests: unit against known distances in Chicago; property: same routes, nearest first, ties by spec 3 order.

### Phase 3: Map and components

- [ ] 5. Route map. `map/route-map.ts` (pins as `divIcon` buttons, selected path, place markers, fit, reduced motion), using the Leaflet module as an argument. Dark tile filter in `config/map.ts` and CSS.
  Requirements: R9 to R11, R13, R14, R16, R29. Tests: DOM with the fake Leaflet: one pin per route, label text, selected style differs by more than colour, path drawn only for the selected route, 44 px pins, attribution present; `map-bundle.test.ts` still passes.
- [ ] 6. Card and sheet. `components/route-card.ts` (with the `renderAction` argument), `components/sheet.ts` (three heights, pointer drag, tap, keyboard).
  Requirements: R17 to R19, R22, R29, R30, R33. Tests: DOM: card content and safety line, no number or bird wording, hostile name as text, handle at 44 px with `aria-expanded`, keyboard cycles heights, only the card button is amber.

### Phase 4: The view

- [ ] 7. Volunteer view. `views/volunteer-view.ts` with compact night bar, map, sheet with the spec 3 route list, passes below, credits; the claim flow from spec 3 unchanged; default selection of the first route; list-first fallbacks.
  Requirements: R8, R12, R14, R15, R17, R20 to R25, R27. Tests: DOM: first route selected on load, 1 tap claim on it and 2 taps on another, pin press selects row and row press selects pin, claimed pin shows "Claimed", no routes state with Retry, map failure keeps the list and claim working, some-sources-failed line, replay night shows no counts. Old spec 3 volunteer tests that pin the list layout are updated, and the change is logged.
- [ ] 8. Near me. The button in the sheet, a single `getCurrentPosition` call with a 10 second timeout, distance on cards, the R32 line on denial or timeout.
  Requirements: R31, R32. Tests: DOM with a fake geolocation: no request before the tap, sorts after success, denial and timeout keep the order and show the line, nothing is stored (no `localStorage` write), no network call.

### Phase 5: Check and close

- [ ] 9. Real browser check and polish. Playwright at 390 px and 1280 px (no horizontal overflow, 44 px targets, sheet drag on touch emulation, reduced motion), screenshots in `docs/screenshots/`, `ux.md` checklist.
  Requirements: R16, R19, R29. Tests: none added unless the check finds a bug, which gets a test first.
- [ ] 10. Review and close-out. Mutation checks on route merge, validation, pin label, selection and distance sort; requirement coverage check; `npm run check`; log sections 3, 4 and 7; mark spec 7 done.
  Requirements: all.

## Requirement coverage

| Requirement | Task |
|---|---|
| R1, R3, R5, R6, R7 | 1 |
| R2, R4, R27 | 2 |
| R9, R10, R12, R20, R26 | 3 |
| R31 | 4, 8 |
| R11, R13, R14, R16 | 5 |
| R17 to R19, R22, R30, R33 | 6 |
| R8, R15, R21, R23 to R25 | 7 |
| R32 | 8 |
| R28, R29 | 2, 5, 6, 9 |
