# Build plan review: ranks, commendations, commissions, difficulty

Written 2027-01-02 from the papers in `docs/studio/milestones/` and `docs/studio/quests/`, the earlier plans (`EXPANSION_DESIGN.md`, `events/SELECTION.md`, `HANDOFF.md`) and the source tree on `main`. `CORE_REVIEW_2.md` and `UI_HANDOVER.md` were read from `studio/events-gate`; they are not on `main`. There is no `BALANCE_REVIEW.md`. Nothing was run. Sizes and key counts are estimates.

The papers together ask for 9 ranks, 86 milestones (47 in `OPERATIONS.md`, 39 in `ECONOMY_AND_DIFFICULTY.md`), 114 commissions, four difficulty levels plus house rules, and about twenty systems the game does not have. The plan below builds 6 ranks, 24 commendations, 26 commission templates and three levels in five slices, and postpones or cuts the rest.

## 1. Inventory of demanded systems

S is days, M is one to two weeks, L is a month or more. "Schema" means a new block or field in `src/persistence/save.ts` with a migration.

| System | Size | Touches | Depends on | Schema | Test burden |
|---|---|---|---|---|---|
| Career state (rank, gates, promotion, probation) | M | `domain/operations.ts`, `simulation/systems.ts`, new `simulation/career.ts`, `simulation/objectives.ts`, `application/commands.ts` (refusals by rank), `content/stations.ts`, `content/track-classes.ts`, `content/bank.ts` | nothing new | yes | Node: gate table, promotion at New Year, command refusal per lock, migration. 2 browser specs |
| Board review, grade A to D | S | `simulation/accounting.ts`, `simulation/calendar.ts`, `ui/studio-flow.ts` (the year note lives there) | career state | rows inside the career block | Node only |
| Certificate card, career page, seal in HUD | M | `ui/studio-flow.ts`, `ui/rewards.ts`, `ui/next-step.ts`, `ui/studio-shell.ts`, locales | career state | none | 2 browser specs, i18n parity test |
| Difficulty level as founding parameter | S for capital, M with fare and cost factors | `content/norway.ts`, `content/europe.ts`, `content/tariffs.ts`, `simulation/finance.ts`, `simulation/forecast.ts`, `simulation/advisor.ts`, new-game dialog | bot harness for the factors | yes (founding field) | Node: every factor read through one function; forecast equals result on each level |
| Commendation ledger and evaluator | M | new `content/commendations.ts`, `simulation/career.ts` | career state; most entries need the year book | yes | one table-driven Node test per entry |
| Year book (per-year records: train-km, passenger-km, tonne-km, holds, left behind) | M | `domain/operations.ts`, `simulation/trains.ts`, `simulation/dispatch-stats.ts`, `simulation/transfer.ts`, `simulation/ledger-compaction.ts` | none | yes | Node: closes at New Year in both calendars, survives ledger compaction |
| Punctuality counter | S | `simulation/dispatch-stats.ts`, `simulation/departure.ts` | year book | inside year book | Node |
| Small use counters (loop crossings, goods-only deliveries per train, clean-loan flag) | S | `simulation/occupancy.ts`, `simulation/transfer.ts`, `simulation/bank.ts` | none | yes | Node |
| Edge traffic, line record, run record (N1, N4, N5 of `OPERATIONS.md`) | M | `simulation/motion.ts`, `application/construction.ts`, `rail/planner.ts` | none | yes | Node; perf check, since edge traffic writes on the train path |
| Yearly honours, records | S each | `simulation/career.ts`, year report | year book | inside career block | Node |
| Profile store outside the save (seals, region locks, hall of fame) | M | `persistence/indexeddb.ts`, `application/saves.ts`, menu in `main.ts` | career state | none, but a second store with its own version | Node with fake store; 1 browser spec |
| Order book (offers, instances, deadlines, deposits ledger) | L | new `simulation/orders.ts`, `content/orders/`, `domain/operations.ts`, `simulation/accounting.ts` (two ledger categories), `application/commands.ts`, `ui/` panel and cards | per-destination deliveries; tight money | yes | Node: draw determinism, each objective type, every exploit in `FRAMEWORK.md` 6. 3 browser specs |
| Per-destination delivery counter | S | `simulation/transfer.ts`, `simulation/industry.ts`, `simulation/town-needs.ts` | none | yes | Node |
| Needs estimator on the accept dialog | M | `simulation/forecast.ts`, `simulation/freight-forecast.ts`, `simulation/advisor.ts`, `simulation/bank.ts` | order book | none | Node: within 15 % of the build tools, per objective type |
| Giver standing, town demand factor (reputation) | S and M | `simulation/demand.ts`, `simulation/forecast.ts` | order book; the events branch plans the same town factor | yes | Node; forecast agreement |
| Quest sinks (temporary buyers) | M | `simulation/industry.ts`, `simulation/town-needs.ts`, `content/industries.ts` | order book | yes | Node; freight-forecast agreement |
| Special demand pools, tagged passengers | L | `simulation/demand.ts`, `simulation/station-service.ts`, `simulation/transfer.ts`, forecast | order book | yes | high: it changes the passenger model the bank and adviser read |
| XP, service marks, penalty notes, insurance, event extensions, wager and prestige forms, chains, dilemmas, rewards that are rights | S to M each | order book | order book, events on main | yes | each adds exploit cases |
| Stakes in works, works ledger, "served" test | L | `simulation/industry.ts`, `simulation/accounting.ts`, `application/`, works cards | freight rebalance | yes | high |
| Receivership and liquidation ladder | M | `simulation/bank.ts`, `application/bank.ts` | tight money | yes | touches the most tested system in the game |
| House rules, four adviser modes | M | `simulation/advisor.ts`, `ui/advisor-actions.ts` and every adviser surface | levels | yes | multiplies browser specs by mode |

## 2. Dependencies

The career spine (ranks R0 to R3, review, certificate, starting capital by level) depends on nothing that is not on `main`. The existing goals, `recentPeriodProfit` in `simulation/bank-credit-line.ts`, `creditRating` and `operations.delivered` supply every gate.

Freight rebalance on Rhine and Tyne comes before anything priced in the regional unit there: career gates, starting capital on the harder levels, deposits and penalties. `RHINE.md` says it plainly: with income twenty times the dearest purchase, every penalty is noise. Norway is balanced, so every slice ships for Norway first.

Year report and per-year records. The New Year note from `studio/after-blind` is on `main`, but I found it only in `src/ui/studio-flow.ts`; the domain state keeps `monthlyAccounts` and no stored year record. Slice 1 stores one review row per year (profit, grade). The full year book comes in slice 3 and is the gate for every "in one year" commendation, the honours, the records and a punctuality figure.

Events to `main`. The career spine does not need events. Events are needed for the safety commendations, event commissions, deadline extensions and insurance, all of which are postponed. Two couplings remain: both cards pause the game, so they need one queue with a fixed order (event card, year report, certificate); and the events branch already ships a setting `events.difficulty` with `off`, `gentle`, `normal`, `harsh` that changes at New Year. Section 3 folds it into the level.

More places per map. Needed for the R4 gate as written, for about a fifth of the commissions (N05, N11, N16, R23, the Tyne staiths) and for replay value. It changes world content and rendering and is the dearest item in browser tests. Slices 1 to 5 do not need it: R4 uses the fallback in `RANKS.md` ("all towns and two works sidings").

The order book needs tight money and the per-destination counter. Stakes need the rebalance and the order book. R6 to R8 need stakes.

## 3. Contradictions, decided

1. Money unit. `RANKS.md` uses P₀ (30-day profit of a first line, 33,000 NOK); the economy paper uses E (yearly profit of the starter network, 0.5 M NOK). These are two measurements that disagree by a quarter. Decision: one stored constant per campaign, E, measured by the bot harness on Rolling Line. P₀ is defined as E / 12 and never measured separately. Gates are written in E / 12, yearly thresholds in E scaled by `daysPerYear / 360`.
2. "Served" works at 70 % or 60 % of output by rail. Decision: 60 %, one function. It is not built before stakes exist.
3. XP or points. Decision: no XP. The player sees one currency, commendation points. A kept commission counts as a kept order for the rank gates, and three commendations reward kept orders (first kept, five kept, three in a row). The 400-XP service mark, its cap and the XP tables are deleted.
4. Day-long occasions. One economic day is 60 simulated seconds and a 12 km leg takes about 12 days, so market day, the six o'clock train, "two trains a day", "under 9 minutes" and "no train held longer than 3 hours" mean nothing. Decision: every duration is in economic days, no objective window is shorter than 20 days, service is counted as train calls per 30 days, and no text names an hour or a minute. Objectives tied to a time of day or a single day are cut.
5. Rank numbers. R0 to R8 of `RANKS.md` are the only ladder. The R1 to R5 and R1 to R6 columns in the catalogues are discarded. A template's minimum rank follows from its risk class: A from R1, B from R2, C from R3, D from R5.
6. Fixed or scaled sums. Decision: scaled. Reward, deposit and penalty are fractions of P30 at the offer with the floor E / 12, rounded to two figures and frozen in the instance. The NOK and pound sums in `NORWAY.md` and `TYNE.md` only tell the class. Subsidies as a share of the planner's quote stay.
7. Rounds every 60 days or yearly. Decision: at each New Year, as the owner said. Career mode always uses the 60-day calendar, so both answers are the same day and the board sits once a year. Commissions do not exist in free play for now, which removes the "post days" and the mid-year sitting.
8. Contract board and commissions. The framework wants two lanes on one engine. Decision: one lane. The board decided earlier is the New Year round: three offers, open 30 days, classes A and B without deposit and C with one. At a 60-day year that is an offer every ten to fifteen minutes of play, which is the cadence the rolling board was meant to give.
9. Two difficulty settings. Decision: the level owns the event setting. Level Line is gentle, Rolling Line normal, Ruling Grade harsh. The field on the events branch becomes a derived value; "off" stays available only in free play.
10. Four levels or three. The economy paper doubts in its own question 8 that testers can tell Mountain Line from Ruling Grade. Decision: three levels (Level Line, Rolling Line, Ruling Grade), no House Rules.
11. Project loans. The economy paper varies them by level (3, 3, 2, 2); the owner decided by rank. Decision: rank only. One at R0, two from R2, three from R4. The level row is deleted.
12. A failed order and the credit grade. Decision: it never moves the grade. Hand-back: free within 3 days on Level Line, otherwise the deposit or the penalty.
13. Punctuality. `RANKS.md` counts departures, `OPERATIONS.md` counts hold time. Decision: one figure, the share of arrivals whose trip had less hold than a content constant in ticks, kept in the year book and shown with the wording the train card already uses.
14. Top rank and required milestones. The economy paper wants R8 to require two named commendations; the ladder says none is ever required. Decision: the ladder's rule stands.
15. Old saves. Decision: they load as free play without rank or locks. Nothing is granted and nothing is taken.

## 4. Release plan

Order against the work in flight: the beginner fix round goes to `main` first, because slice 1 locks equipment and must not land on a first hour that is still broken. The events core and interface continue on their branch with one agent; the second agent builds slice 1 from `main`. Whichever is green first merges first.

### Slice 1: Laufbahn (about 1.5 weeks)

- Career or free play in the new-game dialog. Career is Norway, 60-day calendar. Rhine and Tyne stay free play until slice 2.
- Ranks R0 to R3 with the gates of `RANKS.md` 2.2 and the freight fallback (500 units for R3). Points needed: 3 for R2, 6 for R3. No railway minimum and no passive cap yet, because ten entries are too few for either.
- Unlocks: town station at R1, regional track at R2, city station at R3. Project loans one at R0 and two from R2. The goods shed stays open at R0, since the fix round is about making freight from the player's own station findable. Locked items are greyed with the rank named.
- Ten commendations, all on counters that exist or cost one integer:
  1. `eco.first-black`, 1 point
  2. `eco.year-in-black`, 2
  3. `eco.yield` step 1 (1 E in a year), 1
  4. `eco.yield` step 2 (3 E), 2
  5. first project loan repaid with no missed instalment (a shortened `eco.last-farthing`), 2
  6. `town.market`, 1
  7. `reg.opened`, 2
  8. O01 First Goods Train, 1
  9. B05 The Crossing Place, 1
  10. O06 Busy Single Line, bronze, 2
- Board review at each New Year with grade A to D from three figures the ledger has: operating profit after interest, its change against the year before, missed instalments. From R3 a promotion waits for the sitting.
- Probation with the two triggers that exist today (rescue plan or credit grade D; two negative reviews in a row). It blocks promotion and takes the second loan slot.
- Two levels: Level Line exactly as today, so existing tests and playtest evidence hold, and Rolling Line with 60 % starting capital.
- Certificate card, seal in the HUD, career page replacing the goal box at 5/5, board section in the year note.

Done when: a scripted Norway career reaches R1 between day 80 and 120 and R3 by day 700 on Level Line; a save at each rank loads and reports the same rank; a command for a locked item is refused with its reason; schema migration from 18 passes; two new browser specs are green.

The owner can: found a career, be promoted three times, get a bad grade by running at a loss, and see what R1 will open.

### Slice 2: tight money (1.5 to 2 weeks)

Bot career harness as a Node script outside `npm test`. Freight rebalance on Rhine and Tyne (wagon payback three to six years), and the Tyne harbour takes steel without oil. E measured for all three regions. Fare and cost factors for Rolling Line only if the harness shows largest cash over dearest purchase above 3 through year 10. Career opens for Rhine and Tyne.

Done when: the checks 1 to 4 of the economy paper's section "To be verified by simulation" pass in the harness. The owner can play a Rhine career in which a wagon is a decision.

### Slice 3: year book and the second shelf (2 weeks)

Year book and punctuality. Fourteen more commendations for a total of 24: O02, O03, O04, O05, O09, B01, B02, B09 bronze, `eco.house-grown` step 1, `eco.clear-of-bank`, `town.roofs` 25 and 100, `town.no-site-waits`, R05 bronze (Tyne). Three yearly honours (Clear Road, No Site Left Waiting, Prompt Payer). Four records (best year's profit, most freight in a year, longest Clear Road run, busiest single line). Railway minimum and passive cap switched on. Profile store with seals, and the region lock: second region at R3.

Done when: every commendation has a table test with a save that earns it and one that just misses it; year book rows are equal after save and load in both calendars. The owner can open a career page with a gap in the honours row and want to close it.

### Slice 4: order book (2 weeks)

One lane, New Year round of three, Norway only, ten templates on three objective types (`deliver` per destination, `connect`, `service` as calls per 30 days): schoolhouse timber (N01), logs before the frost (N03), lumber to Fjellhavn, mail quantity, the consul's wager as class C (N09), summer visitors to Fjellhavn and to Sundvik counted above the 90-day baseline (N08), the Granli to Fjellhavn line with subsidy (N06 without the grade clause), a works siding (after R03), winter service as calls per 30 days (N14 without weather). Deposit, penalty, 30 % held back for 90 days, partial result at 70 %, exposure limit. Three commendations for kept orders; kept orders replace the freight fallback in the R3 gate.

Done when: the same seed and actions give the same offers after a reload; the scripted player completes every offer shown with the stated investment; no order causes a rescue plan on either level. The owner can take a wager at New Year and lose a deposit.

### Slice 5: the hard end (2 weeks)

R4 and R5 with the third loan slot, main line class and electrification moved behind them, third region at R5. Ruling Grade with dismissal after a third failed review in one probation. Order pools for Rhine and Tyne, eight templates each from their top-ten lists, restricted to the three objective types.

Done when: a competent bot survives ten years on Ruling Grade in 7 of 10 seeds and an idle company is dismissed before year 4.

## 5. Cut and postponed

Cut outright:

- XP, service marks and every XP table. A second bar for the same thing.
- The separate rolling contract board. The New Year round does its job.
- Mountain Line and House Rules. Each level multiplies balance runs by three regions.
- Special demand pools and tagged passengers, with every market day, regatta, cup tie and Whit Monday. They change the passenger model that bank, adviser and planner share, for events that last one train trip.
- Objectives tied to an hour or a single day: night mail per night, morning express, six o'clock men, `onTime`, the committee train.
- Wager form, prestige form, double or nothing, insurance, penalty notes. The class table with an exposure limit already lets a player lose money.
- Recurring characters with memory, chains, dilemmas, rewards that are rights.
- Receivership and liquidation. Dismissal is the one ending; the bank's rescue plan stays as tested.
- Adviser modes per level. The adviser is the most tested surface and the red team's complaint was about what it proposes, which levels do not fix.
- Hidden commendations, the company album with camera poses, the letter of recommendation, JSON export of the profile, cosmetic livery choices, the hall of fame beyond seals.
- Decade-long entries (O08, S09, H01, H05, `reg.decade`, `town.built-by-rail`). No blind player has passed year 5.

Postponed until a named condition:

- Safety and regional event commendations, event commissions, deadline extensions: until events have been on `main` for one blind round.
- Quest sinks: until house coal is decided as a permanent town demand or not. A temporary buyer that the freight forecast cannot see is a trust risk.
- Edge traffic, line record, run record and the commendations on them (B08, E01, E03): after slice 5. They are the best entries in the operations paper and the dearest counters.
- Stakes, R6 to R8, the industry leg: until blind players reach R5 and the rebalance has held for two rounds.
- More places per map: its own slice after slice 5.
- Rail share, era calendar, slump entries, charters: they belong to the two-month part of `EXPANSION_DESIGN.md`.
- The remaining 88 commission templates: write none until slice 4 has been played blind.

## 6. Risks to what works

Save migrations. `main` is at 18 and the events branches use 19. Rule: a schema number is assigned at merge to `main`. Each branch keeps its migration as one step and one constant, and the branch that merges second renumbers and regenerates its fixtures. Expected order: events 19, career 20, year book and counters 21, order book 22. If slice 1 is green first it takes 19 and events renumber. Slice 1 and slice 2 share one step; slice 5 needs none.

Determinism and fingerprints. Career, commendations and orders evaluate once per economic day as pure functions of saved state and never draw from `rngState`. Offers use a stable hash of seed, region and round, as the event director does. Level and career mode are founding parameters like the calendar and must not enter world generation. Level Line keeps every factor at 1.00 so that no existing fingerprint or balance figure moves.

First hour. The locks in slice 1 sit on three items no tester reached. The check is a blind game: if a player clicks a greyed item and the diary reads as "taken away", the town station goes back to R0. R1 must arrive inside 30 minutes or the ladder is invisible in the first session.

Performance. Daily evaluation of 24 commendations and three orders is negligible. Counters written per tick are two integer increments in slice 1. Edge traffic is the only counter on the train path and is postponed for that reason. The career page must be built on open, not kept live.

Text volume. The locales hold 1,597 keys each. Slice 1 adds about 90 per language. The full papers would add roughly 900 more per language, every one needing a German and an English line in period tone. Each template and commendation ships only with both texts and the parity test.

Test time. A full browser run costs about 45 % of a battery. Each slice may add at most three browser specs; rules go into Node tests; bot careers run as a separate script, one at a time, never beside a browser run.

## 7. Verification per slice

| Slice | Node tests | Bot careers | Blind playtest question |
|---|---|---|---|
| 1 | gate table, promotion timing, lock refusals, probation in and out, migration 18 to next, old save is free play | Norway, Level and Rolling Line, 20 seeds: day of R1, R2, R3 | Does the diary name the title? Does the player open the career page unasked? Does anyone mention the grade? |
| 2 | every tariff read goes through the level; forecast equals result per level | three regions: wagon payback, cash over dearest purchase, E | Does the player weigh two purchases against each other on Rolling Line? |
| 3 | one earn and one miss per commendation; year book after save and load; compaction | share of careers earning each entry by year 10; none above 90 %, none at 0 | Which commendation did you try for on purpose? |
| 4 | draw determinism, exploits E1 to E8, exposure limit, frozen terms | scripted player, 200 seeds: kept share per class within 10 points of 0.90, 0.75, 0.55 | Did you build something you would not have built? Did you decline an offer, and why? |
| 5 | dismissal path, region lock, R4 and R5 gates | Ruling Grade survival 7 of 10; idle company dismissed before year 4 | In which year would you stop? (today: year 3) |

## 8. Decisions for the owner

1. Career always on the 60-day calendar. Recommended: yes, it makes "once a year" frequent enough and removes a second clock.
2. First career region fixed to Norway until Rhine and Tyne are rebalanced, then free choice. Recommended: yes.
3. Three levels and no House Rules. Recommended: yes.
4. Experience shown as commendation points only, with no XP figure. Recommended: yes.
5. The contract board and the commissions are one New Year round. Recommended: yes.
6. Old saves continue as free play without rank. Recommended: yes.
7. Slice 1 may reach `main` before the events if it is green first. Recommended: yes, it is the change in feel that was asked for.
8. Stakes in works and ranks R6 to R8 wait until blind players reach R5. Recommended: yes. Until then the career page shows six ranks and no promise beyond them.
9. House coal as a permanent town demand on the Tyne in place of quest sinks. Recommended: yes, as part of the rebalance in slice 2.
10. Higgsfield asset licence. Recommended: review before any public build. The seal is assembled SVG and adds no generated asset.
