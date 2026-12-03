# Implementation Plan: Spec 4, Coordinator tools (demo scope)

## Overview

Status: DRAFT, not started. Format: `Task N. Title`, then requirements, files, tests. Mark done with `[x]` and add the commit hash. One branch per task, `feat/spec4-task-NN-short-name`, cut from the latest `main` (or from the unmerged previous task branch, said in the log). Every task ends with `npm run check`, a `docs/kiro-log.md` entry and a branch check before each commit. UI tasks (5 to 8, 10) also save screenshots at 390 px and 1280 px under `docs/screenshots/` and check them against `ux.md`. This is a single-device demo: no pack, file or network exchange. Cross-device sharing is spec 5.

## Tasks

### Phase 1: Types, rules and stores

- [x] 1. Slot types, slot rules and saved-slot format. Extend `patrol-types.ts` (`cancelledAt`, `updatedAt`, source `coordinator`, `ClaimResult` `cancelled`, `SlotStore`, `SlotDraft`, `SlotChange`), add `config/coordinator.ts` (limits), `slot-rules.ts` (`validateNewSlot`, `applyEdit`, `applyCancel`, `applyRestore`, `clockToInstant`), `slot-serialize.ts`. `applyClaim` and `slotState` return `cancelled` and not open for a cancelled slot, and `patrol-copy.ts` gains the sentences.
  - Done on branch `feat/spec4-task-01-slot-rules` (commits 174bace, 7c3e55d, 5f393e9, e961766, 910965b).
  - Requirements: R5, R6, R9, R16 to R19, R21. Tests: unit for every refusal and its copy; properties 6, 7, 8, 9 in `slot-rules.property.test.ts` and `slot-serialize.property.test.ts`; claim on a cancelled slot changes nothing; clock change picks the earlier instant; all earlier tests still pass.
- [x] 2. LocalSlotStore, coordinator source and context. `store/local-slot-store.ts` (versioned key, validation on read, memory fallback, `isPersistent`, `subscribe`, `storage` event, injected `newId` and `countClaims`), `createCoordinatorSlotSource` first in `SLOT_SOURCES`, `AppContext` gains `slotStore` and `newId`, `app.ts` builds one `ClaimStore`, person store and `SlotStore` and passes the same instances to both views.
  - Done on branch `feat/spec4-task-02-local-slot-store` (commits 0f8e7bf, faba241, plus the log and task-file commit).
  - Requirements: R5 to R8, R21. Tests: one shared suite against a memory store and `LocalSlotStore` with a fake storage; damaged and blocked storage; a `storage` event notifies; coordinator slot wins a duplicate ID; the volunteer view redraws when the store changes (DOM); no `fetch`.

### Phase 2: Gaps, suggestions and demo plan (pure logic)

- [x] 3. Coverage gaps and reason split. `coverage-gaps.ts` (`computeGaps`, `orderGaps` using `rankRoutes`) and `reason-split.ts`.
  - Done on branch `feat/spec4-task-03-coverage-gaps` (commits c7d348e, f630887, 0d4ed45, 25a0609).
  - Requirements: R10 to R13, R26. Tests: unit with the real sample slots and routes, with and without claims; the patrol window ended; slots straddling `now`; properties 1, 2, 3 in `coverage-gaps.property.test.ts` and property 12 in `reason-split.property.test.ts`.
- [x] 4. Extra-patrol suggestions, people list and demo plan. `surge-suggestions.ts` (`suggestSurge`, `suggestionText`), `people-list.ts`, `demo-seed.ts` (`DEMO_PEOPLE`, `planDemoClaims`, `planDemoClear`), `store/roster-store.ts`.
  - Done on branch `feat/spec4-task-04-surge-people-demo` (commits 77b9e69, a2ae3e0, d6c1685, b1e4153, plus the log and task-file commit).
  - Requirements: R22 to R25. Tests: unit (not tonight, `elevated` night, `high` night with 1, 3 and 5 routes with gaps, existing surge slot skipped); properties 4, 5, 10, 11; roster round trip and damaged data; plan never exceeds capacity or overlap.

### Phase 3: Screens

- [x] 5. Org layout and the gaps section. `org-view.ts` reorders (night panel, gaps, routes, People, places and map), `gaps-section.ts`, `components/gap-row.ts` (board row, "Add slot" on `no-slot` gaps, states from R4), the demo line (R3), replay night state (R2), live update on store changes.
  - Done on branch `feat/spec4-task-05-org-gaps`, cut from `chore/eslint-ignore-worktrees` (commits f34a412 chore, e02e741, a090123, d5035d2, 7d5593a, 86ac931). Routes and People sections come in Tasks 6 and 7; "Add slot" posts at once until the Task 6 form.
  - Requirements: R1 to R4, R10 to R15. Tests: DOM for section order, one amber primary, each state, gap rows ordered by risk, a gap disappearing after a claim in the volunteer view, replay night shows no gaps. Screenshots at 390 and 1280 px.
- [x] 6. Slot management. `org-routes-section.ts` (ranked routes with slot lines and "x of y filled"), `components/slot-editor.ts` (add form prefilled from the gap or window, field errors, duplicate, raise needed, refuse lower needed and time change on a held slot, cancel with Restore and focus, one selected slot, ended slots read-only, unique accessible names), wired to `SlotStore`.
  - Done on branch `feat/spec4-task-06-slot-management` (commits d030877, 62fbb8f, plus the log and task-file commit). Added `SlotStore.adopt` so sample slots can be cancelled.
  - Requirements: R16 to R21. Tests: DOM for Add slot in 2 taps from a gap, every refusal sentence, cancel then restore, claims unchanged, a new slot visible in the volunteer view on the same device, hostile route and person text as text. Screenshots at 390 and 1280 px.
- [x] 7. Extra patrol, People and demo claims. `components/surge-line.ts` ("Post extra patrol" in 1 tap, sample label), `people-section.ts` with `components/person-row.ts` (Trained checkbox writes the person store or the roster, slot lines), "Load demo claims" and "Clear demo claims".
  - Done on branch `feat/spec4-task-07-surge-people-demo` (commits add4796, da2feca, 8befeaf, ca091b1, plus the log commits).
  - Requirements: R22 to R25. Tests: DOM for no suggestion on a low night, a suggestion on a `high` night set through the sample migration level picker (check this path first and log it), one tap posts a surge slot that appears in the volunteer view, load twice equals once, clear leaves real claims, gaps shrink after load, Trained shown in both views, names as text, no death or bird numbers. Screenshots at 390 and 1280 px with demo claims loaded and cleared.
- [x] 8. Volunteer view changes. Shared `splitReasons` on route rows (night-wide reasons once on the night panel), Details controls named by what they open and the visible word on the first open slot only, cancelled slot and boarding pass wording, the volunteer view reacting to coordinator changes on the same device and across tabs.
  - Done on branch `feat/spec4-task-08-volunteer-changes` (commits d65ff21, db6c384, 7914ac4, d36f184, 88bf501, 5c2834c, plus the log commit). A cancelled pass has no Release button (user instruction; R9 says it keeps one).
  - Requirements: R7, R9, R20, R26. Tests: DOM for no repeated reason sentence across rows, unique Details names, cancelled slot not claimable, cancelled pass keeps Release slot; update the spec 3 tests that count Details buttons and the old "org view has no routes" test and log each change. Screenshots at 390 and 1280 px.

### Phase 4: Quality, polish and demo

- [x] 9. Safety, accessibility and copy pass. Scan tests across the org view with `stripSafetyLine`, Safety line unchanged in slot details, 44 px targets with 8 px gaps at 390 and 1280 px, no horizontal scroll at 320 px, keyboard order, focus after add, save, cancel, restore and load, polite live region, copy against `ux.md`, no existing group or product names, no numbers except times and staffing.
  - Done on branch `feat/spec4-task-09-org-safety-a11y` (commits ad58992 fix, 889b331 tests, 5a6f789 test, plus the log and task-file commit). Real-browser check at 320, 390 and 1280 px; see the log for what was not verified.
  - Requirements: R27, R28. Tests: DOM and style tests; copy scan; number scan (property 5). Screenshots at 320, 390 and 1280 px.
- [x] 10. Visual polish and hero screenshots. Review the org and volunteer views at 390 and 1280 px against `ux.md`; departures-board gap rows, one type scale, one amber primary per screen, thin dividers instead of cards, the Trained checkbox restyled as a 44 px labelled control, repeated Details labels and route reasons gone, no gradient, glow or emoji; save hero screenshots `docs/screenshots/hero-org-gaps-390px.png`, `hero-org-gaps-1280px.png`, `hero-volunteer-390px.png`, `hero-volunteer-1280px.png` and a before and after pair for the gap rows.
  - Done on branch `feat/spec4-task-10-visual-polish` (commits 625498f, dd5aac9, 6eeccb1, 1412120, 213497e, plus the screenshots and log commit). See the log for the check list and weak spots.
  - Requirements: R30. Tests: style tests (tokens only, no gradient, 44 px), the "signs a screen looks machine-made" list checked and recorded in the log.
- [x] 11. Demo script. If `docs/demo-script.md` does not exist, write it: a 2 minute walkthrough (volunteer claims a slot, coordinator sees the gap shrink, set the night to high with the sample level, post an extra patrol, volunteer sees it), with the exact taps, what to say, which screenshot to show and a reset step. Add a link in `README.md`. Check the script by running every step in a browser at 390 px.
  - Done on branch `docs/spec4-task-11-demo-script` (commits 8d90fc5, ce5c1eb, 410ec79, plus the log commit). Steps run in Playwright at 390 px; see the log for what differed.
  - Requirements: R30. Tests: none (document); steps verified by a Playwright run recorded in the log.

### Phase 5: Close-out

- [x] 12. Review and log. Mutation checks by hand: cancelled slots counted in gaps, the past not clipped, suggestion gate widened to `elevated`, cap removed, needed-below-claims check removed, time change allowed with claims, restore not clearing `cancelledAt`, demo clear removing every claim, reason split keeping night reasons. Run `npm run check`. Update `structure.md` (store files), `tech.md` if needed, the log sections, and record what spec 5 must reuse (`SlotStore`, `ClaimStore`, `computeGaps`, `suggestSurge`).
  - Done on branch `fix/spec4-task-12-closeout` (commits 98f9bd1 fix, ffe2753 docs, b80433b docs, d69f7e0 and 80ddca1 docs, plus the log commit). Added a sample fall season for the rough level; 12 closeout mutation checks all caught. See the log for notes on R4, R9, R30.
  - Requirements: all. Tests: full suite.

## Requirement coverage check

| Requirement | Task |
|---|---|
| R1 to R4 | 5, 9 |
| R5, R6 | 1, 2 |
| R7 | 2, 8 |
| R8 | 2 |
| R9 | 1, 8 |
| R10 to R13 | 3, 5 |
| R14, R15 | 5 |
| R16 to R19 | 1, 6 |
| R20 | 6, 8 |
| R21 | 1, 2, 6 |
| R22 | 4, 7 |
| R23 | 4, 7 |
| R24, R25 | 4, 7 |
| R26 | 3, 8 |
| R27, R28 | 9 |
| R29 | 1 to 4, 12 |
| R30 | 10, 11 |

## Notes

- The property tests (design, Properties 1 to 12) are each one `fast-check` test with at least 100 runs, placed in the task that builds the code.
- Task 7 depends on being able to set tonight to `high` with the sample migration level. If the picker does not offer it for tonight, log it and add the smallest control that does, labelled sample data.
- Not in this spec: any exchange between devices, slots for later nights, roles, CSV export (spec 5 or later).
- Tasks marked with `*` are not used in this plan; tests are part of each task.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2", "3"] },
    { "id": 2, "tasks": ["4"] },
    { "id": 3, "tasks": ["5"] },
    { "id": 4, "tasks": ["6"] },
    { "id": 5, "tasks": ["7"] },
    { "id": 6, "tasks": ["8"] },
    { "id": 7, "tasks": ["9"] },
    { "id": 8, "tasks": ["10"] },
    { "id": 9, "tasks": ["11"] },
    { "id": 10, "tasks": ["12"] }
  ]
}
```
