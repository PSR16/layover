# Spec 4: Coordinator tools (design)

Status: DRAFT. Requirement IDs (R1 to R30) refer to `requirements.md` in this folder. Spec 3 IDs are written "spec 3 R10".

## Overview

This is a single-device demo. The org view gets coverage gaps, slot management, extra-patrol suggestions, a people list with a Trained flag and a "Load demo claims" action. The volunteer view and the org view share one `ClaimStore`, one person store and one new `LocalSlotStore` (read through `SlotSource`). All rules (gaps, slot edits, suggestions, demo plan, people list, reason split) are pure functions in `src/lib`. Stores and views sit outside it. Sharing between devices is spec 5; this design builds no pack, file or network path.

Design stance: put the work where the judges look. The first thing under the night panel is a departures-board list of where a person is still needed, ranked by risk, with a one-tap fix. Everything else supports that screen.

## Architecture

```
src/
  lib/                          pure, no DOM, no network, no storage
    patrol-types.ts             changed: Slot gains cancelledAt, updatedAt; source 'coordinator'; ClaimResult 'cancelled' (R9)
    coverage-gaps.ts            computeGaps, orderGaps (R10 to R13)
    slot-rules.ts               validateNewSlot, applyEdit, applyCancel, applyRestore, isDuplicate, clock text to instant (R16 to R19, R21)
    slot-serialize.ts           saved slots <-> JSON, validates what it reads (R6)
    surge-suggestions.ts        suggestSurge (R22), suggestionText (R23)
    people-list.ts              buildPeople from claims, person, roster (R24)
    demo-seed.ts                planDemoClaims, planDemoClear, DEMO_PEOPLE (R25)
    reason-split.ts             splitReasons(nightReasons, routeReasons) (R26)
    patrol-copy.ts              changed: gap, edit, cancel, suggestion and demo sentences (R4, R9, R14, R18)
  config/
    coordinator.ts              limits (15 min to 4 h, 1 to 20), default needed 2, surge cap 3 (R16, R22, R23)
  store/                        browser storage, outside lib
    local-slot-store.ts         LocalSlotStore: localStorage, memory fallback, subscribe, storage event (R5, R6)
    roster-store.ts             demo people and their Trained flag (R24, R25)
  api/
    slot-sources.ts             changed: SLOT_SOURCES = [coordinatorSlotSource(store), sampleSlotSource] (R7)
  components/
    gap-row.ts                  one departures-board gap row (R14)
    slot-editor.ts              inline form: add, edit, cancel, restore (R16 to R20)
    surge-line.ts               one suggestion with its button (R23)
    person-row.ts               name, Trained checkbox, slot lines (R24)
  views/
    org-view.ts                 changed: order of sections (R1)
    gaps-section.ts             gaps, states, Add slot (R4, R14, R15)
    org-routes-section.ts       ranked routes with slot lines and the editor (R16 to R20)
    people-section.ts           People and "Load demo claims" (R24, R25)
    volunteer-view.ts           changed: shared reason split, Details naming (R20, R26)
  context.ts, app.ts            changed: slotStore, rosterStore, newId injected (R7, R8)
tests/                          one test file per lib module, plus property files
```

Dependencies point inward as before. `lib` imports only `lib`. Views get stores only from `AppContext`. `structure.md` already lists `src/store/`; the closeout task adds `roster-store.ts` and `local-slot-store.ts` to the text.

Reused unchanged: `routeLevel`, `rankRoutes`, `slotState`, `applyClaim` order, `SAFETY_LINE`, `nameLabel`, `validateName`, `formatWindow`, `slotWindow`, `nightOfTonight`, `mountPlacesSection`.

## Components and Interfaces

```mermaid
flowchart LR
  Night[night panel: level and reasons] --> Org[org view]
  Slots[SlotStore.list + subscribe] --> Src[SlotSource merge, coordinator first]
  Sample[sample slots] --> Src
  Src --> Gaps[computeGaps]
  Claims[ClaimStore.list + subscribe] --> Gaps
  Gaps --> Order[orderGaps with rankRoutes]
  Order --> GapsView[gaps-section]
  Gaps --> Surge[suggestSurge]
  Night --> Surge
  Surge --> GapsView
  GapsView -->|Add slot, Post extra patrol| Slots
  Org --> People[people-section]
  People -->|Load demo claims| Claims
  Slots --> Vol[volunteer view, same device]
  Claims --> Vol
```

One `refresh()` per view re-reads slots, claims and ranking and redraws, as in spec 3. A change in either store fires `subscribe` listeners, so both views refresh. The storage event covers another tab of the same browser.

**Coverage gaps (`coverage-gaps.ts`, R10 to R15).**

```ts
interface Gap {
  routeId: string;
  kind: 'no-slot' | 'no-volunteer' | 'short';
  startsAt: string;            // ISO instant
  endsAt: string;
  slotId?: string;             // for 'short' and 'no-volunteer'
  stillNeeded?: number;        // for 'short'
}
computeGaps(input: { routes; slots; claims; window: { startsAt; endsAt }; now: Date }): Gap[]
orderGaps(gaps, routeEntries): Gap[]   // route level via rankRoutes, then startsAt, then routeId
```

Algorithm per route: clip the window to `[max(now, window.start), window.end)`; if empty return nothing. Take non-cancelled slots of the route. Claimed time is the union of slot intervals that have at least one claim. Uncovered time is the clipped window minus claimed time, computed with sorted interval subtraction. Each uncovered piece is cut at slot boundaries and classified `no-volunteer` where a non-cancelled slot overlaps it, else `no-slot`. Each non-ended slot with 1 or more claims and fewer than `needed` adds a `short` gap with `stillNeeded`. Gaps for one route are sorted and disjoint apart from `short`, which marks a slot and not an uncovered interval; `short` gaps never overlap the claimed-time pieces because they are separate in kind. The property test checks the uncovered kinds (`no-slot`, `no-volunteer`) for disjointness and against claimed time.

Adjacent pieces of the same kind merge so a row never repeats. Intervals use half-open `[start, end)`.

**Slot rules (`slot-rules.ts`, R16 to R21).** All return a result and a new slot list, never mutate:

```ts
validateNewSlot(draft, ctx: { route; slots; now; limits; nightOf }): { status: 'ok'; slot } | { status: 'invalid'; field; reason } | { status: 'duplicate' }
applyEdit(slot, change, claimsOnSlot, now): { status: 'ok'; slot } | { status: 'invalid'; field; reason } | { status: 'has-claims' } | { status: 'ended' }
applyCancel(slot, now), applyRestore(slot, now)
clockToInstant(nightOf, 'HH:MM', timeZone): string    // earlier instant at a clock change (R16)
```

Check order for a new slot: window parses, start before end, 15 minutes to 4 hours, `needed` whole 1 to 20, not ended, tonight, then duplicate (same route, same start and end, not cancelled). Copy for each failure comes from `patrol-copy.ts` and names the field. `applyEdit` raises `needed` freely, refuses `needed` below the claim count, refuses time changes when claims exist, and refuses any change to an ended slot. `applyCancel` sets `cancelledAt` and `updatedAt`, `applyRestore` clears `cancelledAt`. None touches claims.

**LocalSlotStore (`store/local-slot-store.ts`, R5, R6).** Same pattern as `local-claim-store.ts`: key `layover.slots.v1` with `{ version: 1, slots }`, `slot-serialize.ts` parse that drops malformed entries and sets `damaged`, memory fallback with `isPersistent()`, `subscribe` that fires for local changes and for `storage` events on the key. The store runs the rules from `slot-rules.ts`; it generates no IDs itself and takes `newId` as an option so tests are deterministic.

**SlotSource (R7).** `createCoordinatorSlotSource(store)` returns slots for tonight from the store, cancelled ones included (they must stay visible as "Cancelled" and block claims). It is first in the list so it wins ID collisions. `loadSlots` and `slotState` stay as spec 3 wrote them, with one change: `slotState` treats a cancelled slot as not open, and `applyClaim` returns `cancelled` first.

**Surge suggestions (`surge-suggestions.ts`, R22, R23).**

```ts
suggestSurge(input: { isTonight: boolean; nightLevel: RiskLevel | null; gaps: Gap[]; routeLevels: Map<string, RiskLevel | null>; slots; config }): Suggestion[]
interface Suggestion { routeId; startsAt; endsAt; needed: number; sample: boolean }
suggestionText(suggestion, routeName, clock): string   // "Tonight is rated high. Extra patrol for Lakefront south, 5:45 to 7:15."
```

Rules: return `[]` unless `isTonight` and `nightLevel === 'high'`. For each gap in order whose route level is `high`, one suggestion per route (the first gap), skipping a route that already has a non-cancelled `surge` slot for the same window; stop at 3. `needed` is the config default. The text holds only the risk word, route name and window. The night's reasons come from the night panel and are not copied into the sentence. `sample` is true when the night uses sample data, from `data-source.ts`.

This is research rule 8 (E5: few nights cause most deaths): suggestions exist only for the nights that carry the risk. It uses the night level, not the weather floor.

**People and demo data (R24, R25).** `buildPeople({ claims, slotsById, person, roster, nightOf })` returns one row per person with a claim tonight: name (validated to 40 characters), `trained`, `sample` (true for roster demo people), and slot lines sorted by start. A name clash between ID and name does not merge people; the ID is the key.

`DEMO_PEOPLE` is a fixed list of 5 invented first names with IDs `demo-1` to `demo-5`, marked `sample`. `planDemoClaims({ slots, claims, now })` returns the claims to add: it walks tonight's non-cancelled, non-ended slots in start order and gives each slot one demo person while capacity remains and the person has no overlapping claim, so some gaps shrink and some stay. The plan uses `applyClaim` as its check, so capacity and overlap hold. It is a pure function over the same inputs and is idempotent: a person already holding a slot is skipped. `planDemoClear(claims)` returns the claims whose person ID starts with `demo-`. The view calls `claimStore.claim` for each planned claim and `claimStore.release` for each clear item, so the same rules apply as for a volunteer. `roster-store.ts` holds the demo people and their Trained flags under `layover.roster.v1`, and clearing demo claims removes them. A real person's flag is written to the person store, so the volunteer view's Details shows it at once.

**Reason split (`reason-split.ts`, R26).** `splitReasons(nightReasons, routeReasons)` returns `{ night, route }`: `route` holds the route reasons whose key or text is not in `night`, up to two. Both views call it; `routes-section.ts` and `org-routes-section.ts` render only `route`, and the night panel already renders `night`. When `route` is empty the row shows the fixed sentence "Rated from tonight's conditions."

**Volunteer Details naming (R20).** `slot-row.ts` names each Details control "Details for Lakefront south, 5:45 to 7:15" through `aria-label` and shows the visible word "Details" only on the first open slot; later rows use a quiet "More" with the same accessible name. The spec 3 DOM tests that count "Details" buttons are updated.

**Org view layout (R1).** Sections in order: night panel, `gaps-section`, `org-routes-section`, `people-section`, places list and map, credits. `gaps-section` also holds the suggestion lines above the gap rows (a suggestion is the most urgent thing on a high night). The "Post extra patrol" or the first "Add slot" gets the amber style; all other buttons are quiet; the choice is computed during render by reading order. The demo line (R3) sits under the night panel in small text. "Load demo claims" sits in the People section as a quiet button.

**Polish (R30).** Gap rows use the departures-board pattern: monospace time column left, route name, level word as the risk badge, sentence last, button at the right edge on 1280 px and on its own line at 390 px. One type scale from `tokens.css` (no new sizes), one left edge, no cards around sections, thin dividers between rows. The Trained checkbox is a real labelled control sized 44 px with a navy/amber custom style that keeps the native input for accessibility. No gradients, glow or emoji.

## Data Models

```ts
interface Slot {            // spec 3 shape plus:
  source: 'sample' | 'map' | 'coordinator';
  cancelledAt?: string;     // ISO instant
  updatedAt?: string;       // ISO instant
  createdBy?: string;       // coordinator's person ID
}
type ClaimResult = /* spec 3 */ | { status: 'cancelled' };
type SlotChangeResult =
  | { status: 'saved'; slot: Slot }
  | { status: 'invalid'; field: 'start' | 'end' | 'needed' | 'window' | 'night'; reason: string }
  | { status: 'duplicate' | 'not-found' | 'ended' | 'has-claims' | 'storage-failed' };

interface SlotStore {
  list(nightOf: string): Promise<Slot[]>;
  create(draft: SlotDraft, now: Date): Promise<SlotChangeResult>;
  update(slotId: string, change: SlotChange, now: Date): Promise<SlotChangeResult>;
  cancel(slotId: string, now: Date): Promise<SlotChangeResult>;
  restore(slotId: string, now: Date): Promise<SlotChangeResult>;
  subscribe(listener: () => void): () => void;
}
interface SlotDraft { routeId: string; startClock: string; endClock: string; needed: number; kind: SlotKind }
interface SlotChange { needed?: number; startClock?: string; endClock?: string }
interface CoordinatorLimits { minMinutes: 15; maxMinutes: 240; minNeeded: 1; maxNeeded: 20; defaultNeeded: 2; surgeCap: 3 }
```

`update` and `cancel` need the claims on the slot for `applyEdit`. The store takes a `countClaims(slotId)` function in its options (given the shared `ClaimStore` by `app.ts`) so the rule stays pure and the store stays free of a second source of truth.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Gap intervals are well formed

For any routes, slots, claims, patrol window and time, the `no-slot` and `no-volunteer` gaps of one route are sorted, do not overlap one another, lie inside the patrol window and never overlap the claimed time of that route.

**Validates: Requirements 12**

### Property 2: Gaps ignore cancelled slots, past time and input order

For any input, adding a cancelled slot does not change the gaps, no gap starts before `now`, and shuffling the slot, claim and route lists gives the same ordered gaps.

**Validates: Requirements 10, 11, 13**

### Property 3: More claims never create a gap

For any input and any extra claim that the claim rules accept, the set of gap intervals after the claim is a subset of the set before it (the `short` count only falls).

**Validates: Requirements 12**

### Property 4: Suggestions only on tonight when rated high

For any input, `suggestSurge` returns an empty list unless the night is tonight and the night level is `high`; otherwise it returns at most 3 suggestions, each for a route rated `high` that has a gap, with no route twice.

**Validates: Requirements 22**

### Property 5: Suggestion text is safe

For any suggestion, the text contains no bird or death count, no risk word other than low, elevated or high, and no digit outside the time window.

**Validates: Requirements 23, 27**

### Property 6: Cancel then restore returns the slot

For any slot, cancel then restore gives the same slot apart from `updatedAt`, and create, edit, cancel and restore never change the claim list.

**Validates: Requirements 19, 21**

### Property 7: Edits respect claims

For any slot, claim count and change, an accepted edit never leaves `needed` below the claim count and never moves the window of a slot that has a claim.

**Validates: Requirements 18**

### Property 8: Accepted slots are valid

For any draft, a slot the rules accept passes the spec 3 slot validator and has a window of 15 minutes to 4 hours and `needed` from 1 to 20, and any draft outside those limits is refused. A clock time entered in the city zone and formatted back gives the same clock time, except where a clock change skips it.

**Validates: Requirements 16**

### Property 9: Saved slots round trip

For any list of valid slots, serializing then parsing gives the same slots. For any text, parsing never throws, and dropping an invalid entry leaves the valid ones unchanged.

**Validates: Requirements 5, 6**

### Property 10: Demo claims are idempotent and reversible

For any slots and claims, loading the demo plan twice gives the same claims as once, no planned claim exceeds capacity or overlaps a held slot, and clearing removes exactly the claims of `demo-` people.

**Validates: Requirements 25**

### Property 11: Names are text

For any display name, the people row sets it as text, never markup, with at most 40 characters.

**Validates: Requirements 24**

### Property 12: Reason split is lossless

For any night reasons and route reasons, no night reason appears in the route part, and the night part plus the route part (before the limit of two) cover every reason.

**Validates: Requirements 26**

## Error Handling

| Situation | What the person sees | Source |
|---|---|---|
| Slots loading | Layout with "Loading slots." in place | R4 |
| No slots tonight | "No slots posted tonight. Add one under a route." | R4 |
| No gaps | "Every route has a volunteer. Check the routes below for open places." | R4 |
| Window ended | "Tonight's patrols have ended." | R4, R11 |
| Slot source failed | "Could not load slots. Showing none. Retry." | R4 |
| Saved slots damaged | "Saved slots could not be read. Starting empty." once | R6 |
| Storage blocked or full | "Slots are not saved on this device." | R6 |
| Invalid field | Field named with the rule, nothing saved | R16 |
| Duplicate | "This slot is already posted." | R17 |
| Needed below claims | "3 people hold this slot. Choose 3 or more." | R18 |
| Time change on a held slot | "People hold this slot. Cancel it and post a new one, or change the number needed." | R18 |
| Cancelled slot held | "2 people hold this slot. They see it as cancelled." | R19 |
| Claim on a cancelled slot | "This slot was cancelled." | R9 |
| Replay night | Routes ranked, no gaps, "Slots are offered for tonight only." | R2 |

A failed load never clears what is on screen; the Retry line is added. Store methods return results and never throw. Demo seeding that hits a refusal (full, overlap) skips that claim silently and reports "Loaded 4 demo claims."

## Testing Strategy

PBT applies to the pure logic (gaps, slot rules, suggestions, serialize, demo plan, reason split). It does not apply to layout, wiring or the polish pass, which use DOM tests and screenshots.

- Property tests use `fast-check`, at least 100 runs each, each tagged "Feature: 04-coordinator-tools, Property N: ..." and placed in the task that builds the code. Generators build routes, slots with several claim counts, windows around sunrise and instants including before and after `now`.
- Unit tests per `lib` module with the real routes and sample slots. A gap test uses the real sample slots with and without demo claims.
- One shared suite for `SlotStore` runs against a memory store and `LocalSlotStore` with a fake storage object (throwing `setItem`, a fake `window` for `storage` events).
- DOM tests (happy-dom): org view section order, one amber primary, gap row with Add slot, add slot form errors, duplicate, edit refusals, cancel and restore with focus, extra patrol post in one tap, volunteer view updated on the same device, Load and Clear demo claims, Trained toggle visible in volunteer Details, hostile names as text, replay night, each state. A test fails if `fetch` is called.
- Clock: every function takes `now`. No test reads real time. Tests also run with `TZ` different from the city.
- Mutation checks at closeout: cancelled slots counted in gaps, the past not clipped, suggestion gate widened to `elevated`, cap off, needed-below-claims check removed, time change allowed with claims, restore not clearing `cancelledAt`, demo clear removing all claims, reason split keeping night reasons.
- Screenshots at 390 px and 1280 px for each UI task and hero shots in the polish task, checked against the `ux.md` list.

## Requirement coverage

| Requirement | Where |
|---|---|
| R1 to R4 | `org-view.ts`, `gaps-section.ts`, `patrol-copy.ts` |
| R5, R6 | `patrol-types.ts`, `slot-serialize.ts`, `local-slot-store.ts` |
| R7, R8 | `slot-sources.ts`, `context.ts`, `app.ts` |
| R9 | `patrol-types.ts`, `claim-rules.ts`, `boarding-pass.ts` |
| R10 to R15 | `coverage-gaps.ts`, `gap-row.ts`, `gaps-section.ts` |
| R16 to R21 | `slot-rules.ts`, `slot-editor.ts`, `org-routes-section.ts` |
| R22, R23 | `surge-suggestions.ts`, `surge-line.ts` |
| R24, R25 | `people-list.ts`, `demo-seed.ts`, `roster-store.ts`, `people-section.ts` |
| R26 | `reason-split.ts`, both route sections |
| R27, R28 | scans, CSS, DOM tests |
| R29 | module split, lint |
| R30 | polish task, `docs/demo-script.md` |

## Risks and open points

1. **Cross-tab races** on `localStorage` are reduced, not removed, as in spec 3. Fine for one device.
2. **Demo realism.** Demo claims are sample data and say so everywhere they appear; a test checks the label. The seed is deterministic so screenshots repeat.
3. **Gap algorithm edge cases:** slots that straddle `now`, slots outside the window, touching slots. The property tests cover them; half-open intervals avoid double counting.
4. **Few high nights.** Real tonight data often rates `low`, so judges may never see a suggestion. The night selector's replay nights are high-rated and show no slots (spec 3 R42), so the demo script uses the sample migration level picker under Details to set tonight to `high` (sample data, labelled). Task 7 checks that this path shows a suggestion.
5. **Spec 3 test changes.** Tests that count "Details" buttons and the old "org view has no routes" test change. Each change is logged.

## What spec 5 must reuse (written at Task 12)
Spec 5 (sharing between devices) should replace storage and transport, not the rules. Reuse these as they are.
- `SlotStore` (`lib/patrol-types.ts`: `list`, `create`, `update`, `cancel`, `restore`, `subscribe`) with its rules in `lib/slot-rules.ts` and the shared core `store/slot-store-core.ts`. A shared backend should implement the same interface and pass the same suite (`tests/slot-store.test.ts` runs against the memory store and `LocalSlotStore`). Edits with claims, restore, and the `adopt` call for sample slots live in the rules and the core, not the views.
- `ClaimStore` (`list`, `claim`, `release`, `subscribe`) with capacity, overlap and ended-slot rules in `lib/claim-rules.ts`. Claims are keyed by slot and person, so a merge of two devices must keep that key and re-run the rules on read.
- `computeGaps` and `orderGaps` (`lib/coverage-gaps.ts`): the only place gaps are computed, pure, takes `now`. Feed it merged slots and claims from any source.
- `suggestSurge` (`lib/surge-suggestions.ts`) and `surge-plan.ts` (window snapped to whole minutes so a posted slot stops the suggestion). Keep the gate: tonight only, night level `high`, route level `high`, cap from config.
- Roster and person records (`store/roster-store.ts`, `store/person-store.ts`, `lib/people-list.ts`): the Trained flag is per person ID. A shared version needs one owner for that flag.
- Demo seed (`lib/demo-seed.ts`): demo IDs start with `demo-`, sample IDs with `sample-`. Keep both prefixes out of anything shared, or label them, so invented people never reach another device as real volunteers.
- Storage keys: `layover.claims.v1`, `layover.slots.v1`, `layover.person.v1`, `layover.roster.v1`. A new format needs a new key version and a read that drops damaged records, as the current serializers do.
- Sample night season: `scoringNight` (`lib/night-model.ts`) scores the "Heavy, with rough weather" sample level as a fall night. Any shared view of tonight must apply it the same way, or two devices will disagree on the level.
- Still single-device: no pack, file or network exchange exists, and `ClaimStore.claim` on a second device cannot see the first device's claims.
