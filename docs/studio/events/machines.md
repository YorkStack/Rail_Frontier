# Machines: wear, maintenance, the railway works and technical failures

Scope: section A (wear), section B (Bahnwerk), section C (16 events from technical and operating causes), ranking, schema additions. Read against `rf` at the state of 2 January 2027; nothing in the repository was changed.

## Ground facts the numbers rest on

All money below is in whole currency units (the code stores minor units, so multiply by 100).

| Thing | Today in the code | Whole units |
|---|---|---|
| Nord 2-6-0 (1900 steam) | `purchaseCost` 12,000,000, `maintenancePerDay` 18,000, running 4,800/km | 120,000; 180 a day; 48 per km |
| Passenger coach | 3,000,000 / 4,000 a day | 30,000; 40 a day |
| Rural halt / town station | 2,500,000 / 7,500,000 | 25,000 / 75,000 |
| Goods shed, platform track | 4,000,000 / 2,500,000 | 40,000 / 25,000 |
| Turnout T190 / T300 | 1,200,000 / 1,800,000 | 12,000 / 18,000 |
| Track | about 175 per metre on easy ground, +1,600 per metre of structure; upkeep 0.005 % of build cost a day | an 8 km line: 1.4 million, 70 a day |
| Income | two passenger trains earn 92,400 a month on the Tyne, 209,600 on the Rhine | one train: 1,500 to 3,500 a day |

Time is compressed and that matters for every duration here: one economic day is 1,200 ticks, which is 60 seconds at speed 1. A train at 80 km/h covers about 1.3 km in a day. A run over an 8 km line takes about 7 days, and a train in steady service covers 350 to 450 km a year. So "closed for 6 days" means one lost trip, six minutes at speed 1, 45 seconds at speed 8. Closures below 3 days are invisible; closures above 20 days are a crisis.

Three things in the code shape the design:

- `trainServices[id]` already stores `ageDays`, `condition` (0 to 1) and `distanceM`. `maintenance.ts` increments `ageDays`; nothing reads `condition`.
- `infrastructure[edgeId]` stores `spans` (ground, bridge, tunnel, station), `constructionCost`, `maintenancePerDay`, and electrification. No build year, no condition.
- `network.turnouts` and `network.crossings` store `builtYear`. Station tracks and freight modules do too. So turnouts and crossings can age today; edges cannot.
- `rngState` exists in the save and almost nothing uses it. Forecast, bank and adviser share one model (`forecastRun`), so every slowdown from wear has to go through that model too, or the adviser's figures stop matching results.

## A. Wear and maintenance

The rule that governs everything else: **a failure is never rolled out of the blue. Condition falls in the open, the asset changes colour, the adviser names it, and only then does a failure become possible.** The player always has one warning with time to act.

### A1. Four bands, one colour code

Every wearing asset has a condition from 100 to 0 and sits in one of four bands. The bands are the same for a locomotive, a stretch of track, a bridge and a turnout, so the player learns them once.

| Band | Condition | Colour | Rolling stock | Track and structures |
|---|---|---|---|---|
| Good | 70 to 100 | none | as bought | line speed |
| Worn | 50 to 69 | yellow | running cost +10 % | none; adviser mentions it once |
| Poor | 30 to 49 | orange | running cost +25 %, top speed −10 %, failures possible | speed limit 75 % of line speed |
| Bad | below 30 | red | running cost +50 %, top speed −25 %, failures likely | speed limit 50 %, below 15: 10 m/s |

Nothing is ever scrapped or closed by the band alone. A beginner who ignores all of it gets a slower, dearer railway, not a dead one.

### A2. How things wear

Rolling stock, per train (the save keeps one `condition` per train; add one `stockCondition` for its wagons as a set, so a hot axle box has something to come from without per-wagon bookkeeping):

| | Points lost per 100 km | Extra |
|---|---|---|
| Steam locomotive | 3.0 | ×1.3 on edges steeper than 2.5 % |
| Diesel locomotive | 2.0 | ×1.3 on the same grades |
| Electric locomotive | 1.5 | none |
| Wagons (set) | 1.0 | ×1.5 when the train runs above 90 % of what the engine can start on the ruling grade |
| Any, standing or running | 1.0 a year | age: after 20 years the best an overhaul reaches drops by 1.5 points a year |

Calibration: a steam engine in steady service (about 400 km a year) loses 13 points a year. Untouched, it turns yellow after a bit more than 2 years, orange after 4, red after 5. Based at a works (see B) it wears at 60 % of that, so the bands come at 4, 6 and 9 years.

Track, per edge:

| | Points per 1,000 gross tonnes | Extra |
|---|---|---|
| Local | 0.15 | ×1.5 where radius is under 200 m, ×1.3 on grades above 2.5 % |
| Regional | 0.11 | same |
| Main line | 0.08 | same |
| All | 0.5 a year (sleepers rot whether trains run or not) | |

A first line with two trains carries about 15,000 gross tonnes a year and reaches orange after roughly 20 years. A coal line with eight-wagon trains gets there in 8. That is the intended difference: heavy freight on local-class track is the thing that eats the railway, and the track class the player chose in 1900 becomes a question again in 1915.

Structures (bridge and tunnel spans) age mainly by years: 1 point a year, plus 0.03 per 1,000 gross tonnes on bridges. They are looked at on a schedule (event 9, event 10). Turnouts lose 1 point per 400 passes on the straight leg and per 200 on the diverging leg; a busy passing loop reaches orange in about 12 years.

### A3. What the player can do about it

Three levers, each a real choice:

1. **Track upkeep level per section** (a section is the edges between two stations): *sparse* (upkeep ×0.6, wear ×1.6, faults found late), *standard* (as today), *thorough* (upkeep ×1.4, wear ×0.7, faults found by the ganger before a train finds them). Default is standard. This reuses `maintenancePerDay`; nothing new is charged at standard, so existing saves and the adviser's forecasts do not move.
2. **Overhaul of a train.** Restores condition to 100 (less the age cap). At a works: 8 % of the consist's purchase price, 5 days out of service. Without a works in reach, by contract: 14 %, 14 days. For the first train (Nord 2-6-0 and two coaches, 180,000) that is 14,400 and 5 days, or 25,200 and 14 days. The player orders it by hand or sets a company rule: "overhaul at yellow / orange / never".
3. **Renewal of a section.** 15 % of the original cost of its ground spans. An 8 km line on easy ground: 210,000, which is about two and a half months of that line's income, so the bank's project loan applies. Closed 1 day per km with the works' gang, 2 days per km with a contractor; or renewed under traffic for +40 % with a 50 % speed limit for twice as long. During renewal the player may raise the class and pay only the difference in `costMultiplier`. That is the moment EXPANSION_DESIGN item 7 asks for.

### A4. What the player sees

- **Train card:** a condition bar under the name, in the band colour, with one line: "Worn. Overhaul at Granli works: 14,400, 5 days."
- **Map:** an overlay "Condition" (one key, one button) tints track by band. Outside the overlay only orange and red show, as a thin coloured line under the rails, so a healthy railway looks as it does today.
- **Adviser:** one card per asset per band change, never repeated, with figures from the shared forecast: "The Hommelvik line is poor (44). Trains are limited to 60 km/h; that costs about 2,100 a month. Renewal: 210,000."
- **Monthly report:** one new line, "Wear cost this month", which is the sum of the band surcharges. It makes neglect visible as a number before it becomes an incident.

### A5. From condition to failure, deterministically

No per-tick dice. When an asset drops into orange, the simulation draws once from a seeded stream kept for events and stores a **grace distance** (rolling stock: 120 to 400 km; track: 4,000 to 15,000 gross tonnes; structures: the next inspection). The asset fails when that is used up, unless it was overhauled or renewed first. Entering red halves what is left. The adviser's card at that moment says "expect a failure within about N months". The draw is saved, so a reloaded game continues identically and reloading cannot dodge the failure.

### A6. Protection for beginners

- No wear incident in the first 3 game years of a company, or before its third train, whichever is later. Bands and colours show from day one.
- One technical incident open at a time across the network; at least 90 days between two. A second one that falls due waits (its grace is extended).
- During the guided introduction (`learning.status === 'active'`) wear is frozen.
- No incident may cost more than a quarter of the last 90 days' operating profit in direct charges. What exceeds it is turned into a longer repair.

## B. The railway works (Bahnwerk)

A building placed on the free side of a station, like the goods shed: one per station, it needs a platform track to connect to. It holds trains in stalls, and it is the home of three things that act at a distance: the repair gang, the relief engine and (later) the breakdown crane. Distance is measured along the player's track.

### B1. Levels by era

| Level | From | Build | Upkeep a day | Stalls | Reach | Adds |
|---|---|---|---|---|---|---|
| 1 Engine shed (Lokschuppen) | 1900 | 60,000 | 60 | 2 | 12 km | running repairs, overhauls of steam, repair gang |
| 2 Running works with turntable (Betriebswerk) | 1920 | +80,000 | 110 | 4 | 20 km | breakdown crane, room for a relief engine with crew |
| 3 Diesel depot (Dieselwerk) | 1955 | +100,000 | 150 | 6 | 30 km | overhauls diesel; steam overhauls still possible until the player removes the coal stage (−30 upkeep) |
| Add-on: electric shop and tower wagon | with the first electrified edge at the station | +60,000 | +40 | — | — | overhauls electric; overhead-line repairs |

For scale: level 1 costs half a locomotive and a third of a locomotive's daily upkeep. A works can overhaul only the traction it is equipped for; other trains use the contract rate.

### B2. What it does

1. **Home works.** A train whose route calls at the works station is based there. It wears at 60 %, and yellow-band faults are put right during its normal stop. No button, no chore: the benefit comes from how the player lays out routes.
2. **Overhauls.** 8 % and 5 days instead of 14 % and 14 days, one train per stall. When all stalls are full the next train waits at the station, which is visible and is the natural signal for "build a second works or enlarge this one".
3. **Repair gang (Bautrupp).** One per works. Response to any fault on track within reach: 1 day to turn out plus 1 day per 3 km. Outside every works' reach a contractor comes: 8 days flat and materials at ×1.5.
4. **Relief engine (Reservelok).** Not sold separately: the player assigns any locomotive they own to the works. In reserve it costs half its daily upkeep and does not wear. When a train fails within reach it turns out in 1 day plus 1 day per 2 km, clears the section, and may work the failed train's service until the repair is done. An old engine that is too worn for daily service is exactly right for this, which gives life-expired stock (event 16) a second use instead of a scrap button.
5. **Breakdown crane (level 2).** Halves the time to clear a derailment or collision and is the only way to lift a locomotive back on the rails; without it that takes a contractor and 12 days.

### B3. Where to put it, and how many

The works pays back from the third or fourth based train: per train it saves about 10,000 a year in overhaul cost and days out of service against 21,600 a year of upkeep. Below that, contract overhauls are correct play and the adviser must not push a works on a two-train company.

Siting is the decision. Three honest candidates on most maps:

- **The junction in the middle:** the gang reaches most of the network, but few trains start or end there, so fewer are based.
- **The busy terminal:** most trains are based and stalls are close to where trains stand anyway; the far end of the long branch is out of reach.
- **The foot of the ruling grade or the mouth of the long tunnel:** closest to where things break.

Reach of 12, 20 and 30 km means a first network (two lines, 15 km) is covered by one shed if it is placed well and is not if it sits at the far terminal. A 60 km network wants two or three. The condition overlay draws each works' reach as a soft outline, and track outside every reach is hatched: that is the "where things are" picture.

What keeps it from being a tax: nothing in the game requires a works. Every repair has a contract fallback that is slower and dearer. The works buys speed and reach, and those only matter in proportion to how far the trouble is from it.

## C. Sixteen events

Changes to the list I was given: fuel or water shortage became a dated fuel crisis (event 12), because water columns every few kilometres would be a chore with no decision in it; the works fire was replaced by the boiler certificate (event 14), because a fire punishes the player for having built the works; life-expired stock became a question of spares for a whole class (event 16). Scores are 1 to 5, higher is better: D creates a railway decision, F fairness, S story value, E fit to era, C cheap to build, A low annoyance. Maximum 30.

"Gang", "relief engine" and "crane" mean the ones in section B. "Contract" means the fallback without a works.

### 1. Hot axle box / Heißläufer

- **Story:** A wagon's bearing runs dry and starts to smoke; the guard stops the train at the next signal box.
- **Where, when, era:** Any train, any region. 1900 to about 1965 (plain bearings). After 1965 only wagons bought before 1960.
- **Risk the player can see:** Wagon set orange or red on the train card; worse on trains loaded above 90 %.
- **Warning:** The band change card ("the wagons of train 4 are poor"), months ahead.
- **Effect:** The train finishes its run to the next station at 30 km/h. There the player chooses.
- **Choices:** (a) Set the wagon out: the train goes on one wagon short until that wagon is fetched and repaired (1,500, or free at the home works). (b) Run on slowly to the works: the whole train at 30 km/h, holding up everything behind it on a single line. (c) Run on at line speed: saves the day, and uses up half the remaining grace of the set; the next fault on this train is a derailment (event 7) instead of a hot box.
- **Works:** Within reach, the gang re-metals the bearing at the station in 1 day and no wagon is lost. Based trains rarely get here at all.
- **Presentation:** The existing chimney smoke particle, grey, at one wagon; a marker on the station where the train waits.
- **Simulation lacks:** `stockCondition`; a per-train temporary speed cap; shortening a consist at a station without refund (the reverse of `extendTrain`).
- **Scores:** D4 F5 S3 E4 C4 A4 = **24**
- **Weakness:** With short trains, losing one of two coaches halves the train's income, so option (a) is rarely right and the choice collapses to (b).

### 2. Failed in section / Liegenbleiber

- **Story:** Steam: boiler tubes leak and the pressure is gone halfway up the bank. Diesel: the engine shuts down on low oil pressure. Electric: a traction motor flashes over.
- **Where, when, era:** Any line; it bites on single track between two loops. All eras, with the wording and the repair cost of the traction.
- **Risk:** Locomotive orange or red. Grades above 2.5 % use up grace 1.3 times as fast.
- **Warning:** "Expect a failure within about N months" when the engine turned orange; a second card at red.
- **Effect:** The train stands where it is. Its block stays reserved, so every train behind or facing it stops. Passengers on board are late; after 2 days their fares are refunded at half.
- **Choices during:** (a) Send the relief engine. (b) Divert one of your own trains to fetch it: the adviser lists the nearest with the days it takes and the trips it loses. (c) Hire help from outside: 8 days, 6,000. **After:** repair only (3 days, 4 % of the engine's price, comes back at 50) or full overhaul.
- **Works:** The relief engine clears the section in 1 day plus 1 per 2 km and can work the service meanwhile. Without one, the line is shut for 4 to 8 days.
- **Presentation:** The train's own model, stationary, with white steam (existing particle) or none; a red block tint on the occupied section (the reservation is already known).
- **Simulation lacks:** A `failed` train phase; moving one train to another and hauling it (can be done as a teleport to the next station after the computed delay); the refund rule.
- **Scores:** D5 F4 S4 E5 C3 A3 = **24**
- **Weakness:** On a single line with one train and no second engine there is only option (c). For exactly the beginner it is a fine with a waiting time, which is why A6 keeps it away until the third train.

### 3. Divided train / Zugtrennung

- **Story:** A coupling breaks on the climb; the engine goes on with half the train and the rest stands on the bank, or before continuous brakes, rolls back.
- **Where, when, era:** Grades above 2 %, freight trains of six wagons or more. Before 1925 the rear part runs back to the foot of the grade; from 1925 it stops where it parted.
- **Risk:** Wagon set orange or red, train above 90 % of the engine's starting load on that grade. The train planner already knows both and can show "heavy for this grade" when the train is put together.
- **Warning:** The planner's note at purchase or when wagons are added; the band card.
- **Effect:** Section blocked until the rear part is fetched. Before 1925: the wagons come to rest at the lowest point below; if a train stands there, both are damaged (condition −30 each, no one hurt, cargo of the wagons lost).
- **Choices during:** (a) The train's own engine sets its front part down at the next station and comes back: 2 to 4 days, no cost. (b) Relief engine from behind: faster if the works is at the foot of the grade. **Before, as preparation:** shorter trains on that line, a banking engine stationed at the foot (a second locomotive assigned to the grade: costly, and it doubles as relief engine), or a catch siding (a turnout and 80 m of track, 15,000) that takes runaways off the main line.
- **Works:** A works at the foot of the grade turns this into a one-day delay. That is the strongest argument in the game for the third siting option in B3.
- **Presentation:** The consist drawn in two parts; no new assets.
- **Simulation lacks:** Splitting a train into two bodies (the dear part); grade lookup per edge exists in the traction model. A catch siding is a new small build item.
- **Scores:** D4 F4 S5 E5 C2 A3 = **23**
- **Weakness:** The most expensive event to build (two train bodies, a free-rolling rake) for something that will happen a handful of times in a company's life.

### 4. Broken rail / Schienenbruch

- **Story:** After a hard frost the ganger finds a rail cracked through at a joint.
- **Where, when, era:** Track in the red band; likelier in the cold months once a calendar season exists (Norway most). All eras; rarer on main-line class.
- **Risk:** The section is red on the map. Sparse upkeep.
- **Warning:** The orange card, then the red card with the figure the speed limit already costs.
- **Effect:** With thorough or standard upkeep the gang finds it first: a 20 km/h limit over 200 m, no closure. With sparse upkeep a train finds it: that train stops, the section is shut until the gang arrives, and the engine loses 10 condition.
- **Choices:** (a) Plate the break: 2,000, done on arrival, and the 20 km/h spot stays for 60 days. (b) Re-rail that edge now: its share of the renewal price, 1 to 2 days, and the edge goes back to 100. (c) Bring the whole section's renewal forward and raise the class while the gang is there.
- **Works:** Gang response decides whether the closure is 2 days or 8.
- **Presentation:** A marker and a red tint on one edge; the speed limit shows as a short yellow stretch.
- **Simulation lacks:** `condition` and `builtYear` per edge; tonnage counting in `motion.ts`; a temporary speed limit on part of an edge (simplest: on the whole edge, since edges are short).
- **Scores:** D4 F5 S3 E4 C4 A4 = **24**
- **Weakness:** The sensible answer is always (b), and the player learns it after the first time. The decision really lives in the upkeep level chosen years earlier.

### 5. Worn turnout at the loop / Ausgefahrene Weiche

- **Story:** The blades of the loop turnout no longer close properly; the inspector has it clamped for the straight track.
- **Where, when, era:** Turnouts of passing loops and station throats, by passes. All eras.
- **Risk:** Turnout orange or red (a small coloured dot at the turnout in the condition overlay). `builtYear` is already stored.
- **Warning:** Orange card: "The north turnout at Vikhammer loop is poor. If it is clamped, trains can no longer pass there."
- **Effect:** At the end of its grace the turnout is clamped straight. The loop is out of use, so the line's capacity drops to what it was before the loop was built; trains queue at the stations. No train is damaged.
- **Choices:** (a) Replace like for like: 60 % of the turnout price (7,200 for a T190), 2 days with the gang, during which the main line is shut too. (b) Replace with the faster T300 (18,000): trains enter the loop at 60 instead of 40 km/h from then on. (c) Leave it clamped and save the money, if the second train is not needed on this line any more.
- **Works:** The gang does it in 2 days; a contractor needs 8 to arrive and 4 to do it.
- **Presentation:** One marker; the loop track tinted grey while out of use.
- **Simulation lacks:** `passes` per turnout; a flag that removes a loop from dispatching (the reservation code treats loops as a unit, so one flag per `PassingLoop`).
- **Scores:** D4 F5 S2 E3 C4 A4 = **22**
- **Weakness:** Nobody tells this story afterwards. Its merit is that it teaches what a passing loop is worth, by taking it away for a week.

### 6. Block telegraph failure / Störung der Blocktelegrafie

- **Story:** The wire between two stations is dead; trains are worked by written order and messenger until it is mended.
- **Where, when, era:** One section between two stations. 1900 to 1950 as open wire, rare afterwards.
- **Risk:** Age of the line (`builtYear` of the section); open wire through forest and along cliffs.
- **Warning:** Weak. The only honest one is "the telegraph on this line is over 30 years old".
- **Effect:** For the duration each train waits an extra half day at each end of the section and runs it at 40 km/h. Nothing is closed.
- **Choices:** (a) Gang mends the wire: 1,000. (b) Renew the wire on the whole line: 3 % of track cost, no more failures for 30 years. (c) Hold the freight trains and let the passenger trains through first.
- **Works:** Gang response time only.
- **Presentation:** A marker. There is no telegraph line on the map to tint.
- **Simulation lacks:** Any notion of signalling equipment as an asset. The block system is implicit in reservations.
- **Scores:** D2 F3 S3 E5 C3 A2 = **18**
- **Weakness:** The player sees no telegraph, bought none and cannot look after one. It is a delay with a period costume. Only worth having if signalling ever becomes something the player builds.

### 7. Derailment on neglected track / Entgleisung

- **Story:** A worn wagon on worn track: a wheel climbs the rail in the curve and three wagons are off.
- **Where, when, era:** Only where two warnings were ignored at once: track red **and** the train's wagons (or engine) red; or a train that used up its grace through choice (c) of event 1; or track below 15. Curves under 200 m first. All eras.
- **Risk:** Two red things meeting. The adviser says so in words when the second one turns red: "Train 4 (bad) runs over the Hommelvik line (bad). Together that can derail."
- **Warning:** That card, with both assets named and both prices.
- **Effect:** Section shut. Train out of service, condition set to 20, its cargo lost, passengers refunded. 150 m of track destroyed (that edge to condition 0). For 180 days the two towns on the line send 15 % fewer passengers (the only place I use a reputation effect, and it is local and temporary).
- **Choices during:** (a) Crane from the works: clear in 3 days plus travel. (b) Contract crane: 12 days, 10,000. (c) Build a temporary track around the site (a "shoofly": 250 m, priced as normal track) and reopen in 2 days while the wreck waits. **After:** write the train off for 30 % scrap value or rebuild it (25 % of price, 10 days).
- **Works:** The crane is the whole difference between a bad week and a lost month. This is the event that makes level 2 worth buying.
- **Presentation:** The train's wagons placed tilted beside the track (rotation only, no new model), a marker, red tint.
- **Simulation lacks:** Everything in A; cargo and passenger loss with refund; a temporary demand modifier per town; off-track placement of an existing model.
- **Scores:** D4 F5 S5 E4 C3 A3 = **24**
- **Weakness:** If wear is balanced properly, a careful player never sees it, and the work goes into a consequence for players who already ignore the adviser and may not read this card either.

### 8. Collision at the level crossing / Zusammenstoß am Bahnübergang

- **Story:** A lorry from the brickworks stalls on the crossing in Hommelvik and the afternoon train cannot stop.
- **Where, when, era:** Level crossings in towns of phase 3 or 4. From 1920, peaking 1950 to 1975, when there is road traffic worth the name.
- **Risk:** The crossing card shows a traffic figure (town phase × era) against its protection: open, gated (from 1900), barriers with lights (from 1955). An open crossing in a phase 3 town is marked orange, and red if trains pass it above 60 km/h.
- **Warning:** When a town reaches phase 3 the adviser lists its open crossings with the price of gates.
- **Effect:** The train stops and is damaged (engine −25), the section is shut 2 days, compensation of 8,000, and the town's passenger numbers fall 10 % for 90 days.
- **Choices before (this is where the decision is):** gates with a keeper (6,000, 15 a day), barriers with lights (14,000, 5 a day), a 40 km/h limit through the town (free, and it costs time on every run for ever), or a bridge over the road when the line is renewed. **During:** gang or contractor to clear.
- **Works:** Gang and crane shorten the closure; nothing else.
- **Presentation:** The crossing model exists; add a marker and, from the protection level, a bar across the road (one instanced box).
- **Simulation lacks:** A protection level per crossing (`LevelCrossing` has `builtYear` and cost already); a speed limit tied to a crossing.
- **Scores:** D4 F4 S4 E5 C3 A3 = **23**
- **Weakness:** No road traffic is simulated, so the "traffic figure" is an invented number, and a player may fairly ask where the lorry came from.

### 9. Bridge assessment / Brückenprüfung mit Lastbeschränkung

- **Story:** The inspector's ten-yearly report: the 1902 girders were built for 14-tonne axles, and the new engines weigh twice that.
- **Where, when, era:** Every bridge span, on a schedule: first at 30 years, then every 10. Strongest around 1925 to 1960, when locomotive weights grow (the Nord Di 3B weighs 103 t against the 2-6-0's 52 t). Rhine and fjord crossings first.
- **Risk:** The bridge card shows its build year, its condition, the date of the next assessment, and the heaviest engine it was built for (the heaviest one on sale in its build year). Buying a heavier engine for a route over that bridge shows a note in the purchase dialog.
- **Warning:** A calendar entry a full year before the assessment. Nothing about this event is random except a small spread in the finding.
- **Effect:** The finding is one of: passed; weight limit (engines above the limit may not cross, or cross at 20 km/h); or, below condition 30, closure within 90 days unless work starts.
- **Choices:** (a) Strengthen: 20 % of the bridge's build cost, 50 % speed for 20 days, limit raised to the current heaviest engine. (b) Accept the limit and keep light engines on that line, so the old 2-6-0 stays useful and the new diesel goes elsewhere. (c) Accept 20 km/h for heavy engines. (d) Build a new bridge alongside with a loan and close the old one.
- **Works:** The gang does the strengthening at the stated price; by contract it costs 30 % and takes 35 days.
- **Presentation:** The bridge span tinted by band; a small sign marker with the limit in tonnes.
- **Simulation lacks:** `builtYear`, `condition` and `maxLocoMassKg` per bridge span; a check of `massKg` in path finding or in speed (speed is far easier). `massKg` exists on every vehicle.
- **Scores:** D5 F5 S4 E5 C4 A4 = **27**
- **Weakness:** It is a scheduled bill, and on a map with one big bridge everyone will strengthen and move on. It only becomes a decision when the fleet is mixed, which depends on locomotives being worth keeping past their era.

### 10. Tunnel lining fall / Firstausbruch im Tunnel

- **Story:** Water has worked behind the brick lining for years; one night a few square metres of crown come down onto the track.
- **Where, when, era:** Tunnel spans older than 40 years, in wet rock: Norway first, Rhine slate second. Mostly in the thaw. Brick and stone linings, so tunnels built before 1950.
- **Risk:** Tunnel card: build year, condition, "wet" flag (set at construction from terrain: under a stream line or more than 60 m of cover). Ten-yearly inspection as for bridges.
- **Warning:** The inspection reports "wet patches in the crown" and puts on a 40 km/h limit one inspection before a fall becomes possible.
- **Effect:** Tunnel shut. If a train was inside, it stops undamaged at the debris (no casualties: this is not that kind of game).
- **Choices during:** (a) Clear and prop with timber: 3 days after the gang arrives, 5,000, then a 20 km/h limit until properly relined. (b) Reline now: 25 % of the tunnel's build cost, shut 15 days. (c) Reline in night shifts under traffic: same price +40 %, 45 days at 20 km/h. **Before:** reline at the inspection, at a time the player picks, which is the quiet season.
- **Works:** Gang response; and with a works in reach the relining in (b) takes 10 days.
- **Presentation:** Both portals get a marker and a barrier prop; the tunnel's span tinted on the overlay.
- **Simulation lacks:** `builtYear`, `condition`, `wet` per tunnel span; inspections as calendar entries.
- **Scores:** D4 F4 S4 E4 C3 A3 = **22**
- **Weakness:** It overlaps with the flooded tunnel the natural-hazard designer will propose. One of the two is enough; if theirs is better, fold the inspection into it and drop this.

### 11. Runaway down the bank / Bremsversagen im Gefälle

- **Story:** A heavy mineral train gets away on the long descent; the driver whistles for brakes and it runs through the station at the bottom.
- **Where, when, era:** Descents longer than 2 km at 2.5 % or more, loaded freight trains. 1900 to 1930 (hand brakes and early vacuum brakes); rare afterwards.
- **Risk:** The line's profile plus a heavy train plus poor wagons. The planner can flag "steep descent, heavy train" when the route is set.
- **Warning:** That flag; the wagon band card.
- **Effect:** The train passes the station at the foot without stopping and comes to rest beyond it (or in the sand drag). Engine and wagons −20. If the next section is occupied: a collision, treated as event 7 for both trains.
- **Choices before:** a stop at the summit to pin down brakes (an order for that line: +half a day per run, removes the risk), a load limit on the descent, or a sand drag at the foot (a short stub, 10,000). **After:** none worth the name.
- **Works:** Crane and gang for the aftermath only.
- **Presentation:** Nothing new; the train is simply past the station.
- **Simulation lacks:** Overriding a station stop and a reservation in the dispatcher, which cuts across the block logic's central guarantee that two trains never share a section.
- **Scores:** D3 F3 S5 E4 C2 A2 = **19**
- **Weakness:** It breaks the reservation system's promise, and a beginner sees a train ignore its own timetable. The preparation (a summit stop) is a rule the player sets once and forgets. Event 3 tells the same story of grade and weight at lower cost.

### 12. Coal famine, oil shock / Kohlennot und Ölkrise

- **Story:** The pits are on strike, or the tankers stop coming; the newspaper gives the date from which fuel costs double.
- **Where, when, era:** Whole company. Two or three times per game, at irregular dated points near the historical ones: about 1917 to 1920 and 1946 to 1947 for coal, 1973 and 1979 for oil. The exact start and length (120 to 300 days) come from the seeded stream when the company is founded, so each game differs and each save is stable.
- **Risk:** The fleet card shows the share of train-km by traction: coal, oil, electric. A company that is 100 % one fuel is told so.
- **Warning:** A newspaper card 60 days ahead, with the size ("coal will cost about double for most of a year").
- **Effect:** Running cost per km ×2 for the affected traction for the duration. In the second half, if the company has no stock, affected trains are also limited to 80 % of their daily distance (they wait for fuel at stations).
- **Choices:** (a) Fill the stage at the works before it starts: a level 1 works stores 60 days of fuel for its based trains at the old price, level 2 and 3 store 120 (the stock is paid for in advance). (b) Thin the timetable: lay up the worst-earning trains, which is a one-click "lay up" state at half upkeep. (c) Move diesels or electrics onto the best lines and steam onto the rest, or the reverse in 1973. (d) Bring electrification forward: the crisis is when it pays fastest, and the adviser can show that sum.
- **Works:** The fuel stock is the point; a company without a works buys at the crisis price from the first day.
- **Presentation:** A card and a line in the monthly report. Nothing on the map, which is also its flaw.
- **Simulation lacks:** A cost multiplier by traction in the running-cost path (it must go through `forecastRun` too); a "laid up" train state; fuel stock at a works.
- **Scores:** D4 F5 S4 E5 C5 A3 = **26**
- **Weakness:** It is an economy event, not a railway accident, and nothing happens anywhere you can point the camera. If money stays as plentiful as it is after year two, doubling fuel cost is a shrug.

### 13. Wires down / Oberleitungsstörung

- **Story:** A worn contact wire snags a pantograph and 300 metres of overhead line come down with it.
- **Where, when, era:** Electrified edges. From the first electrification (Norway 1922) onward; likelier in frost and at the exposed ends of bridges.
- **Risk:** The overhead line has its own condition per edge (by pantograph passes and years) and its own band colour, drawn as a thin second line in the overlay.
- **Warning:** Orange card for the wire: "The overhead line between A and B is poor. Renewal 12 % of its build cost."
- **Effect:** The edge is dead for electric trains until repaired. Steam and diesel trains pass freely. The electric train that caught it loses 15 condition and stands in the section.
- **Choices during:** (a) Tower wagon from the electric shop: 2 days plus travel. (b) Contract: 8 days. (c) Put a diesel or steam engine on the stranded service: the relief engine, or any engine the player reassigns. **Before:** renew the wire when it turns orange; keep one non-electric engine in reserve on an all-electric network.
- **Works:** Two separate uses: the electric shop repairs the wire, and the relief engine keeps trains moving under dead wire. This is the best reason in the electric era to keep an old diesel.
- **Presentation:** Catenary masts exist where lines are electrified; tint the wire or hide it on the dead edge, plus a marker.
- **Simulation lacks:** `electrificationCondition` per edge (the save has `electrified` and its cost); an edge state "dead" that `electrification.ts` respects when it decides whether an electric train may run.
- **Scores:** D4 F4 S3 E5 C3 A3 = **22**
- **Weakness:** A second condition value on the same piece of track doubles what the player has to watch, for an era many games will not reach.

### 14. Boiler certificate due / Kesselfrist läuft ab

- **Story:** Every steam boiler is certified for a fixed term; No. 3's runs out in spring and the inspector will not extend it as it is.
- **Where, when, era:** Each steam locomotive, every 8 years from purchase (the real interval was of that order). Steam only, so 1900 to the end of steam.
- **Risk:** The train card shows "boiler certificate until March 1909". The fleet list can be sorted by it.
- **Warning:** Calendar entry one year ahead, a card 90 days ahead. Fully scheduled; no dice at all.
- **Effect:** On the date, the engine may not run until the player has decided.
- **Choices:** (a) General overhaul with new tubes: 15 % of price at a works (10 days), 25 % by contract (25 days); a new 8-year certificate and condition 100. (b) Extension at reduced pressure: 2,000, valid 2 years, tractive force −20 %, so it can no longer start its old train on the ruling grade and needs a lighter duty. (c) Withdraw it: sell for scrap (10 % of price), or keep it cold as a donor of spares for its class (event 16). (d) Do the overhaul early, in the slack season, when a stall is free.
- **Works:** Price and duration; and the stalls, because a fleet bought in one year comes due in one year. The player who bought five engines in 1900 meets all five certificates in 1908 and learns to stagger purchases.
- **Presentation:** A date on a card and a calendar entry. No map work.
- **Simulation lacks:** `certifiedUntilDay` per train; a calendar list of dated entries with a "show" button; a tractive-force modifier per train.
- **Scores:** D5 F5 S3 E5 C5 A3 = **26**
- **Weakness:** It is an appointment, not a story. With twenty steam engines it becomes twenty identical dialogs unless the company rule ("overhaul automatically when due if a stall is free") takes them away, at which point it is back to being a cost.

### 15. Overtime at the works / Streik im Bahnwerk

- **Story:** The fitters have worked double shifts for two months; on Monday they down tools.
- **Where, when, era:** One works. Any era, likeliest 1905 to 1930 and the 1970s.
- **Risk:** The works card shows a workload bar: stalls in use plus gang call-outs over the last 60 days against capacity. Above 100 % for 60 days the bar turns red and a counter, "days of overtime", is shown.
- **Warning:** At 30 days of overtime, a card from the foreman naming the day it will come to a head.
- **Effect:** The works stops for 10 to 20 days: trains in its stalls stay there, no gang, no relief engine turn-out. Trains run.
- **Choices before:** enlarge the works, build a second one and re-base some trains, spread the overhauls (the order rule "at yellow" causes fewer peaks than "at orange"), or put on a second shift (upkeep +40 % while it lasts). **During:** settle at once (one-off 5 % of a year's works upkeep and upkeep +10 % for good) or sit it out.
- **Works:** It is about the works. A second works in reach covers for the first.
- **Presentation:** A marker on the works; the shed doors drawn shut if the model has doors.
- **Simulation lacks:** Workload accounting per works; nothing else.
- **Scores:** D3 F3 S3 E4 C3 A2 = **18**
- **Weakness:** It punishes the player for using the building they were told to build, and the human cause is carried by a bar. Full stalls and a waiting train already say "this works is too small" without a strike.

### 16. No more spares / Ersatzteilmangel

- **Story:** The builder stopped making parts for the 2-6-0 years ago; the works now has to make each one by hand.
- **Where, when, era:** A whole class of locomotive, from 30 years after its `availableYear` once a successor of the same traction is on sale. So the 1900 engines around 1930, the 1922 electrics in the 1950s, the first diesels around 1990.
- **Risk:** The purchase list shows each class's "spares supported until" year from the day it can be bought.
- **Warning:** A card 2 years ahead naming the player's engines of that class.
- **Effect:** From then on, overhauls and repairs of that class cost double and take double, and the age cap on their condition falls 3 points a year instead of 1.5. The class can still be bought second-hand cheaply until then, which is a fair trap and a fair bargain.
- **Choices:** (a) Replace the class over the two years of notice, with the bank. (b) Keep one withdrawn engine of the class at a works as a donor: each donor keeps up to three sisters at the normal rate for 10 years. (c) Move the class to light duty (relief engine, branch line), where worn is good enough. (d) Standardise: a fleet of one class needs one donor, a fleet of four classes needs four.
- **Works:** A donor needs a stall, so keeping old engines alive costs works capacity. A company without a works cannot keep donors and has to replace.
- **Presentation:** Cards and the purchase list. On the map, the donor engine stands cold on a works track: a nice small picture.
- **Simulation lacks:** A support year per `VehicleDefinition` (derive it, do not store it); a "donor" state for a train; a second-hand price.
- **Scores:** D5 F5 S3 E5 C4 A4 = **26**
- **Weakness:** It reaches far into a game (30 years) that playtests show many players do not yet play that long, and fleet standardisation is a pleasure for the expert, not the beginner.

## Ranking

| Rank | Event | Total |
|---|---|---|
| 1 | 9 Bridge assessment | 27 |
| 2 | 12 Coal famine, oil shock | 26 |
| 3 | 14 Boiler certificate due | 26 |
| 4 | 16 No more spares | 26 |
| 5 | 1 Hot axle box | 24 |
| 6 | 2 Failed in section | 24 |
| 7 | 4 Broken rail | 24 |
| 8 | 7 Derailment on neglected track | 24 |
| 9 | 3 Divided train | 23 |
| 10 | 8 Collision at the level crossing | 23 |
| 11 | 5 Worn turnout at the loop | 22 |
| 12 | 10 Tunnel lining fall | 22 |
| 13 | 13 Wires down | 22 |
| 14 | 11 Runaway down the bank | 19 |
| 15 | 6 Block telegraph failure | 18 |
| 16 | 15 Overtime at the works | 18 |

**My top 8** are ranks 1 to 8. A caution on reading the table: three of the top four (9, 14, 16) are scheduled and one (12) is announced. They score well because scheduled things are fair and cheap, but a game made only of appointments has no bad Tuesday in it. The set needs 2, 4 and 7 beside them for the moment when something actually stops on the line, and 2 is the one that gives the relief engine its job. If only five can be built first: 9, 14, 2, 4, 1.

**The three I would cut:** 6 (block telegraph: the player owns no telegraph), 15 (overtime at the works: punishes using the works), 11 (runaway down the bank: breaks the block guarantee, and 3 covers the ground). Next in line to go is 10 if the natural-hazard list has a flooded tunnel.

Build order that follows from dependencies: A1 to A4 first with no events at all (bands, colours, overhaul, renewal); then the works with overhauls and home basing; then 14 and 9 (dates only); then gang and relief engine with 2 and 4; then the rest.

## What must be saved (schema additions)

All optional with defaults, so existing saves load unchanged: a missing condition reads as 1, a missing year as the company's starting year.

**`operations.trainServices[id]`** (has `ageDays`, `condition`, `distanceM`)
- `stockCondition: number` 0..1, the wagons as a set
- `graceM?: number|null` distance left before the drawn failure; `stockGraceM?: number|null`
- `lastOverhaulDay?: number`, `builtYear?: number` (needed once trains outlive a save migration; today age is only `ageDays`)
- `certifiedUntilDay?: number` (steam)
- `status?: 'service'|'failed'|'overhaul'|'reserve'|'laidUp'|'donor'`, `worksId?: Id<'station'>|null` (home or holding works)
- `speedCapMps?: number|null`, `forceFactor?: number` (event 1, event 14b)

**`operations.infrastructure[edgeId]`** (has spans, costs, electrification)
- `builtDay: number`, `condition: number`, `tonnesSinceRenewal: number`, `graceTonnes?: number|null`
- `upkeepLevel?: 'sparse'|'standard'|'thorough'`
- `restriction?: {speedMps:number; untilDay:number|null; cause:string}|null`
- `closedUntilDay?: number|null` with `closedFor?: string` (dispatch must refuse reservations)
- `electrificationCondition?: number`, `electrificationDead?: boolean`
- per span of kind bridge or tunnel: `builtYear`, `condition`, `nextInspectionDay`, `maxLocoMassKg?` (bridge), `wet?` (tunnel)

**`operations.network`**
- `turnouts[nodeId]`: `passes: number`, `condition: number`, `clamped?: boolean`
- `loops[]`: `outOfUse?: boolean`
- `crossings[]`: `protection: 'open'|'gated'|'barriers'`, `speedLimitMps?: number|null`

**`Station.layout` (single-platform)**
- `works?: {level:1|2|3; electricShop:boolean; side:1|-1; builtYear:number; constructionCost:Money; stalls:Id<'train'>[]; reliefTrainId:Id<'train'>|null; fuelStockDays:number; gangBusyUntilDay:number|null; craneBusyUntilDay:number|null}`

**New top-level `operations.events`**
- `rngState: number` a stream of its own, so that event draws never shift any other seeded outcome, and adding events does not change old saves' futures
- `open: {id; kind; startedDay; edgeId?; trainId?; stationId?; stage; choice?:string; resolveDay?:number}[]` (at most one technical incident at a time)
- `lastIncidentDay: number`, `quietUntilDay: number` (beginner protection and spacing)
- `calendar: {day:number; kind:'boiler'|'bridge'|'tunnel'|'fuel'|'spares'; refId:string}[]` the dated entries the player can see in advance
- `fuel: {kind:'coal'|'oil'; fromDay:number; untilDay:number; factor:number}[]` drawn once when the company is founded
- `townEffects?: {townId; factor:number; untilDay:number}[]` (events 7 and 8)
- `policy: {overhaulAt:'yellow'|'orange'|'never'; autoBoiler:boolean}`

**Ledger**: new `Transaction.category` values `overhaul`, `renewal` (capital, like construction) and `incident` (operating), so the monthly report can show wear cost and incident cost on their own lines and the bank's coverage rule reads them correctly.

**Not saved, derived:** bands, the speed a condition allows, each works' reach, a class's spares year, the workload of a works. The forecast (`forecastRun`, `forecastFreightService`) must read condition-limited speed and the running-cost surcharge, or the adviser and the bank will quote figures the worn railway cannot meet.
