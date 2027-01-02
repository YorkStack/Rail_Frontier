# Economic and command implementation contract

These are the implemented initial economic rules. Values are data-driven balance defaults and may be tuned without redesigning state or transaction semantics.

## Calendar and demand

1 economic day = 1,200 ticks. A company's year has 360 days (default) or 60 days, chosen when it is founded; a month is a twelfth of it, so 30 or 5 days. `calendarOf(state)` in `src/simulation/calendar.ts` is the only source of these lengths. Fares, demand, running costs, upkeep, growth points, construction time and factory output count economic days and are the same in both calendars. Years, building and street eras, vehicle dates, monthly reports, ledger compaction windows, building age and the yearly renewal limit follow the calendar. Generate destination-specific passenger queues once at each day boundary. A new company also starts with one ordinary daily batch dated tick 0, so its first train does not leave empty; loading a save never adds a batch. A town produces floor(population×0.025) passengers per day. Destination weights: sqrt(destinationPopulation)/(1+straightLineDistanceKm/10), excluding origin. Allocate integer totals by largest remainder, ties by town ID. Cap each OD queue at seven days of its current generation; no stochastic hidden arrivals required. Town attractiveness/service multipliers can later modify weights using the same queues.

Coverage assigns a town to the closest eligible station within StationDefinition.coverageRadiusM, ties by station ID. A town's demand belongs to one station at a time; coverage changes never duplicate queues. Passengers board only when their destination station lies on the planned service and free coach capacity exists. Board oldest queues first with stable destination ordering. Unserved passengers remain queued up to the cap.

## Transfers and revenue

CargoLot quantities are integers. Every transfer debits the source and credits the destination atomically; capacity and destination are validated first. Track actual loaded travel distance, so reverse/extra edges do not teleport cargo or use screen distances. Passenger fare at destination = quantity × (2,000 + round(distanceKm×800)) minor units. A delivered lot is removed in the same commit that posts its fare and delivery total. No payment on boarding or intermediate stop. Midnight/autosave/dwell reload must not pay twice.

Freight starts only after the passenger gate. Forest produces timber into capped storage, sawmill atomically consumes timber and creates lumber, town consumes delivered lumber. IndustryRecipe governs quantities/cycle ticks and storage limits. Pause freezes cycle progress. Production does not invent missing inputs or discard overflow silently. Freight payment = quantity × (3,000 + round(distanceKm×400)) minor units. These are Norway's fares. Rhine and Tyne have their own tables in `src/content/tariffs.ts`, chosen by campaign ID; `docs/studio/BALANCE_RESULTS.md` records the measured balance.

Waiting mail is an outbound town stock capped at seven current daily batches. Each passenger coach has a separate 24-unit mail compartment, so occupied seats do not displace mail and mail does not displace passengers. At a covered route stop, the train loads local mail for the farthest other covered settlement on that route; equal distances resolve by town ID and then station ID. Mail remains addressed to that station through intermediate stops. Destination payment = quantity × (1,000 + round(distanceKm×400)) minor units. Delivery removes the lot, increments the global mail total and posts one `mail` transaction atomically; the same halt may then load new outbound mail.

## Town growth

`src/content/town-growth.ts` holds every constant and `src/simulation/town-development.ts` the rules. Once a day, in town ID order: local carts, building sites, activity, growth points, a new site, residents, mail. Passenger demand follows.

Activity is 35, plus while a train serves the town 25, up to 15 for the share of passengers who boarded (a 14-day average), 5 while at most three days of mail wait, and 20 once material has arrived and no site is waiting. Each point above 45 is one growth point. At 600 points a site opens, up to four at a time. The first service grants 500 points once. Served towns also gain 0.015% residents a day without construction.

A site has three stages that take 10, 20 and 10 units from the town store. A supplied stage lasts 6 days, an unsupplied one 24. A finished building brings 20 residents. A town with no free plot, or every third site, renews the oldest unprotected building of an earlier era that is at least 40 years old; this starts with 3 days of demolition, brings 10 residents and is limited to 5% of the buildings per calendar year.

The store holds 120 units; `townEconomy.lumberDemand` is its free space. Norway uses lumber, Rhine and Tyne use `materials` from a brickworks near the second town. A delivery pays the freight fare plus 2,000 minor units per unit. If the same station covers the town and a producer, carts move up to 4 units a day without income, but always leave 14 units for the railway. Without a delivery, sites and growth slow down but never stop. A town without a producer at its own station also uses material every day for repairs and trade, whether it builds or not: one unit per 400 inhabitants (`dailyMaterialUse`), taken from the store only above a reserve of 40 units, so open sites are served first. That steady use is what a freight train sells to; without it a town that reached its building cap bought nothing, the sawmill's store filled and the timber train behind it lost money.

`extendTrain` couples wagons to a train standing at a station. It checks platforms, availability and cash and posts one vehicle expense.

`townNeeds(state)` in `src/simulation/town-needs.ts` lists each town's open demand, material balance and growth limit. It only reads the state.

## Finance

Money is a safe integer in minor units. cash = openingCash + sum(ledger.amount) at all times. Construction and purchase expenses are capital categories; fuel/running cost and daily track/station/train upkeep are operating costs. Reports must not treat construction as operating loss. Record immutable built infrastructure cost so content rebalance cannot rewrite past purchases.

Live company reports derive from authoritative state rather than adding saved summary fields. Monthly and all-time operating profit equal passenger, mail and freight revenue minus maintenance/running costs; capital expenditure remains separate. Infrastructure value is the immutable historical track and electrification construction cost stored on owned edges. Station and vehicle values use the current content purchase values until depreciation, sales and asset-specific historical values are introduced. Company value is cash plus owned infrastructure, station and vehicle value. Train services own lifetime revenue, operating cost and distance; route reports aggregate only trains currently assigned to that route.

For distance-based running costs, accumulate per-train fractional minor units in costRemainder; charge floor(total) on the same tick and carry the remainder. Each train has one running-cost ledger entry per economic day, which grows as the train moves, so cash and ledger agree on every tick. Daily maintenance posts once at the fixed day boundary.

Operating costs can take cash below zero, down to an overdraft of 2,500,000 minor units (25,000 whole units; `OVERDRAFT_LIMIT` in `src/simulation/finance.ts`). Costs beyond the limit are waived and never posted, so trains keep running and later fares repay the overdraft. The overdraft carries no interest. Construction, vehicles and upgrades always require sufficient cash. Negative cash is the only stored value; `financeStatus()` derives the display flags, and cash = openingCash + sum(ledger.amount) still holds.

 MonthlyAccounts aggregates ledger categories, keyed by game month. Transaction timestamp is completed simulation tick; entityId can retain a demolished entity's historical ID.

At each day boundary, `compactLedger()` merges operating entries older than the previous month into one entry per month and category. Above 20,000 entries only the current month keeps its detail. Totals per month and category do not change. Construction, vehicle and grant receipts are never merged, because station architecture reads the original construction receipt.

`claimStarterAid` pays a one-time grant, posted in the ledger category `grant`. It is available only while the company has no train that can earn and too little cash to continue. If two towns are already connected, it raises cash to the price of the cheapest passenger train. Otherwise it raises cash to a regional target: 800,000 whole units in Norway, 3,700,000 on the Tyne and 15,000,000 on the Rhine. A grant counts as neither revenue nor capital expenditure. The ledger entry itself records that the aid was used.

## Forecast, bank and adviser

All three read the same model. `forecastRun` in `src/simulation/forecast.ts` is the only place that turns daily demand, fares, running costs and upkeep into an expected result. It is stated per 30 economic days in every calendar: run time = length / (0.95 × the lower of train and track speed) + 28 s, load per run = waiting demand between two departures capped by seats and by seven days, forecast = 0.9 × income − running cost − upkeep. Trains already running between two stops take their seats first. `planFigures` (`src/application/bank-plan.ts`) prices a plan with the real build and purchase handlers on a trial copy of the state, so the planner's forecast line, the bank's offer and the command that pays a loan out see identical numbers. Constants are in `src/content/bank.ts`, one entry per region.

The bank counts in fixed periods of 30 economic days, also with the 60-day year. Terms are 12, 24, 36 or 60 instalments. Interest per period is floor(balance × yearly rate in basis points / 120,000), integers only; the level instalment is computed once at signing, rounded up to a whole currency unit and saved. The last instalment is whatever is still owed.

`evaluateLoan(plan, applicant, request, terms)` is pure. With cost = track plus train still to pay and project = cost plus already built stations of the line:

| Rule | Value |
|---|---|
| Own share | the loan is at most 70 % of the project |
| Reserve | 60 days of operating costs (company and plan) stay in cash after building |
| Coverage | (plan forecast + average operating profit of the last 90 days − existing instalments) ≥ 1.3 × new instalment |
| Collateral | all loans together ≤ 75 % of cash plus assets, counted after the project is built: loan ≤ 3 × (cash + assets) − 4 × open debt |
| Project loans | at most 3 side by side; the founder loan does not count |
| Rate | base rate of the year (4.0 % until 1914, 5.5 %, 3.0 % from 1940, 5.0 % from 1960, 11.0 % from 1980, 6.0 % from 1995) plus 1.5 points in grade A, 2.0 in B, 3.5 in C; none in D |

The answer is an offer, a counter-offer (the first longer term that carries the amount, otherwise a smaller amount that still pays for the plan and is at least 40 % of the request; a request below what the plan needs is raised) or a rejection with one reason and one way out. When the planner's list holds a ground route that would be financed or that the player can pay alone, the rejection names it.

`acceptLoan {plan, amount, termMonths, expectedInstalment}` prices the plan again, repeats the decision against the current company and pays out only an unchanged offer. It then builds the track, or buys the train, on the same working copy: a failure anywhere discards the whole command, so there is never a loan without its purchase. For a new line the money for the recommended train stays in cash. `repayLoan {loanId, amount}` repays early without a fee, in full or from 10,000; the instalment stays and the term shortens.

Ledger categories: `loan-draw` (+, never merged by compaction), `loan-repayment` (−) and `interest` (−). None of them is revenue, operating cost or capital cost; `interest` is reported on its own line below the operating profit. Company value = cash + assets − open debt.

At a day boundary the order is upkeep, bank, compaction, monthly accounts. Every 30 days each loan past its first due date charges interest and asks for its instalment, from cash only. If the cash covers the instalment but not older arrears, the instalment counts as paid on time and the arrears stay. Otherwise: first miss, the amount moves on without a fee; from the second miss in a row the arrears cost 2 points more and the bank lends nothing new; the third starts a rescue plan, in which the schedule rests and the bank takes half of the last 30 days' operating profit (nothing without profit) until the arrears are gone. A loan never grows beyond 1.5 times the amount paid out. Nothing is seized and no train stops. The first instalment falls on the first period start at least 30 days after signing.

Credit grade: D in a rescue plan; C with arrears or a miss in the last 12 periods; A after a repaid loan, 12 instalments on time or 12 profitable periods; otherwise B.

The fixed overdraft is replaced by a working-capital line. Its limit is the average operating profit of 30 days over the last 90, never below 25,000 (`OVERDRAFT_LIMIT`) and at most 250,000, derived from the monthly accounts and not saved. Only running costs and the line's own interest may use it; costs beyond it are waived as before. Used money costs base rate + 4 points a year, charged per day.

`claimStarterAid` now pays a founder loan of the same amount: 2 % a year, 60 instalments, the first after 360 days. During the guided introduction it still pays the grant, and a save that received a grant keeps it. The optional start "Mit Bankkredit gründen" (Norway) begins with 300,000.

`advise(state, terrain)` in `src/simulation/advisor.ts` ranks at most five opportunities with expected result per 30 days, cost, payback and a reason: a line between towns no track joins (cost estimated from the map: distance × 175 per metre, raised by rough ground, plus 1,600 per metre where the straight line needs a structure), a coach or a train where passengers stay behind, material for building towns, unconnected industries, and a warning for a line that loses money. Each carries the action that opens the right tool and whether the player's cash or the bank would pay for it. The bank's answer quotes the adviser's sentence for the planned line.

Freight uses `forecastFreight`: units per day = the least of what the source makes (nothing while one of its inputs is missing), what the buyer takes, and wagon space × loaded runs per day; income at the regional freight fare, the same 0.9 caution, minus the wagons' running cost and upkeep. A planned line counts passengers and mail for the recommended train and, where a producer of building material sits at one stop and the town at the other still takes it, one freight wagon on top; its price is part of the plan (`PlanFigures.freight`). The adviser's material tip is a wagon on a train that already calls at producer and town, a freight train where track joins them but no train does, or the missing line with a station at the producer. A monthly report adds up to the change in cash: result − capital − interest − loan repaid + loans received (`monthFinancing`).

A whole freight train is forecast by `forecastFreightService` (simulation/freight-forecast.ts), on the rules of `serviceFreight`: a works loads at the station that covers it (within 1,500 m, see below) or at its siding, each cargo goes to the first other stop with a buyer, a stop loads no more than the station handles, and a wagon carries what it has room for. A source counts at what it makes (a works that needs supply only at what trains bring it), less what the town's carts and other trains take; a buyer counts at what it uses up (a town: daily use plus open sites; a works: its recipe, nothing while another input is missing); stores are not counted, because they are sold once. Trains on the same single track slow each other: with n other trains the pace is 1/(1+n), never below a third. The recommended freight card, the freight train put together by hand, the adviser (`run-freight`, `supply-town`) and the reason for a losing freight line (`freightTrouble`) all read this one forecast. The adviser offers a freight purchase only when that forecast is positive and pays the price back within 84 months. Norway's freight fare is 3,000 + 700 per km (it was 400): a freight train loads one way and two wagons hold 80 t, so at 400 it could not cover its own upkeep on a first line.

### Freight in Rhine and Tyne

Measured with `tools/freight-probe.ts` on the beginner's network of each region (three halts, two lines, one passenger train per line; two game years each). What limited freight there was not the fare:

- A second train on a single track costs the first one its trips. A dedicated freight train of three wagons from North Shields to Newcastle earned −12,000 in its first year, and the two passenger trains fell from 1,127,000 to 479,000 a year. A coal train of eight wagons from a siding (366,000 with the siding) took the passenger trains down to 681,000. No freight fare makes up for that, so the fares stay as they were (Rhine 3,000 + 1,400/km, Tyne 3,000 + 800/km).
- The steelworks took one input until its store of 600 was full and then nothing: coal alone or ore alone stopped after 600 t, and the train stood with a full load it could not unload. The wagons then had no room for the other cargo either.
- Coal lay at the first town and the steelworks at the third, two lines apart, where no train of a first network runs through. On the Tyne the harbour (1,288 m) lay outside the 900 m of the halt and wanted oil together with steel, and the oil terminal (2,169 m) had no station at all: steel had no buyer.
- Trains were offered with two wagons whatever the works made, a siding that loads 240 units per stop included.

The rules that follow from it:

- Works placement (`addRegionalIndustries`): the coal source stands at the second town, beside ore, brickworks and harbour; the steelworks at the third. Coal and ore go down one line, steel comes back on the same train. Saved companies keep their works where they are.
- A station serves works within 1,500 m (`WORKS_REACH_M`), or its own catchment where that is wider. Towns are served as before.
- A works without outputs, the export harbour, ships each cargo on its own (`isSink`): steel does not wait for oil.
- A works takes each input up to its share of the store by the recipe (`inputRoom`; steelworks: coal 240, ore 360), and a train loads no more for a works than it has room for, less what the train already carries there. One input cannot lock the other out, and nothing rides back and forth unsold. A works with one input behaves as before.
- Freight wagons on the trains that already run are the adviser's first freight offer in every region (`freightWagons`, kind `run-freight`, action `extend-train`): one wagon per train at a time, the kind that adds most by `forecastFreightService`, counted as the forecast with the wagon less the forecast without it. It is offered after the train's first trip, only when it pays back within 84 months, and again while a further wagon still pays. A dedicated freight train is offered between stations no train calls at together, or on a line of at most 8 km (`SECOND_TRAIN_LINE_M`; Norway's first lines, where the freight train of its own stays the adviser's offer and no wagon is offered beside it), with as many wagons (up to 10) as earn more than the usual two.
- The forecast fills wagon by wagon like the loading dock (`freightRoom`), so a van's steel does not count against the mineral wagons. Where a train brings a works two inputs, each is counted only as far as the other lets the works use it.
- The train a works card offers at a siding is sized by the same forecast, one wagon at a time while another adds to the result. A siding is offered only when the build command would accept it, and where a bridge, tunnel or curve takes every branch point near the works the planner looks up to 1,440 m along the line by itself.
- The works card lists every input with its maker and whether a train brings it (`freightSupply`).

Result on the beginner's network, following the adviser for eight months and measuring the sixteen after (freight income less the wagons' upkeep and running cost; `tests/freight-rhine.test.ts`, `tests/freight-tyne.test.ts`):

| Region | Wagons bought | Freight result a month | Adviser's forecast | Two passenger trains a month, before |
| --- | --- | --- | --- | --- |
| Tyne | 8 for 168,000 | +33,400 | +28,000 | 92,400 |
| Rhine | 9 for 189,000 | +55,900 | +47,800 | 209,600 |

The first offers are vans for building material to the two outer towns (Tyne +3,300 to +3,400 a month each for 21,000). Mineral wagons for coal and ore and the van's return load of steel follow on the line to the steelworks; in the Rhine valley a tank wagon carries oil to the harbour as well. Still weak: a dedicated freight train on a line that carries passenger trains, with or without a siding, loses money until the line has passing loops, and the adviser does not offer one there; the oil terminal on the Tyne has no station within reach.

## Wear, works and events

Numbers are in `src/content/wear.ts`, `src/content/director.ts` and `src/content/events.ts`; the design is in `docs/studio/events/`.

Condition runs from 1 to 0 in four bands (good from 0.7, worn from 0.5, poor from 0.3, bad below). A locomotive loses 3.0, 2.0 or 1.5 points per 100 km by traction, wagons 1.0, everything 1 point per 360 days; track loses 0.15, 0.11 or 0.08 points per 1,000 gross tonnes by class and half a point per 360 days. Worn stock costs 10, 25 or 50 % more per kilometre and loses 10 or 25 % of its top speed; poor and bad track allow 75 and 50 % of line speed. Wear never closes a line or stops a train. With difficulty "off", and during the guided introduction, nothing wears, and a company then earns and spends what it did before schema 19, to the cent.

Upkeep level of a section scales its daily track upkeep by 0.6, 1 or 1.4 and its wear by 1.6, 1 or 0.7. An overhaul costs 8 % of the train's purchase price and 5 days at its home works, 14 % and 14 days by contract, booked as `overhaul`. Renewing a section costs 15 % of what its ground spans cost to build, booked as `renewal`; both are capital and need the cash. A railway works costs 6,000,000 and 6,000 a day; trains whose route calls there wear at 60 %.

Event costs are booked as `incident`. That is an operating cost: it lowers the operating profit the bank reads, and like upkeep it may use the working-capital line and is waived beyond it, so an event never takes what is not there. Every fee on an event card is a share of the event's committed impact, which is a share of P30 (operating profit per 30 days over the last 90, at least 3,300,000). Lasting improvements chosen on a card (re-railing, raising a stretch) are `renewal` and need the cash.

`forecastRun`, `forecastShuttle`, the adviser and the freight forecast read the speed each edge allows today (`speedCaps`: worn track, speed orders, work on the line) and the timed demand factors on towns. Asked about a running train, `forecastShuttle` also counts that train's own band. With nothing worn and no modifier in force every forecast is what it was.

## Atomic commands

GameApplication receives CommandEnvelope, sequence exactly lastCommandSequence+1. Validate prerequisites, IDs, availability, capacity, graph revision and cash on a working copy; commit state and sequence only on success. Failed commands leave the live state byte-equivalent. Retry of an already successful sequence cannot charge again. Success returns allocated IDs for follow-up UI selection. Handler allocates ownership/entity IDs; UI rail anchors express existing nodes or new positions, not arbitrary entity ownership.

Recompute construction geometry/quote against current terrain and compare quotedCost + revision before committing. Validate tangent compatibility and full engineering spans. A rejected stale preview must prompt recalculation. Increment railway revision only when graph structure changes. Rebuild RailNetwork cache once per revision; routes store IDs, not meshes.

## Acceptance tests

Insufficient funds leaves state identical. Replayed success does not debit twice. Total passengers conserve across queues/trains/deliveries/explicit expiry. Intermediate unload produces no fare. Capacity cannot go negative. Saved fractional operating costs and demand preserve deterministic continuation. Production shortages/full storage obey recipes. Monthly totals reconcile to ledger, rewards post once, and save/load during dwell preserves exactly-once transfers.
