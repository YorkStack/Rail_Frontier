# Rail Frontier: long-term play and expansions (red team design paper)

Written 2027-01-02 from the repository at `~/RailFrontierStudio/rf` (read only), the studio docs, `ECONOMIC_CONTRACT.md`, the content and simulation sources, and the two blind diaries in `playtest/blind1`. No code was run for this paper. Amounts are whole currency units unless marked; the code stores hundredths. Numbers for new features are proposals to be measured, not results.

The test applied to every idea: it earns a place only if it gives the player a new railway problem (new traffic, a new route, a timing question, a trade-off on the line). If it can be played without touching track or trains, it is a second game and does not belong.

## 1. Diagnosis: why the game ends after two years

Both blind players finished all five goals in about two game years, mostly while asleep, and then wrote "what am I playing for now?" (A, picture 052) and "money just piles up" (B, picture 096). The systems explain this.

**The world has three places.** Norway has Sundvik, Granli and Fjellhavn. The Rhine has Boppard, St. Goar and Bacharach on a 32 km map. The Tyne has Newcastle, North Shields and Sunderland. Three towns give three possible lines. After the third town is connected, the adviser's list of unjoined towns is empty and never fills again.

**Goals stop and cannot be failed.** Each campaign has five objectives (`connectTowns 2`, a passenger or freight count, an operating profit, `completeBuildings 5`, `townPhase 1`). None has a date. Three of them complete without a decision once trains run. There is no sixth.

**Money loses its meaning in year two.** Player A ended 1902 with 6.5 million NOK and a yearly gain near 1.9 million. Player B gained about 3.2 million Mark in 1902. The only things left to buy are a coach for 30,000, a station track for about 95,000 to 135,000, or a loop for about 56,000. Income is twenty times larger than anything the game can sell. The bank, which is a good system, becomes irrelevant at the moment the player would be ready to use it with intent.

**The adviser makes every decision.** Player A: "The game is now press yellow, wait." Each offer is one item with one button and a positive payback. There is never a choice between two things the player cannot both have. The adviser also stops offering freight above 84 months payback, so the list simply runs dry.

**Nothing wears out.** `postDailyMaintenance` charges a fixed amount per vehicle and per edge. `ageDays` is counted and `condition` is stored as 1 on every train, but I found no rule in `src/simulation` that reads either for cost or speed. A locomotive bought in 1900 is as good in 1990. No decision ever comes back.

**Demand does not care how good the railway is.** A town produces `floor(population × 0.025)` passengers a day, weighted by destination size and distance. Travel time, frequency and comfort do not enter. Track classes (80, 110, 140 km/h) and the faster locomotives of 1960 and 1981 exist in content, but a faster train only earns more by making more trips. There is no reason to rebuild a line.

**Towns hit a ceiling.** The building cap is 60 in Norway and 90 on the Rhine and Tyne. After that a town takes one unit of material per 400 inhabitants a day and renews at most 5% of its buildings a year. The freight sink is bounded by town size, and the export harbour is the only buyer of steel.

**The eras are out of reach.** One economic day is 60 s at 1x. A 360-day year is 45 minutes at 8x, so the first electric locomotive (1922) is 16 hours away and 1960 is 45 hours away. The 60-day calendar exists (7.5 minutes per year at 8x) but is an option, not what a new player gets. Ninety years of content sit behind a clock nobody will wait for.

**The year turns in silence.** Both players looked for a year report and found none. The only summary is a running total far down the "Betrieb" panel.

**The player cannot act on an idea of their own.** Player A built a station at the forest and could not connect it (two failed tries, then gave up). Player B could not draw a Rhine line by hand and could not open the iron mine's card from the map. Every expansion below that asks the player to build a branch or a siding to a works depends on fixing this first. It is the most important finding for long-term play, because long-term play is self-directed play.

In short: after year two the set of places, the goals, the prices, the stock and the demand are all constant, and the one system that still moves (town growth) needs no decision.

## 2. A long-term structure

### What the player works towards

One sentence for the whole career: *carry the region through ninety years and still be its railway in 1990.* The score is the share of the region's people and goods that moved by rail each year ("Anteil der Bahn"), shown beside company value. It starts near zero, rises as the network grows, and from 1930 the road starts taking it back. That one number gives building, speed, frequency and freight a common purpose, and it can fall.

### The clock

Make the short calendar the default for a career and keep 360 days as "Zeitlupe". At 60 days per year a decade is 75 minutes at 8x, or an evening at mixed speeds. The economic day does not change, so balance per day stays as measured. Yearly amounts (profit per year, interest per year) become small against building costs in that calendar; the charter rewards below are how a short year still pays for long lines. This needs a balance run before it ships.

### Three layers of pressure that return

1. **Charters, one per decade.** At 1900, 1910 and so on the regional government publishes a charter with five pledges. The player signs three. Examples: "Bacharach has a station and four trains a day by 1906", "the steelworks receives 4,000 t of coal a year for three years running", "mail from Newcastle reaches Sunderland the same day". A kept pledge pays a subsidy and opens the next ring of the map. A broken pledge costs a penalty and a grade at the bank. Because the player picks three of five, two different players build two different railways. This replaces the five one-time objectives.
2. **Contracts with dates, all the time.** A board with three open offers, replaced as they are taken or expire: a works wants a quantity by a day, a town orders a named building (school, church, gasworks) and needs its material by a day, the post office wants a nightly run under a time limit. Each pays a premium above the fare and has a stated penalty. The player can hold two or three at once. This is the weekly decision the adviser cannot take for the player, because contracts compete for the same track and wagons.
3. **The era itself.** A fixed, announced calendar moves the world (deterministic, which suits the simulation; the bank's base rate already does this in 1914, 1940, 1960, 1980 and 1995):

| Years | What changes | The railway problem |
|---|---|---|
| 1900 to 1914 | New villages and works open ring by ring | Where to build next with limited capital |
| 1914 to 1918 | State traffic with priority, no new locomotives delivered, prices rise | Keep old stock running, find capacity on single track |
| 1920s | Electric traction, cement, first buses on short distances | Electrify the steep line or not |
| 1929 to 1933 | Passengers and freight fall for four years | Carry debt through a slump, lay up trains |
| 1930 to 1960 | Bus and lorry take traffic where the train is slow or rare | Speed and frequency per line, feeder services |
| 1960 to 1990 | Car ownership, pits decline (already designed in C.8), interest at 11% from 1980 | Upgrade the trunk, close or subsidise branches |

4. **Wear and renewal.** Locomotives cost more to keep each year after fifteen and lose pace after twenty-five. Track wears with the tonnage that crosses it and needs renewal about every twenty years, when the player can also raise its class. This makes the existing locomotive dates and track classes into recurring decisions.
5. **Demand that answers to service.** A town's daily travellers split between rail and road by journey time and trains per day. Before 1930 the road is a horse and the railway wins everything it serves. Afterwards each line has a threshold below which traffic drains away. Curves laid cheaply in 1900 become the problem of 1960.

A computer rival that lays track is not in this list. It is the most expensive feature in the genre to do well, and a poor one is worse than none. The road and the charter dates supply the pressure at a tenth of the cost.

### How success is shown

A year report at every new year (income, costs, passengers, tonnes, rail share, three sentences on what changed), paused, with one button. A decade review with the charter result, a before and after picture of each town from the same camera, and the network map of that year kept in a company album. Both players asked for the first in their own words.

## 3. Owned industries

### Verdict

Worth doing in a small form. A works the player owns can be a reason to build a line that is not yet worth it on fares alone, and it gives cash a use after year two. It becomes a second game the moment it has prices, staffing, production settings or income that does not depend on trains. The design below allows three actions: buy in, expand, sell.

### Rules

- **Stake first, founding second.** Version one: the player buys a stake in a works that already stands on the map (Sundvik sawmill, the brickworks). Version two: the player founds a works on a site the game offers, three candidate sites per kind chosen by the existing siting code, each with different distances to its inputs and buyers. Choosing the site is a railway decision, since it fixes the hauls for decades.
- **A works earns only on what leaves by the owner's rails and arrives at a buyer.** The margin posts in the same commit as the freight fare. Units moved by local carts and units sitting in the store earn nothing.
- **A works costs wages every day,** served or not. An owned works with no train is a loss, which is the pressure to build the siding.
- **Expanding a works raises its output and its input need.** This is where new traffic comes from. Sundvik sawmill at level 2 wants 30 timber a day, and Granli forest makes 20. The player now needs a second forest further up the valley, which means a new branch.
- **Limits.** One owned works per town. No more owned works than connected towns. No further purchase while works income over the last year exceeds 25% of the railway's operating profit. No price setting and no production controls. A works sells back at 60% of what was paid.
- **Order.** Sawmill in Norway; brickworks on Rhine and Tyne; quarry and cement works from 1920 (stone and coal in, materials out, both designed in C.3); steelworks last and only as a minority stake, because it is the region's largest traffic source and owning it outright would dwarf the railway.

### Money loop, Norway

Existing facts: sawmill turns 10 timber into 7 lumber per half day, so at most 14 lumber a day from 20 timber. Freight fare is 30 + 7 per km, plus 20 per unit of building material. On the 3 km first line a lumber unit pays the railway about 71 and a timber unit about 51. A first line with one train nets about 33,000 per 30 days.

| | Stake, level 1 | After expansion, level 2 |
|---|---|---|
| Price | 400,000 | a further 300,000 |
| Output | 14 lumber a day | 21 lumber a day, needs 30 timber |
| Margin to the owner | 40 per unit delivered by rail | 40 |
| Wages | 200 a day | 300 a day |
| Works result at full throughput | 360 a day, about 130,000 a year | 540 a day, about 194,000 a year |
| Works result at half throughput | 80 a day | loss below 8 units a day |
| Payback at full throughput | about 3 years | about 3.6 years on the total |
| What the same flow pays the railway in fares | about 2,000 a day | about 3,000 a day, more on the longer haul to a second forest |

The works adds 15 to 20% on top of what the chain pays the railway. It is worth having and never the main income. A rule of thumb for other regions: margin about 40% of the freight fare on the region's typical first haul, price about three years of full-throughput result. Rhine brickworks as a check: 20 materials a day, fare about 240 over 15 km, margin 100, wages 700 a day, stake 1.5 million Mark, result about 468,000 a year, payback 3.2 years.

One warning from the handoff notes: freight on Rhine and Tyne is already too generous (wagons pay back in about 5 months against a target of 3 to 6 years). Fix that before adding a margin on top, or the works will look like the cause of a problem it only amplifies.

### How it helps finance lines, and the bank

- The works result gets its own ledger category (`works`) and its own line in the report, below the railway result. The bank counts it in the 90-day average for the coverage rule only after 90 days of history.
- An owned works counts as collateral at half its price. A player with a well-served sawmill can therefore borrow roughly 150,000 more under the 75% rule.
- A project loan can cover a works together with its siding and wagons as one plan, at the usual 70% and with the freight forecast that already exists. The bank refuses a works on its own: "A works without a train earns nothing."
- In a rescue plan the bank's half of the operating profit includes the works result.
- Steady works income through a passenger slump (1929) is the practical meaning of "second leg": it keeps instalments paid when fares fall, provided the player keeps the trains running.

## 4. Further expansions, judged and ranked

Cost: S is days inside existing systems, M is one to two weeks and usually a save schema step, L is a month or more.

### Do now

1. **Year report and decade review.** Not a system, but the missing frame for everything else. Cost S. Do now.
2. **Contract board and charters** (section 2). Railway problem: competing deadlines on shared track and wagons. Cost M (new state, adviser and objective code can be reused). Do now.
3. **Mail contracts.** Mail already rides in every coach. A contract asks for a nightly delivery inside a time limit and pays a yearly sum, lost after repeated lateness. Railway problem: journey time and priority on single track, measured with the existing dispatch statistics. Cost S as one contract type. Do now.
4. **Town building contracts (the "construction company").** As a company with crews and sites it would be a second game, and the town growth rules already build houses from delivered material. As a contract type it is good: the town orders a named building and the player delivers 80 units by a date. Railway problem: a burst of freight to one station on a deadline. Cost S. Do now as contracts; never as a company.
5. **More places on the existing maps.** Six to eight further villages, works and halts per region, opened in rings by the charters: on the Rhine the right bank (no bridge between the towns, so a second line or a crossing is a real question), on the Tyne the pit villages inland, in Norway the farms up the valleys. Railway problem: network shape with branches and junctions, which the game can already build. Cost M, mostly content and siting. Do now.
6. **Stakes in works** (section 3). Cost M. Do now in the stake-only form.

### Later (next two months)

7. **Wear, renewal and stock ageing.** Railway problem: fleet planning, when to renew a line and at which class. Cost M; `ageDays` and `condition` already exist. The first thing after the two-week step.
8. **Service-sensitive demand and road competition.** Railway problem: speed and frequency per line, realignment, doubling. Cost M to L, and it touches the forecast that bank, adviser and planner share, so it needs the most careful testing. The most important long-term mechanic in this paper.
9. **Map-edge connections (own idea).** One or two points on the map edge where the national network hands over traffic: through passengers, transit freight, an express that crosses the player's line for a fee per train. Railway problem: overtaking, path capacity, and a source of traffic not bounded by three towns. Cost M; an edge point behaves like a large town and works that cannot be reached by road. Required for the mountain region below.
10. **Harbours and shipping** (designed in section H of the network design). A ship calls every few days and the quay store is limited. Railway problem: timed delivery to a buyer independent of town size. Cost M. Later, as designed, with the ship timetable visible on the card.
11. **Quarries and cement works.** Two inputs (stone and coal) into one works, heavy short hauls, available from 1920. Railway problem: balancing two flows into one siding. Cost M with the founding rules of section 3. Later.
12. **Tourism and express trains.** The Rhine is the obvious place: summer visitors to the castles, a named daily express. Railway problem: fast and slow trains on one line, which asks for overtaking loops and main line class. Cost M, needs item 8. Later.
13. **Electrification that matters.** The command exists. Tie it to gradients (electric traction holds speed uphill), to the 1973 fuel price and to tunnels. Railway problem: which lines to wire. Cost S to M. Later, with the mountain region.
14. **Telegraph and signalling (the useful reading of "telecommunication").** A telephone company beside the railway would be a second game with no trains in it: never. What a wire along the track did for railways was let stations report trains to each other. In the game: a line with telegraph lets a second train follow into the section behind the first, in place of reserving the whole path to the next station. Later, from 1950, central control cuts station upkeep on a line. Railway problem: capacity without doubling. Cost M (occupancy rules). Later. A small rent for wires along the right of way is harmless colour and should stay under 2% of income.
15. **Feeder services (the useful reading of "road building").** The player laying roads is a second game: never. A feeder is one purchase: a cart, later a bus or lorry route from a station to a village outside its catchment, for a fixed monthly cost. Railway problem: branch line or feeder, and busier stations. From 1930 the same roads carry the competition. Cost M; the street graph and era vehicles exist as scenery. Later.
16. **Weather and ground, tied to geography.** Rhine floods close track built low on the bank for some days; Norwegian passes close in snow unless the line has sheds; a cutting in soft ground slips. All announced as risk in the planner at build time. Railway problem: pay more now for a safer alignment. Cost M. Later. Random accidents: never.
17. **Seasonal traffic.** As daily demand multipliers it turns into flicker in a 60-day year (a season lasts 15 days). As yearly contracts it works: the harvest must move in the autumn quarter, holiday trains in summer, coal before winter. Railway problem: lending wagons and paths to a peak. Cost S once contracts exist. Later, as contracts only.
18. **State and military traffic.** No system of its own. It is charter and contract content for 1914 to 1918 and 1939 to 1945: priority trains that displace paying ones. Cost S. Later.
19. **Rationalisation (own idea).** From 1960 a branch that loses to the road can be singled, reduced to a halt, run by railcar, kept for a state subsidy, or closed with the land sold. Railway problem: shrinking well, which no amount of building teaches. Cost M (needs removal of track, which the game lacks). Later, and it is what makes 1960 to 1990 a period with its own play.
20. **Megaproject (own idea).** One very large structure per region that no yearly profit pays for: a base tunnel, a Rhine bridge, a great strait bridge. It takes years to build in stages, needs a charter and a loan, and changes the whole network when it opens. Railway problem: plan the network around a link that does not exist yet. Cost M on top of charters. Later.

### Much later, or with strict limits

21. **Commuter suburbs.** Worker traffic is designed (C.7). Full commuter play needs peaks within the day, which the daily batch model does not have. Cost L. Only with the big city region.
22. **Power stations and coal.** A power station is one more works that takes coal and makes a town grow faster; for the railway it is a steady coal contract and, where owned, cheaper current for electric lines. Cost S as a works, M with the tariff. Later, after electrification matters.
23. **Depots (own idea).** A depot lowers the upkeep of trains based within reach and does refits. Railway problem: where stock lives. Risk: chores. Cost M. Only if wear alone feels too abstract.
24. **Heritage line (own idea).** After 1970 a closed branch with a preserved steam engine earns tourist income. Cost S after items 12 and 19. A pleasant reward, not a system.
25. **Scripted rival promoter (own idea).** A town the player leaves unserved past a charter date is taken by another company, which then exchanges traffic at a junction. No track-laying opponent. Cost M. Consider only if blind players say the world feels empty of competitors.

### Never

- **Land and property dealing.** Buying fields around a future station and selling them as the town grows pays without a train moving and would outgrow fares within a decade. The acceptable remainder is one "station quarter" per station (hotel or goods yard lease) with income tied to passengers handled.
- A telephone or road company, a construction company with its own crews, price setting for goods, staff management, a stock market, and a track-laying opponent.

## 5. More landscapes

The Europe pipeline (`tools/geodata/import_europe.py`) resamples a pinned elevation tile to an 80 m grid for a 32 km square. A new real-height region is one more entry there plus town sites, a palette, a scenery set, works siting and a first-line test. That is M each when the region needs no new mechanic. Ranked by what they teach per unit of cost:

| Region | Its problem | Cargo and traffic | Needs | Cost |
|---|---|---|---|---|
| **Alpine pass ramp** (a real valley rising about 700 m to a summit tunnel) | Height. A ruling gradient of 2.25 to 4% against a climb the valley floor cannot give: loops, spiral tunnels, a summit tunnel now or a base tunnel as the megaproject. Snow sheds. | Almost all through traffic between two map edges: expresses, transit freight; granite, timber, tourists. Electric from 1920. | Map-edge connections (item 9). A check that the planner can propose a spiral; if not, this is L. | M to L |
| **Arizona, finished** (terrain and biome exist, no industries) | Distance and thin traffic. Cheap track, few customers, steam needs water and coal stops on a long run. Towns appear where the player puts stations. | Copper ore to a smelter, cattle, through traffic. | Industries (planned as P3), settlement founding, a range rule for steam. | M |
| **The Tyne as a true coalfield** (same map) | Density. A dozen collieries within 10 km of staiths that load ships on a timetable; short hauls, many sidings, crossing flows, then decline from 1960. | Coal, ore, steel, shipyard workers. | More works and sidings on the existing map (item 5), harbours (item 10). No new terrain. | S to M |
| **Straits and islands** (flat islands, a real sound) | Water too wide to bridge in 1900. Train ferries with fixed sailings and limited deck length; the great bridge as the megaproject around 1935 or later. | Farm produce, fish, expresses meeting the boat. | Ferry link as a slow edge with a timetable; megaproject. Coasts come from the height data at sea level. | M |
| **River delta** (lowland with many channels) | Bridges everywhere, soft ground, movable bridges that close the line for ships, very low gradients and high speeds. | Harbour bulk, dense towns. | A water layer from map data, because channels do not show in height data at 0 m. I did not check how Rhine water is derived, so treat this cost as unverified. | M to L |
| **Big city with suburbs** | Capacity at a terminus, four tracks, demolition cost in built-up ground, commuter peaks. | Commuters, parcels, coal for the city. | Town model far above the 90-building cap, peaks within the day (item 21). | L |

Build the first three. The Tyne deepening is nearly free and makes that region different from the Rhine, which today it is not in play.

## 6. Roadmap

### Next two weeks: the smallest version that changes the feel

1. Year report at each new year, paused, with rail share and a "next year" line. Decade review can wait.
2. Contract board with three offers of three kinds (freight quantity by a date, town building material by a date, mail under a time limit). No charters yet; an unlimited stream of contracts replaces "Alle Ziele erreicht".
3. Four more places per region, opened two at a time when the player has connected what is there.
4. Stake in one existing works per region (Sundvik sawmill, the brickworks), with expand and sell.
5. "Connect this station to the nearest track" and a clickable card for every works on the map. Without these, 3 and 4 fail for the same reason player A's forest station failed.
6. Career default of 60 days per year, after one balance run.

**Measure in blind play** (same protocol, one player at a time, no `/sleep` beyond 30 days at once so boredom is visible):
- Game year in which the player writes that they would stop. Today: year 3. Target: past year 8.
- Share of actions that were not an adviser button. Today near zero after the tutorial.
- Contracts taken, kept and failed. A board nobody fails is too easy; target one failure in five.
- Whether the player ever chooses between two things they cannot both afford. Count the diary sentences that weigh alternatives.
- Whether the diary mentions the year report and a number from it.
- Largest cash balance as a multiple of the dearest thing on offer. Today about 20. Target below 3.
- Works result as a share of railway profit. Target 10 to 25%.

### Next two months

7. Charters per decade on top of the board, opening rings and paying subsidies.
8. Wear and renewal of stock and track.
9. Service-sensitive demand with the road from 1930, and the era calendar (1914, 1929, 1973).
10. Map-edge connections; harbours as designed; quarry and cement with founding on offered sites.
11. Tyne coalfield deepening, then the Alpine ramp.

**Measure:** does a player who reaches 1930 rebuild or upgrade an existing line without being told; does rail share fall for a player who does nothing (it must) and recover for one who acts; do two players with the same region end with visibly different networks; does anyone reach 1960.

### Later

Feeder services, telegraph and central control, tourism and expresses, rationalisation, megaprojects, Arizona, straits with ferries, commuter city, heritage lines.

## 7. Risks

- **More yellow buttons.** If every new system arrives as another adviser offer with a positive payback, the game stays "press yellow, wait" with more to press. Contracts and charters must be chosen by the player from alternatives; the adviser may explain them and must not rank them.
- **Passive income.** Works, land, wire rents and subsidies can each turn into money that needs no trains. The 25% cap and the "only what the railway carries" rule have to be enforced in the simulation, with a test.
- **Building on a generous freight balance.** Rhine and Tyne freight already pays back in months. Stakes and contract premiums on top would remove scarcity for good.
- **Pressure that feels unfair.** Slumps, floods and road competition anger players when they arrive unannounced or cannot be answered. Every shock needs a year's warning, a stated answer, and the existing safety nets (no seizure, trains keep running).
- **The forecast is shared.** Bank, adviser and planner read one model. Service-sensitive demand, wear and seasons all change it. A forecast that stops matching results destroys the trust the adviser has earned (player B already caught an estimate 3 million off).
- **Screen clutter.** Both diaries list overlapping labels, stacked toasts and cut-off cards. A contract board, a works card and a year report add surfaces. Each new panel should replace one.
- **Freight stays invisible.** Player B: "I don't understand where goods get loaded; it just works by itself." Owned works and contracts are meaningless if the player cannot see a wagon being loaded and a store going down.
- **The short calendar.** It brings the eras within reach and shrinks every per-year figure. Loans quoted per 30 days survive; goals quoted per year do not. It also makes town ageing and renewal run six times faster against the economy.
- **Cost on a small team and a weak test machine.** Each item is a schema step and a browser suite run that costs 45% of a battery. Two features finished and blind-tested beat six merged.
- **Spreading across regions.** Three regions with three towns each is already thin. Deepen one region (Tyne is the cheapest) to a ten-year game before making a fourth map.
- **Losing the railway.** If a blind player's diary for an hour of play talks about works, contracts and the bank and never about a train, a curve or a timetable, the expansion has failed, whatever the numbers say.
