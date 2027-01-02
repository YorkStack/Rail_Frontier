# Middle Rhine: the map with twelve sites

Written 2027-01-02 from the repository at `~/RailFrontierStudio/rf` (read only). Sources: `src/world/europe.ts`, `src/content/europe.ts`, `industries.ts`, `tariffs.ts`, `stations.ts`, `town-growth.ts`, `regional-vehicles.ts`, `src/rail/planner.ts`, `station-layout.ts`, `docs/studio/EXPANSION_DESIGN.md`, `quests/RHINE.md`, `BALANCE_RESULTS.md`, `milestones/BALANCE_REVIEW.md`, `events/SELECTION.md` and `maps/PLAYABILITY.md`, whose limits this design follows. `maps/PERFORMANCE.md` did not exist when I finished. No test, build or server was run. Heights and widths were read from `src/content/geodata/rhine-dem.json` with a small script (80 m grid, so a ledge narrower than a cell does not show). Money is in Mark; the code stores hundredths. Costs and earnings are estimates from code rates, never planner quotes.

## 1. Concept

The Rhine map is not procedural. It is a real 32 km height model (lat 50.012 to 50.300, lon 7.400 to 7.849) with the river reconstructed along three guide points. The square already holds about 45 real settlements, and the game uses three. So the terrain stays exactly as it is and the map grows by use: ten places with residents plus a tourist halt and an edge junction, all in the 23 km between Boppard and the southern edge. The left bank is the trunk, cut into two services at St. Goar (15 km and 13 km). Two short side valleys carry branches. The river is the ring boundary: the capital and the second slate village lie on the right bank, where no ring 1 line can pass them by accident, and reaching them is the project of the middle game. The Hunsrück plateau, the Taunus and the north of the square stay empty and are kept for the era after 1960.

```
+------------------------------------------------------------+
|########:############....##n~:######...#..........#.####.###|
|#######:######.#####....####~~~#########............####...#|
|#######~###...........#######:~~~########...........######.#|
|######:##............###########~~###................######.|
|#####:##................########~~#####.........########....|
|######:###.........#####~~~~~~~~~###............###########.|
|#####:#..#........#####:o~~~######.............#############|
|#####:###.........##..#vv1~~~##.....................########|
|############.......vvvvv#####~~#....................########|
|#########..................###~~#.....####........###...####|
|##########..................###~~#....######..#...........##|
|#####..#########..............##~~#############.............|
|############...............^..#2~~~#############............|
|######....................^^..####~~~~:~########vv#.........|
|##.##.#...................^.....#####~ic~##vvvvvv#..........|
|....##...........................#######~3~8######..........|
|.....##..........................vvvvvvvz#h~~T###...........|
|.........................................###X:######........|
|.........................................###~####...........|
|.....................................######~~####...........|
|..........................^^^^^^......#k7#4#~~~#..#.........|
|.........................^^^^^^........#######~~##.K....#...|
|........................^^..^^.........##...####~~9.....#...|
|...............................................#Y~~.....#..#|
|.................................^........#....s#w~#.#.##..#|
|............................................v6vv5~~~#####vv#|
|.........................................vvvv#..###~~~#vv###|
|.......................................vvv.....######A~~###.|
|...............................................########~~~#.|
|...............................................######...#J~:|
+------------------------------------------------------------+
```

North is up. One character is 0.53 km wide and 1.07 km high. The relief is drawn from the height model, the symbols are placed by hand.

- `~` Rhine (flows north). `:` ground less than 45 m above the river. `#` gorge wall and valley flanks (45 to 230 m above the river). `.` plateau (Hunsrück west, Taunus east). `^` ridge above 430 m. `v` side valley floor.
- Places: `1` Boppard, `2` Hirzenach, `3` St. Goar, `4` Oberwesel, `5` Bacharach, `6` Steeg, `7` Engehöll, `8` St. Goarshausen, `9` Kaub, `A` Niederheimbach, `T` Loreley halt, `J` Bingerbrück junction. `n` is the northern gate towards Koblenz, reserved.
- Works today: `o` oil terminal, `c` coal wharf, `i` ore mine, `z` brickworks, `h` export harbour, `s` steelworks on its terrace. New: `k` slate pit, `K` slate mine, `w` wine cooperative.
- `X` bridge site at the narrows, `Y` bridge site at the Kaub reef. The town bridge and the ferry lie between `3` and `8`.

| Site | East, north (km from SW corner) | Height above the river |
|---|---|---|
| Boppard | 13.4, 24.3 | +8 m |
| Hirzenach | 17.4, 18.4 | +5 m |
| St. Goar | 22.3, 15.4 | centre +9 m, station ground +4 m |
| Oberwesel | 23.3, 10.6 | +6 m |
| Bacharach | 26.1, 5.2 | bank +3 m, steelworks terrace about +65 m |
| Steeg | 24.3, 4.8 | +64 m |
| Engehöll | 21.8, 10.5 | +47 m |
| St. Goarshausen | 22.8, 15.9 | bank +3 m, upper shelf +27 to +40 m |
| Kaub | 26.2, 8.2 | +4 m |
| Niederheimbach | 29.0, 2.4 | +4 m |
| Loreley halt | 23.4, 14.3 | +7 m, rock above it +117 m |
| Bingerbrück junction | 31.1, 0.5 | +6 m, on the south edge |

The river surface is 68.5 m at the north edge and rises 0.38 m per km to the south (`regionalWaterLevel`). The river does not leave through the east edge, as a glance at the three towns suggests, but through the south edge at 31.4 km east.

## 2. Places

People in 1900 are game values. The total is 18,200.

| Place | Type, ring | People 1900 | Demands | Supplies | Station ground | Neighbours by rail | The decision |
|---|---|---|---|---|---|---|---|
| Boppard | market town, 1 | 3,400 | materials, coal, food | oil, spa guests in summer | easy (relief 1.1 m, 90 ha of usable ground) | Hirzenach 8.5 km, level | none new; the start as today |
| Hirzenach | hamlet on the trunk, 1 | 300 | little | a few travellers | earthworks (3 m relief), in the flood band | St. Goar 6.5 km, level | stop or pass: a stop costs every train half a day |
| St. Goar | market town, 1 | 2,100 | coal, food | coal, ore, bricks; harbour buys steel and oil | earthworks, or dear in the centre | Oberwesel 5.5 km | hinge of both services; where the crossing starts |
| Bacharach | wine town, 1 | 2,400 | materials, coal | steel, wine and food from the cooperative | bank +3 m (floods) or terrace (dear) | Steeg 2.2 km, Niederheimbach 4.5 km | low station that floods, or high one beside the steelworks |
| Oberwesel | market town, 2 | 2,300 | materials, coal | grapes, travellers | easy (1.7 m), in the flood band | Bacharach 6.5 km | the cheap infill; bank or shelf on the way to it |
| Steeg | wine village on a branch, 2 | 700 | materials, coal | grapes | only on a valley terrace (4.8 m relief) | Bacharach 2.2 km, 60 m up, 2.8 % | branch or leave: a second train that climbs for 700 people |
| Engehöll | slate pit settlement, 2 | 450 | coal | slate (as materials) | earthworks | Oberwesel 2.0 km, 42 m up, 2.1 % | freight first: a siding that pays with the towns' growth |
| St. Goarshausen | district capital, right bank, 3 | 5,200 | materials, coal, food | most travellers of the map | narrow bank strip 480 m from the centre, or the shelf at +30 m | St. Goar 0.6 km by ferry, 5.7 km over the narrows bridge | ferry with a cap, or one of three bridges |
| Kaub | slate and wine village, right bank, 3 | 1,100 | coal | slate, grapes | earthworks, flood band | narrows bridgehead 5.7 km, St. Goarshausen 8.5 km | a stub from the bridge, a bridge of its own, or the ferry |
| Niederheimbach | hamlet on the trunk, 3 | 250 | little | few travellers | earthworks, only 19 ha of ground | junction 3.0 km | halt on the way to the junction or not |
| Loreley halt | tourist halt, no residents, 3 | 0 | visitors in season | return traffic | a ledge at the rock foot, fill needed | St. Goarshausen 1.7 km | halt below the rock, with a 400 m tunnel behind it |
| Bingerbrück junction | edge junction, no residents, 3 | 0 | ore, steel, wine | coal, through passengers | easy | Bacharach 7.5 km | connect the national network, and to which service |

### Where the terrain does not fit the playability limits

- Ring 1 inside a circle of 6 km is impossible. Today's three towns span 23 km and are 12.6 km and 11 km apart. The first line stays Boppard to St. Goar (15.0 km, as measured). The compact cluster of the valley is St. Goar, Oberwesel and Bacharach; if the first fare has to come sooner, the opening line should move there, which is an owner's decision and changes a pinned test.
- A trunk of 15 to 18 km is impossible for the same reason. Boppard to Bacharach is 28 km by rail. The design treats it as two services of 15 km and 13 km that meet at St. Goar; the through run waits for 1960.
- Spacing of 2.5 to 5 km holds south of St. Goar within a kilometre or so (5.5, 6.5, 4.5, 3.0 km) and fails north of it. Hirzenach leaves legs of 8.5 km and 6.5 km. A thirteenth site would mend it: Bad Salzig (16.5, 21.4) as a spa halt 4.5 km from Boppard.
- The right bank has no ground between St. Goarshausen and Kaub. The rock stands in the water for 8 km; the villages are on the plateau 230 m up. The narrows bridge halves the gap (2.8 km and 5.7 km from its head).
- A village 1.5 to 3 km off the trunk is only possible up a side valley. Steeg and Engehöll are the two valleys whose floors stay under 3 %. Every other village off the river sits 180 to 390 m above it.
- The capital has 43 ha of usable ground within a kilometre, against Boppard's 90. It needs a lower and an upper town, and its plot plan has to be tested before anything else is built on this design. If it fails, Oberwesel becomes the capital and St. Goarshausen a market town, at the price of a capital that a ring 1 line passes.
- There are four market towns, one more than the recommended mix, because today's three are already market towns and ring 2 asks for one.

## 3. Right bank and left bank

The left bank has the railway, the works and four towns. The right bank has the district capital, the better slate and the Loreley. St. Goar's halt must not serve St. Goarshausen across 600 m of water, which today's catchment radius would allow (section 9).

**Ferry gap.** One ferry, St. Goar to St. Goarshausen, bought as a pair of landings for about 0.3 M. It moves at most 60 passengers and 20 freight units a day and adds a day to each journey. It lets a player tap the capital from ring 3's first day and shows what the river withholds: the capital sends 130 passengers a day. A second landing opposite Kaub is possible later. Rolling stock for a right-bank line built before a bridge crosses on the ferry for a fee.

**Bridges.** Today the planner prices any water at 1,200 Mark per metre with 2 m clearance. A 300 m span over the Rhine would cost 0.36 M, less than 200 m of tunnel. The megaproject of `R23` needs a class for navigable water; proposed are 15,000 Mark per metre and 10 m clearance above the river.

| Site | Water | Span | Approaches | Total, about | Serves |
|---|---|---|---|---|---|
| Narrows (24.1, 13.5) | 250 to 300 m, walls +56 m and +94 m within 160 m | 4.5 M | a high crossing at +35 m from tunnel to tunnel, two tunnels of 350 m, 1.7 M | 6.2 M | capital 2.8 km north, Kaub 5.7 km south |
| Town bridge St. Goar (22.5, 15.7) | 700 m | 10.5 M | ramps through both towns, 1.5 M | 12 M | station to station, best for passengers |
| Kaub reef (26.0, 8.1) | 400 m, the reef carries a pier (15 % off) | 5.1 M | level shelf on the left, through the village on the right, 1.4 M | 6.5 M | slate directly; the capital is 8.5 km of rock bank away |

The narrowest water has the steepest walls, which is what the quest text already says. The diet's 6 M in three instalments covers the narrows bridge and half of the town bridge. At 82,000 per 30 days for one train, none of the three is paid from a year's profit.

## 4. Works and chains

Nothing is removed. New works use recipes and cargo that exist or are already designed in `NETWORK_AND_INDUSTRY_DESIGN.md` (C.3).

| Works | Place, ring | Recipe per day | Status |
|---|---|---|---|
| Slate pit | Engehöll, 2 | 12 materials | new works, existing cargo; reuses `rhine-quarry-1900-1` |
| Slate mine | Kaub, 3 | 16 materials | as above |
| Wine cooperative | Bacharach, 2 | 12 produce in, 10 food out | designed `cooperative`; `produce` and `food` are designed cargo |
| Vineyards | Steeg, Oberwesel, Kaub | 4 produce each | a field source without a building |
| Household coal | every conceded town | 1 coal per 800 people | new sink rule, no works |
| Exchange sidings | junction, 3 | buys ore, steel and food, sells coal | edge rule, no works |

Wine rides as `food` in the covered van and the card says "Wein". That answers the open question in `RHINE.md` without a cargo that no works makes.

Second buyers. Coal: the wharf lands 20 a day and the steelworks burns at most 13.3. Household coal takes 10 a day in ring 1 and 23 with all rings, so the wharf runs dry and the junction becomes the second source. Ore: the mine and the steelworks are matched at 20; the junction is the second buyer, at the through rate, for what the steelworks cannot take while it waits for coal.

Materials follow the population. Towns use one unit per 400 people a day: 20 in ring 1 (brickworks 20), 29 in ring 2 (plus the pit, 32), 45 in ring 3 (plus the mine, 48). Building sites come on top, so served growth soon needs works levels, as designed.

The freight balance. Ring 1 at full service and today's tariff (30 + 14 per km) is about 458,000 per 30 days, or 5.6 first trains. The new flows add 75 % more units and 48 % more money (about 222,000), because their hauls are 2 to 9 km against 12 to 15 km. The map therefore thins freight income per unit. It does not repair the wagon payback of five months; that is the tariff's job, and every figure here changes with it. Two rules keep the new sources from making it worse: no new source above 16 units a day, and the junction pays half the rate per km.

## 5. Terrain as content

- **Bank line.** Ground 3 to 5 m above the river, about 0.34 M per km as in today's suggested line (5.07 M for 15.0 km with 1.3 km of bridging and a 152 m tunnel). An ordinary flood (+4 m, about one year in six) closes it for about fifteen days, a great flood (+6 m, about once in 25 years) for longer. The planner can show this at build time, since it knows every height.
- **Shelf line.** Cut into the wall 6 to 10 m up, with short tunnels where the rock meets the water: about 0.6 M per km, which is the 8 M of quest `R08` for St. Goar to Bacharach. Dry in every flood. Rockfall reaches it where the rock share above the line is high; tunnels are safe from both.
- **Terrace line.** Over the heights, "several times" the bank price according to the measurements. Only Bacharach's terrace station needs it.
- **Gradient.** The Steeg branch climbs 60 m in 2.2 km. At 2.8 % it fits regional track; a shorter line at 4 % saves 500 m and slows every loaded train for good. The large version is the plateau: 317 m above Boppard within 2.5 km, so at least 8 km of ramp at 4 % or 14 km at 2.25 %. It is kept for the outer map.
- **Rock spur.** On the right bank the Loreley spur (+105 m at 23.5, 14.2) stands in the water. A 400 m tunnel (0.7 M) goes through it. The left bank has its own case between St. Goar and Oberwesel, where the straight line runs over ground up to 226 m above the river: local track can bend round each nose at 100 m radius, regional and main line track (180 m and 320 m) cannot. A curve laid cheaply in 1900 comes back as a tunnel when the line is upgraded.
- **Edges.** Ring 3 opens the southern junction. It acts as a town without residents, with a weight of about 8,000 people, on a timetable the player does not set, and pays half the passenger rate per km because the company owns only part of the journey. The northern gate (14.5, 31.6, 10 km of bank beyond Boppard) is reserved. Gate to gate is 46 km, which `PLAYABILITY.md` forbids before 1960. With the 1960 diesel it becomes the express line, and the straightened curves get their use.
- **Low water.** In a dry summer the barges load half. The wharf lands less coal and the harbour ships less steel, and for those weeks the junction supplies and buys both.

## 6. Rings

Every place is on the map from the first day with name, type and population, greyed where the company has no concession.

| Ring | Opens | Sites | New play |
|---|---|---|---|
| 1 | start | Boppard, St. Goar, Bacharach, Hirzenach | the first hour is today's: one line, six works. Hirzenach adds only the halt question |
| 2 | rank 2 | Oberwesel, Steeg, Engehöll; slate pit, cooperative, household coal | an infill station, two branches, a second materials source |
| 3 | rank 3 | St. Goarshausen, Kaub, Niederheimbach, Loreley halt, junction; ferry and bridge sites | the crossing, the right bank, edge traffic |

A ring 1 line from St. Goar to Bacharach passes Oberwesel while it is grey. By the playability rule a place counts once it is served, so a player who stops there early gets it early; that is a reward for reading the map and not a leak. The capital cannot be reached that way. The bridge quest `R23` asks for rank 6 and a company value of 40 M; with the right bank open at rank 3 that gate should come down, or the ferry is all there is for three ranks.

## 7. Growth without a railway

Unconnected sizes follow the playability rule exactly (0.7 % a year for hamlets, 1.1 % for villages and market towns, 1.4 % for the capital, per 360 days, through houses built at cart pace, capped at 1.25, 1.3 and 1.4 times the start). Connected sizes are targets for the per-type building plans that rule asks for; today's uncapped 5.4 % would overrun them.

| Place | 1900 | Unconnected after 10 / 20 / 40 years | Connected after 10 / 20 / 40 years | Character |
|---|---|---|---|---|
| Boppard | 3,400 | 3,790 / 4,230 / 4,420 | 4,700 / 5,800 / 6,500 | blooms, most level ground |
| St. Goar | 2,100 | 2,340 / 2,610 / 2,730 | 2,900 / 3,400 / 3,700 | grows onto the shelf |
| Bacharach | 2,400 | 2,680 / 2,990 / 3,120 | 3,100 / 3,400 / 3,500 | stalls: 35 ha of ground |
| Oberwesel | 2,300 | 2,570 / 2,860 / 2,990 | 3,100 / 3,700 / 4,000 | steady |
| Hirzenach | 300 | 320 / 345 / 375 | 360 / 420 / 450 | stagnates either way |
| Steeg | 700 | 780 / 870 / 910 | 1,000 / 1,300 / 1,500 | blooms only with rail |
| Engehöll | 450 | 500 / 560 / 585 | 650 / 850 / 900 | follows the pit, declines from 1960 |
| St. Goarshausen | 5,200 | 5,980 / 6,870 / 7,280 | 7,200 / 8,600 / 9,500 | blooms if the upper town fits |
| Kaub | 1,100 | 1,230 / 1,370 / 1,430 | 1,500 / 1,800 / 1,900 | steady, then falls with slate |
| Niederheimbach | 250 | 270 / 290 / 310 | 300 / 330 / 340 | stagnates: 19 ha |

The places with room (the capital's shelf, Steeg's valley) are the ones without a cheap line, and the gorge towns on the trunk run out of ground. Unconnected, the map goes from 18,200 to about 24,100 people in 40 years.

## 8. Three networks

Rates used: bank 0.34 M per km, shelf 0.6 M, branch 0.25 M, tunnel 1.8 M per km, halt 25,000, small station 45,000, passenger train (G 3 and three coaches) 154,000, freight train (G 3 and eight wagons) 259,000. Earnings: 82,000 per 30 days for a passenger train (forecast of the first line) and about 49,000 for a coal or ore train at today's freight tariff, which is expected to fall. Track upkeep is 0.005 % of cost per day.

| | Cautious: the bank railway | Ambitious: both banks | Clever: shelf and ferry |
|---|---|---|---|
| What | Boppard to Bacharach on the bank with halts at Hirzenach and Oberwesel | left trunk with the southern half on the shelf, both branches, the junction, the narrows bridge, right bank from the capital to Kaub | St. Goar to Bacharach first and on the shelf (works and freight from day one, `R08` subsidy), then Boppard, the Engehöll siding and the ferry to the capital |
| Length | 27.5 km | 49 km | 29.5 km |
| Track | 9.3 M | 28.7 M | 13.4 M |
| Stations, trains | 0.2 M; 3 passenger, 1 freight | 0.6 M; 8 passenger, 3 freight | 0.6 M with landings; 4 passenger, 2 freight |
| Total | about 10.7 M | about 31 M, 25 M after the bridge grant | about 15 M |
| Per 30 days after upkeep | about 280,000 | about 760,000 | about 400,000 |
| Payback | 38 months | 41 months (33 on the net cost) | about 38 months |
| Weak point | all of it floods | needs loops the player places, or eleven trains will not fit | the ferry cap; the Boppard half still floods |

The three pay back alike, as they should when one full train earns the same everywhere. They differ in what a flood year does to them and in how much of the capital's traffic they reach.

## 9. What the generator and the region definition must learn

The core stays bit for bit, which rests on five points.

1. `rhineCentreline` steers the river bed by the list of town sites. Appending sites would move the bed. The three guide points must be frozen as channel guides, separate from the place list.
2. The `urban` layer is computed from the same list and feeds the `forest` layer and the quote (200 Mark per metre in built-up ground). More places change quotes near them. That is wanted, but it makes a new generator version.
3. `addRegionalIndustries` picks the town for each works by `i % state.towns.length`. With ten towns the six works would move. Works need a town id each.
4. Ship it as `middle-rhine` version 2 with generator `rhine-dem-v2` beside version 1. `objectives.ts` already registers campaigns by id and version, and `validate` pins seed, size and generator version. Saves on version 1 keep three towns and their fingerprint. No automatic upgrade: new places could land on track a player has already built. The first three towns keep their order, so `town:2` to `town:4` and the camera presets hold.
5. Heights do not change, so a later migration stays possible if plots are tested against existing track.

New rules the world layer needs:

- A bank function (side of the centreline). Station catchment and the 1,500 m works reach must stop at navigable water unless a bridge or ferry joins the banks. Without it St. Goar's halt serves the capital.
- A navigable class for bridges (price, clearance), and the ferry as a slow edge with a daily cap.
- Flood bands from `regionalWaterLevel` plus 4 m and 6 m, and a rockfall exposure from the `rock` layer above the line, both shown in the planner.
- Place types with their own building plan, unserved growth rate and cap, and a ring. `townPlan` is keyed by biome today (54 buildings at the start, cap 90, for every Rhine town).
- Sites without residents: an attraction weight for the tourist halt, a timetable and weight for the junction. A gate station has to stand a few hundred metres inside the edge, because `surveyStationSite` refuses a footprint outside the map.
- A quarry siting rule for slate (slope 25 to 60 %, rock above 0.4), which the design paper already states.
- Demand split over conceded and served places only, the first condition of `PLAYABILITY.md`.

The height grid does not grow, so terrain cost is unchanged. What grows is the number of houses: about 370 at the start against 162 today, and about 620 at the caps against 270. That is the figure for the performance review.

## 10. Art

Reused from the packs: `rhine-half-timber`, `rhine-stone-house`, `rhine-villa`, `rhine-shop`, `rhine-terrace`, `rhine-brick-house` for all places; `rhine-quarry-1900-1` for both slate works; `rhine-cooperative-1900-1`; `shared-harbour-quay-1900-1`, `shared-harbour-crane-1900` and `shared-ship-coaster-1900` for landings and low water scenes; `shared-goods-shed-1900-1` for the exchange sidings.

New:

- A small half-timbered vintner's house with a press house and vineyard walls, so Steeg and Engehöll do not look like towns cut down.
- Castle ruins as landmarks: one large ruin above St. Goar, one tower castle on the reef at Kaub. They are scenery without a footprint on the plot plan.
- A ferry landing with a ramp, a waiting hut and a cable ferry boat.
- A slate adit and waste tips, as dressing for the quarry model.
- Two bridge types for the navigable class: a steel arch or truss of long span for the narrows and the reef, a multi-span truss on stone piers for the town bridge.
- A tunnel portal in rough slate masonry and a signal box for the junction.
- For the capital a district office and a larger church; the upper town can use the existing villa and terrace.

## Open questions

1. Does the capital fit? 43 ha at St. Goarshausen has to be tried with `townPlotPlan` before the right bank is built on.
2. May the first line move to St. Goar, Oberwesel and Bacharach, so that ring 1 comes closer to the 6 km circle?
3. Is a thirteenth site (Bad Salzig as spa halt) acceptable to mend the 8.5 km leg north of Hirzenach?
4. Which price and clearance for a bridge over navigable water, and may the `R23` gate fall from rank 6 to rank 4?
5. Flood frequency: fixed years announced in advance, or drawn by the event director within a stated chance?
6. Does the junction sell coal at the wharf's price or dearer? The answer decides whether low water is an opportunity or a tax.
7. All earnings here rest on today's freight tariff and on 82,000 per 30 days for a first train. Both have to be measured again after the freight fix and the new demand split.
