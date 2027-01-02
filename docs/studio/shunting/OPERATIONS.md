# Shunting on the real map: yards, sidings and works in operation

Date: 2027-01-02. Direction B of three shunting papers. Read only: no test, build or server was run and no code was changed. Figures marked "starting value" are mine and unmeasured. Everything else is quoted from the code or the studio papers.

## Short answer

Shunting can live on the real map without rebuilding the simulation, if a yard is a track plan that a solver turns into three numbers and the live world only ever reads those numbers. The first thing to build is the freight yard at a station the player owns, with a layout the player chooses and pays for. The same yard model then carries a playable mode at that yard, with the world paused, whose result is stored as the yard's working instruction and is not asked for again per train. Wagon-by-wagon movement in the 20 Hz world should never be built.

One warning up front. The first slice alone is a capacity decision with an animation. It answers the veteran's "no capacity mechanic" for freight. It is not yet the game within the game the owner described. That arrives with the second slice, and the second slice should share its puzzle engine with the wagon works puzzle of direction A.

## 1. What the simulation has today

These facts decide what is cheap and what is dear.

- A train is one unit. `Train.vehicleIds` is a list of type names, not of wagons. A wagon has no identity, no position and no cargo of its own. Cargo lots belong to the train, and `freightRoom` in `simulation/transfer.ts` fits them to wagon types on each call.
- A train moves along a path of edges and asks for track "all or nothing" up to the next waiting place (`simulation/occupancy.ts`). Waiting places are platform tracks, loop tracks and the loading track of a private siding. There are no signals and no block sections inside a line.
- Turnouts are geometry. Nothing can be switched. The path decides which way a train goes.
- A stop lasts 60 ticks (`DWELL_TICKS`), a twentieth of an economic day, whatever is loaded.
- What a stop can load is a flat figure per cargo: 80 at a halt, 160 with a goods shed, 240 at a private siding, 400 at a freight yard (`FREIGHT_PER_STOP`). This figure is the game's whole model of goods handling.
- The kind `freight-yard` exists in the model, the save schema and the content (400 a stop, 600 of buffer). No command builds it. `application/stations.ts` offers a further track and the goods shed only. The handoff lists "station tracks 3 to 4 and freight yard" as an open owner request.
- A consist can already change at a stop: ordered wagons are coupled and paid at the train's next stop (`application/extend-train.ts`, saved since schema 18).
- The works railway (tank engine, ladle car, ingot cars, tub wagons) is scenery tied to production. The models and the motion code exist (`rendering/works/works-railway.ts`, `work-motion.ts`).
- Counters that exist: freight handled per station, `platformWaitTicks` per station and day, held ticks per line.
- Forecast, bank and adviser share one model (`forecastRun`). Anything that changes what a stop loads must pass through it, or the adviser's figures stop matching results.

And the clock. A train covers at most 1.33 km per economic day, so a 12 km leg takes about 12 days and a coal train makes roughly one round trip a month. Against that, a real shunting duty is too short to matter as time: fifteen moves at a starting value of 24 ticks each are 0.3 of a day, under 3 % of one leg. The siding measurements say the same from the other side. With the siding, the Tyne steel train loaded 210 units a call where it had loaded 80, and revenue rose 2.3 times. On a short line, where a train calls every few days, the store never holds more than 80 and the siding changes nothing.

So the lever of a yard in this game is how much one call can set out and whether the station stays free meanwhile. Minutes saved are not the lever, and a design that sells shunting as time saved will be invisible in the accounts.

## 2. The proposed abstraction: plan, rating, instruction

### The yard plan

A yard is a station module on the free side of a station, in the place the goods shed takes today, or the track layout at a works siding. The player sets a few parameters, and the game lays the track and prices it per metre and per turnout at the normal rates:

- number of roads (1 to 4) and their length in steps of 20 m
- what each road serves: goods shed, open loading road, coal drop, the siding of a named works, or sorting
- a lead (headshunt) of a chosen length, or none, in which case shunting uses the running line
- a reception road, where an arriving train stands clear of the platform track
- a yard engine (pilot), bought like any locomotive and charged its upkeep

Terrain limits the choice through the same relief check as the station pad and the loading track. On the Rhine ledge a yard will be long and thin. On the Tyne flats it can be wide. That gives the regions different yards without any regional rule.

I recommend parameters over free drawing for the first two slices. A free track tool inside a station throat is the dearest part of the whole idea, and the planner's refusals are already the game's weakest point.

### The rating

When a yard is built or changed, the command that does so runs a solver once and stores the result with the yard:

| Figure | Meaning | Where the live world reads it |
|---|---|---|
| Set out per call | wagons (and so units per cargo) one call can place and collect | replaces the flat figure in `stationFreightLimit` |
| Standing room | wagons the yard holds off the running line | buffer, in place of the flat `FREIGHT_BUFFER` |
| Clear of the line | whether the platform track is free while the yard works | the reception road becomes a waiting place in `buildBlockMap`, as the siding's loading track already is |
| Wagons per day | with a pilot: what the yard turns over between calls | daily cap on the yard's customers |

The solver is a small discrete model. Roads hold a number of wagon lengths. Wagons are grouped in cuts by customer. A move takes a cut from one road to another by way of the lead, and a cut longer than the lead needs several pulls. For a fixed set of reference trains (wagons for the customers in blocks, alternating, and reversed) it plays a fixed greedy strategy and counts moves. Moves per wagon, against a fixed call allowance, give the wagons set out per call, capped by the length of the roads at each customer. Integer arithmetic, fixed tie-breaks, a hard node limit.

What this buys: the world still moves trains as units and loads them at stops. Only the figure that a stop reads is now the result of a layout. A short lead, a coal drop at the far end of the shed road, or a yard without a reception road each cost something the player can see on the card before paying.

Illustrative ratings with mineral wagons of 25 units, starting values:

| Plan | Set out per call | Platform track during the call |
|---|---|---|
| Goods shed, as today | 160 units flat | held for the stop |
| One loading road 80 m, no lead | about 8 wagons, 200 units | held for the whole duty |
| Two roads 120 m, lead 80 m, reception road | about 12 wagons for two customers | free |
| Four roads, lead 140 m, pilot | the train drops and collects in one short stop; 24 to 30 wagons a day | free |

The present flat 400 for a freight yard is 16 wagons, so the scale fits.

### Drop and collect

With a pilot, a train should leave its wagons and take the ones made ready since its last call. Then wagons stand in the yard while the train is away, which is the first moment a wagon exists apart from a train. It needs a ledger per yard: cuts as lists of wagon types with their cargo lots and the tick at which they are ready. The precedent is there, since ordered wagons already change a consist at a stop. I put it in the second slice, because it also raises the question of who owns the empties, and that question leads straight to bookkeeping nobody wants.

### The playable mode, and a fair comparison

The playable mode is the same model shown on the real yard. The player opens the yard card and chooses "work the yard yourself". The world pauses, the camera drops to a near top view of that yard on the map, and the player moves cuts by dragging them. It is turn based. There is no clock in the puzzle and no dexterity.

The duty is the worst of the yard's reference trains, or the consist of the next train due. When the player finishes, the card shows three figures: the yard master's moves (greedy), the best known (a bounded search), and the player's. If the player beat the yard master, the move list is stored as the yard's working instruction, and from then on the yard master works that pattern by it. The rating is recomputed.

The rules that keep it fair:

1. The hand result never makes things worse. The player can leave at any time and the yard master's figure stands.
2. One play per yard and pattern, not one per train. The instruction holds until the layout or the customers change. This is the rule that keeps the mode from becoming a job.
3. The gain is bounded. Between greedy and the best there are perhaps 10 to 30 % of moves (an estimate, to be measured on real plans), so a good instruction is worth one or two more wagons a call at that yard. Enough to feel, too little to be compulsory.
4. The yard master learns. After 360 days at an unchanged yard he works within a stated margin of the best known. Hand play gets there at once and a little further, so a player who never opens the mode loses a year of a small bonus and nothing else.

### Determinism and saves

The hand mode runs in the interface while the world stands still. Only one command enters the simulation: adopt this instruction for this yard and pattern, with the move list. The handler replays the moves in the pure model, rejects an illegal list and stores the count. A replayed command log gives the same state.

The solver runs inside the build command. The rating is saved with the yard and a rules version, and is recomputed only when the plan changes, so a later change to the solver cannot silently alter a running company. One schema step adds a `yards` block: plan, rating, instructions and, from slice two, the ledger of standing cuts. Old saves have no yards and behave as before. `forecastRun` reads the rating through the same function as the live transfer, which is one call site today.

### What this deliberately does not model

Individual wagons on the track graph, couplings, turnouts as switchable things, and train movements inside the yard as real occupancy. The pilot the player sees is presentation, driven by the ledger, exactly as the works engine is driven by production.

To make those real, `MotionState`, path finding, reservation, the tail-release rule, the save format and the forecast would all change, and every parked wagon would become an obstacle the dispatcher has to reason about in a world that has no signals. My estimate is 60 to 90 working days and a long tail of deadlocks. It would give the game a third control scheme (driving) next to planning and buying.

## 3. The variants

Costs are working days for one programmer, with tests and browser evidence, on this machine where only one heavy job runs at a time. They are estimates from reading, not from a spike.

### A. Goods yard at a station the player owns

Rules: as section 2. A train for several customers calls once. The yard sets out to the shed, the works siding and the coal drop, and what one call can handle follows from the plan.

The player decides where the yard goes, how many roads and how long, whether to pay for a lead and a reception road, when a pilot is worth its upkeep, and, if they like, the working instruction.

Time: automatic in real time through the rating. By hand with the world paused.

New in the simulation: the yard block, the solver, one more kind of waiting place, the rating in place of the flat per-stop figure. Later the ledger of cuts.

Cost: 10 to 14 days for the parametric yard with rating, card, pilot scenery and schema step. 12 to 16 more for the playable mode, or 6 to 8 if the puzzle engine of direction A already exists and is shared. 6 to 8 for drop and collect.

Verdict: build first. It fills a hole that is already in the schema, it is an open owner request, and it gives freight its first capacity decision that is a layout and not a button. Its weakness: on short lines it changes little, and slice one alone will read as a larger goods shed unless the card shows why this plan rates as it does.

### B. Marshalling at a junction yard

Rules: wagons for several destinations arrive mixed and leave sorted, so trains down the line need no shunting. Throughput follows from the number of sorting roads and the length of the lead.

Here the abstraction fits best and the game fits worst. Freight today travels only between stops of one route: a train loads a lot only if the destination is on its own stop list. There is no transfer of freight between trains, and the map review files "transfers at junctions" as avoidable. On maps with three towns there is nothing to sort. A marshalling yard therefore needs 8 to 12 places per map, freight that changes trains, and a routing rule for wagon loads. That is a new freight economy with a yard on top of it.

Cost: 30 to 45 days after those exist, and those are larger than the yard.

Verdict: the right long-term form of shunting as capacity, and the one that would lift the veteran's 2 out of 10 for network depth. Not before build plan slice 4. Decide again when the bigger maps are measured. If variant A is built as proposed, the solver and the yard block carry over unchanged.

### C. Works railway duty

Rules: the layout at a works siding sets how many wagons a day the works takes and gives. Today every loading track is 140 m, every call loads 240 units, and the works engine is decoration.

With the yard model, a works siding becomes a yard with one customer: a second loading road, a run-round loop, an exchange road where the works engine fetches and returns cuts. The rating says "the works takes 18 wagons a day". The works engine that already runs along the fronts then means something, and it stands still when the exchange road is full, which is a picture the player can read.

The player decides how much siding to lay for a works, which matters for the three-year contracts (Rhine R11, "at most 30 days on which the works stood for lack of input") and for reserved wagons (Tyne TY-15).

Cost: 5 to 7 days once A exists, mostly the siding planner accepting a second road on ground where one road is already refused as steep at several works.

Verdict: second. Cheap, regional, and it makes existing art carry a rule. Do not let the player drive the works engine in the live world.

### D. Emergency shunting after an event

Rules: a failed train on a single line, a derailment in a station throat, a station worked with one free road.

As a playable puzzle on the live map it has the problem of section 2 in full: the player would have to move real trains by hand in a world with no such control. As an event card it is cheap and good. The events design already wants every bad event to have two responses that differ in a railway way, and the wear paper has a relief engine that turns out from a works. The yard gives those cards layout facts: a station with a free road or a reception road within reach clears the line in one day, and without one it takes three. A pilot can act as relief engine within its own station.

Cost: 3 to 5 days once events are on `main`. A playable "clear the station" duty in the paused yard view is a further 5 to 8 and reuses the hand mode.

Verdict: as cards with layout-dependent outcomes, yes, in build plan slice 3. As a playable emergency, only after the hand mode has been seen to be fun, and rare: once or twice a career.

### E. A depot or wagon works on the map

Rules: purchases and repairs arrive at a place, and the dropdown train form goes.

Two things are mixed here. The depot screen is an interface job the veteran asked for and it stands on its own. The place is the Bahnwerk of the wear paper: a building on the free side of a station with stalls. Stalls are roads, so the Bahnwerk is a yard type in this model, and "all stalls full, the next train waits at the station" is a rating.

Delivery at a place adds a decision (where new stock enters the network) and a cost to beginners, who today buy a train and watch it run. So: delivery anywhere until the company owns a works, and after that new stock is coupled when the train next calls at the works station. The mechanism for "coupled at a stop" exists. This is also where direction A's collection puzzle plugs into the map, as an optional duty at the works with the yard master as the default.

Cost: 8 to 12 days for the screen. The place comes with wear, and 4 to 6 days tie deliveries to it.

Verdict: build the screen whenever the interface is next opened. Tie deliveries to a place only together with wear and the Bahnwerk. Never make collecting purchases by hand compulsory.

## 4. Career, commissions, wear and events

Ranks. The build plan puts town station and goods shed at R1, regional track at R2, city station at R3. The yard fits as: loading road and two-road yard at R2, pilot and reception road at R3, junction yard at R4 or R5 with the bigger map. The veteran called equipment locked by rank the weakest unlock pattern, and that applies here too. The honest gate is need: the yard card is offered when a station's own figures show freight left behind.

Commendations, all on counters that exist or on the new yard block:

- "Freie Ausfahrt": 360 days in which a yard handled a stated number of wagons and caused no platform wait at its station (`platformWaitTicks`).
- "Eigene Rangierordnung": a working instruction by hand at the best known figure.
- A yard with three customers served for a year with none of them standing for lack of input.

Commissions. Three fits from the existing catalogues: the works siding (Rhine R03, Tyne TY-02) gains a layout clause such as "a siding that takes 14 wagons a call". Kell's reserved wagons (TY-15) become a reserved road, which is a check at the yard and no longer a check per wagon. The three-year contract (R11) makes works intake a figure the player has built. One new objective type: handle N wagons at a named yard within a window of at least 20 days, in line with the one-clock rule. A hand duty can be a commission objective once, as a dare with a stated par, and never repeated in the same career.

Wear. Moves wear turnouts and the pilot, by the count the rating already gives. A life-expired locomotive assigned as pilot is the second use the wear paper wants for old stock.

Events. Section 3, variant D.

## 5. Beginners, and where it turns into work

In the first hours the player should meet none of this. The guided ride shows nothing. The goods shed stays a flat 160. No yard is offered before the first freight train earns and a station shows freight left behind. On the easier level the adviser proposes one fitting plan with its price, as it does for loops. The hand mode is never prompted. It is a button on a card the player has to open.

It becomes work if any of these happen:

- a puzzle per train or per purchase
- any clock in the hand mode
- wagons the player must send back empty
- a yard that blocks passenger trains the first time it is built a size too small
- a message for every call
- a hand result that beats the yard master by so much that skipping it feels like losing money

The rules in section 2 exist to prevent each of these.

## 6. How it looks

Far zoom: a yard is one tag on the station with a fill bar (wagons standing against room), and at night a short row of lamp points. Nothing else is drawn.

Middle zoom: the roads are ordinary track in the existing track mesh and add no draw calls of their own. Standing wagons must not use the train path in the renderer, which gives every vehicle its own object at 1 to 7 calls. They are instanced per wagon type at the far level of detail: four types are four calls, and forty wagons at about 300 triangles are 12,000 triangles.

Near zoom, and only for the yard in focus: the pilot as one object moving cuts from the ledger with the existing works motion code, steam from the existing works smoke, two or three shunters with poles from the staffage set, lamps as instanced emissive quads without real lights. A lamp that lights the ballast under it can be a decal.

Budget per yard: at most 12 calls and 60,000 triangles near, 3 calls far, inside the 300 calls and 2.0 M triangles of the main pass. On the low tier wagons stand still and there is no pilot.

Regional dress:

- Norway: a red timber goods shed, plank ramp, log stacks and stake wagons, paraffin lamps on wooden posts, snow on the road not in use.
- Rhine: a brick shed in the Prussian manner, a cobbled loading road with casks, a loading gauge, gas lamps, a sandstone wall holding the ledge.
- Tyne: coal drops with cells beneath, hopper wagons, sooted brick, tall gas lamps, and the pilot from the shared works shunter sheet.

The hand mode uses the same models from a steeper camera with the surroundings dimmed, so the puzzle sits in the landscape the player built.

## 7. Ranked recommendation

1. Variant A, slice one: the parametric freight yard with solver rating, reception road as a waiting place, card, and pilot as scenery. 10 to 14 days.
2. The playable mode on the same model with the working instruction, on an engine shared with direction A. 6 to 16 days depending on that sharing.
3. Variant C, works siding layouts. 5 to 7 days.
4. Variant D as event cards that read yard facts, and variant E's depot screen, both in build plan slice 3.
5. Variant B, after the bigger maps and freight transfer exist.

The smallest valuable slice is item 1 at one region's stations (Tyne, where the loads are): three parameters (roads, lead, reception road), one rating shown on the station card with the reason for it in one line, the per-stop figure taken from it, and a pilot that visibly moves cuts after a call. It should ship after the freight rebalance of build plan slice 2, not before. Freight on Rhine and Tyne is recorded as too generous, and a yard that raises loads per call would make that worse.

Never build:

- wagon-by-wagon movement, couplings or switchable turnouts in the live simulation
- driving a shunting engine in real time
- a compulsory puzzle at every purchase or every train
- empties management
- a hump yard (wrong scale for these maps and most of these years)
- a lever frame or signalling minigame while the main line has no signals

## 8. Open questions

1. Does the owner want to play shunting, or to see yards that matter on his map? If the first, the playable mode moves to the front and slice one is its stage. If the second, slice one is enough for a long time.
2. Parameters or free drawing for yard layouts? I recommend parameters and would not promise free drawing.
3. May wagons stand in a yard apart from a train (drop and collect)? It is the step that makes wagons things, and the wear design may want wagon identity anyway.
4. One puzzle engine for direction A and for the hand mode here: agreed between the designers?
5. The starting values (24 ticks a move, the call allowance, the yard master's margin, the 10 to 30 % gap) need the bot harness of slice 2 before any of them is shown to a player.
6. Is the pilot the relief engine of the wear paper, or a separate purchase?
7. I did not check whether the siding planner can lay a second road at the works where one road is already refused as steep (Tyne colliery, the Rhine terrace). Variant C's cost depends on it.
