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

The store holds 120 units; `townEconomy.lumberDemand` is its free space. Norway uses lumber, Rhine and Tyne use `materials` from a brickworks near the second town. A delivery pays the freight fare plus 2,000 minor units per unit. If the same station covers the town and a producer, carts move up to 4 units a day without income, but always leave 14 units for the railway. Without a delivery, sites and growth slow down but never stop.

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

## Atomic commands

GameApplication receives CommandEnvelope, sequence exactly lastCommandSequence+1. Validate prerequisites, IDs, availability, capacity, graph revision and cash on a working copy; commit state and sequence only on success. Failed commands leave the live state byte-equivalent. Retry of an already successful sequence cannot charge again. Success returns allocated IDs for follow-up UI selection. Handler allocates ownership/entity IDs; UI rail anchors express existing nodes or new positions, not arbitrary entity ownership.

Recompute construction geometry/quote against current terrain and compare quotedCost + revision before committing. Validate tangent compatibility and full engineering spans. A rejected stale preview must prompt recalculation. Increment railway revision only when graph structure changes. Rebuild RailNetwork cache once per revision; routes store IDs, not meshes.

## Acceptance tests

Insufficient funds leaves state identical. Replayed success does not debit twice. Total passengers conserve across queues/trains/deliveries/explicit expiry. Intermediate unload produces no fare. Capacity cannot go negative. Saved fractional operating costs and demand preserve deterministic continuation. Production shortages/full storage obey recipes. Monthly totals reconcile to ledger, rewards post once, and save/load during dwell preserves exactly-once transfers.
