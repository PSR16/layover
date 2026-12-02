# Requirements Document

Spec 4: Coordinator tools (demo scope).
Status: DRAFT, rescoped. No open questions: the user delegated every decision ("use your best judgement as a principal engineer"). Evidence IDs refer to `docs/research.md`. Requirement numbers start at R1 inside this spec and replace the earlier draft of R1 to R68. Requirements marked **[assumption]** have no direct evidence. Spec 1, 2 and 3 requirements are cited as "spec 3 R10".

## Introduction

Spec 3 gave volunteers something to claim. Nothing yet lets a coordinator see where a person is still needed, post a slot, or add patrols on a bad night. This spec adds those tools to the organization view (`#org`) and makes the app look finished for a hackathon demo: coverage gaps first, slot management, extra-patrol suggestions on nights rated high, a small people list with a Trained flag, and a visual polish pass.

This is a single-device demo. One device plays both roles. The org view and the volunteer view read and write the same `ClaimStore`, the same person store and a new local `SlotStore` (read by the volunteer view through `SlotSource`). A coordinator action therefore shows in the volunteer view on the same device at once, and in another tab of the same browser through the existing `storage` event. Sharing slots and claims between different devices is spec 5. This spec builds no pack, file or text exchange and no server.

## Scope

In: the `#org` layout; pure coverage-gap logic; slot create, edit, cancel and restore through `SlotStore`; extra-patrol suggestions on tonight when the night is rated `high`; a people list built from claims with a Trained flag; an explicit "Load demo claims" action; the night-wide reason split in both views; the spec 3 follow-up on repeated Details controls; a visual polish pass with hero screenshots; a demo script.

Out (spec 5 or later): any exchange between devices (slot packs, claims packs, over-claim notices across devices); slots or views for nights after tonight; roles, sign-in or access control; CSV export; route editing; finds, check-in and building history (spec 6); messages to volunteers.

## Glossary

- **App**: the Layover single-page web app.
- **Coordinator**: whoever uses `#org`. There is no sign-in and no role check in this demo.
- **Route, Slot, Claim, Person, Boarding pass, ClaimStore, SlotSource, Safety line, Route level**: as defined in spec 3.
- **Slot (extended)**: spec 3 shape plus optional `cancelledAt` and `updatedAt` (ISO instants). `source` may now be `sample`, `map` or `coordinator`. `createdBy` holds the creating person's ID for coordinator slots.
- **Cancelled slot**: a slot with `cancelledAt` set. It stays stored, cannot be claimed, and is ignored by open lists, fill counts and coverage gaps.
- **Night level**: the risk word the night panel shows for the chosen night (spec 1). It already includes carry-over from earlier nights (E4).
- **Patrol window**: the default dawn window for tonight, from 90 minutes before sunrise to 30 minutes after (spec 3 R5), in the city's time zone.
- **Claimed time**: the part of the patrol window during which at least one non-cancelled slot of the route has at least one claim.
- **Coverage gap**: one of three kinds for a route tonight. `no-slot`: a part of the patrol window with no non-cancelled slot posted. `no-volunteer`: a part of the patrol window inside a posted slot, with no claim on any slot of the route running then. `short`: a slot with at least one claim and fewer claims than `needed`.
- **Extra patrol**: a slot with `kind: 'surge'`, shown as "Extra patrol" (spec 3 R32).
- **Extra-patrol suggestion**: a proposal to post an extra patrol, made only tonight and only when the night level is `high`.
- **SlotStore**: the read and write interface for coordinator slots. `LocalSlotStore` is the only implementation.
- **Demo claims**: sample volunteers and their claims, loaded only by the coordinator's "Load demo claims" action, always labelled "Sample data".
- **Trained flag**: spec 3 definition. A yes or no value shown as the word "Trained". It gates nothing.
- **Staffing number**: a count of people or slots such as "1 of 2 filled" or "1 more needed". It is allowed. A bird count is not.

## Requirements

### A. The organization view

- **R1.** WHEN the hash is `#org`, THE App SHALL show, top to bottom: the night panel; "Coverage gaps"; "Routes" ranked, each with its slots; "People"; then the spec 2 places list and map, AND THE org view SHALL show at most one amber primary button, the first "Add slot" or "Post extra patrol" in reading order, with all other controls in the quiet style. (Supersedes spec 3 R46; `ux.md`: one primary action.)
- **R2.** WHILE a replay night is chosen, THE App SHALL rank and describe the routes under the "Replay night" label, SHALL show no gaps and no slot controls, and SHALL say "Slots are offered for tonight only." (Spec 3 R42.)
- **R3.** THE org view SHALL show, once, the line "Demo: this device is both coordinator and volunteer. Slots and claims are saved on this device." so no one expects another phone to see them.
- **R4.** THE org view SHALL give every state a reason and a next step: loading ("Loading slots."), no slots ("No slots posted tonight. Add one under a route."), no gaps ("Every route has a volunteer. Check the routes below for open places."), the patrol window ended ("Tonight's patrols have ended."), slots failed to load ("Could not load slots. Showing none. Retry."), and saved data damaged or storage blocked (the spec 3 R18 and R19 wording, for slots).

### B. Shared stores and types

- **R5.** THE App SHALL read and write coordinator slots through a `SlotStore` interface with `list(nightOf)`, `create`, `update`, `cancel`, `restore` and `subscribe`. Each change SHALL return `saved`, `invalid`, `duplicate`, `not-found`, `ended`, `has-claims` or `storage-failed`, and SHALL never throw.
- **R6.** `LocalSlotStore` SHALL keep slots in `localStorage` under a versioned key, SHALL write on every change, SHALL validate what it reads, SHALL notify subscribers after a change in this tab or another tab (`storage` event), and SHALL keep a memory copy while storage is blocked or full, saying "Slots are not saved on this device." Damaged saved data SHALL be discarded and the App SHALL say "Saved slots could not be read. Starting empty."
- **R7.** THE App SHALL expose `LocalSlotStore` through a `SlotSource` placed before the sample source in `SLOT_SOURCES`, so coordinator slots win a duplicate ID (spec 3 R4). WHEN a coordinator posts, edits, cancels or restores a slot, THE volunteer view on the same device SHALL show the change without a reload.
- **R8.** THE org view and the volunteer view SHALL read and write the same `ClaimStore` and the same person store instances from `AppContext`, so a claim made in one view is counted in the other at once.
- **R9.** THE spec 3 interface changes SHALL be limited to: `Slot` gains `cancelledAt` and `updatedAt`, the slot source type gains `coordinator`, and `ClaimResult` gains `cancelled`. IF a person claims a cancelled slot, THEN THE ClaimStore SHALL change nothing and return `cancelled`, THE App SHALL say "This slot was cancelled.", AND a boarding pass for a cancelled slot SHALL say "This patrol was cancelled." and keep its "Release slot" button.

### C. Coverage gaps

- **R10.** THE App SHALL compute coverage gaps with one pure function of the routes, the slots, the claims, the patrol window and the current time, and SHALL not compute gaps anywhere else.
- **R11.** THE gap function SHALL ignore cancelled slots, SHALL ignore any time before the current time, and SHALL return no gaps once the patrol window has ended.
- **R12.** THE gap function SHALL report each part of the patrol window outside a route's claimed time as `no-slot` or `no-volunteer` by whether a non-cancelled slot of that route overlaps it, SHALL report each slot with at least one claim and fewer than `needed` as `short` with the number still needed, and SHALL return intervals that are sorted, do not overlap one another and never overlap the claimed time of the same route.
- **R13.** THE App SHALL order gaps by route level (high first, not rated last), then earliest start, then route ID, using `rankRoutes`. The same input SHALL give the same order.
- **R14.** THE App SHALL show each gap as one departures-board row: the route name, the level word, the window in monospace and a plain sentence ("No slot posted", "No volunteer", "1 more needed"). WHERE the gap is `no-slot`, THE row SHALL carry an "Add slot" button with the route and interval prefilled. Without demo claims, THE org view SHALL still show real gaps from the sample slots.
- **R15.** WHEN slots or claims change, in this tab or another, THE gap list SHALL update without a reload.

### D. Slot management

- **R16.** WHEN a coordinator taps "Add slot" on a route or a gap, THE App SHALL show a form in place with labelled fields start time, end time and people needed, prefilled with the patrol window (or the gap interval) and 2 people **[assumption]**, and one "Post slot" button, and SHALL not use a dialog. THE App SHALL validate the slot with the spec 3 R2 rules, a window of 15 minutes to 4 hours, `needed` a whole number from 1 to 20, a window not already ended, and tonight only **[assumption]**. IF a rule fails, THEN THE form SHALL name the field and the rule in place and SHALL save nothing. THE App SHALL read clock times in the city's time zone and, WHERE a clock change skips or repeats a time, use the earlier instant. (Spec 3 R6.)
- **R17.** IF a new slot has the same route and window as a slot that is not cancelled, THEN THE App SHALL refuse it and say "This slot is already posted."
- **R18.** THE App SHALL allow `needed` to be raised at any time, SHALL refuse a `needed` lower than the number of claims on the slot ("3 people hold this slot. Choose 3 or more."), and SHALL refuse a change of start or end time on a slot with at least one claim ("People hold this slot. Cancel it and post a new one, or change the number needed.").
- **R19.** WHEN a coordinator taps "Cancel slot", THE App SHALL set `cancelledAt` at once without a dialog, show the slot as "Cancelled" with a "Restore slot" button in place, and move focus to that button. WHEN the coordinator taps "Restore slot", THE App SHALL clear `cancelledAt`. WHERE a cancelled slot holds claims, THE App SHALL keep the claims and say "2 people hold this slot. They see it as cancelled." (`ux.md`: reversible.)
- **R20.** THE App SHALL show edit and cancel controls only for the one selected slot, show a slot whose window has ended as "Ended" with no edit or cancel control, and give each per-slot control an accessible name that includes the route name and the window, so no two controls share a name. WHERE the volunteer view lists several open slots, THE Details controls SHALL be named by what they open or SHALL appear only on the first open slot. (Spec 3 Task 12 follow-up A.)
- **R21.** Creating, editing, cancelling or restoring a slot SHALL NOT add, change or remove any claim. THE App SHALL create each coordinator slot with `source: 'coordinator'`, `createdBy` set to the coordinator's person ID, `updatedAt` set to the current time and an ID from an injected generator that is unique across slots. Views SHALL NOT parse the ID.

### E. Extra patrols on the few high nights

- **R22.** THE App SHALL make extra-patrol suggestions with one pure function of the night level, the chosen night, the routes' levels and gaps, the existing slots and a config. WHEN the chosen night is tonight and the night level is `high`, THE function SHALL suggest one extra patrol for each route rated `high` that has a gap, in gap order, up to 3 **[assumption]**. OTHERWISE THE function SHALL return no suggestion. THE function SHALL use only the night level `high`, never the `elevated` weather floor. (Research rule 8; E5: a small share of nights causes most deaths.)
- **R23.** THE App SHALL show a suggestion as one line ("Tonight is rated high. Extra patrol for Lakefront south, 5:45 to 7:15.") with the night's reasons and one "Post extra patrol" button, and WHEN the coordinator taps it SHALL post a slot with `kind: 'surge'`, 2 people **[assumption]** and the patrol window in 1 tap, editable afterwards. WHILE the night uses sample data, THE App SHALL label each suggestion "Sample data". Suggestion text SHALL use only the words low, elevated or high, plain reasons and staffing numbers, and SHALL NOT present itself as a prediction of deaths or birds. (Research rule 9.)

### F. People and demo data

- **R24.** THE "People" section SHALL list each person who holds a claim tonight, with the name, "Trained" when set, and their slot lines. WHEN a coordinator toggles the Trained checkbox, THE App SHALL save the flag at once (the shared person store for this device's person, a roster record for demo people), show "Trained" wherever the person appears in both views, and offer no approval, no evidence field and no link to a group. THE flag SHALL NOT change which slots anyone can see or claim, and no copy SHALL describe it as permission to handle birds. Every name SHALL be set with `textContent` and limited to 40 characters. (User decision, spec 1; spec 3 R26, R28.)
- **R25.** WHEN a coordinator taps "Load demo claims", THE App SHALL add a few sample volunteers and claims for tonight's slots through the ClaimStore rules (capacity and overlap respected), label every one "Sample data", and change the button to "Clear demo claims". WHEN the coordinator taps "Clear demo claims", THE App SHALL release exactly the demo claims and remove the demo people, leaving every other claim untouched. Loading twice SHALL give the same state as loading once.

### G. Reasons, safety, accessibility and copy

- **R26.** THE App SHALL show the night-wide reasons once, in the night panel, and SHALL show on a route row only the reasons from that route's riskiest place that are not night-wide, in both views through one shared pure function. WHEN a route has no place-specific reason, THE row SHALL say "Rated from tonight's conditions." (Spec 3 Task 12 follow-up B.)
- **R27.** Every org view copy SHALL pass the spec 3 R47 scan: no verb touch, handle, pick up, catch, take or transport apart from the exact Safety line, and no copy that suggests an untrained person does any of these. WHERE the views show slot details, THE details SHALL show the Safety line unchanged. THE App SHALL show no bird count, casualty figure or other number except times, dates and staffing numbers, and SHALL show risk only as low, elevated or high. Sample data SHALL be labelled once in the section that holds it, and a record with no `source` SHALL count as sample.
- **R28.** Every interactive control SHALL be at least 44 by 44 px with at least 8 px between targets at 390 px and 1280 px, THE org view SHALL have no horizontal scroll from 320 px, SHALL be usable by keyboard (real labels, visible focus, focus moved after create, save, cancel, restore and load), SHALL announce results in a polite live region, and SHALL use no motion over 200 ms. THE App SHALL not use the name, logo or look of any existing group or inspiration product.

### H. Structure, polish and demo

- **R29.** THE coverage gaps, extra-patrol suggestions, slot rules (create, edit, cancel, restore, limits), demo seed and clear plan, people list and reason split SHALL be pure functions in `src/lib` with no DOM, `window`, storage or network, each with a matching test file. `LocalSlotStore`, the roster store and the views SHALL live in `src/store` and `src/views`. All existing tests SHALL keep passing, except the spec 3 test that pins "org view has no routes", which this spec replaces.
- **R30.** THE App SHALL get a visual polish pass that reviews the org and volunteer views at 390 px and 1280 px against `ux.md`: departures-board rows for gaps, one type scale, one amber primary per screen, no gradient, glow or emoji, the repeated Details labels, repeated route reasons and plain white Trained checkbox from spec 3 Task 12 fixed, and hero screenshots saved under `docs/screenshots/`. THE repository SHALL contain `docs/demo-script.md`, a 2 minute walkthrough: volunteer claim, coordinator gap, post extra patrol, volunteer sees it.

## Property-based tests (planned)

| Property | Requirement |
|---|---|
| Gap intervals for a route are sorted, disjoint, inside the patrol window and never overlap its claimed time | R12 |
| Gaps depend only on slots, claims and time, so the order of the input lists does not matter | R10, R13 |
| Gaps with a cancelled slot equal gaps without it | R11 |
| Adding a claim to a slot never creates a new gap; gaps never include time before `now` | R11, R12 |
| Suggestions are empty unless the night is tonight and rated `high`; never exceed 3; each is for a `high` route with a gap | R22 |
| Suggestion text holds only the words low, elevated or high and no bird or death numbers | R23, R27 |
| Create then cancel then restore leaves the slot as it was apart from `updatedAt` | R19 |
| Create, edit, cancel and restore never change the claim list | R21 |
| No accepted edit leaves `needed` below the claim count or moves the window of a claimed slot | R18 |
| Any slot the rules accept passes the spec 3 slot validator; a bad window or `needed` is refused | R16 |
| Local clock time entered, converted and formatted gives the same clock time, except where a clock change skips it | R16 |
| Saved slots round trip; parsing any text never throws; dropping an invalid slot leaves the valid ones unchanged | R6 |
| Load demo claims twice equals once; clear removes exactly the demo claims and no others | R25 |
| Any name appears as text, never as markup, at most 40 characters | R24 |
| Night-wide reasons never appear on a route row, and route plus night reasons cover all reasons | R26 |

## Scope cut

Dropped from the earlier draft (R1 to R68), because the demo runs on one device:

- Slot pack and claims pack (R40 to R54), the seen-claims store, claim staleness and the "Based on claims you imported" line (R18): spec 5 replaces them with a shared store.
- Next-two-nights slots, volunteer view for future nights and the carry-over and 2-in-14 notes (R19 for later nights, R37, R38): tonight only. The extra-patrol manual post on other nights (R36) is dropped with them.
- Cross-device "More people than places" notice (R53): one device cannot over-claim, since the ClaimStore enforces capacity.
- Roster that stays on the coordinator's device (R57): the Trained flag is the shared person store, plus a small roster record only for demo people.
- CSV export (R59, R60) and the lib import test (R67): out of demo scope; ESLint already limits `src/lib` imports.
- Access control question (R2 of the old draft) is covered by the single-device line in R3.

## Decided

Principal-engineer decisions, user delegated "use your best judgement".

- Demo scope: one device plays both roles. Org and volunteer views share `ClaimStore`, the person store and `SlotStore` (through `SlotSource`). Cross-device sharing is spec 5.
- Slots exist for tonight only. The night panel keeps its replay nights, which show no slots.
- Coverage gaps are computed in pure functions in `src/lib` and shown first under the night panel, ranked by risk.
- Extra patrols only tonight and only on `high` (research rule 8, E5), at most 3, one tap, never a death prediction. The `elevated` weather floor does not trigger them.
- Trained status is a flag with no approval flow (user decision, spec 1). Coordinators set it from a small people list built from claims.
- Cancel is a soft cancel with Restore and no dialog. Claims stay stored.
- "Load demo claims" is explicit, labelled sample data and reversible. Without it the org view still shows real gaps from the sample slots.
- Visual quality is part of this spec: a polish task, hero screenshots and a demo script.
- No per-night lit status input (user decision, spec 2 R30). Risk is shown only as low, elevated or high. Sample data is labelled. Controls are at least 44 px. Nothing suggests an untrained person touches a bird. No existing group is named or imitated. Routes stay data.

## Open questions

None. Every question was delegated and decided above.
