# Commissions ("Zusatzaufträge"): the rule framework

Status: design, 2027-01-02. Nothing here is built and no code was run. The four quest catalogues (Norway, Middle Rhine, Tyne, special and era-linked) plug into this document. `NORWAY.md` and `TYNE.md` were written before it and assume fixed sums and free XP bands; 1.3 says how they map. Ranks R0 to R8 and commendation points come from `milestones/RANKS.md`, the four difficulty levels (Level Line, Rolling Line, Mountain Line, Ruling Grade) from `milestones/ECONOMY_AND_DIFFICULTY.md`. Both appeared while this was being written, so section 4 was fitted to them afterwards. Three places where this paper and those two disagree are listed in section 9.

Every success rate, expected value and XP pace below is a tuning target. None has been measured. Section 5.5 says how to measure them.

## 0. Terms and units

Units are those of `events/DIRECTOR.md`, so events, the bank and commissions speak one language.

- Day: one economic day (1,200 ticks). All deadlines and durations are in economic days and are never scaled by calendar.
- Y: 360 economic days. Six calendar years in a 60-day company, one in a 360-day company.
- P30: average operating profit per 30 days over the last 90 days, with the director's floor (about 33,000 in Norway).
- L: cash plus the unused working-capital line, minus any term loan drawn in the last 30 days (see exploit E4).
- Round: the moment offers are drawn. One round every 60 economic days. In the career calendar (60 days per year) that is every New Year, together with the year report. In the 360-day calendar it is New Year plus five "post days" in between. Without this, the slow calendar would see one sixth of the commissions per hour of play.
- Commission: an optional extra order with a named giver, a stake and experience. "Quest" in code and in this document.
- Contract: a bread-and-butter transport order from the board decided in `EXPANSION_DESIGN.md`.

## 1. The template

A catalogue entry is static content (`src/content/quests/<region>.ts`). It is never stored in the save. The save stores instances with their terms frozen at acceptance.

| Field | Type | Rule |
|---|---|---|
| `id`, `version` | string, int | Stable. An instance refers to `id@version`. |
| `region` | campaign id or `any` | Which pool it belongs to. |
| `giver` | `{kind, refId}` | kind: town, works, post, state, bank, society. Must be a place or body that exists on the map, so the card can point the camera at it. |
| `title`, `brief` | text keys | Brief is at most 60 words, says who wants what and why, in era tone. No number in the brief that is not also in the terms. |
| `kind` | `standard`, `unique`, `era`, `event` | unique: once per company. era: fixed calendar window. event: offered by an event of the director, outside the round. |
| `riskClass` | A, B, C, D | See section 5. Fixed per template; the catalogue may ship the same idea in two classes as two templates. |
| `minRank` | R1 to R8 | Not below the class minimum in 4.5. |
| `eligible(snapshot)` | predicate | Conditions to be offered: era window, places that exist, what the company has (a station in town X, a stake in works Y, at least one freight train). |
| `objective` | one of the types in 1.1 | One objective. A second one is allowed only as a side condition ("and no day without a train at X"). |
| `params(snapshot, u)` | function | Fills target, quantity and deadline from the company's state and a hash value u. Section 2.3. |
| `durationDays` | range | A 30 to 60, B 60 to 120, C 90 to 180, D 120 to 360. Floor 30. |
| `footprint(instance)` | list of sites | The stations, routes and works the objective depends on. Used for event extensions (5.4) and the map highlight. |
| `rewardMoney`, `deposit`, `penalty` | fractions of P30 | Defaults come from the class table. A template may move each by at most plus or minus 25%. |
| `xp` | int | Default from the class table, plus or minus 20%. |
| `reputation` | `{townId?, factor, days}` | Section 1.2. |
| `inKind` | optional | Wagons or a locomotive lent by the giver for the duration. Money at signing is allowed only when the deposit is at least as large. |
| `needs(instance)` | text plus figures | The honest estimate shown before acceptance: investment, trains per day, wagons. Computed by the same functions the adviser and bank use. |
| `cooldownRounds` | int | Default 8. |

### 1.1 Objective types

Each is evaluated once per economic day by one pure function over counters that exist or are cheap to add. Everything is measured as a change since acceptance, or as a state held for a number of days. No objective reads cash, loans or company value.

| Type | Measures | Source today |
|---|---|---|
| `deliver` | quantity of a cargo (or passengers, mail) delivered to a named station, works or town after acceptance | `operations.delivered` is company-wide; needs a per-destination counter in `stationStats` |
| `service` | at least n trains a day at a station for k days out of the last m | `station-service.ts`, `stationStats` |
| `journey` | a through run A to B inside t hours on k days out of m (mail, expresses) | `dispatch-stats.ts`, `lineStats` |
| `connect` | a named place has a station with track, and a first paid delivery from it, by the deadline | `coverage.ts`, `delivered` delta |
| `building` | a named town building completed | `completedBuildings` |
| `fluid` | waiting time for track on a route below x for k days | `lineStats.heldTicks` |
| `profit` | operating profit of a named route or the company over the period | `monthlyAccounts`, route reports |
| `upgrade` | a stretch electrified, doubled or given a loop, and used by n trains in 30 days | `operations.infrastructure`, `network` |

### 1.2 Reputation

`SELECTION.md` rule 12 allows one reputation mechanism in the first release: a timed demand factor on a town, with its figure on the card. Commissions use that and add one small integer.

- Town or works giver: success gives +5% demand in the giver's town for 90 days (C and D: +8% for 120 days). Failure gives minus 5% for 90 days. The figure is on the accept dialog.
- Giver standing: an integer from minus 2 to +3 per giver. Success +1, failure or abandonment minus 1. At minus 1 or lower the giver offers nothing for 4 rounds. C and D templates need standing 0 or higher with that giver. Standing is shown as words on the giver's card ("the sawmill remembers last winter").

### 1.3 Mapping the catalogues that exist

- Sums. `NORWAY.md` and `TYNE.md` quote whole NOK and pounds. Read each sum as the value for a company at P₀ (the regional unit of `RANKS.md`, about 33,000 NOK in Norway) and scale it by P30 / P₀ when the offer is drawn. The scaled figure must land inside the class band of 5.1, plus or minus 25%; if it does not, the template is in the wrong class.
- Risk words. "low" is class A, or B when there is a deposit. "medium" is C. "high" is D.
- XP. The catalogues run from 20 to 700. Use the class defaults of 4.2 and the plus or minus 20%.
- Passenger targets. Norway sets them from the demand model (population) and not from last year's traffic. That is a valid baseline for 2.3 and better against exploit E5.
- Subsidies quoted as a share of building cost (N06, TY-02) are a reward paid on completion and count against the class band at the planner's quote.

## 2. Offer rules

### 2.1 How many and when

- Each round draws 3 offers from the region's pool. They are shown with the year report and stay open for 30 days.
- The player may accept 1 per round (2 from R6).
- Active at once: 1 at R1 and R2, 2 at R3 to R5, 3 from R6.
- No round at R0, and none during the director's grace period: before day 180, before two earning trains, or while P30 is not positive. The first round always contains at least one class A offer from a giver the player already serves.
- No round during a rescue plan. Active commissions keep running.
- A round's three offers never share a giver, and at most two share an objective type.
- The class mix of a round follows rank: R1 and R2 draw A, A, B. R3 and R4 draw A, B, C. R5 and up draw B, C and one of C or D. If the pool has no eligible template for a slot, the slot drops one class. A round may show two offers rather than pad with a bad one.
- Event and era commissions arrive outside the round with their event card, at most one per Y, and use a normal slot. If no slot is free the card says so and the offer waits 10 days.

### 2.2 Determinism

Same method as the director: no shared stream, only stable hashes.

```
u(round, channel, index) = hash32(questSeed, regionId, round, channel, index) / 2^32
```

`questSeed` is derived once from `world.seed` and stored. Channels: 0 order of candidates, 1 parameters, 2 tie-breaks. The draw is a pure function `drawRound(questState, snapshot, round)`. The snapshot is taken at the end of the last day before the round. Loading a save and replaying gives the same three offers. The player's actions change which templates are eligible and how large the targets are, and nothing else.

To stop the player shaping offers just before New Year, the snapshot uses trailing figures only: P30, deliveries per destination over 90 days, the largest fleet of the last 180 days, route capacity as built 30 days ago.

### 2.3 Achievable but not trivial

Each template computes two figures from the snapshot.

- Baseline: what the company does today on the objective's own measure, scaled to the duration. For `deliver` it is the 90-day delivery rate to that destination times the duration. For passengers it may be the demand model's figure for the town. For a place the company does not serve it is zero.
- Reach: what the company could do inside the deadline with an investment it can pay, using `routeCapacity`, `forecastRun` and the bank's `loanLimits`.

The target sits between them, by class.

| Class | Target | Investment the target may require |
|---|---|---|
| A | 1.10 to 1.25 times baseline | none, or one wagon order |
| B | 1.3 to 1.6 times baseline, or a first service to a place within 3 km of existing track | up to 0.25 L |
| C | 1.7 to 2.2 times baseline, or a new branch, loop or train | up to 0.6 L |
| D | 2.5 times baseline or more, or a new line with a structure | up to 1.0 L plus a project loan the bank would grant today |

An offer is dropped before it is shown if any of these holds: the target is above 85% of reach; the objective is already more than 40% satisfied by the current state; the needed investment exceeds the class limit; the deposit exceeds the exposure limit in 5.3; the footprint lies on a site with an active event. On a drop the template's parameters step down once (target minus 15%, deadline plus 20%). If it still fails, the next candidate in hash order takes the slot.

The difficulty level moves the target inside the band (section 5.5) and does not change the band.

### 2.4 Decline and abandon

- Declining is free and silent. An offer nobody takes lapses after 30 days with no effect on standing.
- Abandoning is allowed at any time. It forfeits the deposit. Before half time the player pays half the residual penalty; after half time all of it. It counts as a failure for standing and gives no XP.
- On Level Line a commission can be returned within 3 days of acceptance for the deposit only, and standing does not move. That is for beginners who misread a card.

### 2.5 Repetition over 20 game years and more

The career default gives 6 rounds per Y, so 20 game years are 20 rounds and 60 offers; a full career to 1990 is 90 rounds and 270 offers.

- A template that was offered waits 8 rounds, accepted or not.
- A template and target pair (same template, same town or works) waits 16 rounds.
- A giver appears in at most one of two consecutive rounds.
- `unique` templates are offered until accepted once, at most three times, then retired.
- Parameters differ by company state, so the same template in 1904 and 1926 has another destination, quantity and locomotive era.
- Pool size this needs: at least 27 standard templates per region for a full round mix with an 8-round wait (3 slots times 9 rounds). Ask each regional catalogue for 30 standard templates spread over at least four era windows, plus 6 unique ones. The special catalogue adds about 20 that any region can draw.
- Era windows do most of the work against sameness: a template is tied to what the region looks like in those years (horse mail in 1900, cement in the 1920s, bus competition after 1930).

## 3. Relation to the contract board

Decision: one system with two classes. The module is the order book ("Auftragsbuch"). It has one template shape, one objective evaluator, one tracker and one save block, and two lanes that differ in cadence and stakes.

| | Contracts (lane 1) | Commissions (lane 2) |
|---|---|---|
| Purpose | the weekly decision about shared track and wagons | the yearly decision about risk and reputation |
| Offered | rolling board, 3 open, replaced when taken or expired | 3 per round |
| Giver | a works, a town, the post | a named giver with a short story and standing |
| Objective types | `deliver`, `building`, `journey` | all eight |
| Terms | class A or B terms, no deposit; penalty and hand-back by level as in `ECONOMY_AND_DIFFICULTY.md` section 6 | classes A to D with deposit, section 5 |
| Slots | 2, then 3 from R4 | 1 to 3 by rank |
| XP | 10 per kept contract, 20 for B terms, at most 120 per Y | section 4 |
| Rank needed | none | by class |

Reasons for one system:

- The contract board is decided but not built, so there is nothing to migrate and no reason to write the measuring code twice.
- Both need the same things: delta counters per destination, a deadline, a penalty posted to the ledger, a progress chip, an outcome card. Two systems would double the tests and the save schema.
- Every exploit in section 6 applies to both. Closing them in one place is the only way they stay closed.
- The exposure limit (5.3) must count contract penalties and commission penalties together, or a player stacks both.

Reasons the lanes stay distinct to the player:

- A board that is always open and a set of offers that comes once a year are two rhythms. Merged into one list, the commissions would lose their occasion and the contracts would feel like paperwork.
- Contracts have to stay cheap to fail. The expansion paper wants one failure in five on the board. Commissions of class C and D are the place for a loss that hurts.
- Contracts carry almost no XP, so experience cannot be ground out of the board.

Charters (one per decade, three of five pledges) stay a third thing on top. Their pledges can reuse the same objective evaluator with `kind: 'charter'`, but their rules (signing, rings of the map) are not part of this document.

## 4. Experience and promotion

### 4.1 What experience is, and how it enters the ladder

`RANKS.md` promotes on three things: hard gates, commendation points (bronze 1, silver 2, gold 3) with a minimum from railway categories, and good board reviews. It has no XP. Adding a second currency that also promotes would give the player two bars to read. So experience is the currency of the order book only, and it converts into the ladder's own points.

- Commissions and contracts earn XP. Milestones earn points directly, as `RANKS.md` 2.3 says.
- Every 400 XP becomes one service mark ("Dienstvermerk"): a commendation of one point, category `auftraege`, neutral, active, company scope.
- Service marks never count towards the railway minimum of a promotion.
- At most one quarter of the points counted for a promotion may be service marks, rounded down. That is the same size as the cap `RANKS.md` puts on industry points. Marks above the cap are kept and count at the next promotion.
- For a single progress bar, the equivalence is 1 point = 400 XP: bronze 400, silver 800, gold 1,200.

### 4.2 XP per commission

| Class | Base XP | With distinction (+25%) | Partial (40%) |
|---|---|---|---|
| A | 40 | 50 | 16 |
| B | 100 | 125 | 40 |
| C | 220 | 275 | 88 |
| D | 450 | 560 | 180 |

- Distinction: the objective beaten by 25% or finished with 20% of the time left.
- Partial: at the deadline the objective stands at 70% or more. The player gets the deposit back, 40% of the XP, no reward, no penalty, and standing does not move. This softens the cliff at the deadline and gives D a middle result.
- Failure and abandonment give 0 XP. A paid-for lesson that also paid XP would be farmable.
- No multiplier by difficulty. `ECONOMY_AND_DIFFICULTY.md` rules out score multipliers and shows the level as the metal of the badge's rim. The harder levels make the same XP harder to get through tighter targets (5.5).
- Unique commissions give double XP once, and each is also a named commendation on the career page ("built the pier line for the cannery").

### 4.3 XP against the ranks

Points and days are from `RANKS.md` 2.2 and 5.1. "Typical" is a player who takes about 4 commissions per Y (one A, two B, one C) and keeps three in four, roughly 350 XP per Y from day 180. "Keen" takes one per round in the highest class open, roughly 600 per Y before R5 and 1,100 after.

| To reach | Points needed | Same in XP | Service marks that may count | XP that fills the cap | Expected day | Typical XP by then (marks) | Keen XP by then (marks) |
|---|---|---|---|---|---|---|---|
| R2 | 3 | 1,200 | 0 | 0 | 300 | 120 (0) | 200 (0) |
| R3 | 8 | 3,200 | 2 | 800 | 600 | 410 (1) | 700 (1) |
| R4 | 14 | 5,600 | 3 | 1,200 | 1,000 | 800 (2) | 1,370 (3) |
| R5 | 21 | 8,400 | 5 | 2,000 | 1,500 | 1,280 (3) | 2,200 (5) |
| R6 | 29 | 11,600 | 7 | 2,800 | 2,200 | 1,960 (4) | 4,340 (7, capped) |
| R7 | 38 | 15,200 | 9 | 3,600 | 3,000 | 2,740 (6) | 6,780 (9, capped) |
| R8 | 48 | 19,200 | 12 | 4,800 | 4,000 | 3,710 (9) | 9,840 (12, capped) |

A typical player brings 9 of the 48 points for R8 from the order book, just under a fifth. A keen one reaches the cap of a quarter from R6 on and gains nothing more towards rank by taking further commissions, only money, standing and the named commendations. A player who ignores commissions loses nothing: the catalogues offer at least 100 points and R8 asks for 48.

### 4.4 How XP, gates and reviews combine

- Gates and reviews are untouched. A player with many service marks and no railway to show waits at the gate. Together with the cap, that keeps operation the main thing.
- A kept commission counts as one kept contract for the gates of R3 (3 kept) and R4 (10 kept at a rate of 70% or better). A failed one counts against the rate. A partial or released one counts as neither.
- The board review of a year lists commissions kept and failed. Whether a failed class C or D can spoil a review is a question for `RANKS.md` (section 9).
- Service marks are booked when the XP total crosses a multiple of 400 and shown at the next board sitting, so they arrive with the year report.

### 4.5 What rank opens

| Rank | Classes offered | Active at once | Acceptances per round |
|---|---|---|---|
| R0 | none | 0 | 0 |
| R1 | A | 1 | 1 |
| R2 | A, B | 1 | 1 |
| R3, R4 | A, B, C | 2 | 1 |
| R5 | A to D | 2 | 1 |
| R6 to R8 | A to D | 3 | 2 |

These rows belong in the unlock table of `RANKS.md` section 3.

## 5. Risk and reward

### 5.1 The four classes

Amounts are fractions of P30 at acceptance, frozen in the instance. p is the target share kept by a player of the minimum rank on Rolling Line.

| Class | Name on the card | p target | Reward | Deposit | Residual penalty | Total loss on failure | Money EV | Break-even p |
|---|---|---|---|---|---|---|---|---|
| A | Safe ("sicher") | 0.90 | 0.30 | 0 | 0.05 | 0.05 | +0.27 | 0.14 |
| B | Solid ("solide") | 0.75 | 0.70 | 0.10 | 0.15 | 0.25 | +0.46 | 0.26 |
| C | Daring ("gewagt") | 0.55 | 1.50 | 0.30 | 0.40 | 0.70 | +0.51 | 0.32 |
| D | Long shot ("Wagnis") | 0.35 | 3.00 | 0.60 | 0.90 | 1.50 | +0.08 | 0.33 |

The reward is a premium on top of the ordinary fares and freight income the work earns. The deposit is returned on success and on a partial result.

How the table reads:

- Money EV rises from A to C and falls to about zero at D. D is for players who want the rank and the story; in money it is close to a coin toss. The card says so.
- XP EV rises steeply: 36, 75, 121 and 158 for A to D, before partial results. Risk buys experience faster than it buys money, which is what the owner asked for.
- A player at four commissions per Y earns about 1.6 P30 per Y from them, around 13% of yearly operating profit. Target band 10 to 20%. If measured play lands above it, cut rewards and leave XP alone.
- The reward has to cover the investment the class allows only together with what the new asset earns afterwards. A commission is a reason to build a line that is worth having, and the "needs" estimate shows the asset's payback beside the reward.

### 5.2 No dice after acceptance

A commission has no hidden roll. Risk comes from a tight target, money put down, weather and seasons the player can see, and events of the director, which roll for the whole railway anyway. This follows `SELECTION.md` rule 8 and makes reloading pointless.

### 5.3 How a failure hurts without ending the company

- Exposure limit: the sum of total losses of all active contracts and commissions may not exceed a share of L. Level Line 20%, Rolling Line 35%, Mountain Line 50%, Ruling Grade 70%. Above it the accept button is disabled and says why. 35% matches the director's cap on an S4 event.
- Payment: on the two lower levels a residual penalty that would push L below 0.5 P30 becomes a penalty note over 6 months, without interest on Level Line and at the bank's rate on Rolling Line. It is not a loan and does not touch the credit grade. On the two upper levels it is due at once and the overdraft rules apply.
- A failed commission never starts a rescue plan by itself on the two lower levels. On the upper two it can, and the accept dialog says so when the total loss is above L.
- The bank's grade does not move on a failed commission. Charters are the place where a broken promise costs a grade. (`ECONOMY_AND_DIFFICULTY.md` takes a grade step at the second failed contract in a year on Ruling Grade. That rule stays with lane 1.)

### 5.4 Events

The director does not read the order book. It neither aims at a commission nor spares one. Three rules cover a collision.

1. Extension. Every day on which an event fully blocks a site in the footprint is added to the deadline, up to half the original duration. On Level Line this applies to every event, on Rolling Line to S2 and above, on Mountain Line to S3 and above, on Ruling Grade not at all. S1 trouble on Rolling Line is what the slack in the target is for.
2. Release. If the objective becomes impossible for reasons outside the company (the works closes in an era change, the town's order is cancelled by an event), the commission is voided: deposit back, no penalty, 25% of the XP, standing unchanged.
3. Insurance. On the two upper levels, where extensions are thin, C and D commissions can be insured at acceptance for 8% of the reward. If an event of S2 or above struck the footprint during the run and the commission then fails, the insurer pays the residual penalty. The deposit is still lost. Insurance is not offered on the lower levels, because the extension already covers the case and a second mechanism would only be a tax.

A season is not an event. A winter commission in Norway shows the snowdrift badge of its footprint on the card, and the drift that follows is the player's risk.

### 5.5 The four difficulty levels

The levels and their event settings are those of `ECONOMY_AND_DIFFICULTY.md` section 6. This table adds the rows for commissions. The contract rows of that paper (term against the forecast, penalty, hand-back) govern lane 1.

| | Level Line | Rolling Line | Mountain Line | Ruling Grade |
|---|---|---|---|---|
| Events (from the economy paper) | gentle | normal | harsh | harsh |
| Target inside the class band | lowest quarter | middle | upper half | top quarter |
| Deadline | + 25% | table | table | minus 10% |
| Residual penalty | none, deposit only | table | × 1.3 | × 1.6 |
| Reward | table | table | table | × 1.1 |
| XP | table | table | table | table |
| Exposure limit, share of L | 20% | 35% | 50% | 70% |
| Penalty note | yes, no interest | yes, bank rate | no | no |
| Event extension | all events | S2 and above | S3 and above | none, insurance |
| Risk shown as | percentage | band | band | band |
| Return within 3 days | yes | no | no | no |

Total loss on failure on Level Line is 0, 0.10, 0.30 and 0.60 P30 for A to D. The worst case, a failed D, costs a little more than half a month's profit and is capped at 20% of L. Harder levels raise stakes and cut slack. They never hide a figure. Terms are frozen at acceptance, so a change of level at New Year affects only later offers.

Proof before shipping, in the style of the director's harness: a scripted competent player (the adviser's proposals plus the "needs" list) runs 200 seeds per region and level. Checks: the share kept per class lies within 10 points of the table; no offer is shown that the script cannot complete with the stated investment; no company enters a rescue plan through a commission on Level Line or Rolling Line; money from commissions is 10 to 20% of operating profit; no template is offered twice inside its wait.

## 6. Exploits and how they are closed

| # | Exploit | Closed by |
|---|---|---|
| E1 | Accept, take something, abandon | Money at signing never exceeds the deposit (TY-15 has to change). Lent wagons return on the day of abandonment and their earnings during the run are netted against the deposit. The deposit is always lost. Standing falls, the giver goes quiet for 4 rounds. |
| E2 | Accept what is already true | Objectives count only changes after acceptance or states held for k days after it. Offers more than 40% satisfied are not shown. Eligibility is checked again at the moment of acceptance. |
| E3 | Build, collect, demolish | 30% of the reward is held back for 90 days. It is paid if the asset still exists and carried the stated traffic in that time. Removing it earlier also costs 1 standing. `service` and `fluid` objectives are windows of days, never a single instant. |
| E4 | Borrow to pass a money check | No objective reads cash, debt or company value. `profit` objectives use operating profit. L for the exposure limit leaves out term loans drawn in the last 30 days. |
| E5 | Shrink the company before New Year to get small targets | The snapshot uses 90-day and 180-day trailing figures and capacity as built 30 days ago. |
| E6 | Reload for better offers or outcomes | Offers are a hash of seed, region and round. There is no roll after acceptance. |
| E7 | Stockpile before accepting, deliver after | Allowed for what storage can hold; works stores are small. The `deliver` counter ignores cargo loaded before the offer was drawn when the template sets `freshOnly`. Use it for C and D. |
| E8 | Move one cargo in a circle between two stations | `deliver` counts only cargo accepted by the destination's own consumer (works input, town order), as freight income already does. |
| E9 | Starve every other service for 60 days | Legitimate: it is the decision the system exists for. Contracts and town demand pay for it. C and D templates may add the side condition "no served town below 2 trains a day". |
| E10 | Farm class A for XP | One acceptance per round, so at most 240 XP per Y from class A, which is less than one service mark. The quarter cap and the gates do the rest. |
| E11 | Lower the difficulty before failing | Terms are frozen in the instance. |
| E12 | Take a penalty note, then dissolve the company | The note is a liability in the company report and in company value from the day it is issued. |

## 7. Interface in brief

Four surfaces, all built from things the game already has (year note, works cards, adviser chips, the goal card).

1. Year report. Under the figures: "Commissions this year", three cards in a row. Each shows the giver with a small picture of the place, the title, one line of objective, the deadline as a date, the reward, and the class as word, colour and icon. A "later" button closes the report; the offers stay in the order book for 30 days and the giver's place carries a sign on the map (the works-sign mechanism).
2. Accept dialog, one screen:
   - What: the objective with numbers, and "today you do X of this".
   - By when: date and days, with the season.
   - What you probably need: from `needs`, with prices ("two more timber wagons, about 84,000; a third train a day on the Sundvik line, which carries two today"). Estimates as spans, within 15% of what the build tools will charge, per the director's rule on trust.
   - If you keep it: money, XP, the demand figure for the town, the 30% held back for 90 days.
   - If you fail: deposit and penalty as one sum, and that sum as a share of liquid means. On Level Line and Rolling Line a line says that this cannot bankrupt the company. On the two upper levels a line says when it can.
   - Risk: "Companies of your size keep about 3 in 4 of these" as a band, a percentage on Level Line. Only the measured figure from the harness may be printed here. Until it exists, print the class name alone.
   - Known hazards on the footprint (drift badge, flood badge), and whether an extension applies.
   - Buttons: accept (with the deposit on the button), not now. When disabled, the reason is on the button.
3. Tracking. One chip per active commission under the next-step line, at most three: title, a bar, days left. A click opens the order book and highlights the footprint. The adviser speaks once at half time if progress is below 35%, and once when 10 days remain, and names the bottleneck with the existing line and station diagnostics.
4. Outcome card. Paused, one button, same form as the goal card: kept, kept with distinction, partial, failed, released. It shows money, XP with the bar to the next service mark, what the giver says in one sentence, and the date the held-back 30% is due. The result goes into the chronicle and the next year report.

The order book is one panel with two tabs, contracts and commissions, and a third list of past ones with their results. The career page belongs to `RANKS.md`; it needs from here the XP total, the service marks booked and the named commendations of unique commissions.

## 8. Data model and first slice

### 8.1 Save schema

One new block, one schema step. Static templates stay in content.

```ts
interface QuestState {
  version: 1;
  questSeed: number;                 // derived once from world.seed
  round: number;                     // last round drawn
  offers: QuestOffer[];              // at most 3 commissions + 3 contracts
  active: QuestInstance[];           // at most 3 + 3
  history: QuestResult[];            // compacted: keep 40, then counts per class
  cooldown: Record<string, number>;  // templateId or templateId|targetId -> round it may return
  standing: Record<string, number>;  // giver key -> -2..3
  retiredUnique: string[];
  xp: { total: number; commissions: number; contracts: number };
  marksBooked: number;               // floor(xp.total / 400) already written to career.commendations
  notes: PenaltyNote[];
}
interface QuestOffer {
  id: Id<'quest'>; lane: 'contract' | 'commission';
  templateId: string; templateVersion: number;
  offeredDay: number; expiresDay: number;
  terms: QuestTerms;
}
interface QuestTerms {               // frozen; never recomputed
  riskClass: 'A' | 'B' | 'C' | 'D'; level: 1 | 2 | 3 | 4;
  objective: ObjectiveSpec;          // type, target ids, quantity, window
  footprint: string[];
  durationDays: number;
  rewardMoney: Money; deposit: Money; penalty: Money; holdback: Money;
  xp: number; reputation?: { townId: Id<'town'>; factorBp: number; days: number };
  inKind?: { vehicleIds: string[] };
}
interface QuestInstance extends QuestOffer {
  acceptedDay: number; deadlineDay: number; extensionDays: number;
  baseline: Record<string, number>;  // counters at acceptance
  progress: number;                  // 0..target, updated once a day
  windowDays: number[];              // for service, journey, fluid
  insured: boolean;
}
interface QuestResult {
  templateId: string; riskClass: string; endDay: number;
  outcome: 'kept' | 'distinction' | 'partial' | 'failed' | 'abandoned' | 'released';
  money: Money; xp: number; holdbackDueDay?: number; holdbackPaid?: boolean;
}
interface PenaltyNote { amount: Money; monthsLeft: number; rateBp: number }
```

Rank, commendations and reviews live in the `career` block of `RANKS.md` 6.4; the order book reads `career.rank` and writes service marks into `career.commendations`. Both blocks can share one schema step after 18.

Other changes: a per-destination delivery counter in `stationStats`; ledger categories `commission` and `penalty`; migration gives old saves an empty block with `round` set to the current one, so a loaded company gets its first offers at the next round. If a template is missing after an update, its instance is released with the deposit returned.

Order within a day: economy, director, then the order book (progress, deadlines, payments), then on round days the draw, before the board review and promotion check of `RANKS.md`.

### 8.2 The smallest slice worth shipping

Goal of the slice: find out whether a yearly optional order with a stake changes what blind players write in their diaries. It should take about as long as the contract board alone, because it is the same machinery.

- One region: Norway, the region beginners play and where freight is balanced.
- 12 commission templates: 5 class A, 5 class B, 2 class C. No D, no unique, no era or event templates.
- Three objective types: `deliver`, `service`, `connect`. These are also the three the contract board needs.
- The contract lane with 6 templates on the same code.
- Round of 3 at New Year, one acceptance, one active (two from R3), template wait of 3 rounds instead of 8.
- Deposit, penalty, holdback, partial result and the exposure limit. No penalty note, no insurance and no event extension yet (the director is not built; the hook is the `extensionDays` field).
- XP total and service marks, shown as one line on the year report. They convert into points once the first slice of `RANKS.md` (R0 to R3) is in.
- Two difficulty levels only, Level Line and Rolling Line.

Measure in blind play: share of rounds in which the player accepted; kept, partial and failed per class (target for B: one failure in four); whether the diary weighs a commission against something else; whether anyone builds something they would not have built; largest loss from a failure as a share of L.

After the slice: Rhine and Tyne pools, class D with R5, unique and era commissions, then event links once the director ships.

## 9. Open questions

1. Round every 60 economic days in both calendars, or strictly one per calendar year as the owner phrased it? The second leaves the 360-day calendar with one sixth of the commissions per hour of play.
2. Experience as a conversion into commendation points (400 XP for one service mark, capped at a quarter), as decided here, or a ladder driven by XP thresholds? The first keeps `RANKS.md` as it is. The second would mean rewriting its promotion rule.
3. Disagreement with `ECONOMY_AND_DIFFICULTY.md`: it lets a contract be handed back free on Level Line and takes a credit grade step on Ruling Grade. Here a commission always costs its deposit after day 3 and never touches the grade. Is that split between lanes wanted?
4. Disagreement with the catalogues: they quote fixed sums and TY-15 pays at signing. 1.3 scales sums by P30 / P₀ and E1 forbids an advance above the deposit. The catalogue authors need to confirm.
5. Should a failed class C or D commission be able to spoil a board review?
6. Is class D offered on Level Line at all, or only from R6 there?
7. Who writes `needs` estimates: each template, or one shared estimator per objective type? The second is less work and keeps the 15% accuracy rule testable.
