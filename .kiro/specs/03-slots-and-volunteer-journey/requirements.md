# Requirements Document

Spec 3: Slots and the volunteer journey.

Status: DRAFT for review. Evidence IDs refer to `docs/research.md`. Requirement numbers start at R1 inside this spec. Requirements marked **[assumption]** have no direct evidence and say so. Spec 1 and spec 2 requirements are cited as "spec 1 R7" and "spec 2 R14".

## Introduction

Spec 1 can rate a night and spec 2 can rate and list places. Neither gives a volunteer anything to do. This spec adds the thing a volunteer came for: a patrol shift that still needs a person is offered, and the volunteer claims it in one tap, like claiming surplus food in a rescue app. A claimed slot becomes a boarding pass. The volunteer can release it, and the slot goes back to open.

The first version is local-first. Claims live on the device, behind a `ClaimStore` interface, so a shared store (spec 5) can replace it without touching the views. This is the same seam idea as `BuildingSource` in spec 2.

## Scope

In: sample patrol routes, claimable slots for tonight and the next two nights, claim and release with capacity rules, a local claim store behind an interface, a person with a display name and a `trained` flag, route and slot risk through the spec 1 and spec 2 engine, and the volunteer view: tonight's routes, open slots and my boarding passes.

Out (later specs): coordinator tools, creating or editing slots, coverage gaps and surge-slot creation (spec 4); shared claims across devices and accounts (spec 5); finds logging, check-in and building history (spec 6); notifications; routes drawn on the map; the user's own location.

Room left for later: slots and claims carry the fields spec 4 needs (creator, kind, needed count, claim time), and the slot list comes through a `SlotSource` interface so coordinator-made slots can be added without changing the volunteer view.

## Glossary

- **App**: the Layover single-page web app.
- **Route**: a named, ordered list of places (spec 2 hotspot or building IDs) walked in one patrol. Shape: `{ id, name, placeIds, source }`. Routes in this spec are sample data.
- **Slot**: one patrol shift on one route on one night. Shape: `{ id, routeId, nightOf, startsAt, endsAt, needed, kind, source, createdBy? }`. `nightOf` is the date the night started (spec 6 R5). `kind` is `regular` or `surge`.
- **Needed**: how many people the slot wants, 1 or more.
- **Claim**: one person holding one place in one slot. Shape: `{ slotId, personId, claimedAt }`.
- **Open slot**: a slot with fewer claims than `needed` whose window has not ended.
- **Boarding pass**: the screen element for a slot the current person has claimed.
- **Person**: the user of this device. Shape: `{ id, displayName, trained }`. There are no accounts and no login in this spec.
- **Trained flag**: a yes or no value on a person that the interface shows as the word "Trained" next to the name. It gates nothing. (Decided in spec 1: no approval flow.)
- **ClaimStore**: the interface through which claims are read and changed. `LocalClaimStore` is the only implementation in this spec.
- **SlotSource**: the interface through which slots are loaded for a night. The sample source is the only implementation in this spec.
- **Route level**: the highest risk level among the places on a route for the chosen night, with reasons.
- **Night panel**: the existing spec 1 panel that shows the chosen night and its risk word.
- **Replay night**: a past night chosen in the night panel (spec 1 R26).

## Requirements

### A. Routes and slots

- **R1.** The App SHALL hold at least 3 sample routes as plain data in `src/data/`, each with a name, an ordered list of place IDs that exist in the spec 2 extract or hotspot list, and `source: 'sample'`. Route names SHALL be descriptive of the area (for example "Lakefront south") and SHALL NOT use the name of any existing group. (Product rule)
- **R2.** The App SHALL validate each route and each slot on load. A record with a missing ID, an unknown `routeId`, a window where `endsAt` is not after `startsAt`, or a `needed` that is not a whole number of at least 1 SHALL be dropped and counted, not shown. (Same approach as spec 2 R14.)
- **R3.** The App SHALL load slots only through a `SlotSource` interface: `load(nightOf) -> Promise<{ slots, savedOn }>`. Adding a source SHALL need no change to the views, the claim logic or the ranking, only a new module and an entry in a source list. (Same approach as spec 2 R31 and R33.)
- **R4.** WHEN two sources give a slot with the same ID, the App SHALL keep the one from the earlier source in the list. **[assumption]**
- **R5.** The sample source SHALL offer slots for tonight and the next two nights, on each sample route, with windows around sunrise computed from the city's sunrise time **[assumption]** (for example 90 minutes before sunrise to 30 minutes after). Dawn patrols follow the sun, and sunrise moves by about two hours across the migration seasons.
- **R6.** Every slot and route time SHALL be shown in the city's time zone (spec 1 R8), as a 24-hour or 12-hour clock matching the device setting, and SHALL be computed from instants, not from strings.
- **R7.** The App SHALL derive each slot's state from its claims and the clock: `open` (room left, window not ended), `full` (no room left), or `ended` (window ended). Derived state SHALL be a pure function of the slot, its claims and the current time.
- **R8.** The sample data SHALL include at least one slot that is already partly filled, one that is full and one with `kind: 'surge'`, so every state can be seen. These claims SHALL be labelled as sample (R33).

### B. Claims

- **R9.** All claim reads and changes SHALL go through a `ClaimStore` interface with `list(nightOf)`, `claim(slotId, person)` and `release(slotId, personId)`. Each change SHALL return one of `claimed`, `released`, `full`, `ended`, `overlap`, `unknown-slot` or `storage-failed`, never throw.
- **R10.** WHEN a person claims a slot with room, THE ClaimStore SHALL add exactly one claim for that person, and the number of claims on a slot SHALL never exceed `needed`.
- **R11.** IF a person claims a slot that is full, THEN the App SHALL change nothing, SHALL refresh the slot list, and SHALL say "This slot was just filled. Pick another."
- **R12.** IF a person claims a slot they already hold, THEN THE ClaimStore SHALL keep one claim (claiming twice is the same as claiming once).
- **R13.** IF a person claims a slot whose window overlaps a slot they already hold, THEN the App SHALL refuse the claim and SHALL name the slot they hold ("You already have Lakefront south, 5:45 to 7:15."). **[assumption]**
- **R14.** IF a person claims a slot whose window has ended, THEN the App SHALL refuse the claim and SHALL say the slot has ended.
- **R15.** WHEN a person releases a slot they hold, THE ClaimStore SHALL remove only that person's claim, and the slot SHALL show as open again in the same view without a reload. Releasing a slot the person does not hold SHALL change nothing.
- **R16.** WHEN a person releases a slot, the App SHALL show in place "Released. Undo", and WHEN the person taps Undo and the slot still has room, the claim SHALL be restored. IF the slot has since been filled, THEN the App SHALL say so and leave the slot as it is. Releasing SHALL NOT ask for confirmation, because it can be undone. (`ux.md`: reversible)
- **R17.** For the same sequence of claims and releases, THE ClaimStore SHALL give the same final claims regardless of storage backend, and a sequence that claims and then releases the same slot SHALL leave the claims as they were.

### C. Storage and the shared-claims seam

- **R18.** `LocalClaimStore` SHALL keep claims in `localStorage` under a versioned key, SHALL write on every change, and SHALL validate what it reads. Damaged or edited saved data SHALL be discarded, and the App SHALL say "Saved claims could not be read. Starting empty."
- **R19.** WHILE `localStorage` is blocked or full, THE App SHALL keep claims in memory for the session and SHALL show one line, "Claims are not saved on this device.", on the volunteer view.
- **R20.** WHEN another browser tab changes the saved claims, the volunteer view SHALL update to match without a reload.
- **R21.** In this spec, claims SHALL stay on the device. The App SHALL make no network request to read or write claims, and SHALL say so in the credits or Details text ("Claims are saved on this device only.") so no one expects another phone to see them. Shared claims are spec 5.
- **R22.** The views and the ranking SHALL NOT know which `ClaimStore` is in use. A later shared store SHALL be added by implementing the interface and changing one entry, and SHALL own the rule in R10 for its own data (the store, not the view, decides who got the last place).

### D. People and trained status

- **R23.** The App SHALL create one Person per device, with a random ID, a display name and a `trained` flag that starts off, and keep it in `localStorage`. There SHALL be no account, password or email.
- **R24.** WHEN a person with no display name taps "Claim slot", the App SHALL ask for a name (1 to 40 characters after trimming) in the same place, with a labelled field and a "Claim slot" button. The name SHALL be asked once. **[assumption]**
- **R25.** WHERE a Person has `trained: true`, THE App SHALL show the word "Trained" next to that person's name wherever a name appears. WHERE the flag is off, THE App SHALL show nothing, not "Untrained".
- **R26.** The Trained flag SHALL NOT change which slots a person can see or claim, and SHALL NOT need approval or a link to any group. (User decision, spec 1.)
- **R27.** The person SHALL be able to change their display name and Trained flag under a "Details" control on the volunteer view. **[assumption: the flag is self-declared in this spec; see open question 4]**
- **R28.** Every name entered by a person or read from saved data SHALL be set with `textContent` or escaped (spec 1 R5), and SHALL be limited to 40 characters.

### E. Risk on routes and slots

- **R29.** WHEN the night panel has a chosen night, THE App SHALL compute each route's level from the levels of its places through the spec 2 ranking, and SHALL show it as `low`, `elevated` or `high` with one or two plain reasons. A route level SHALL be the highest level among its places. A route with an unknown place SHALL still be rated from the places that are known, and SHALL say what is not known (spec 2 R4, R18).
- **R30.** The App SHALL show no number, bird count or casualty figure on a route, slot or boarding pass. A slot count such as "1 of 2 filled" is a staffing number and is allowed. (Product rule)
- **R31.** The App SHALL rank routes by route level (high first), then by earliest open window, then by route ID (spec 1 R25). The same input SHALL give the same order.
- **R32.** WHERE a slot has `kind: 'surge'`, THE App SHALL label it "Extra patrol". A few nights cause most of the deaths (E5), so extra slots belong on those nights. Creating surge slots on high-risk nights is a coordinator action and belongs to spec 4. In this spec the surge kind is data and a label only.
- **R33.** WHEN a route, slot, claim or person comes from a sample source, THE App SHALL treat it as `sample` and the volunteer view SHALL show "Sample data" once in the section that holds it, and again in the slot's details. A record with no `source` SHALL be treated as `sample` (spec 1 R7).

### F. The volunteer view

- **R34.** WHEN the hash is `#volunteer`, THE App SHALL show, top to bottom: the night panel; "My boarding passes" when the person holds at least one claim for the chosen night; then tonight's routes, each with its slots. The most important answer on the screen is the one the person needs: what they are doing tonight, or what they can claim.
- **R35.** Each route row SHALL show the route name, the route level word, one or two reasons, and either its open slots or the text "Fully staffed" or "No slots posted". There SHALL be no separate list of routes and list of slots.
- **R36.** Each open slot row SHALL show the window ("5:45 to 7:15"), "1 of 2 filled", the "Extra patrol" label when it applies, and a "Claim slot" button. WHERE a person holds a slot that overlaps it, the row SHALL show the reason in place of the button.
- **R37.** WHEN a person taps "Claim slot" (with a name already saved), THE App SHALL claim the slot, change that row to its claimed state in place, move focus to the new boarding pass, and announce the result through a polite live region. No dialog, page change or second confirmation SHALL be needed.
- **R38.** A person SHALL be able to claim a slot in 3 taps or fewer from loading `#volunteer`: one tap on "Claim slot" when a name is saved; tap "Claim slot", type a name and tap "Claim slot" on a first visit. (`ux.md`: flows of 3 taps or fewer)
- **R39.** Only the first open slot on the screen SHALL use the amber primary button. Other "Claim slot" buttons SHALL use the quiet style. (`ux.md`: one primary action) **[assumption]**
- **R40.** Each boarding pass SHALL show the route name, the night-of date and window, the first place on the route as the start, the route level word with reasons, the "Sample data" label where it applies (R33), the person's own name with "Trained" if set, and a "Release slot" button.
- **R41.** Passes SHALL be ordered by start time, then slot ID.
- **R42.** WHEN a replay night is chosen, THE App SHALL still rank and describe the routes for that night with the "Replay night" label, SHALL show no slots and no "Claim slot" buttons, and SHALL say "Slots are offered for tonight and the next two nights only." No claim is created for a past night.
- **R43.** Each state SHALL say why and what to do next (`ux.md`): no slots posted ("No slots posted for this night. Check the next night."); all full ("All slots are filled. Check the next night."); all windows ended ("Tonight's patrols have ended."); claim store problem (R18, R19); slot source failed ("Could not load slots. Showing none. Retry.", with a Retry button).
- **R44.** The volunteer view SHALL replace the compact places list that spec 2 R29 put on the volunteer view. A route's places SHALL be listed under its row, with the spec 2 place rows and labels, when the person opens the route. **[spec 2 R29 changes; see open question 2]**
- **R45.** The credits block SHALL stay on the volunteer view and SHALL keep the spec 1 R36 and spec 2 R5 attributions.
- **R46.** The organization view SHALL not change in this spec, except that it shares the pure logic from `src/lib`. Coordinator controls for slots are spec 4.

### G. Safety, accessibility and copy

- **R47.** Every boarding pass and every open slot's details SHALL show one fixed safety line, "Look and report. Do not touch birds. Tell a trained member of your group." No other copy in the slot flow SHALL contain the verbs touch, handle, pick up, catch, take or transport, and no copy SHALL suggest that an untrained person does any of these. (Product rule: untrained people never handle birds.)
- **R48.** Every interactive control (Claim slot, Release slot, Undo, Retry, Details, route open and close, name field and its button) SHALL be at least 44 by 44 px with at least 8 px between targets, at 390 px and at 1280 px.
- **R49.** The volunteer view SHALL have no horizontal scroll from 320 px and SHALL be usable by keyboard and screen reader: real labels, focus visible, focus moved after claim and release, and no motion over 200 ms (`prefers-reduced-motion` respected).
- **R50.** Visible text SHALL follow `ux.md`: buttons are verbs, sentence case, no placeholder copy, no banned words, at most two status labels visible by default (the rest under Details).
- **R51.** The App SHALL not use the name, logo or look of any existing group or inspiration product. (Product rule) Plain-text credits that name a data source remain allowed.

### H. Structure

- **R52.** Slot state, claim rules, overlap checks, route level and ordering SHALL be pure functions in `src/lib` with no DOM, `window` or network, each with a matching test file. `LocalClaimStore` and the views SHALL live outside `src/lib`.

## Property-based tests (planned)

| Property | Requirement |
|---|---|
| For any sequence of claims and releases by any people, the claims on a slot never exceed `needed` | R10 |
| Claiming a slot twice gives the same claims as claiming once | R12 |
| Claim then release by the same person leaves the claims unchanged | R15, R17 |
| Release then undo (while room remains) restores the claims | R16 |
| No person ever holds two slots whose windows overlap | R13 |
| An `ended` slot is never claimable, and a `full` slot is never listed as open | R7, R11, R14 |
| Slot state depends only on the slot, claims and time, so the order of the claim list does not matter | R7 |
| A set of claims saved and read back is the same set (round trip), and damaged saved data never throws | R18 |
| Route ranking gives the same order for any input order, and levels never rise down the list | R31 |
| A route's level equals the highest level among its places, and removing a place never raises it | R29 |
| Route, slot and pass copy contains only the risk words low, elevated or high and no digits except times and "x of y filled" | R30 |
| Any display name appears as text, never as markup, and is at most 40 characters | R28 |
| Dropping any invalid slot or route leaves the valid ones unchanged | R2 |

## Decided

- No approval flow for trained status: a flag shown next to a person (user decision, spec 1).
- No per-night lit status input (user decision, spec 2 R30).
- Coverage gaps and slot management are spec 4. Room is left through `SlotSource`, `kind`, `needed` and `createdBy`.
- Claims are local first behind `ClaimStore`. Shared claims are a later spec (spec 5).

## Open questions

Defaults I will use unless you say otherwise are given with each question.

1. **Local-only claims in a demo.** With claims stored on one device, a second phone cannot see that a slot is full, so "just filled" (R11) only happens across tabs or against the sample claims. Is local-only fine for this spec, with the sample claimants showing how a filled slot looks? Default: yes, and R21 says so on screen.
2. **Routes and slots as one list, and spec 2 R29.** I merged "tonight's routes" and "open slots" into one list where each route shows its slots (R35), because a separate list of slots with a route name on each repeats the route. That also moves the spec 2 places list under each route (R44). Default: yes, change spec 2 R29. The alternative is to keep the places list and add routes below it.
3. **Where routes come from.** No group has given us routes. Default: three sample routes built from the hotspots and the highest-ranked places, labelled sample (R1). A real group would later supply route data through the same shape. Should I ask the user for a real route to model?
4. **Who sets the Trained flag.** You said to show the flag next to the person. Default: a person turns their own flag on under Details (R27), and the coordinator tools in spec 4 can set it for others. A self-set flag proves nothing, and since it gates nothing it does no harm. Is that acceptable?
5. **Name on first claim.** Default: ask for a name once (R24), which costs one extra tap on the first claim and still fits in 3 taps. The alternative is to claim as "Volunteer" with no name and add the name in Details, so the first claim is also one tap.
6. **Overlap rule.** Default: a person cannot hold two slots that overlap (R13). The sample windows only overlap on the same night, so it rarely shows. Is the rule wanted, or should a person be allowed to double-book?
7. **Slot windows.** Default: windows follow sunrise (R5), so they shift through the season. The alternative is fixed clock times, simpler to read but wrong for part of the year.
8. **Safety line wording.** The product rule says never suggest touching birds, and spec 2 tests scan for touch and catch wording. R47 puts "Do not touch birds" in one fixed line, so the test needs an exact-match exception for that line. Default: use the line as written. Do you want different wording?
9. **One amber button.** `ux.md` allows one primary action per screen, but many slots each have "Claim slot". Default: only the first open slot is amber (R39). Is that clear enough, or should every claim button be quiet?
10. **Replay nights.** Default: no slots on replay nights (R42), since a past night cannot be patrolled. Routes still rank for that night so a coordinator can see what the rating would have said.
