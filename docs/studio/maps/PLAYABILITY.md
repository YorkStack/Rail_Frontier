# Larger maps and more places: what they do to play

Date: 2027-01-02. Written from the repository at `~/RailFrontierStudio/rf` (branch `main`), read only. No test, build or server was run. Every figure is either quoted from a source file or computed by hand from it; the example maps with ten and twelve places are my own inventions for the arithmetic and are not a map design. Amounts are whole NOK unless marked; the code stores hundredths.

Sources: `simulation/demand.ts`, `forecast.ts`, `transfer.ts`, `town-development.ts`, `occupancy.ts`, `advisor.ts`; `content/town-growth.ts`, `tariffs.ts`, `vehicles.ts`, `stations.ts`, `track-classes.ts`, `bank.ts`, `industries.ts`; `rail/planner.ts`; and the studio papers named in the brief.

## Short answer

Yes, with conditions. Nine or ten places on the Norwegian map (ten to twelve on Rhine and Tyne) make the game better, provided they are of different kinds, open in three rings, and ship with three changes in the rules. Twelve equal towns dropped onto today's rules would make the game worse than it is now: the first line would lose 70 % of its passengers, the single track could not carry a third of the traffic, and the beginner's map would have 45 town pairs in place of 3.

## The model in five facts

1. A town sends `floor(population × 0.025)` passengers a day. They are split over all other towns in `state.towns` by `sqrt(destination population) / (1 + distance / 10 km)`. Served or not makes no difference to the split. Passengers for a town without a train wait seven days and are deleted.
2. Nobody changes trains. `servicePassengers` boards a passenger only if the destination's station is a stop of that train's own route.
3. A steam train covers 1.27 km per economic day (22.22 m/s × 0.95 cruise share × 60 s) and loses 28 s, or 0.47 day, at every stop. Regional and main line track do not help before 1960, because the 1900 engine tops out at the local limit and the 1922 electric is slower (19.44 m/s).
4. The standard train (engine 120,000, two coaches at 30,000, 96 seats) costs 260 a day to keep and 66 per km to run. Fares are 20 + 8 per km in Norway.
5. Ground track is quoted at 120 per metre plus surcharges for cut, fill, forest, rock and houses; the two Norwegian valley lines came out near 170,000 per km. Bridges start at 1,200 and tunnels at 1,800 per metre. Upkeep is 0.005 % of the building cost per day.

From facts 3 and 4 follows the unit the whole economy is built on, one full train:

| Line length | One way | Round trip | Seats offered per day, both ways | Net per 30 days, full | Net at 60 % load |
|---|---|---|---|---|---|
| 3 km | 2.8 days | 5.7 days | 33.8 | 30,000 | 17,000 |
| 5 km | 4.4 | 8.8 | 21.7 | 25,000 | 13,000 |
| 8 km | 6.8 | 13.6 | 14.2 | 22,000 | 11,000 |
| 12 km | 9.9 | 19.9 | 9.7 | 20,000 | 10,000 |
| 20 km | 16.3 | 32.5 | 5.9 | 18,000 | 9,000 |
| 30 km | 24.1 | 48.3 | 4.0 | 18,000 | 8,000 |

A train earns about the same wherever it runs, and a little less on a long line, because the base fare of 20 is paid once per passenger. Income is therefore a count of full trains, and the ceiling of a map is the number of trains its track can hold. That matches the measurement in `BALANCE_REVIEW.md`: four trains in the finished Norwegian valley, 100,000 to 125,000 per 30 days, 3 to 3.8 P₀.

## 1. What changes for the player

### Three example networks

**A. Norway today.** Three towns, 6,250 people, 8.4 km of line. The model produces 156 passengers a day (Fjellhavn and Sundvik 64, Fjellhavn and Granli 57, Granli and Sundvik 35), worth 321,000 per 30 days if every one were carried. That would take nine full trains. The valley holds four. The player runs out of places long before running out of passengers.

**B. Ten places on the same 16 km map.** I added a hamlet of 350, three villages of 300 to 900, a market town of 2,400, a harbour village of 1,100 and a regional capital of 6,000 near the eastern edge: 18,100 people, a tree of about 31 km. The model gives 450 passengers a day and 1,039,000 per 30 days, over an average journey of 7.1 km. Carrying all of it takes about 30 full trains, 50 at the 60 % load a real timetable reaches. Ground track costs about 5.5 million before any bridge or tunnel, ten stations another 0.3 to 0.7 million, thirty trains 5.4 million. A trunk through five of the ten places (16.6 km) already takes 222 passengers a day and 523,000 per 30 days.

**C. Twelve places spread over a 32 km map at 6 to 8 km.** 29,050 people, 80 km of line, 14 million of ground track. Demand is 723 passengers a day over an average of 14 km, which is 91 full trains. A single 30 km line between a town of 8,000 and one of 4,000 has 300 passengers a day and one train carries four of them.

Network B is a game. Network C is a waiting room: the money is there on paper, the trains to earn it do not fit on the track, and each of them needs 14 to 24 days for one leg.

### Decisions

Today the player has one to three decisions in an hour (the fun critic counted three in 195 actions, none with a consequence). With ten places the following become real, and each has a price in the tables above:

- Which town first. In B the capital at the far end is worth more than the whole of today's map (its five strongest pairs alone are 160 passengers a day), and it is 16 km from the start. Build towards it through the small places, or borrow and start there.
- Trunk or branch for each village that lies 1.5 to 3 km off the valley. A detour lengthens every through train; a branch needs a junction and its own service.
- Stop or pass at a hamlet. A halt costs 25,000 and each stop costs every passing train 0.47 day. On a 4 km leg that is 13 % of the run for about 15 passengers a day.
- Which through services. Since nobody changes trains, a branch village reaches only the stops of the trains that call there. A route pattern is a decision the game has never asked for. It is also a trap (see section 2).
- Where the loops go. Fifteen trains on a 16.6 km trunk need a crossing place every two to three kilometres.
- A loop in the network becomes sensible once two valleys are both served, which was the veteran's condition for an interesting map.

That is fifteen to twenty decisions with consequences, against three.

### Travel time

A 30 km line takes 24 days one way, 24 minutes at 1x and 3 minutes at 8x. The first fare in Norway arrives after about three minutes at 1x; the veteran waited about 95 days for the first ticket on the 15 km Rhine line. A long line is not fun to watch and not better business (18,000 against 30,000 per full train). It is only interesting as a capacity problem with many trains and loops, and that needs the mechanic the game lacks. My limit: no through service longer than 18 km before 1960. At 18 km a round trip is 29.4 days, so every train still reports one round trip in each 30-day period the bank, the adviser and the board count in.

### Income ceiling and the career gates

The corrected ladder asks for 1.5, 2.5, 4, 6, 8, 11 and 15 P₀, and a gate may be at most 80 % of what the reference bot earns. With P₀ near 33,000 the top gate needs a map that yields about 620,000 per 30 days, which is 21 to 28 full trains. Network B delivers that (30 trains, roughly 700,000) and network A cannot (4 trains). So about 18,000 people in ten places is the size at which the upper ranks become reachable at all. It is reachable only if the track holds 25 to 30 trains, which today's whole-section reservation does not allow. More places without a capacity mechanic raise the ceiling on paper from 4 P₀ to perhaps 8.

### Money tension and replay

The finished network B costs 11 to 13 million against 3.0 million of opening capital on Rolling Line and a first line that earns 0.4 million a year. There is always a branch of 0.5 to 1 million to want, so the expansion paper's target (largest cash balance under three times the dearest thing on offer) comes within reach. With three places every career builds the same two lines. With ten, the order and the route pattern differ between players. It is still one fixed map; drawing two or three of the small places from candidate sites by company seed would add variation at low cost.

## 2. Where more places hurt

**The first line collapses under today's demand rule.** Because the split runs over every town in the state, adding seven places cuts the Granli and Sundvik pair from 35.0 to 10.6 passengers a day. The first line then grosses about 14,000 per 30 days against 10,000 of train cost plus track upkeep. P₀, on which every gate, loan check and adviser estimate rests, falls by two thirds the moment the places exist, even if they lie in a locked ring. Unserved places that grow by themselves make it slightly worse every year. This is the first thing to fix.

**The beginner's first hour.** Finding the second station was a reported problem with three towns. Ten labels, ten edge tabs and 45 possible town pairs in the adviser make it worse unless the beginner sees three or four places at first. Both critics also listed overlapping labels with three towns and six works on screen.

**No transfers.** "I connected Dalen, why does nobody travel to Storfjord?" will be the new dead end. Either passengers change at junctions, or the town card must show per destination whether a direct train exists (the `served` flag in `town-needs.ts` already knows).

**Planner waiting.** The veteran hit three "no buildable route" dead ends in one session, the Rhine goals loop takes over ten minutes in the audit script, and an alignment is capped at 128 points. Longer legs and more pairs multiply all three. Legs of 2.5 to 5 km keep each search where it works today.

**Empty travel.** Queues hold seven days. A train that returns every 48 days finds seven days of passengers and the other 41 days are lost. On long lines most demand evaporates unseen.

**Cost that grows with n².** `generateDailyDemand` filters the whole demand list once per pair. Three towns: 6 pairs over at most 42 entries. Twelve: 132 pairs over at most 924, about 122,000 comparisons a day. Harmless at 1x, noticeable in a 3,600-day bot run, and `townNeeds` repeats it for the interface. It needs a keyed map before twelve places ship. The town card's passenger list also grows to eleven rows.

**Works chains thin out.** The Sundvik sawmill makes at most 14 lumber a day. Daily material use is one unit per 400 inhabitants, already about 15 a day for today's towns and about 42 for network B, before any building site takes its 40 units. With one producer, "building sites lack planks" becomes a permanent state in eight places and stops being a problem the player solves. Producers have to scale with people: roughly one per 5,000 served inhabitants.

**Towns too far for the train.** Anything beyond 18 km from its partners is out of reach in the steam era by the round-trip rule above.

## 3. The right kind of place

Today there are two roles: a town (all three use the same plan of 15 starting buildings and a cap of 60, whether they have 1,250 or 3,200 people) and a works. The square-root weighting makes this worse with more places: a hamlet of 300 pulls 30 % as many travellers as a town of 3,200. Ten equal places would be ten times the same question. Roles give different questions:

| Role | People | What it asks |
|---|---|---|
| Hamlet, served by a halt | 150 to 400 | Stop or pass. Never worth a branch |
| Village, 1.5 to 3 km off the trunk | 500 to 1,200 | Detour, branch, or leave for later |
| Market town | 1,500 to 3,500 | The backbone. Today's three are this |
| Regional capital, one per map | 5,000 to 9,000 | The far goal that justifies the trunk and the first large loan |
| Works settlement (second forest, mine, quarry) | 300 to 800 | Freight first, passengers as a bonus; feeds the chain that one sawmill cannot |
| Harbour | with a village | A buyer that does not depend on town size, with a ship on a fixed day |
| Tourist halt (waterfall, castle) | none | A destination with pull and no residents; needs an attraction weight in the demand formula |
| Junction at the map edge | none | Through traffic not bounded by the map's people; a clock the player does not own |

Missing today and giving the most new play per unit of work: the halt decision, the capital as a distant goal, the second raw material source, and the edge junction.

Recommended mix for ten places: one capital, two or three market towns, three villages, two hamlets, one works settlement, with the harbour attached to one of the towns. Add one tourist halt and one edge junction as sites without residents. About 15,000 to 20,000 people in all.

## 4. Growth without a railway

### What happens today

An unserved town does not change at all. Activity is 35 points, growth starts at 45, natural growth is multiplied by zero. A served town gets 60 to 100 points, so 15 to 55 growth points a day and a new site every 40 to 11 days (600 points each, four sites at once). A supplied site finishes in 18 days, an unsupplied one in 72, and each building brings 20 residents. On top comes natural growth of 15 per 100,000 per day, which is 5.4 % per 360 days. A well-served village therefore grows by 50 % or more in its first year until it reaches the building cap.

Two side findings. Natural growth has no cap: on the 360-day calendar it compounds to 1.7 times in ten years and 129 times in ninety, so a served town of 3,200 would hold 400,000 people by 1990. And every place, whatever its size, uses the same building plan.

### The rule

Keep it inside the existing site pipeline, per economic day like everything else, with no random part.

- An unserved place accumulates residents-to-be at a rate by type: hamlet 2, village 3, market town 3, capital 4 per 100,000 inhabitants per day (0.7 %, 1.1 %, 1.1 %, 1.4 % per 360 days). Served places keep 15, five times the town rate.
- Era factor from the calendar year, using the four eras of `settlementEra`: 1.0 before 1960, 0.5 from 1960. Hamlets get 0 from 1960.
- Cap without rail: 1.25 times the starting population for hamlets, 1.3 for villages and market towns, 1.4 for the capital. At these rates the cap is reached after 25 to 30 years of 360 days.
- The people arrive through a building. When the accumulator holds 20 residents, the place opens one site (two in the capital), built at the cart pace of 72 days with no railway material, and the population rises when the roof is on. A village of 800 builds a house every 2.3 years, a market town of 2,400 builds 1.3 a year, the capital 4.3 a year, a hamlet one in nine years.
- Building material: unserved places take nothing from the railway and offer no freight sink. Material stays the reason a served town grows four times faster.
- Cost: one multiplication and one comparison per place per day, and the state is the `growthRemainder` field that already exists. Up to first service the population is a pure function of seed, place and elapsed days.
- One trap in the code: the first-service boost (`FIRST_SERVICE_POINTS`) is granted only while a town has no company-built buildings. A place that has built a house by itself would lose it. The condition should become "never served before".
- Give each type its own plan (starting buildings and cap), and cap served natural growth as well, or the uncapped 5.4 % swamps every other number in a long career.

### Does waiting pay?

Take a village of 800, 2.5 km off the trunk: 440,000 of track, a small station at 45,000, one train at 180,000, together 665,000. It sends 20 passengers a day and receives about as many, more than the 21.7 seats a day one train offers on 5 km. So the train runs full and nets about 25,000 per 30 days: payback 27 months, a yield of 45 % a year.

Waiting five years (60 periods) forgoes 1.5 million. In return the village has grown by 5.5 % to 844, which is worth at most 1,400 per period and in fact nothing, since the train was full already. The interest saved by building later is 6 % of 665,000, about 3,300 per period. Waiting costs 25,000 and saves at most 4,700 every 30 days.

Waiting only beats building when the line yields less than the loan rate, a payback over 200 months. The bank refuses such a line (cover 1.3) and the adviser stops at 84 months. To lift a 200-month line to 84 months the place would have to grow 2.4 times, and the cap is 1.3. So autonomous growth can never make a bad line good by itself. It can move a line from 110 months to 84, which means the adviser's list slowly refills. That is a small, real benefit; the fun critic's quitting moment was an empty list.

The rule that keeps this safe: unserved growth at most a fifth of served natural growth, and an unserved cap far below what a served place reaches.

Does it make the map feel alive? Modestly. In a session of 1,500 economic days a village gains one or two houses and the capital about eighteen. The player sees a site with a crane in a town they have not reached, which says "this place is waiting for you". It is a sign and not an engine, and it should stay that way.

## 5. Rings, concessions and the career

Showing everything and allowing everything from the start fails the beginner (section 2). Hiding later rings fails the planner: the best decision of the genre is laying the first line with the third town in mind, and a hidden ring turns it into luck.

Recommendation: every place is on the map from day one with name, type icon and population, greyed where the company holds no concession. Concessions come in three rings. Demand, adviser offers, goals and edge tabs count only places inside the company's concessions plus any place already served.

| Ring | Places | Opens | Carries the career to |
|---|---|---|---|
| 1 | today's three towns plus one hamlet between them | at the start | R2 (2.5 P₀, three to four trains) |
| 2 | three more: a village on a branch, a market town, the works settlement | at R2, or by a "connect a place" commission | R4 (6 P₀, about eight trains, first need for placed loops) |
| 3 | the capital, the last village and hamlet, the edge junction | at R3 | R5 and above (8 to 15 P₀, 11 to 28 trains) |

This fits the owner's decisions. Region 2 opens at R3, when ring 2 of region 1 is in play and ring 3 has just opened, so the player leaves with something unfinished to come back to. Region 3 opens at R5, which needs ring 3. Ranks above R3 get the larger map they were written for. Free play has all rings open.

## 6. Distances and scale

- Neighbouring places 2.5 to 5 km apart along the likely trunk, which is two to four days' run, a fare of 40 to 60 and a planner search of today's size. Hamlets within 900 m of a plausible alignment (the halt's catchment). Villages 1.5 to 3 km off it.
- Ring 1 inside a circle of 6 km, so the first fare still arrives within three or four minutes at 1x.
- Trunk end to end 15 to 18 km. Nothing in rings 1 to 3 more than 18 km from the places it trades with.
- Map size: keep Norway at 16 km square. Its diagonal is 22 km and ten places fit. Keep Rhine and Tyne at 32 km, but put the ten to twelve places in a corridor of about 20 km and use the rest for edge junctions and for the era after 1960.
- Do not change train speed or the length of the economic day. Fares, the regional tariffs (tuned to "two or three trips a month"), `forecastRun`, the bank's coverage test, adviser paybacks, P₀, town growth per day, maintenance per day and every commission window are calibrated on 1.27 km a day. A faster clock would need all of them measured again and would break old saves' forecasts.
- Reach grows by itself later: the 1960 diesel on main line track covers about 2.2 km a day. Places 25 to 30 km apart can wait for that era, which gives track classes their first real use.

## 7. Verdict and conditions

Best playability: nine or ten places in Norway, ten to twelve on Rhine and Tyne, 15,000 to 20,000 people, in the mix of section 3, opened as 4 + 3 + 3 (plus sites). Below eight the ladder still outruns the map. Above twelve, pairs, labels and planner time grow faster than decisions do.

These have to ship in the same slice, or larger maps do harm:

1. Demand split over served and conceded destinations only, with a regression test that pins the first line's P₀ in each region.
2. Capacity: loops the player places and trains that follow each other between them. Without it the ceiling rises from 4 P₀ to about 8, and ranks R6 to R8 stay out of reach.
3. Transfers at junctions, or at least a per-destination "direct train: yes or no" on the town card.
4. Place signs with type and population, edge tabs limited to conceded places, and a works card that opens from the map.
5. A building plan per place type and a cap on served natural growth.
6. Material producers scaled to population (a second forest and sawmill in Norway by ring 2).
7. An adviser that shows at most three connection offers and does not rank all 45 pairs.
8. The keyed demand map, before the bot harness runs 3,600 days with twelve towns.

What I would not do:

- Enlarge the Norwegian terrain or spread places at 6 to 8 km.
- Change train speed or the economic day to make a bigger map feel smaller.
- Add ten places of one kind, or a second capital.
- Hide rings behind fog.
- Let unserved places grow faster than about 1.5 % a year, grow without a cap, or climb a town phase without a railway.
- Run through services over 18 km before 1960.
- Ship the places before the demand rule and the capacity mechanic. That order produces the diluted game the owner is asking about.

## Open questions

1. Demand rule: split over served destinations only (simple, but today's Sundvik to Granli line would jump from 35 to 76 passengers a day and the 2.5 % rate would need retuning), or over conceded places (keeps today's numbers in ring 1, but a newly opened ring drains existing lines until it is connected)? A bot run has to decide.
2. Autonomous growth per economic day (as written here, so a 60-day calendar year shows a sixth of the houses) or per calendar year?
3. Transfers: real changes at junctions, or route patterns as the intended puzzle with better display?
4. Does the Norwegian 16 km terrain have buildable ground for seven more places and a capital near the eastern edge? Not checked here; the first line already sits 12 m below the ground beside it.
5. Are a ring's concessions free at the rank, or bought and tied to a date (the charter idea)?
6. Fixed places, or two or three small ones drawn from candidate sites by company seed?
7. How many trains does a 16 km single line with placed loops hold in practice? Every ceiling above depends on that number and nobody has measured it.
