# Requirements Document

Spec 4: Coordinator tools.
Status: DRAFT. 10 open questions, each with a proposed default (see the end). Evidence IDs refer to `docs/research.md`. Requirement numbers start at R1 inside this spec. Requirements marked **[assumption]** have no direct evidence and say so. Spec 1, 2 and 3 requirements are cited as "spec 3 R10". Requirements in groups F and G (slot packs and claims packs) depend on open question 1 and 2.

## Introduction

Spec 3 gave volunteers something to claim. Nothing yet lets a coordinator decide what is offered, see where a person is still needed, or add people to a night that is going to be bad. This spec adds those tools to the organization view (`#org`): routes ranked for the chosen night, coverage gaps (routes and time windows with no volunteer), slot management (create, edit, cancel, set the number of people needed), extra patrols on the few nights rated high, and a Trained flag a coordinator can set for a person.

There is no shared backend. Slots and claims are saved on the device that made them (spec 3 R21). A slot a coordinator creates on one phone does not reach a volunteer's phone by itself. This spec does not invent a server. It adds a write path behind a `SlotStore` interface, and two small file or text exchanges (a slot pack from coordinator to volunteer, a claims pack from volunteer to coordinator) so the tools work today. A shared store (spec 5) replaces the exchange by implementing the same interfaces.

## Scope

In: the `#org` layout (night panel, coverage gaps, ranked routes with their slots, people, then the spec 2 places list and map); pure coverage-gap logic; slot create, edit, cancel and restore through a `SlotStore`; extra-patrol suggestions on nights rated `high`; slot packs and claims packs; a coordinator roster with a Trained flag; a CSV export of the night's coverage; the carried-over spec 3 follow-ups that affect the org view.

Out (later specs): shared claims, accounts and sign-in (spec 5); finds logging, check-in and building history (spec 6); notifications and any message to a volunteer; route creation or editing (routes stay data); a forecast for nights after tonight; the user's own location; routes drawn on the map.

## Glossary

- **App**: the Layover single-page web app.
- **Coordinator**: a person using the `#org` view. There is no sign-in and no role check (open question 5).
- **Route, Slot, Claim, Person, Boarding pass, ClaimStore, SlotSource, Safety line, Route level**: as defined in spec 3.
- **Slot (extended)**: spec 3 shape plus optional `cancelledAt` and `updatedAt` (ISO instants). `source` may now be `sample`, `map` or `coordinator`. `createdBy` holds the creating person's ID for coordinator slots.
- **Cancelled slot**: a slot with `cancelledAt` set. It stays stored, cannot be claimed, and is ignored by open lists, fill counts and coverage gaps.
- **Night level**: the risk word the night panel shows for the chosen night (spec 1). It already includes carry-over from earlier nights (E4).
- **Patrol window**: the default dawn window for a night, from 90 minutes before sunrise to 30 minutes after (spec 3 R5), in the city's time zone.
- **Claimed time**: the part of the patrol window during which at least one non-cancelled slot of the route has at least one claim.
- **Coverage gap**: one of three kinds for a route on a night. `no-slot`: a part of the patrol window with no slot posted. `no-volunteer`: a part of the patrol window inside a posted slot, with no claim on any slot of the route running then. `short`: a slot with at least one claim and fewer claims than `needed`.
- **Extra patrol**: a slot with `kind: 'surge'`, shown as "Extra patrol" (spec 3 R32).
- **Extra-patrol suggestion**: a proposal to post an extra patrol, made only on a night rated `high`.
- **SlotStore**: the read and write interface for coordinator slots. `LocalSlotStore` is the only implementation in this spec.
- **Slot pack**: a versioned JSON text or file holding coordinator slots (including cancelled ones). A coordinator exports it; a volunteer or another coordinator imports it.
- **Claims pack**: a versioned JSON text or file holding one person's name, Trained flag and claims. A volunteer exports it; a coordinator imports it.
- **Seen claims**: claims imported from claims packs. They are kept apart from the ClaimStore and are never counted toward this device's own person.
- **Roster**: the people a coordinator knows on this device (from claims packs and sample people), each with a name and a Trained flag.
- **Trained flag**: spec 3 definition. A yes or no value shown as the word "Trained". It gates nothing.
- **Staffing number**: a count of people or slots such as "1 of 2 filled" or "1 more needed". It is allowed. A bird count is not.

## Requirements

### A. The organization view

- **R1.** WHEN the hash is `#org`, THE App SHALL show, top to bottom: the night panel; "Coverage gaps"; "Routes" ranked, each with its slots; "People"; then the spec 2 places list and map. The largest answer after the night is where a person is still needed. (Supersedes spec 3 R46.)
- **R2.** THE org view SHALL show once the line "Slots and claims are saved on this device. Share them with a slot pack." so no one expects another phone to see them. (open question 5)
- **R3.** WHILE a replay night is chosen, THE App SHALL rank and describe the routes with the "Replay night" label, SHALL show no gaps and no slot controls, and SHALL say "Slots are offered for tonight and the next two nights only." (Same as spec 3 R42.)
- **R4.** THE org view SHALL show at most one amber primary button: the first "Add slot" or "Post extra patrol" button in reading order. All other controls SHALL use the quiet style. (`ux.md`: one primary action)
- **R5.** THE App SHALL let a coordinator post a slot for a gap in 2 taps or fewer from loading `#org` ("Add slot" on the gap, then "Post slot"), raise the number needed in 2 taps, cancel a slot in 1 tap, and set a person's Trained flag in 1 tap. (`ux.md`: flows of 3 taps or fewer)
- **R6.** THE org view SHALL give every state a reason and a next step: loading ("Loading slots."), no slots ("No slots posted for this night. Add one under a route."), no gaps ("Every route has a volunteer. Check the routes below for open places."), slot source or store failed ("Could not load slots. Showing none. Retry."), and saved data damaged or storage blocked (the spec 3 R18 and R19 wording, for slots and for seen claims).

### B. Ranked routes

- **R7.** THE App SHALL rank routes on `#org` with `routeLevel` and `rankRoutes` from spec 3, so a route has one level in both views. Each row SHALL show the route name, the level word, one or two reasons, and its slot lines with "x of y filled". A route with no scored place SHALL show "Not rated" and sort last, never `low`.
- **R8.** THE App SHALL show the night-wide reasons once, in the night panel, and SHALL show on a route row only the reasons that come from that route's riskiest place and are not night-wide. WHEN a route has no place-specific reason, THE row SHALL say "Rated from tonight's conditions." (Carried over: spec 3 Task 12 follow-up B, the same night-wide reason on every route row.)
- **R9.** THE App SHALL show no number, bird count or casualty figure on a route, gap, slot or suggestion. (Product rule; research rule 9.)
- **R10.** WHEN a route, slot, claim or person comes from a sample source, THE org view SHALL label it "Sample data" once in the section that holds it. A record with no `source` SHALL be treated as `sample`. (Product rule; spec 1 R7.)

### C. Coverage gaps

- **R11.** THE App SHALL compute coverage gaps with one pure function of the routes, the slots, the claims, the patrol window and the current time, and SHALL not compute gaps anywhere else.
- **R12.** THE gap function SHALL ignore cancelled slots, and SHALL ignore any time before the current time. WHEN the whole patrol window has ended, THE gap list SHALL be empty and THE view SHALL say "Tonight's patrols have ended."
- **R13.** THE gap function SHALL report each `no-slot` or `no-volunteer` interval as a part of the patrol window outside the claimed time, classified by whether a non-cancelled slot of that route overlaps it, and SHALL report each slot with at least one claim and fewer than `needed` as `short` with the number still needed.
- **R14.** THE gap function SHALL return intervals that are sorted, do not overlap one another and never overlap the claimed time of the same route.
- **R15.** THE App SHALL order gaps by route level (high first, not rated last), then earliest start, then route ID, using `rankRoutes`. The same input SHALL give the same order.
- **R16.** THE App SHALL show each gap as one line: the route name, the level word, the window and a plain sentence ("No slot posted", "No volunteer", "1 more needed"). WHERE the gap is `no-slot`, THE line SHALL carry an "Add slot" button with the route, night and interval prefilled.
- **R17.** THE gap list SHALL update without a reload when slots, claims or seen claims change, including a change from another browser tab.
- **R18.** THE gap section SHALL state its basis in one line: "Based on claims saved on this device and claims you imported, last imported 5:10." WHERE no claims pack has been imported, THE line SHALL say so. Sample claims SHALL be labelled "Sample data". (Claims are local; see the Introduction and open question 2.)

### D. Slot management

- **R19.** WHEN a coordinator taps "Add slot" on a route for tonight or either of the next two nights, THE App SHALL show a form in place with labelled fields: start time, end time, people needed and kind, prefilled with the patrol window, 2 people **[assumption]** and `regular`, and one "Post slot" button. No dialog SHALL be used.
- **R20.** THE App SHALL validate a new or edited slot with the spec 3 R2 rules and with these limits **[assumption]**: a window of 15 minutes to 4 hours, `needed` a whole number from 1 to 20, a window not already ended, and a night among tonight and the next two. IF a rule fails, THEN THE form SHALL name the field and the rule in place and SHALL save nothing.
- **R21.** IF a new slot has the same route, night and window as a slot that is not cancelled, THEN THE App SHALL refuse it and say "This slot is already posted."
- **R22.** THE App SHALL create each coordinator slot with `source: 'coordinator'`, `createdBy` set to the coordinator's person ID, `updatedAt` set to the current time, and an ID from an injected generator that is unique across slots. Views SHALL NOT parse the ID.
- **R23.** THE App SHALL read start and end times as clock times in the city's time zone and store instants. IF a clock change skips or repeats a time, THEN THE App SHALL use the earlier instant. (Spec 3 R6.)
- **R24.** WHEN a coordinator selects a slot, THE App SHALL show its fields for editing in place with a "Save changes" button. Only the selected slot SHALL show edit controls, and the page SHALL have at most one selected slot. (Carried over: spec 3 Task 12 follow-up A, repeated "Details" controls that grow with every slot.) Each per-slot control SHALL have an accessible name that includes the route name and the window, so no two controls share a name.
- **R25.** THE App SHALL allow `needed` to be raised at any time, and SHALL refuse a `needed` lower than the number of claims known for the slot, saying "3 people hold this slot. Choose 3 or more."
- **R26.** IF a slot has at least one claim, THEN THE App SHALL refuse to change its start or end time and SHALL say "People hold this slot. Cancel it and post a new one, or change the number needed."
- **R27.** IF a slot window has ended, THEN THE App SHALL show it as "Ended" and offer no edit or cancel control.
- **R28.** WHEN a coordinator taps "Cancel slot", THE App SHALL set `cancelledAt` at once without a dialog, show the slot as "Cancelled" with a "Restore slot" button in place, and move focus to that button. WHEN the coordinator taps "Restore slot", THE App SHALL clear `cancelledAt`. (`ux.md`: reversible.)
- **R29.** WHERE a cancelled slot holds claims, THE App SHALL say in place "2 people hold this slot. They see it as cancelled after they import your slot pack." No message SHALL be sent.
- **R30.** IF a person claims a cancelled slot, THEN THE ClaimStore SHALL change nothing and return `cancelled`, and THE App SHALL say "This slot was cancelled." A boarding pass for a cancelled slot SHALL say "This patrol was cancelled." and keep its "Release slot" button.
- **R31.** Creating, editing, cancelling or restoring a slot SHALL NOT add, change or remove any claim.

### E. Extra patrols on the few high nights

- **R32.** THE App SHALL make extra-patrol suggestions with one pure function of the night level, the routes' levels and gaps, the existing slots and a config. WHEN the chosen night is tonight and the night level is `high`, THE function SHALL suggest one extra patrol for each route rated `high` that has a gap, in gap order, up to 3 per night **[assumption]**. OTHERWISE THE function SHALL return no suggestion. (Research rule 8; E5: a small share of nights causes most deaths.)
- **R33.** THE function SHALL use only the night level `high`. It SHALL NOT use the `elevated` floor that spec 1 adds for weather-only nights. (Spec 1 design, point 2 of open points.)
- **R34.** THE App SHALL show a suggestion as one line: "Tonight is rated high. Extra patrol for Lakefront south, 5:45 to 7:15." with the night's reasons and one "Post extra patrol" button. WHEN the coordinator taps it, THE App SHALL post a slot with `kind: 'surge'`, 2 people **[assumption]** and the patrol window, in 1 tap, and SHALL allow editing afterwards.
- **R35.** WHILE the night level rests on a sample migration level, THE App SHALL label each suggestion "Sample data" and say "Based on a sample migration level." (Spec 1 R29.)
- **R36.** WHERE a coordinator posts an extra patrol on a night not rated `high`, THE App SHALL allow it and SHALL say "Extra patrols are for nights rated high. This night is rated elevated." A night with no level SHALL say "This night has no rating yet."
- **R37.** WHEN a coordinator adds a slot for a night within 2 nights after tonight **[assumption]** and tonight is rated `high`, THE form SHALL say "Tonight is rated high. Risk can carry over for 2 to 3 nights. Check the forecast before posting." and SHALL show no level for that night. (E4: conditions 2 to 3 nights earlier mattered.)
- **R38.** WHEN a coordinator would post an extra patrol that makes more than 2 of the next 14 nights **[assumption]** carry an extra patrol, THE App SHALL say "Extra patrols work best on a few nights." and SHALL still post it. (E5: 15% of days caused half of seasonal deaths.)
- **R39.** THE App SHALL show a suggestion, extra patrol or note using only the words low, elevated or high, plain reasons and staffing numbers. THE App SHALL NOT present any of them as a prediction of deaths or birds. (Product rule; research rule 9.)

### F. Getting slots to volunteers

- **R40.** THE App SHALL read and write coordinator slots through a `SlotStore` interface with `list(nightOf)`, `create`, `update`, `cancel`, `restore` and `subscribe`. Each change SHALL return `saved`, `invalid`, `duplicate`, `not-found`, `ended`, `has-claims` or `storage-failed`, and never throw. Views SHALL NOT know which store is in use.
- **R41.** `LocalSlotStore` SHALL keep slots in `localStorage` under a versioned key, SHALL write on every change, SHALL validate what it reads, and SHALL keep a memory copy while storage is blocked or full, saying "Slots are not saved on this device." Damaged saved data SHALL be discarded and the App SHALL say "Saved slots could not be read. Starting empty."
- **R42.** THE App SHALL expose `LocalSlotStore` to the volunteer and org views through a `SlotSource` placed before the sample source in `SLOT_SOURCES`, so coordinator slots win a duplicate ID (spec 3 R4) and no view code changes.
- **R43.** WHEN a coordinator taps "Share slot pack", THE App SHALL offer "Download file" and "Copy text" for the coordinator slots of this device, cancelled ones included, and SHALL say "A pack is a copy. Volunteers see changes after they import a new pack." The App SHALL make no network request.
- **R44.** THE slot pack SHALL be JSON with a version, a creation time and the slots, and SHALL hold no person data beyond each slot's `createdBy` ID.
- **R45.** WHEN a person imports a slot pack by file or pasted text, THE App SHALL validate every slot, drop and count invalid ones, and say "Added 5 slots. Skipped 1 that could not be read." Any text, including damaged JSON, a wrong version or a text over 200 kB **[assumption]**, SHALL be refused or reduced without throwing.
- **R46.** WHEN a slot with the same ID is already saved, THE import SHALL keep the record with the later `updatedAt`, and on a tie SHALL keep the saved one. Importing the same pack twice SHALL give the same slots as importing it once, and importing two packs in either order SHALL give the same slots.
- **R47.** THE volunteer view SHALL offer slot pack import under its Details control, and the org view SHALL offer it in the Routes section. Imported slots SHALL be `coordinator` slots, not sample data, and SHALL show where they came from ("From a slot pack, 5:10").
- **R48.** Claims on an imported slot SHALL follow the spec 3 rules unchanged (`applyClaim` order, capacity, overlap), by the volunteer's own ClaimStore.
- **R49.** A shared store (spec 5) SHALL be able to replace `LocalSlotStore` by implementing `SlotStore`, and SHALL own capacity and ordering for its own data.

### G. Claims the coordinator can see

- **R50.** WHEN a volunteer opens "Share my claims" under Details, THE App SHALL show what the pack contains (display name, Trained flag, claim list) before offering "Download file" and "Copy text". The pack SHALL NOT include sample claims.
- **R51.** WHEN a coordinator imports a claims pack, THE App SHALL validate the person and each claim with the spec 3 rules, store them as seen claims, and add the person to the roster. A later pack from the same person ID SHALL replace that person's earlier seen claims. Importing the same pack twice SHALL give the same state as importing it once.
- **R52.** THE App SHALL merge this device's claims, seen claims and sample claims into one deduplicated list (one claim per slot and person) for counts and gaps, with a deterministic order.
- **R53.** IF the merged claims on a slot exceed `needed`, THEN THE App SHALL show "More people than places: 3 for 2." and a "Raise to 3" button, and SHALL remove no claim. (Local stores enforce capacity per device only, spec 3 R10, so two phones can claim the last place.)
- **R54.** WHERE a claims pack is more than 12 hours old **[assumption]**, THE App SHALL say "This list may be out of date." next to that person's claims. A coordinator SHALL be able to remove a person's seen claims, with an Undo.

### H. People and the Trained flag

- **R55.** THE "People" section SHALL list each roster person with the name, "Trained" when set, and the person's claims for the chosen night as slot lines. Every name SHALL be set with `textContent` or escaped and limited to 40 characters. (Spec 1 R5; spec 3 R28.)
- **R56.** WHEN a coordinator toggles the Trained checkbox for a person, THE App SHALL save the flag at once in the roster and show "Trained" wherever that person appears in the org view. There SHALL be no approval, no evidence field and no link to a group. (User decision, spec 1.)
- **R57.** THE Trained flag SHALL NOT change which slots a person can see or claim, and no copy SHALL describe it as permission to handle birds. WHERE a roster flag and a pack's self-declared flag differ, THE org view SHALL show the roster flag. THE roster flag SHALL stay on the coordinator's device (open question 3).
- **R58.** Sample people SHALL be shown read-only with "Sample data".

### I. Export

- **R59.** WHEN a coordinator taps "Export coverage", THE App SHALL offer a CSV file for the chosen night with one row per slot and one row per gap and the columns night of, route ID, route name, building IDs, kind, starts at, ends at, needed, claimed, status, risk word and source. The file SHALL hold no person name or person ID. (Spec 6 R22, R23.)
- **R60.** THE CSV writer SHALL follow RFC 4180 quoting and SHALL prefix any cell that begins with `=`, `+`, `-` or `@` with an apostrophe so a spreadsheet does not run it. A test-only CSV reader SHALL read back what the writer wrote.

### J. Safety, accessibility and copy

- **R61.** Every org view copy SHALL pass the spec 3 R47 scan: no verb touch, handle, pick up, catch, take or transport, and no copy that suggests an untrained person does any of these, apart from the exact Safety line. WHERE the org view shows slot details, THE details SHALL show the Safety line unchanged.
- **R62.** Every interactive control (Add slot, Post slot, Save changes, Cancel slot, Restore slot, Post extra patrol, Raise, Share, Import, Export, Trained checkbox, Remove, Undo, Retry, fields and steppers) SHALL be at least 44 by 44 px with at least 8 px between targets, at 390 px and at 1280 px.
- **R63.** THE org view SHALL have no horizontal scroll from 320 px, SHALL be usable by keyboard and screen reader (real labels, visible focus, focus moved after create, save, cancel, restore and import, a polite live region for results), and SHALL use no motion over 200 ms.
- **R64.** Visible text SHALL follow `ux.md`: buttons are verbs in sentence case, no placeholder copy, no banned words, at most two status labels visible by default, and digits only in times, dates, staffing numbers and "x of y filled".
- **R65.** THE App SHALL NOT use the name, logo or look of any existing group or inspiration product. (Product rule.)

### K. Structure and spec 3 changes

- **R66.** THE coverage gaps, extra-patrol suggestions, slot rules (create, edit, cancel, restore, limits), slot pack and claims pack parse and serialize, seen-claims merge, roster rules, reason split and CSV writer SHALL be pure functions in `src/lib` with no DOM, `window`, storage or network, each with a matching test file. `LocalSlotStore`, the seen-claims store, the roster store and the views SHALL live outside `src/lib`.
- **R67.** A test SHALL fail when a file under `src/lib` imports from outside `src/lib` or uses `document`, `window`, `fetch` or `localStorage`. (Carried over: spec 3 R52 had only ESLint rules behind it.)
- **R68.** THE spec 3 interface changes SHALL be limited to: `Slot` gains `cancelledAt` and `updatedAt`, `PatrolSource` gains `coordinator`, and `ClaimResult` gains `cancelled`. All 1,111 existing tests SHALL keep passing, except the spec 3 test that pins "org view has no routes", which this spec replaces.

## Property-based tests (planned)

| Property | Requirement |
|---|---|
| Gap intervals for a route are sorted, disjoint, inside the patrol window and never overlap its claimed time | R13, R14 |
| Gaps depend only on slots, claims and time, so the order of the input lists does not matter | R11, R15 |
| Cancelled slots never change the gaps: gaps with a cancelled slot equal gaps without it | R12 |
| Adding a claim to a slot never creates a new gap, and removing a cancelled slot's claims changes nothing | R13 |
| Gaps never include time before `now` | R12 |
| Extra-patrol suggestions are empty unless the night level is `high` and the night is tonight; never exceed the cap; each is for a `high` route with a gap | R32, R33 |
| Suggestion and note text contains only the risk words low, elevated or high and no bird or death numbers | R9, R39 |
| Creating a slot then cancelling then restoring leaves the slot as it was (apart from `updatedAt`) | R28 |
| Create, edit, cancel and restore never change the claim list | R31 |
| No accepted edit leaves `needed` below the known claim count, and no accepted edit changes the window of a claimed slot | R25, R26 |
| Any slot the rules accept passes the spec 3 slot validator; any slot with a bad window or `needed` is refused | R20 |
| Local time entered then converted then formatted gives the same clock time, except where a clock change skips it | R23 |
| Slot pack round trip: serialize then parse gives the same slots; parsing any text never throws | R44, R45 |
| Importing a pack twice equals once; importing two packs in either order gives the same slots | R46 |
| Dropping any invalid slot from a pack leaves the valid ones unchanged | R45 |
| Claims pack round trip, and importing the same pack twice equals once | R51 |
| Merged claims have at most one claim per slot and person, whatever the input order | R52 |
| A roster flag change never changes which claims or slots exist | R56, R57 |
| Any name appears as text, never as markup, at most 40 characters | R55 |
| CSV write then read gives the same rows; no cell starts with `=`, `+`, `-` or `@` unquoted by an apostrophe; no row holds a name or person ID | R59, R60 |
| Route reason split: night-wide reasons never appear on a route row, and route plus night reasons cover all reasons | R8 |

## Decided

- Coverage gaps are computed from slots and claims in pure functions in `src/lib` (user constraint).
- Trained status is a flag with no approval flow, no evidence and no gating (user decision, spec 1; spec 3 R26).
- No per-night lit status input (user decision, spec 2 R30).
- Extra patrols concentrate on nights rated `high` (research rule 8, E5) and are never presented as a prediction of deaths (research rule 9). Spec 1 already decided that surge uses `high` only, not the `elevated` floor.
- Risk is shown only as low, elevated or high with plain reasons. Sample data is labelled. Controls are at least 44 px. Nothing suggests an untrained person touches a bird. No existing group is named or imitated.
- No backend is invented. Claims and slots stay on the device that made them behind `ClaimStore`, `SlotSource` and the new `SlotStore`, until spec 5.
- Spec 3 interfaces are reused, not rebuilt: `applyClaim` order, `routeLevel`, `rankRoutes`, `SAFETY_LINE`, sample labelling, and `AppContext` injection (spec 3 design section 13).
- Out of scope from the spec 3 follow-up list: the Trained checkbox look on the volunteer view; the `Details` label on the volunteer view (the org view fix is R24); the volunteer dataset credit pin (spec 3 R45); the "look of an inspiration product" check (spec 3 R51); CI measurement of the 8 px gap and 320 px scroll (R62 and R63 are checked in a browser run and logged, as in spec 3 Task 11); a real screen reader, phone and on-screen keyboard run (still not verified); cross-tab write races in `localStorage`.

## Open questions

Each has a proposed default. If you answer "defaults are fine", the defaults become Decided.

1. **How do coordinator slots reach volunteers without a backend?** Default: a slot pack. The coordinator taps "Share slot pack" and sends a file or copied text by any channel they already use. The volunteer imports it under Details (R40 to R49). The other option is to leave slots on the coordinator's device until spec 5, which makes the tools demo-only. This is the one question that changes the most.
2. **How does the coordinator see claims made on volunteers' phones?** Default: a claims pack from each volunteer, imported by the coordinator (R50 to R54). It carries a name, the Trained flag and claims, shown to the volunteer before sharing. Without it, gaps and the People list show only this device and sample claims, and the gap section would say so (R18). Dropping it moves "who holds what" to spec 5.
3. **Does a coordinator's Trained flag reach the person's phone?** Default: no. It is stored on the coordinator's device and shown there (R57). The person's own flag stays self-declared. Syncing waits for spec 5.
4. **Can volunteers see slots for the next two nights?** Default: yes, listed with no risk word and the line "No forecast for this night yet." The night panel has no forecast for later nights (spec 3 design risk 1), so without this a coordinator's slot for tomorrow is never seen. The cost is a night choice in the night selector, which needs a design decision. The alternative is slots for tonight only.
5. **Who may use `#org`?** Default: anyone who opens it on their own device. There is no sign-in and no role check, and the view says slots are saved on this device (R2). Access control needs accounts, which belong to spec 5.
6. **Slot limits.** Default: a window of 15 minutes to 4 hours, 1 to 20 people, nights from tonight to two nights ahead, and a refusal of an exact duplicate (R20, R21). All are assumptions and live in one config file.
7. **Extra-patrol rules.** Default: suggestions only on tonight when the night level is `high`, at most 3 per night, one per `high` route with a gap, and a soft note beyond 2 nights in 14 (R32 to R38). Posting by hand on other nights is allowed with a note.
8. **Does the volunteer view get the same reason split?** Default: yes. The split is one shared function, so the volunteer routes also show night-wide reasons once (R8). This changes volunteer copy and needs new screenshots.
9. **Do routes stay as data?** Default: yes. No route editor in this spec. A real group's routes arrive through the same `Route` shape later (spec 3 Decided 3).
10. **Cancelling a slot that people hold.** Default: soft cancel with Restore, no confirmation dialog, and a line saying holders see it after importing a new pack (R28, R29). Claims stay stored. The alternative is to refuse cancelling while people hold the slot.
