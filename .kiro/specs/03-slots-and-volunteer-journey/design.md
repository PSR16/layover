# Spec 3: Slots and the volunteer journey (design)

Status: DRAFT. Requirement IDs (R1 to R52) refer to `requirements.md` in this folder. Spec 1 IDs are written "spec 1 R22", spec 2 IDs "spec 2 R14".

## Overview

This spec adds sample patrol routes, claimable dawn slots, a local claim store behind a `ClaimStore` interface, and a rebuilt volunteer view with boarding passes. The rules (slot state, claim, release, overlap, route level) are pure functions in `src/lib`. Storage and views sit outside it. Slots come through a `SlotSource` interface and claims through a `ClaimStore` interface, so coordinator slots (spec 4) and shared claims (spec 5) are new modules, not changes to the views.

## Architecture

```
src/
  lib/                          pure, no DOM, no network, no storage
    patrol-types.ts             Route, Slot, Claim, Person, SlotState, ClaimResult, ClaimStore and SlotSource interfaces (R3, R9)
    patrol-validate.ts          validateRoute, validateSlot, keepValid* with drop counts (R2)
    slot-windows.ts             slot windows from sunrise, clock text in the city time zone (R5, R6)
    slot-state.ts               open, full or ended from slot, claims and now (R7)
    slot-merge.ts               merge slots from several sources, earlier source wins (R4)
    claim-rules.ts              applyClaim, applyRelease, overlap check, capacity (R10 to R15, R17)
    claim-serialize.ts          claims <-> saved JSON, validates what it reads (R18)
    person.ts                   validateName, makePerson, nameLabel with "Trained" (R23 to R26, R28)
    route-risk.ts               routeLevel from ranked places, rankRoutes (R29, R31)
    safety-line.ts              SAFETY_LINE constant and stripSafetyLine for tests (R47)
    patrol-copy.ts              all state, error and empty-state sentences (R11, R13, R14, R16, R42, R43)
  data/
    routes.ts                   3 sample routes, plain data, source 'sample' (R1)
    sample-claims.ts            sample claimants for the partly filled and full slots (R8)
  config/
    slots.ts                    window offsets, nights offered, sample needed counts (R5)
  api/
    slot-sources.ts             source list: [sampleSlotSource] (R3, R4, R5)
  store/                        browser storage, outside lib
    local-claim-store.ts        LocalClaimStore on localStorage, memory fallback, tab sync (R9, R18 to R20)
    person-store.ts             the one Person per device (R23, R27)
  components/
    slot-row.ts                 one open slot with its Claim slot button (R36, R37, R39)
    boarding-pass.ts            one claimed slot (R40)
  views/
    routes-section.ts           routes with slots and their places, claim and release flow (R34, R35, R42, R43)
    passes-section.ts           "My boarding passes" (R34, R40, R41)
    name-field.ts               the name step on first claim (R24)
    person-details.ts           Details: name, Trained flag, storage note (R19, R21, R27)
    volunteer-view.ts           changed: night panel, passes, routes, credits (R34, R44, R45)
tests/                          one test file per lib module, plus claim-rules.property.test.ts and route-risk.property.test.ts
```

Dependencies point inward as in specs 1 and 2: `lib` imports only other `lib` files. `store/` and `api/` implement `lib` interfaces. Views get a `ClaimStore`, a `SlotSource` list and a `Person` store from `AppContext`, never a concrete class. `src/store/` is new, so `structure.md` is updated in the closeout task.

Existing code this spec reuses and must not change in behavior: `getNightTimes` (`night-times.ts`), `nightOfTonight` and `localDate` (`tonight.ts`), `rankCandidates` and `describePlace` (spec 2), `riskWord` and the badge components, `mountPlacesSection` and `place-row.ts` (for the places under a route).

## Data Models

```ts
type RiskLevel = 'low' | 'elevated' | 'high';           // spec 1
type SlotKind = 'regular' | 'surge';
type SlotState = 'open' | 'full' | 'ended';

interface Route {
  id: string;                    // 'lakefront-south'
  name: string;                  // descriptive, no group names (R1)
  placeIds: string[];            // ordered; building IDs from the spec 2 extract or hotspot match IDs
  source: 'sample' | 'map';      // missing source counts as sample (R33)
}

interface Slot {
  id: string;                    // `${routeId}:${nightOf}`, one regular slot per route per night in the sample
  routeId: string;
  nightOf: string;               // 'YYYY-MM-DD', the date the night started
  startsAt: string;              // ISO instant, UTC
  endsAt: string;                // ISO instant, UTC
  needed: number;                // whole number, 1 or more
  kind: SlotKind;
  source: 'sample' | 'map';
  createdBy?: string;            // left for spec 4
}

interface Claim { slotId: string; personId: string; claimedAt: string }   // ISO instant
interface Person { id: string; displayName: string; trained: boolean }

type ClaimResult =
  | { status: 'claimed'; claim: Claim }
  | { status: 'released' }
  | { status: 'full' | 'ended' | 'unknown-slot' | 'storage-failed' }
  | { status: 'overlap'; heldSlotId: string };

interface ClaimStore {
  list(nightOf: string): Promise<Claim[]>;
  claim(slot: Slot, person: Person, now: Date): Promise<ClaimResult>;
  release(slotId: string, personId: string): Promise<ClaimResult>;
  subscribe(listener: () => void): () => void;           // fires after any change, including other tabs (R20)
}

interface SlotSource {
  id: string;
  load(nightOf: string): Promise<{ slots: Slot[]; savedOn: string }>;
}
```

Two differences from the requirements text, both needed by the pure rules:
- `claim` takes the whole `Slot` and `now`, not only `slotId`. The capacity, ended and overlap checks need the window, and a store that only has an ID would have to look the slot up again. A later shared store receives the same arguments and runs the rules on its side (R22).
- `subscribe` is added to the interface so the view update on tab changes (R20) and on a future shared store is one mechanism.

Slot IDs are `routeId:nightOf` for sample slots. A slot for a route on a night is unique in this spec; spec 4 may add more per route, so views never parse the ID.

## 3. Sample routes and slots (R1, R5, R8)

**Routes** (`data/routes.ts`) are three plain records built from the hotspots from spec 2. Each starts at a hotspot and adds nearby places chosen by hand in Task 2 from the ranked list for the 2023 news night, so a route has more than one place to rate.

| Route | Starts at | Area |
|---|---|---|
| Lakefront south | McCormick Place Lakeside Center | Chicago lakefront |
| Museum Campus | Soldier Field | Chicago lakefront |
| Evanston lakefront | Kellogg Global Hub | Evanston |

Names describe a place. No group is named. Each record is `source: 'sample'`. A test checks that every `placeIds` entry exists in the extracts or matches a hotspot, so a changed extract breaks a test and not the screen.

**Windows** (`slot-windows.ts`): `slotWindow(nightOf, location)` calls `getNightTimes(nightOf, lat, lon)` and returns `startsAt = sunrise - 90 min`, `endsAt = sunrise + 30 min` as ISO strings. The sunrise belongs to the morning after `nightOf`, so the window sits on the next calendar day while `nightOf` stays the day the night started (spec 6 R5). `getNightTimes` throws `RangeError` in polar conditions, which cannot occur in Chicago. The sample source catches it anyway and returns no slots for that night, which the view shows as "No slots posted" (R43). The 90 and 30 minute offsets are two constants in `config/slots.ts` (assumption, R5).

Clock text uses `Intl.DateTimeFormat` with the city's time zone and the device's hour cycle (R6). `formatWindow(startsAt, endsAt, timeZone)` returns "5:45 to 7:15". It reads instants, never strings with offsets.

**Sample source** (`api/slot-sources.ts`): `sampleSlotSource.load(nightOf)` returns slots only for tonight and the next two nights, counted from `nightOfTonight(now, location)`. Any other night, including every replay night, returns an empty list, which gives R42 without a special case in the view. For each route and night it makes one regular slot with `needed: 2`. To show every state (R8) the sample adds, for tonight only:
- Lakefront south: `needed: 3`, one sample claimant (partly filled).
- Museum Campus: `needed: 1`, one sample claimant (full).
- Evanston lakefront: a second slot of `kind: 'surge'`, `needed: 2`, no claimants (open, "Extra patrol").

Sample claimants are `Claim` records with `personId` starting `sample-`, kept in `data/sample-claims.ts` and merged into the store's list on read, so releasing never touches them. A claim by a `sample-` person is shown with its name and labelled "Sample data". The "now" used to pick tonight is passed in, so tests control the clock.

**Source list** (`slot-sources.ts` exports `SLOT_SOURCES = [sampleSlotSource]`). `loadSlots(nightOf)` uses `Promise.allSettled` as `loadBuildings` does, validates each slot with `patrol-validate.ts` (drop and count, R2), merges with `slot-merge.ts` (R4), and reports which sources failed. A coordinator source in spec 4 is one more module and one more entry.

## 4. Claim rules (R7, R9 to R17)

All rules are pure functions in `claim-rules.ts` and `slot-state.ts`.

```ts
slotState(slot, claims, now): SlotState
  // 'ended' if now >= endsAt; else 'full' if claimsFor(slot) >= needed; else 'open'. Order of claims does not matter.

applyClaim(claims, slot, person, now): { claims: Claim[]; result: ClaimResult }
  // checks in this order: ended, already holds (no change, 'claimed'), overlap with a held slot, full, then adds one claim.

applyRelease(claims, slotId, personId): { claims: Claim[]; result: ClaimResult }
  // removes only that person's claim on that slot; no match changes nothing.
```

Order of checks matters and is tested: a person who already holds the slot gets `claimed` again even if the slot is now full, which makes claiming idempotent (R12). `ended` is checked before the others so an old slot never reports `full`. Overlap compares half-open windows `[startsAt, endsAt)`, so back-to-back slots do not conflict. The overlap check needs the held slots' windows, so `applyClaim` takes a `slotsById` lookup as a fifth argument; an unknown held slot ID is ignored, since it cannot be shown.

Undo (R16): the view keeps the released claim in memory for the current session and calls `claim` again. The store treats it as a normal claim, so `full` and `ended` come back through the same code, and the view says so with the copy from `patrol-copy.ts`. Nothing special is stored.

The `ClaimStore` guarantee that capacity is never exceeded (R10) comes from `applyClaim` being the only way to add a claim. `LocalClaimStore` does read, apply and write inside one synchronous section per call. Across tabs there is no lock in `localStorage`, so two tabs could both read the same state. To close that gap the store re-reads immediately before writing and re-runs the rule on the fresh claims (a compare step, not a lock). The small window left is documented in Risks.

## 5. Storage, people and the shared seam (R18 to R22)

`LocalClaimStore`:
- Key `layover.claims.v1`, value `{ version: 1, claims: Claim[] }`. `claim-serialize.ts` has `serializeClaims` and `parseClaims`. `parseClaims` returns `{ claims, damaged }` and never throws; it drops any entry that is not a well-formed claim and sets `damaged` when it dropped anything or the JSON is invalid. Sample claimants are not saved.
- On damage the store starts empty and the view shows "Saved claims could not be read. Starting empty." once (R18).
- When `setItem` or `getItem` throws (blocked or full), the store switches to an in-memory copy for the session, returns `storage-failed` only if even the memory path fails (it cannot), and exposes `isPersistent()` so the view shows "Claims are not saved on this device." (R19).
- Listens for the `storage` event on `window` and calls its subscribers when the claims key changes (R20). The store gets the window object as an argument so tests can fire the event.
- `createMemoryClaimStore()` is the same rules over an array. It is the test double and the R19 fallback. A shared test suite runs against both, which is the R17 same-result check.

`PersonStore` keeps one `Person` under `layover.person.v1`, with the same damage rule. `makePerson` makes a random ID with `crypto.randomUUID()` and falls back to a time and random string when it is missing. No account, no network (R21, R23). `validateName` trims, counts characters and returns the name or a reason; 1 to 40 characters (R24, R28).

Seam for spec 5 (R22): views call `context.claimStore` only through the four methods above. A shared store implements them against a server and decides who got the last place on its side. `AppContext` gains `claimStore`, `personStore`, `loadSlots` and `now`, all optional with the local defaults set in `app.ts`, so existing tests that build a context keep working.

## 6. Risk on routes (R29 to R33)

`route-risk.ts`:

```ts
routeLevel(route, ranked: RankedCandidate[]): { level: RiskLevel | null; reasons: string[]; missing: string[] }
rankRoutes(entries, openWindowStart): RouteEntry[]
```

`ranked` is the output of spec 2 `rankCandidates` for the chosen night. The route level is the highest level of its places that appear in `ranked`; reasons come from the top place's `describePlace` reasons, at most two. Places in the route that spec 2 does not score (no height, kind or hotspot) are listed as not known. If none of a route's places is scored, `level` is `null`: the row shows no risk word and says "Not rated: no building data for this route yet.", and the route sorts last. This case is not covered by R29 and is a design choice, flagged in Risks. A null level is better than showing `low` for a route nobody could rate.

Spec 2's list drops places rated low, but `rankCandidates` itself returns every scored place, so `routeLevel` sees `low` places and a route of low places is `low`, not null. The routes section calls the same scoring path the places section uses (`nightScoring` and `rankCandidates` through `onScoring`), so route and place levels cannot disagree.

`rankRoutes` orders by level (high, elevated, low, null), then earliest open window start, then route ID (R31). Routes with no open slot sort by the same keys and show "Fully staffed" or "No slots posted".

Surge (R32): `kind: 'surge'` only changes a label, "Extra patrol". The label is in `patrol-copy.ts`.

Sample labelling (R33): `isSample(record)` reuses `data-source.ts`, where a missing source counts as sample. The section shows "Sample data" once and each slot's Details shows it again.

## Components and Interfaces

`volunteer-view.ts` today mounts the night section and a compact places section. It becomes, top to bottom:

1. Night section (unchanged, `onScoring` now feeds the routes section as well as nothing else).
2. `passes-section`: "My boarding passes", only when the person holds a claim for the chosen night (R34). Ordered by start time, then slot ID (R41).
3. `routes-section`: one list of routes (R35). Each route row has the name, the level word, up to two reasons, then its slot rows, or "Fully staffed" or "No slots posted". A button "Show places" opens the route's places using `mountPlacesSection` with the route's place IDs as a filter and the `compact` look, so the spec 2 rows, labels and credits logic are reused (R44). This replaces the old compact section. The org view still mounts `mountPlacesSection` as before (R46).
4. Details (`person-details`): name, Trained flag, "Claims are saved on this device only." (R21, R27), and the storage line when claims are not persistent (R19).
5. Credits (unchanged, R45).

The data flow is one-way and small:

```mermaid
flowchart LR
  Night[night panel: chosen night] --> Score[onScoring: conditions and ranked places]
  Night --> Slots[loadSlots nightOf]
  Score --> Routes[routeLevel per route]
  Slots --> State[slotState with claims and now]
  Claims[ClaimStore.list + subscribe] --> State
  State --> View[routes-section and passes-section]
  Routes --> View
  View -->|Claim slot, Release slot, Undo| Claims
```

A single `refresh()` re-reads slots, claims and ranking and redraws. A claim, a release, an undo, a storage event and a night change all call it. This avoids keeping a second copy of state in the view, at the cost of a redraw per action, which is cheap at this size.

**Claim flow (R36 to R39).** A "Claim slot" button calls `claimStore.claim`. With a saved name the claim happens immediately (1 tap). Without a name, the first tap opens `name-field` in the same row: a labelled field and a "Claim slot" button (taps 2 and 3, with typing), then the same call. After `claimed` the row redraws as claimed, focus moves to the new boarding pass heading, and a polite live region says "Claimed Lakefront south, 5:45 to 7:15." On any other result the row shows the matching sentence from `patrol-copy.ts` and the list refreshes (R11, R13, R14). No dialog is used.

**Release flow (R15, R16).** "Release slot" on a pass releases immediately and the pass is replaced in place by "Released. Undo". Undo calls `claim` again. The Undo line stays until the next action or a night change, and focus moves to the Undo button.

**Primary button (R39).** `routes-section` marks the first open slot row in render order with the primary style and all others quiet. It is computed during the render, not stored.

**Replay nights (R42).** The section gets `slots: []` for a replay night, shows the route ranking and the line "Slots are offered for tonight and the next two nights only.", and renders no claim buttons because there are no slot rows.

**Night selection.** The night panel today picks tonight or a replay night. Slots exist for tonight and two more nights, but the night panel has no control for "tomorrow". The design adds no control for it. The requirements say tonight's routes (R34) and "No slots posted for this night. Check back later." (R43), which implies a next-night choice. See Risks, point 1.

## 8. Copy and the safety line (R30, R43, R47, R50)

All sentences live in `patrol-copy.ts` as constants or small functions, so a test can scan all of them at once.

- `SAFETY_LINE = 'Look and report. Do not touch birds. Tell a trained member of your group.'` in `safety-line.ts`, shown on every boarding pass and in an open slot's details (R47).
- Scan tests (touch, catch, pick up, handle, take, transport) run over the rendered text of the volunteer view after `stripSafetyLine(text)` removes the exact line. `stripSafetyLine` removes only an exact match of `SAFETY_LINE`. A second test asserts every boarding pass and every opened slot detail contains `SAFETY_LINE` exactly, so changing the wording in one place fails a test, and a paraphrase elsewhere is not hidden by the exception.
- The existing scans in `volunteer-places.dom.test.ts` and `places-section.dom.test.ts` stay as they are. The first one asserts the old compact list has no "claim" or "edit" words; it is rewritten with Task 9 because that list no longer is the volunteer view's list. The org places list keeps its scan.
- A number scan (R30): route, slot and pass text may contain digits only in times and in "x of y filled". Risk words are limited to the three levels.
- Word choice: buttons are verbs ("Claim slot", "Release slot", "Undo", "Retry", "Show places"). No banned words from `ux.md`. "Trained" appears only when the flag is on.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system. Properties bridge the requirements and machine-checked tests. Each is one `fast-check` test with at least 100 runs, tagged "Feature: slots-and-volunteer-journey, Property N".*

### Property 1: Capacity is never exceeded
For any slot and any sequence of claims and releases by any people, the number of claims on the slot never exceeds `needed`.

**Validates: Requirements 10**

### Property 2: Claiming is idempotent
For any claims, slot and person, claiming twice gives the same claims as claiming once.

**Validates: Requirements 12**

### Property 3: Claim then release restores the claims
For any claims, slot with room and person who holds no claim on it, claiming then releasing leaves the claims as they were. Releasing then undoing while room remains also restores them.

**Validates: Requirements 15, 16, 17**

### Property 4: No overlapping holds
For any sequence of claims by one person, no two held slots have overlapping windows.

**Validates: Requirements 13**

### Property 5: Slot state is derived only from slot, claims and time
For any slot, claims in any order and time, the state is `ended` when the window has ended, otherwise `full` when claims reach `needed`, otherwise `open`; an ended slot is never claimable and a full slot is never listed as open.

**Validates: Requirements 7, 11, 14**

### Property 6: Saved claims round trip
For any valid claim set, serializing then parsing gives the same set. For any string or damaged value, parsing never throws.

**Validates: Requirements 18**

### Property 7: Route level and ordering
For any routes and ranked places, a route's level equals the highest level among its scored places, removing a place never raises it, and the route order is the same for any input order with levels never rising down the list.

**Validates: Requirements 29, 31**

### Property 8: Copy limits
For any route, slot and pass, the rendered text contains only the risk words low, elevated or high, and digits only in times and "x of y filled".

**Validates: Requirements 30**

### Property 9: Names are text
For any display name, the rendered name is text, not markup, and is at most 40 characters.

**Validates: Requirements 28**

### Property 10: Invalid records are dropped alone
For any list of routes and slots, removing the invalid ones leaves the valid ones unchanged and in order.

**Validates: Requirements 2**

## Error Handling

| Situation | What the person sees | Source |
|---|---|---|
| Slots loading | Layout with "Loading slots." where the routes go | `ux.md` |
| No slots posted | "No slots posted for this night. Check back later." | R43 |
| All full | "All slots are filled. Check back later." | R43 |
| All ended | "Tonight's patrols have ended." | R43 |
| Slot source failed | "Could not load slots. Showing none. Retry." with Retry (47 px) | R43 |
| Claim on a full slot | "This slot was just filled. Pick another." and the list refreshes | R11 |
| Claim overlaps a held slot | "You already have Lakefront south, 5:45 to 7:15." | R13 |
| Claim on an ended slot | "This slot has ended." | R14 |
| Undo after the slot filled | "Someone else took this slot. Pick another." | R16 |
| Saved claims damaged | "Saved claims could not be read. Starting empty." once | R18 |
| Storage blocked or full | "Claims are not saved on this device." | R19 |
| Replay night | Routes ranked, no slots, "Slots are offered for tonight and the next two nights only." | R42 |
| Route with no scored place | Row without a level word, "Not rated: no building data for this route yet." | Design, Risk on routes |

A failed slot load never clears what is on screen: the previous list stays and the Retry line is added, as spec 2's live-source line does.

## 10. Requirement coverage

| Requirement | Where |
|---|---|
| R1, R2 | `data/routes.ts`, `patrol-validate.ts` |
| R3, R4 | `SlotSource` in `patrol-types.ts`, `slot-merge.ts`, `api/slot-sources.ts` |
| R5, R6 | `slot-windows.ts`, `config/slots.ts` |
| R7 | `slot-state.ts` |
| R8 | `api/slot-sources.ts`, `data/sample-claims.ts` |
| R9 to R17 | `claim-rules.ts`, `claim-store` interface, `local-claim-store.ts`, `slot-row.ts`, `boarding-pass.ts` |
| R18 to R22 | `claim-serialize.ts`, `local-claim-store.ts`, `person-details.ts`, `AppContext` |
| R23 to R28 | `person.ts`, `person-store.ts`, `name-field.ts`, `person-details.ts` |
| R29 to R33 | `route-risk.ts`, `patrol-copy.ts`, `data-source.ts` |
| R34 to R41, R44, R45 | `volunteer-view.ts`, `routes-section.ts`, `passes-section.ts`, `slot-row.ts`, `boarding-pass.ts` |
| R42, R43 | `api/slot-sources.ts`, `routes-section.ts`, `patrol-copy.ts` |
| R46 | org view untouched, a test asserts it |
| R47 | `safety-line.ts`, scan tests |
| R48 to R51 | CSS, DOM tests, screenshots |
| R52 | module split in Architecture, enforced by the existing lint rules and the `lib` import test |

## Testing Strategy

- Unit tests per `lib` module. Property tests with `fast-check`: the planned table in `requirements.md`, in `claim-rules.property.test.ts` (capacity, idempotent claim, claim then release, release then undo, no overlapping holds, state independent of claim order), `claim-serialize.property.test.ts` (round trip, damaged data never throws), `route-risk.property.test.ts` (order independent, levels never rise down the list, route level equals the highest place level) and `patrol-validate.property.test.ts` (dropping invalid records leaves the valid ones).
- One shared suite for `ClaimStore` runs against the memory store and `LocalClaimStore` with a fake storage object (R17). The fake can throw on `setItem` for R19, and a fake `window` fires `storage` events for R20.
- Clock: every function that needs "now" takes it as an argument. No test reads the real time.
- DOM tests (happy-dom) for the volunteer view: first claim with a name step, claim with a saved name, full slot refusal, overlap refusal, release and undo, undo after the slot filled, replay night, each empty and error state, hostile display names as text, the safety line on every pass, the exact-match scan, focus after claim and release, and the live region text.
- Network: none. A test fails if `fetch` is called during any claim flow (R21).
- Mutation checks as in specs 1 and 2: break the capacity check, the already-holds order, the overlap rule, the exact-match strip and the ended check, and confirm a test fails each time.
- Screenshots at 390 px and 1280 px for every UI task, under `docs/screenshots/`, checked against the `ux.md` list.

## 12. Risks and open points

1. **Choosing the next night (decided in Task 8: dropped).** Slots exist for three nights, but the risk on a route comes from the night panel's weather, and the app has no forecast for tomorrow. A "Tomorrow" choice on the routes section would show tomorrow's slots under tonight's risk, which is wrong. A "Tomorrow" choice in the night selector would need a forecast loader, which is outside this spec. So R43 no longer says "Check the next night"; the sentences say "Check back later." The sample source still offers two later nights, ready for a night control when a forecast exists.
2. **Cross-tab races.** `localStorage` has no lock. The compare step before write shrinks the window but does not remove it. Fine for one device, and the shared store in spec 5 removes it.
3. **Sample claims can mislead.** A volunteer might read the sample claimants as real people. The "Sample data" label (R33) is required on the section and the slot details, and a DOM test checks it.
4. **Routes with no scored place.** Many ordinary buildings are not scored (spec 2 limit). A route of only unscored places would have no level. The design shows "Not rated" instead of a false `low`. Task 2 checks that each sample route has at least one scored place.
5. **Window shape.** The 90 and 30 minute offsets are assumptions. They are two constants, easy to change. Dawn search effort and timing evidence belongs to spec 6.
6. **Time zones and date lines.** Slots use instants, and `nightOf` is the city's date. A device in another zone still sees city time (R6). A test runs with `TZ` set differently from the city.
7. **Self-declared Trained flag.** It proves nothing and gates nothing (R26). The label must not read as a credential. Copy is only the word "Trained" next to the name.
8. **Safety line exception.** The exact-match strip is the one exception to the touch-wording scan. It is tested in both directions (line present, line unchanged) so it cannot hide other copy.
9. **Redraw on every action.** Fine for tens of rows. If the list grows, a keyed update is a later change.

## 13. What later specs must reuse, and open weak spots (added at close-out, Task 12)

Reuse, do not rebuild:
- **`ClaimStore` and `SlotSource`** (`src/lib/patrol-types.ts`). Spec 5 (shared claims) adds a second `ClaimStore` that talks to a server; views only know the interface. Spec 4 adds slot sources or a write path next to `SLOT_SOURCES` in `src/api/slot-sources.ts`. All capacity and ordering rules stay in `applyClaim` and `applyRelease` (`src/lib/claim-rules.ts`), so a server store must call them or repeat the same check order (ended, already holds, overlap, full) and the half-open overlap rule.
- **`SAFETY_LINE` and `stripSafetyLine`** (`src/lib/safety-line.ts`). Any new screen that mentions birds uses the exact line. New wording scans call `stripSafetyLine` first, and no other text may use touch wording.
- **Route risk** (`src/lib/route-risk.ts`). A route is as risky as its riskiest scored place, an unscored route is "Not rated", never `low`. Spec 4's coverage gaps should use `routeLevel` and `rankRoutes`, not a second rule.
- **Person store** (`src/store/person-store.ts`, `Person`, `validateName`, `nameLabel`). "Trained" is a self-set flag with no meaning for access (R26). Spec 5 must not treat it as a credential.
- **Sample labelling** (`SAMPLE_LABEL`, the `sample` flag on routes, slots and claims, and the `data-source` rule from spec 1). Any new sample record is labelled; merged sources keep the earlier source's flag.
- **Context injection** (`AppContext` in `src/context.ts`, defaults in `src/app.ts`): `claimStore`, `personStore`, `loadSlots` and `now` are replaceable in tests.

Open weak spots carried over (honest list, requirements.md not edited):
1. Requirement coverage gaps found in Task 11: R52 has no test (ESLint rules only; the "lib import test" named in Task 1 to 5 does not exist). R51 is pinned for route names only. R45 is pinned for building credits, not the dataset credit on the volunteer page. R46 is pinned by one org view test. R34 is pinned for passes, routes, Details but not "night panel first". R48 (8 px gaps) and R49 (320 px, no scroll) are measured in a browser run, not in CI; R49 screen reader use is untested.
2. Not verified: a real screen reader, a real phone, the on-screen keyboard, live weather.gov in the browser run, contrast measured on the rendered page.
3. Cross-tab races on `localStorage` are reduced, not removed (Risks 2).
4. Follow-ups (not built): see the Task 12 log entry. (a) The "Details" label appears 5 times on the default tonight screen with sample slots and grows with every slot. (b) The same night-wide reason ("A fair number of migrating birds are expected tonight.") shows on all 3 routes.
