# Save game format

**Construction extension, 2026-09-15:** CON-01 implements the first [station-first construction migration](docs/construction/STATION_TRACK_DESIGN.md). Later alignment schemas remain staged behind their implementation slices.

Current experimental format: `{ "schemaVersion": 13, "gameVersion": "0.13.0", "state": GameState, "planning": PlanningDraft | null }`. Schema 7 records station layout, orientation, platform pad, stable connection ports, station-owned internal edges and historical station construction cost. See src/persistence/save.ts for exact runtime validation and src/domain/model.ts + operations.ts for records.

Authoritative state includes tick/start year/ID counter/RNG, campaign/content/generator versions, rail graph, stations, trains/cargo/route state, towns, industries, finance ledger, objectives and **operations**. Operations holds OD demand, service direction/stop cursor/condition/cost remainder, exclusive reservations, built engineering spans/base costs/upkeep, edge electrification status/historical cost/upkeep, industry cycles, per-town economy state, delivered totals, completed objectives, monthly accounts and command sequence.

Strict schema rejects unknown fields, nonfinite values, invalid IDs/quantities, future versions and malformed JSON. Semantic validation rejects dangling IDs, duplicate/stale IDs, disconnected train paths, invalid arrival distance, future cargo/demand/transaction timestamps, self-demand, unknown Norway station/vehicle content, Norway vehicles used before their catalogue year, station storage beyond its class capacity, duplicate reservations/objective completions, invalid service stops, noncontiguous/incomplete engineering spans and cash-ledger mismatch.

Schema 1 (0.1.0 foundation) → 2 validates the old strict shape and initializes the original operational state. Schema 2 → 3 adds deterministic town economy, 3 → 4 adds mail, 4 → 5 adds the 1900 campaign epoch and 5 → 6 adds explicit unelectrified edge records. Schema 6 → 7 marks every old station as `legacy-node` and records its class value without changing node IDs, curves, motion, reservations, routes, costs or eligibility. A registry supplies sequential pure migrations; each advances exactly one version. Regression tests cover all old formats, preserve their input values and reject a nonadvancing migration.

The IndexedDB backend uses database rail-frontier, version 1, slots keyed by id. Each record has id/name/modifiedAt/json. Metadata and payload write atomically in one transaction. The browser exposes named manual saves, an autosave slot, continue-latest, rename, confirmed deletion, per-slot export and file import. Reads wait for queued writes, and a rejected write is surfaced without poisoning later save attempts. The autosave slot is written by `AutosavePolicy` (application/autosave.ts): as soon as something was built or bought (track, station, train, line, loop, loan), when a new game day begins, and on `visibilitychange` to hidden and `pagehide` when anything changed since the last write. A write started while the page is being closed is best effort: IndexedDB gives no guarantee that it completes, which is why every building action is saved at once. Practice sessions and the menu background are never autosaved. No schema change: the format stays at version 18.

Portable exports use `{ "format": "rail-frontier-save", "formatVersion": 1, "name": string, "exportedAt": ISO-date, "save": SaveEnvelope }` and the `.railfrontier.json` suffix. Import also accepts a raw SaveEnvelope for recovery from earlier builds. It canonicalizes the migrated document to schema 11 and creates a new slot; it never activates the imported company automatically. The registered campaign/world definition is checked before that slot is written.

Public parsing is capped at 20,000,000 UTF-8 bytes. A structural preflight runs before Zod and graph compilation: at most 25,000 rail nodes/edges, 5,000 stations/routes/towns/industries, 2,000 trains and bounded ledger, demand, reservation, account, vehicle, path, cargo, stop and engineering-span collections. These limits exceed the documented 5,000-edge scale profile while bounding validation cost.

On load: parse/migrate/validate before replacing the live state; check campaign and generator compatibility; reset render-clock accumulator; rebuild derived caches. The study verifies its fixed campaign/generator. Production loader needs content registry and must rebuild scene/cache for the loaded network. No wall time/offline earnings. Slot timestamps are metadata; they do not influence deterministic game time.

Verification saves at a paused tick, advances, reloads the browser, loads from IndexedDB, compares the entire state and resumes. Core regressions cross dwell, turnaround, passenger payment, freight payment and all historical migrations.

Remaining release work: cross-tab conflict policy/version upgrades and a permanent released-fixture archive. Browser storage estimates are advisory because the browser reports an origin-wide quota. Quota/private-mode errors are translated into recovery guidance. Malformed, incompatible and over-limit imports create no slot; failed UI loads/imports leave the running company unchanged.

## Planning metadata (schema 10)

Schema 7→8 adds semantic terrain operations; 8→9 adds optional tutorial learning. Schema 9→10 preserves the entire game state and initializes `planning: null`. `deserializeDocument` returns both game state and planning; the existing `deserialize` API returns game state for simulation callers. `GameSaveManager` captures the draft with the same snapshot and slot write as the game state, preserves it through rename/export/import, and restores it only after successful activation.

A version-1 PlanningDraft contains `current`, `past` and `future` route drafts. Each has at most 64 finite world-space wish points, a completion flag, a registered track standard and nullable exact selected cubic curves (at most 128). Each history stack has at most 30 entries. Preflight caps counts before full validation. Complete drafts need endpoints; selected designs must join continuously and match those endpoints. Prices, worker/cache state, meshes, engineering quotes and already-purchased infrastructure do not belong in this metadata.

History and selected geometry are retained across tools and saves. Restore runs the usual live terrain/certification/quotation path before purchase; command validation still controls funds, graph revision, port compatibility and atomic construction. A later rule/terrain change may make the retained design unbuildable: retain the sketch for editing and report the problem, rather than silently substitute an unrelated railway. Rejected alternatives are transient and may be recomputed. Successful building clears the draft. Language and camera preferences remain separate presentation data.


### Schema 10 → 11: station formation below the rails

The former station-pad target equalled the railhead, burying ballast and sleepers in terrain. Migration 10→11 lowers each explicit station-pad `targetElevationM` by 0.55 m after checking its old height contract. Rail nodes, curves, station orientation/length, trains, routes, cash, historical construction costs and retained planning drafts stay unchanged. The explicit target is persisted, so reload does not apply the offset again. Older formats continue through the same sequential chain; stations without pad operations are unchanged. Patch generator version 1 still evaluates explicit targets with the same algorithm.

New station pads use the corrected target. The standard bed preparation is included in the station purchase price; the existing balanced site-grading quote remains unchanged. Runtime platforms derive their length from the saved footprint, not a subsequent class upgrade, and clear the rolling-stock envelope.

### Schema 12: daily running costs, compaction and starter aid

These changes need no migration. Schema 12 also accepts the ledger category `grant`; older schemas still reject it. Builds made before this change cannot read a save that contains a grant.

Saves with one running-cost entry per tick load unchanged. The next day boundary merges those entries, as described in `ECONOMIC_CONTRACT.md`. The ledger limit is 160,000 entries (previously 100,000), because an earlier build could write a longer ledger than it could read back. The 20 MB limit still applies.

## Earthwork slopes: alignment operation version 2

New track stores its `alignment` terrain operation with `version: 2`. Version 2 grades real slopes that run out on natural ground: cuttings 1:1, embankments 1:1.5, both steeper farther out. The formula is in `src/world/earthwork-surface.ts`. Operations with `version: 1` in existing saves keep their own formula, so their terrain heights do not change. Both versions may occur in one save. The schema version and `patchGeneratorVersion` stay as they are, because a reader of schema 11 accepts both; builds older than this change reject a save that contains version 2.

Version 1 earthworks could end in a vertical step at the patch border, which showed the sky. The renderer now closes such a step with a rock face. This is drawing only and is not stored.

### Schema 12 to 13: town growth and calendar

Schema 13 adds `operations.townDevelopment`, one record per town: growth points, building material in store and received in total, passenger satisfaction, passengers boarded today, town phase, up to four construction sites, and the buildings finished during the game. The starting town is not stored; its size follows from the region. The cargo kind `materials` is new. `daysPerYear` (360 or 60) fixes the company's calendar.

The migration keeps population, cash, cargo and `townEconomy`. Existing companies receive the 360-day year. The phase follows from the population, and there are no sites or finished buildings yet. Towns that are served in the old save receive 500 growth points, so their first site opens within days. Loading rejects missing towns, duplicate building ordinals, more than four sites and more than 1,000 buildings per town. Older formats pass through the same chain.

### Schema 13 → 14: the bank

`state.company.bank` is `{loans, loansRepaid, lastMissedMonth, onTimeStreak, founderLoanUsed}`. A loan is `{id: "loan:N", kind: "project"|"founder", principal, balance, interestDue, arrears, rateBp, termMonths, instalment, startTick, firstDueMonth, monthsPaid, missedInRow, rescue, stationIds}`. Months here are the bank's fixed 30-day periods since tick 0. The ledger gains the categories `loan-draw`, `loan-repayment` and `interest`; schema 13 rejects them.

The migration adds an empty bank: no loans, the neutral grade B, `founderLoanUsed: false`. Whether the starter aid was used still follows from the `grant` ledger entry of older saves. The credit line is derived from the monthly accounts, so nothing is saved for it and its smallest size equals the old overdraft.

Validation: at most 16 loans (checked before full parsing); loan IDs are unique among all entities and below the ID counter; `balance ≤ principal`; `0 < balance + interestDue ≤ 1.5 × principal`; `arrears ≤ balance + interestDue`; every loan has exactly one `loan-draw` ledger entry with its ID, amount and start tick; station references exist; at most one founder loan and only when `founderLoanUsed` is true; `lastMissedMonth` is not in the future. Saves stay small: a loan is about 300 bytes, and interest and repayment entries are merged per month like other operating entries.

### Schema 14 → 15: turnouts, passing loops and waiting statistics

Format `{ "schemaVersion": 15, "gameVersion": "0.15.0", ... }`. The migration adds `operations.network = {version: 1, turnouts: {}, loops: []}` and `operations.lineStats = {}` and changes nothing else. Rail nodes, edges, trains, routes, reservations and cash stay as they are.

New optional fields, absent in migrated saves until the game writes them:

- `railway.nodes[].turnout: true` marks a built turnout. Trains pass it only along a smooth leg. Older junction nodes have no mark and keep the previous, looser path rule.
- `railway.edges[].preferred: "forward" | "reverse"` is the running direction of a passing-loop track.
- `operations.trainServices[id].hold` says why a train stands (`line`, `platform`, `loop`), where (`stationId` or `loopKey`) and for which train. `waitingSinceTick` orders waiting trains. `passUntilLeg` is set when the deadlock breaker lets a train pass.

`operations.network.turnouts[nodeId]` holds template (`T190`, `T300`), hand, year and price. `operations.network.loops[]` holds the two turnout nodes, usable length, clearance length and the town and compass direction that name it. `operations.lineStats[routeId]` has `day` and 30 daily counts of ticks the route's trains stood waiting for track; index 0 is `day`.

Validation: a turnout node has at least three tracks; every turnout record names a marked node; loop nodes and hold references exist; loop keys are unique.

`operations.reservations` keeps its shape but changes meaning. It used to be rebuilt from nothing every tick. It is now the saved set of grants: a train keeps an edge until its tail has left it. Reservations for trains or edges that no longer exist are dropped on the next tick.

### Schema 15 → 16: station tracks, goods shed, station counters, advice, level crossings

Format `{ "schemaVersion": 16, "gameVersion": "0.16.0", ... }`. The migration adds `operations.stationStats = {}`, `operations.advice = {dismissedUntilDay: {}}` and `operations.network.crossings = []`. Stations, rails, trains and cash stay as they are; every station keeps its single platform track.

- A `single-platform` station layout may carry `tracks[]` and `freight`. A track has `index` (2 to 4), its own `stopNodeId`, the `edgeIds` from throat to throat (or to the buffer stop), `offsetM`, `bay` (`a`, `b` or null), year and price. `freight` is `{kind: "goods-shed" | "freight-yard", side, builtYear, constructionCost}` or null. The layout kind and version did not change, so code that only knows the first track keeps working.
- `operations.stationStats[stationId]` has `day` and daily counts with index 0 for `day`: `platformWaitTicks` (10 days), `freightLeftBehind` (10 days, units) and `freightHandled` (30 days, units). A record is written when the first event happens.
- `operations.advice.dismissedUntilDay[key]` is the day a dismissed suggestion card may return.
- `operations.network.crossings[]` holds `key`, `position`, `roadHeadingRad`, `townId`, year and price of each level crossing.

Validation: track nodes and edges exist; counters belong to existing stations; a crossing's town exists.

## Works grounds: terrain operation `works-bench`

A world created from now on may hold terrain operations of kind `works-bench`, version 1: `id` (`terrain:<sequence>:<industry id>:<part>`), `sequence`, `industryId`, `part` (0 the main building, 1 the second), `center` (its `y` is the floor), `orientationRad` (heading of the rail side, as a model is turned), `halfXM`, `halfZM`, `targetElevationM`, `cutM3`, `fillM3`, `bounds`. The ground is level inside the turned rectangle and 9 m beyond it; outside, a cutting may rise at 1:1 and an embankment may fall at 1:1.5, with the slope formula of alignment version 2. The floor is the height at which cut and fill balance. Formula and search are in `src/world/works-ground.ts`.

The operations are written once, by `addRegionalIndustries`, when the world of a new company is made. All of them share one sequence number. They cost nothing and leave no ledger line. The schema number stays 16: the list of terrain operations only gained a kind, and no existing save holds one. A save without these operations is not changed on load; its works are sited by the renderer as before, on a masonry plinth where the slope asks for one. An older build cannot read a save that holds a `works-bench`.


### Schema 16 → 17: private sidings

Format `{ "schemaVersion": 17, "gameVersion": "0.17.0", ... }`. The migration changes nothing but the two version fields: no works of an older company has a siding, and every station keeps its layout.

New in 17 is a third station layout, the loading point of a private siding:

- `station.classId` is `works-siding`; `townId` is `null`; `storage` is empty. The class has no catchment, a platform length of 140 m (the longest train that may call) and an upkeep of 15 a day.
- `station.layout` is `{kind: "works-siding", version: 1, industryId, stopNodeId, throatNodeId, edgeIds, usableLengthM, turnoutNodeId, seat: {x, z, yaw}, builtYear}`. `edgeIds` is the loading track from its throat to the buffer stop, where trains stop (`stopNodeId`, equal to `station.nodeId`). `turnoutNodeId` is the turnout on the older line, or `null` where the branch starts at a free rail end. `seat` is where the works stood when the track was laid; the renderer keeps the works there.
- Turnout, branch and loading track are ordinary rail edges with their own cost records and `alignment` terrain operations, built by the command `connectSiding {industryId, curves, from, expectedRevision, quotedCost, rulesVersion}`.

Validation: class and layout kind agree; the industry, the three nodes and the edges exist; a works has at most one loading point; the edges form one chain from the throat to the stop node, and nothing else meets the stop node.

The works railway (works track, shunter and works wagons) is scenery and is not saved.

### Schema 17 → 18: wagons on order

Format `{ "schemaVersion": 18, "gameVersion": "0.18.0", ... }`. The migration changes nothing but the two version fields. Until now an order for a moving train lived only in the interface and was gone after loading.

New optional field, absent when nothing is on order: `operations.trainServices[trainId].orderedVehicleIds`, 1 to 8 vehicle IDs in the order they were placed. The command `orderWagon {trainId, vehicleId}` writes it; no money is taken. When the train stops at a station, the simulation couples the wagons and posts one `vehicle` expense each. A wagon that no longer fits the platforms of the line, or that the company cannot pay at that moment, is dropped from the list without a charge.

Validation: every ordered ID is a wagon on sale in the campaign's region.

### Schema 18 → 19: career and order book

Format `{ "schemaVersion": 19, "gameVersion": "0.19.0", ... }`. The migration adds `state.career = null` and `state.orders = null` and changes nothing else, so a company from before careers continues as free play: no rank, nothing locked, no offers. The number of this step is held in one place (`SAVE_SCHEMA_VERSION` in `src/persistence/save.ts`); the shapes of the two blocks and their checks are in `src/persistence/career-schema.ts`.

Both blocks are null in free play and both are set in a career. A career is founded only on a new company (`foundCareer` in `src/simulation/career.ts`).

`state.career`: `difficulty` (`level` or `rolling`), `rank` 0 to 3, `promotions` (the day each rank was granted), `certificate` (a rank whose certificate card is still open, or null), `record` (the service record: commendations and kept commissions with day and weight; experience is the sum of the weights), `marks` (running totals of revenue, operating cost, interest, waiting ticks and train ticks at the end of each 30-day period, 13 at most), the counters `heldTicks`, `trainTicks`, `goodsUnits`, `loopPasses`, `loopWaiting`, `busyDays`, `lines` (one record per line built in one order between two stations: cost, the adviser's estimate, length) and `sittings` (the board's graded years with the target it set).

`state.orders`: `seed`, `round` (round n falls on day 60 n), `offers` (up to three, with their terms frozen), `acceptedRound`, `active` (the running commission, or null), `history` (the last 40 closed commissions; a kept building commission carries `holdback` until the rest of its reward is paid or lost), `offered` (the round in which each template was last offered) and `deliveries` (units per cargo and town in 30-day periods, for the trailing figures the offers are drawn from).

Two ledger categories are new: `deposit` (taken at signing, returned when the commission is kept) and `commission` (rewards and penalties). Reports count neither as revenue or cost.

Validation: the blocks exist together; `promotions` has one entry per rank; no record, mark or sitting lies in the future; commendations are known and unique; line records and commissions name stations and towns that exist; offers belong to the current round; the running commission is marked as running and history entries are closed.
