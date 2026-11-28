# Implementation Plan: Spec 3, Slots and the volunteer journey

## Overview

Status: DRAFT, not started. Format: `Task N. Title` then requirements, files, tests. Mark done with `[x]` and add the commit hash. One branch per task, `feat/spec3-task-NN-short-name`, cut from the latest `main` (or from the unmerged previous task branch, said in the log). Every task ends with `npm run check`, a `docs/kiro-log.md` entry and a branch check before each commit. UI tasks (8, 9, 10, 11) also save screenshots at 390 px and 1280 px under `docs/screenshots/` and check them against the list in `ux.md`.

## Tasks

### Phase 1: Pure logic and data

- [x] 1. Slot types, validation and windows. `patrol-types.ts` (types and the `ClaimStore` and `SlotSource` interfaces), `patrol-validate.ts` (`validateRoute`, `validateSlot`, `keepValid*` with drop counts), `config/slots.ts` (offsets of 90 min before and 30 min after sunrise, nights offered), `slot-windows.ts` (`slotWindow` from `getNightTimes`, `formatWindow` in the city time zone).
  Requirements: R2, R3, R5, R6. Tests: unit; property: dropping invalid records leaves valid ones unchanged (Property 10); windows end after they start in every season; clock text in the city zone under a different `TZ`; polar `RangeError` gives no window.
  Done on branch `feat/spec3-task-01-slot-types`: d1796ea (types), 7de08cd (windows and config), da5f162 (validation). `slotWindow` takes the offsets as an argument (see log).
- [x] 2. Sample routes, sample claims and the sample source. `data/routes.ts` (3 routes from the hotspots, with nearby places picked by hand from the ranked list for the 2023 news night; record the choice in the log), `data/sample-claims.ts`, `slot-merge.ts`, `api/slot-sources.ts` (`sampleSlotSource`, `SLOT_SOURCES`, `loadSlots` with `Promise.allSettled`, validation and merge).
  Requirements: R1, R3, R4, R5, R8, R33, R42. Tests: every route place exists in the extracts or matches a hotspot and each route has at least one scored place; slots only for tonight and two nights; none for replay nights; partly filled, full and surge slots exist; earlier source wins on a duplicate ID; one failing source does not block another; all records are `sample`.
  Done on branch `feat/spec3-task-02-sample-source`: 560dd16 (routes and sample claims), 8524f3d (slot merge), e047ab5 (sample source and `loadSlots`).
- [x] 3. Slot state and claim rules. `slot-state.ts` (`slotState`), `claim-rules.ts` (`applyClaim` with the check order ended, already holds, overlap, full; `applyRelease`).
  Requirements: R7, R10 to R15, R17. Tests: unit for each result; properties 1 to 5 in `claim-rules.property.test.ts` (capacity, idempotent claim, claim then release, release then undo, no overlapping holds, state independent of claim order and an ended slot never claimable). Mutation checks: capacity off, check order changed, overlap off.
  Done on branch `feat/spec3-task-03-claim-rules`: 9a20f15 (slot state), 2af82d0 (claim rules). `applyClaim` takes a `ClaimContext` (`now`, `slotsById`) as its last argument because of the four-parameter lint limit.
- [x] 4. Safety line, copy and people. `safety-line.ts` (`SAFETY_LINE`, `stripSafetyLine` by exact match), `patrol-copy.ts` (every sentence in the design's state table), `person.ts` (`validateName` 1 to 40 characters, `makePerson`, `nameLabel` with "Trained" only when set).
  Requirements: R16, R23 to R26, R28, R30, R43, R47. Tests: unit; the copy scan (no touch, handle, pick up, catch, take or transport outside the safety line, no banned words from `ux.md`); `stripSafetyLine` removes the exact line and nothing else, and leaves a paraphrase in place; property: names stay at most 40 characters and render as text (Property 9).
  Done on branch `feat/spec3-task-04-safety-copy-people`: 91205f3 (safety line, copy, wording scans), e95b7fb (person). The spec 2 scans in `places-section.dom.test.ts`, `volunteer-places.dom.test.ts` and `routes-data.test.ts` now call `stripSafetyLine` first. R11's fixed sentence "was just filled" contains the banned word "just", so the banned-word scan allows that one phrase.
- [x] 5. Route risk and ordering. `route-risk.ts` (`routeLevel`, `rankRoutes`). The level is the highest among scored places, `null` and "Not rated" when none are scored, reasons at most two, unknown places listed.
  Requirements: R29, R30, R31, R32, R33. Tests: unit with the real extract and the 2023 news night; properties: level equals the highest place level, removing a place never raises it, order independent of input order, levels never rise down the list (Property 7); copy limits (Property 8).
  Done on branch `feat/spec3-task-05-route-risk`: 6b01800 (route risk), e093b34 (tests). `routeLevel` takes an optional name lookup; `rankRoutes` takes a function for each entry's open window start.

### Phase 2: Storage and wiring

- [x] 6. Claim storage. `claim-serialize.ts`, `store/local-claim-store.ts` (versioned key, validation on read, memory fallback, `isPersistent`, `subscribe`, `storage` event, re-read before write), `createMemoryClaimStore`.
  Requirements: R9, R17 to R22. Tests: one shared suite run against both stores; round trip and damaged data never throw (Property 6); blocked and full storage keep working in memory; a `storage` event from another tab notifies subscribers; no `fetch` call anywhere in the store.
  Done on branch `feat/spec3-task-06-claim-store`: 34a3667 (serialize), 8683e81 (stores), 89e6c08 (tests). The store takes `sampleClaims` and `knownSlots` options; Task 7 should pass `knownSlots` (see log).
- [x] 7. Person store and app context. `store/person-store.ts`, `AppContext` gains optional `claimStore`, `personStore`, `loadSlots` and `now`, with local defaults set in `app.ts`. Existing view tests keep working with no change.
  Requirements: R22, R23, R27. Tests: person kept across reloads, damaged data replaced, no network; context defaults; all 721 earlier tests still pass.
  Done on branch `feat/spec3-task-07-person-store-context`: 2cd0cce (person store), 03ab7cc (context and app wiring). `createAppContext` in `app.ts` builds the context; `knownSlots` fills from each `loadSlots` call.

### Phase 3: Screens

- [x] 8. Routes section, read-only. `views/routes-section.ts` shows ranked routes with level word, reasons, slot rows without buttons, "Fully staffed" or "No slots posted", the "Sample data" label once, and "Show places" under each route using `mountPlacesSection` with the route's places. `volunteer-view.ts` mounts night panel, routes, credits. Decide and build the smallest next-night choice (design Risks 1) and log it.
  Requirements: R34, R35, R42 to R45, R33. Tests: DOM for every state in the design table that does not need a claim (loading, no slots, all full, all ended, source failed with Retry, replay night, route not rated); org view unchanged (R46). Screenshots at 390 and 1280 px.
  Done on branch `feat/spec3-task-08-routes-section`: 2907a19 (copy), 7e50e06 (route rows), 76188a5 (places filter), b84c465 (routes section). Next-night choice dropped: R43 now says "Check back later." (see log).
- [x] 9. Claim flow and boarding passes. `components/slot-row.ts`, `components/boarding-pass.ts`, `views/name-field.ts`, `views/passes-section.ts`. One tap to claim with a saved name, name step on the first claim, row redraws as claimed, focus on the pass, polite live region, first open slot amber and others quiet, refusal sentences for full, overlap and ended.
  Requirements: R9 to R14, R24, R34, R36 to R41, R47. Tests: DOM: first claim in 3 taps, repeat claim in 1, full slot refusal with refresh, overlap refusal naming the held slot, ended refusal, one amber button, passes ordered by start time, hostile name as text, safety line on every pass and in slot details. Screenshots at 390 and 1280 px.
  Done on branch `feat/spec3-task-09-claim-flow`: 288b3af, ec89b61, ff76c39, a3a0052, 2a13753, 07fbcb4.
- [x] 10. Release, undo and Details. "Release slot" with "Released. Undo" in place, undo that fails when the slot filled, `views/person-details.ts` (name, Trained flag, "Claims are saved on this device only."), storage notices (damaged data, not saved), view updates on another tab's change.
  Requirements: R15, R16, R19, R20, R21, R25, R27. Tests: DOM: release returns the slot to open in the same view, undo restores, undo refused after a fill, "Trained" shown only when set, notices appear, a `storage` event redraws the view, no `fetch` during any claim flow. Screenshots at 390 and 1280 px.
  Done on branch `feat/spec3-task-10-release-undo-details`: 384cc84, 3ef225d, 48a798f, c3cb0d1.
- [x] 11. Safety, accessibility and copy pass. Scan tests across the whole volunteer view with `stripSafetyLine` (exact-match exception) plus a test that every pass and slot detail holds `SAFETY_LINE` unchanged. Replace the old scan in `volunteer-places.dom.test.ts`. Check 44 px targets with 8 px gaps, no horizontal scroll at 320 px, keyboard order, focus after claim and release, reduced motion, copy against `ux.md`.
  Requirements: R30, R47 to R51. Tests: DOM and style tests; copy scan; number scan (Property 8). Screenshots at 390 and 1280 px, a one-handed run through the flow, and the machine-made list checked.
  Done on branch `feat/spec3-task-11-safety-a11y-pass`: ba85a7f, fba6c02, 444b74d, 100ffc0 (plus the log commit). Screenshots at 320, 390 and 1280 px; screen reader and real phone not run (see log).

### Phase 4: Close-out

- [x] 12. Review and log. Mutation checks by hand on capacity, check order, overlap, the exact-match strip, the ended check and the route-level maximum. Run `npm run check`. Update `structure.md` (new `src/store/`), `tech.md` if needed, and the log sections. Record what spec 5 and spec 4 must reuse.
  Requirements: all. Tests: full suite.
  Done on branch `docs/spec3-task-12-closeout`: d87dd7b (structure steering), b1bb14e (design reuse notes), plus the log commit. 26 mutants, all caught, no test added. Reuse notes and open weak spots are in design.md section 13. Follow-ups proposed (not built): name each slot's Details control, and show the night-wide reason once instead of on every route.

## Requirement coverage check

| Requirement | Task |
|---|---|
| R1 | 2 |
| R2 | 1 |
| R3 | 1, 2 |
| R4 | 2 |
| R5 | 1, 2 |
| R6 | 1 |
| R7 | 3 |
| R8 | 2 |
| R9 | 3, 6, 9 |
| R10 to R14 | 3, 9 |
| R15 | 3, 10 |
| R16 | 4, 10 |
| R17 | 3, 6 |
| R18, R19, R20 | 6, 10 |
| R21 | 6, 10 |
| R22 | 6, 7 |
| R23 | 4, 7 |
| R24 | 4, 9 |
| R25, R26 | 4, 10 |
| R27 | 7, 10 |
| R28 | 4, 9, 11 |
| R29 | 5 |
| R30 | 4, 5, 11 |
| R31, R32 | 5 |
| R33 | 2, 5, 8 |
| R34, R35 | 8, 9 |
| R36 to R41 | 9 |
| R42 | 2, 8 |
| R43 | 4, 8 |
| R44, R45 | 8 |
| R46 | 8, 11 |
| R47 | 4, 9, 11 |
| R48 to R51 | 11 |
| R52 | 1 to 5 (lint and the `lib` import test) |

## Notes

- The planned property tests (requirements table) are Properties 1 to 10 in `design.md`. Each is one `fast-check` test with at least 100 runs, placed in the task that builds the code.
- Task 8 depends on the next-night decision. If neither option fits the screen, the R43 next-night wording changes and that is logged as a spec change.
- Not in this spec: coordinator slot tools and surge creation (spec 4), shared claims (spec 5), finds and check-in (spec 6).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2", "3", "4"] },
    { "id": 2, "tasks": ["5", "6"] },
    { "id": 3, "tasks": ["7"] },
    { "id": 4, "tasks": ["8"] },
    { "id": 5, "tasks": ["9"] },
    { "id": 6, "tasks": ["10"] },
    { "id": 7, "tasks": ["11"] },
    { "id": 8, "tasks": ["12"] }
  ]
}
```
