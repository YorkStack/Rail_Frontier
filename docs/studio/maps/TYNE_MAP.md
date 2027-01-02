# Tyne & Wear Coast: the map with more places

Written 2027-01-02 from the repository (read only). No test, build or server was run. Heights and distances were read from `src/content/geodata/tyne-dem.json` with a small script; costs and earnings are computed by hand from the numbers in the code and are not simulated. Amounts are whole pounds (the code stores hundredths). Names of places are real or, for Ravensfell, taken from `quests/TYNE.md`; no company or person is real.

This paper follows `maps/PLAYABILITY.md`. Its limits replace the ones in my brief (a map 1.5 times as wide, places 6 to 8 km apart). Section 1 says where the Tyne terrain cannot meet them.

## 1. Concept

The terrain stays the 32 km square of today, the same height data and the same seed. Eleven sites sit in a corridor about 20 km wide between the Whickham hill in the west and the coast: nine with residents, one tourist halt and one edge junction. The north bank is the easy half. It is a rolling shelf 20 to 50 m above the sea with the first line of today on it, a hamlet halfway and a coast branch to the sands. The south bank is the coalfield, and it lies behind the Tyne gorge, which is 1.1 km wide at Newcastle and 40 m deep. Sunderland, 16.5 km away across two rivers, is the far goal. On other maps that part falls to the regional capital; here the capital is the start. Coal runs downhill to the water on short lines, ore and steel run along the south bank, and the hill pit at Ravensfell asks how much gradient a line is worth.

```
+----------------------------------------------------------------+
|:::::::::::::::::::::::::    N        ~~~~~~~~~~~~~~~~~~~~~~~~~~| y=31.5
|::::::::::::::::::::::::              ~~~~~~~~~~~~~~~~~~~~~~~~~~|
|::::::::::::::::::::::::               ~~~~~~~~~~~~~~~~~~~~~~~~~|
|::::::::::::::::::::::::::::  :        5~~~~~~~~~~~~~~~~~~~~~~~~|
|::::::::::::::::::::::::::::::::::       ~~~~~~~~~~~~~~~~~~~~~~~|
|^::::::::::::::::::::::::::::::::::::   4 ~~~~~~~~~~~~~~~~~~~~~~| y=26.5
|^^::::::::::::::::::::::::::::::::::::     ~~~~~~~~~~~~~~~~~~~~~|
|:::::::::::::::::::::::::::::::::::c::  h   ~~~~~~~~~~~~~~~~~~~~|
|::::^^^^^^^^^::::::::::::     :::     3=====~~~~~~~~~~~~~~~~~~~~|
|::::^^^^^:^^^::::::::::    2    s===b==      ~~~~~~~~~~~~~~~~~~~|
| J::::::::^^^::::::: :   =========              ~~~~~~~~~~~~~~~~| y=21.5
|====   ::^^^^^::::1  ====      y 7o           :  ~~~~~~~~~~~~~~~|
|:  ======  :::::=====                       ::::   ~~~~~~~~~~~~~|
|:::::   ======== :::        ::              ::::   ~~~~~~~~~~~~~|
|^^^^:   :::: D    ::^^:::6:::::    c               ~~~~~~~~~~~~~|
|^^::  :^c^R^:::   ::^^^^q:::::::    8:::           ~~~~~~~~~~~~~| y=16.5
|^:: :^^^^^^::::   ::^^^^^^:::::      :b:   :::    ~~~~~~~~~~~~~~|
|: ::^^^^^^^^^^::   ::^^^^^^::::                   ~~~~~~~~~~~~~~|
|:::^^^^^^^^^^^^:    ::^^^^::::::            k----  ~~~~~~~~~~~~~|
|^^^^^^^^^^^^^^^::     ::^:::::::       :------9    ~~~~~~~~~~~~~|
|^^^^^^^^^^^^^^^::     :::::::::     ----::::       ~~~~~~~~~~~~~| y=11.5
|^^^^^^^^^^^::^::::::   :::::   -----::::::::::::   ~~~~~~~~~~~~~|
|^^^^^^^^^^^^^^:::::::   :: -----:::::::::::::::::  ~~~~~~~~~~~~~|
|^^^^^^^^^^^^^^^^:::::    ---   ::::::::::::::^:::   ~~~~~~~~~~~~|
|^^^^^^^^^^^^^^::::::   ---:::: :::::^^^^^^^^^:::::  ~~~~~~~~~~~~|
|^^^^^^^^^^^^^^:::::::: -  ::::   :::^^^^^^^^^^::::   ~~~~~~~~~~~| y=6.5
|^^^^^^^^^^^^^^:^^^:::: - :::::::::::::^^^^^^^^:::::   ~~~~~~~~~~|
|^^^^^^^^^^^^^^^^^:::::-- :::::::::::::^^^^^^^^^^:::::  ~~~~~~~~~|
|^^^^^^^^^^^^^^^^^^^:::-  :::::::::::::::^^^^^^^^::::::  ~~~~~~~~|
|^^^^^^^^^^^^^^^^^^^^::-  :: :::::::::::^^^^^^^^::^^^:::  ~~~~~~~|
|^^^^^^^^^^^^::^^^^^:::-:::: ::::::^^^^^^^^^^^^^^^^^::::  ~~~~~~~| y=1.5
|^^^^^^^^^^^^^::::^^^^:-S:::::::::^^^^^^^^^^^^^^^^^:::::: ~~~~~~~|
+----------------------------------------------------------------+
 x=0 km                  x=16                            x=32
```

One character is 0.5 km wide and 1 km high. `~` sea, `=` Tyne, `-` Wear, blank ground under 45 m, `:` 45 to 100 m, `^` over 100 m. Places: 1 Newcastle, 2 Wallsend, 3 North Shields, 4 Cullercoats, 5 Whitley Sands, 6 Heworth, 7 Jarrow, 8 Boldon, 9 Sunderland, R Ravensfell, J Blaydon Junction (west edge). Works: c colliery, b brickworks, h harbour, s ore quay and staith, y shipyard, o oil wharf, D Dunston staith, q quarry, k steelworks. N and S mark the north and south edges, which are reserved for the time after 1960.

| Site | x, y (km from the south-west corner) | Height |
|---|---|---|
| Newcastle | 9.0, 20.5 | 51 m |
| Wallsend | 13.8, 22.1 | 31 m |
| North Shields | 19.2, 23.9 | 32 m |
| Cullercoats | 20.2, 26.8 | 21 to 29 m |
| Whitley Sands | 19.5, 28.3 | 10 m |
| Heworth | 12.8, 17.6 | 58 m |
| Jarrow | 16.6, 20.9 | 19 m (quay 1 m) |
| Boldon | 18.3, 16.4 | 36 m |
| Sunderland | 23.4, 12.9 | 37 m |
| Ravensfell | 5.2, 16.8 | 119 m |
| Blaydon Junction | 0.5, 20.6 | about 5 m, to be surveyed |
| Dunston staith | 6.9, 18.7 | 10 m |

### Where the terrain cannot meet the playability limits

- Ring 1 inside 6 km. Today's three towns are 10.7, 11.8 and 16.5 km apart and sit where their real coordinates put them on real heights. The first fare will keep arriving after a 10.8 km run, as the pinned first-line test has it now. Wallsend halves that leg into 5.1 and 5.7 km.
- Neighbours 2.5 to 5 km apart. On the north bank this holds (5.1, 5.7, 2.9, 1.7 km). On the south trunk the legs are 4.8 km plus the gorge, 5.6 and 6.2 km. A further place between Boldon and Sunderland would break the population budget.
- Villages 1.5 to 3 km off the trunk. Jarrow is 3.7 km off the straight line from Newcastle to Boldon, because the river flat it needs lies there. Ravensfell is 2.4 km from the riverside line but 110 m above it.
- The capital in ring 3. Newcastle is the starting town. Ring 3 has the edge junction and the hill pit in its place.
- Longest service 18 km. Newcastle to Sunderland by the high bridge is 17.2 km and fits. By the cheap crossing upstream it is 20.7 km and does not (section 4). North Shields to Sunderland by rail is 28 km, so today's first freight chain cannot stay as it is (section 3).

### Population budget

Today's three towns already hold 15,800 of the 20,000 allowed. I leave them as they are, so the first line keeps its measured result, and spend the remaining 3,150 on six small places. That means two market towns, both larger than the 1,500 to 3,500 band, and no third. Total at the start: 18,950.

## 2. Places

| Site | Type | People 1900 | Demands | Supplies | Station ground | Neighbours (km, height difference) | Decision |
|---|---|---|---|---|---|---|---|
| Newcastle | regional capital, start | 6,200 | bricks, house coal 8 a day, oil from 1908 | travellers, mail | town centre 37 to 58 m within 240 m; platform along the contour | Wallsend 5.1 (down 20), Heworth 4.8 plus gorge, Dunston 2.7 (down 41) | High bridge or riverside line first |
| Wallsend | hamlet on the first line | 300 | house coal | travellers | level, 19 to 31 m | Newcastle 5.1, North Shields 5.7 (level) | Stop or pass: a halt costs £25,000 and half a day per train |
| North Shields | market town, fishing harbour | 4,100 | house coal 5 | coal, bricks, fish quay as scenery | as today | Cullercoats 2.9 (down 8) | Where the goods engine lives |
| Cullercoats | fishing village | 500 | bricks, coal | travellers | 23 to 33 m, 300 m inland of the cliff | Whitley Sands 1.7 (down 15) | Cliff line or inland line |
| Whitley Sands | tourist halt, pier and pavilion | none | none | excursion traffic by attraction weight | 0 to 22 m, platform parallel to the shore | end of the coast branch | How many coaches to keep for Whit Monday |
| Heworth | hamlet, quarry | 250 | coal | stone as building material (ring 3) | level shelf, 49 to 59 m | Boldon 5.6 (down 22), Jarrow 5.0 (down 39) | Stop or pass on the trunk |
| Jarrow | works settlement: shipyard, staith, ore quay | 800 | steel 12 a day, coal for export 24 a day | ore 20 a day, oil from 1908 | town 14 to 23 m; quay at 1 m, 700 m away | Boldon 4.8 (up 17) | Branch from Boldon, or bend the trunk through it and exceed 18 km |
| Boldon | pit village | 700 | bricks | coal 24 a day, bricks (second works) | 30 to 49 m, pit on a level bench at 31 m | Sunderland 6.2 (level, one ridge of 89 m to go round) | Junction of trunk, Jarrow branch and pit siding |
| Sunderland | market town, steel | 5,500 | coal 13 and ore 20 a day, house coal 7 | steel 16 a day | as today, 277 m bridge over the Wear gorge to reach it | Boldon 6.2 | The first large loan |
| Ravensfell | pit village on the hill | 600 | bricks | coal 24 a day | 106 to 129 m, platform along the contour | Dunston staith 2.7 in a straight line, 109 m lower | Gradient or length |
| Blaydon Junction | edge junction | none | coal 10 a day, steel | through travellers, transit goods | river flat at about 5 m | Dunston 6.6, Newcastle 9.5 (level) | Whether to own the link to the national network |

Ravensfell stands where Whickham does. I kept the invented name because quest TY-16 already uses it with 600 inhabitants.

## 3. Works and chains

Cargo kinds stay as they are: coal, ore, steel, oil, materials. New recipes and rules:

| Works | Site, ring | Recipe | New or existing |
|---|---|---|---|
| Shields Main colliery | North Shields, 1 | 20 coal a day | exists; site fixed by hand and checked by the siding survey, so "too steep" cannot happen |
| Brickworks | North Shields 1, Boldon 2 | 20 materials a day each | exists; second site new |
| Heworth quarry | Heworth, 3 | 20 materials a day | new site, `quarry` siding spec exists |
| North Shields harbour | 1 | takes coal 12 a day and steel, mode `any` | exists; recipe changed, oil no longer required |
| Boldon colliery | 2 | 24 coal a day | new site, same definition |
| Jarrow ore quay | 2 | 20 ore a day, arriving by ship | replaces the iron ore mine; uses the harbour models |
| Jarrow staith | 2 | takes coal into a store of 600; a ship loads 288 every 12 days | new `coal-staith` |
| Jarrow shipyard | 2 | 12 steel a day in, nothing out by rail; a launch every 240 steel | new `shipyard` |
| Steelworks | Sunderland, 1 but fed from ring 2 | unchanged | exists |
| Jarrow oil wharf | 2, from 1908 | 15 oil a day | replaces the Newcastle oil terminal that no station reaches |
| Ravensfell colliery | 3 | 24 coal a day | new site |
| Dunston staith | 3 | as Jarrow | new site |
| House coal | every town | 1 coal per 800 inhabitants a day, 24 a day in all | new town demand, permanent; replaces the quest sink of TY-09 |

Oil has two buyers from 1908: the steelworks as an optional input (a quarter more output) and Newcastle as a small town demand. Before 1908 the region has no oil.

The ring 1 chain changes. Today coal and ore go from North Shields to Sunderland on a line that crosses the Tyne where the height data shows no water. With the river drawn, that haul is 28 km. Ring 1 freight becomes bricks and house coal to Newcastle on the first line and coal to the harbour quay, which is simpler than today. The steel chain moves to ring 2 and the south bank: coal from Boldon (6.2 km) and ore from Jarrow (11 km) to Sunderland, steel back to the Jarrow yard. Ore wagons out and steel wagons back share one train.

Coal is scarce by design: 68 a day from three pits against 97 a day of buyers (steelworks 13, houses 24, harbour 12, two staiths 24 each). The player chooses who goes short, which keeps TY-06 and TY-09 in conflict.

Freight balance. At today's £30 + £8 per km a mineral wagon pays for itself in about five months, as the handoff notes say. Three measures, to be tested by a bot run:

1. Two freight classes. Bulk (coal, ore) £12 + £4 per km. Goods (steel, materials, oil) £25 + £6 per km.
2. Short hauls by siting. Every pit has water or a works within 6.5 km.
3. Buyers with a ceiling. A staith takes what its ship takes, the yard takes 12 steel a day, houses take coal by headcount.

With these a 12-wagon coal train on a 5 to 6 km haul nets roughly £8,000 to £10,000 per 30 days (about £45,000 today), and an extra wagon pays back in about a year and a half. That is still short of the three-year target, so the bulk rate may have to fall further.

Building material follows the people: one producer per 5,000 conceded inhabitants (20 a day for ring 1's 16,100 is short on purpose; 40 for 18,100 in ring 2; 60 for 18,950 in ring 3).

## 4. Terrain as content

**The Tyne at Newcastle.** At x = 9.2 km the ground falls from 43 m on the Newcastle side to 11 m and rises to 55 m on the Gateshead side within 1.1 km. Rail at 45 to 50 m is more than 6 m above ground for about 1.0 km, so the code already prices a bridge there: about £1.5 M at £1,200 per metre plus £15 per metre of height. The alternative runs 3.0 km down the north bank to Dunston (falling 41 m, 1.4 %), crosses the flats on a 280 m low bridge for about £0.4 M, and comes back along the south bank. The low bridge is £1.1 M cheaper than the high one, but the 8.6 km of extra track cost about £1.8 M, so as a way to Sunderland alone the detour is dearer by about £0.7 M. It adds 3.1 km to every journey between Newcastle and the south, puts Sunderland at 20.7 km and so beyond the 18 km limit, and lies in the flood zone of event N8. Its case comes in ring 3: the line to Dunston staith and Blaydon Junction needs the first 3 km anyway, and then only 5.6 km of south-bank track (about £1.15 M) stand against the £1.5 M bridge. New rule: below Dunston staith the Tyne is navigable and a bridge needs 24 m of clearance; above it the 2 m of today apply.

**Ravensfell.** The last 1.4 km below the village climbs 112 m, which is 8 %. A line has to wind along the hillside: 2.8 km of climb at the local limit of 4 %, 3.7 km at 3 %, 5.0 km at 2.25 %. The short line is cheaper to build and slow for empties for ever; the long one costs about £0.5 M more in rock and carries a heavier train. Loaded trains run downhill on all three pit lines. A rope-worked incline straight down the hill is scenery beside the pit and carries nothing in the simulation. The siding rule (1,600 m, mean grade 3 %) means the junction must itself be on the hill, within 48 m of the pit's height.

**Old workings.** Each pit has a workings zone for event N17: Shields Main towards the north-east under the cliff line to Cullercoats, Boldon towards the south-east under the trunk and the ridge, Ravensfell under its own hillside line. Plain track only loses speed. The Wear bridge is outside every zone; a viaduct on the Ravensfell line is not.

**The coast line.** North Shields to Whitley Sands is 4.6 km. The cliff route stays within 300 m of the sea: shorter, 15 % dearer to keep, and it doubles the attraction weight of the Sands because the train is part of the outing. The inland route is 0.6 km longer, sheltered, and crosses the Shields Main zone from about 1912.

**Edges.** Only the west edge is conceded before 1960. Blaydon Junction counts as a town of 3,000 for the demand split, buys 10 coal a day and hands over one transit goods train every six days for Newcastle or Dunston, paid per kilometre on the player's track. The north edge (11.8 km from Newcastle) and the south edge (20 km) are marked on the map and wait for the 1960 diesel, which covers 2.2 km a day. Through traffic between two edges starts then.

## 5. Rings

All eleven sites and all works are visible from the first day with name, type and population, greyed where the company holds no concession. Demand, adviser offers and goals count conceded places only.

| Ring | Sites | Works | Opens |
|---|---|---|---|
| 1 | Newcastle, North Shields, Sunderland, Wallsend | Shields Main, brickworks, harbour; the steelworks stands idle | at the start |
| 2 | Jarrow, Boldon, Cullercoats, Whitley Sands | Boldon pit and brickworks, ore quay, staith, shipyard, oil wharf in 1908 | rank R2, or free play |
| 3 | Ravensfell, Heworth, Blaydon Junction | Ravensfell pit, Dunston staith, Heworth quarry | rank R3 |

The first hour is the same as today: two halts, the suggested line from Newcastle to North Shields, one train. The only new thing on that line is a greyed-out steelworks note and a hamlet the train may pass. Sunderland is open in ring 1, as today, but reaching it now needs a river crossing and about £5 M.

## 6. Growth without a railway

Rates and caps are those of `PLAYABILITY.md` section 4: 1.4 % a year and a cap of 1.4 times for the capital, 1.1 % and 1.3 for market towns and villages, 0.7 % and 1.25 for hamlets, per 360 days. "Connected" assumes good service from 1900 under today's 5.4 % natural growth with the caps I propose for served places (capital 3 times, market town 2.5, village 3, pit village and works settlement 4, hamlet 2).

| Place | 1900 | Unconnected 1910 / 1920 / 1940 | Connected 1910 / 1920 / 1940 |
|---|---|---|---|
| Newcastle | 6,200 | 7,120 / 8,190 / 8,680 | 10,500 / 17,700 / 18,600 |
| North Shields | 4,100 | 4,570 / 5,100 / 5,330 | 6,900 / 10,250 / 10,250 |
| Sunderland | 5,500 | 6,140 / 6,850 / 7,150 | 9,300 / 13,750 / 13,750 |
| Wallsend | 300 | 320 / 345 / 375 | 510 / 600 / 600 |
| Jarrow | 800 | 890 / 1,000 / 1,040 | 1,350 / 2,290 / 3,200 |
| Boldon | 700 | 780 / 870 / 910 | 1,180 / 2,000 / 2,800 |
| Cullercoats | 500 | 560 / 620 / 650 | 845 / 1,430 / 1,500 |
| Ravensfell | 600 | 670 / 750 / 780 | 1,010 / 1,720 / 2,400 |
| Heworth | 250 | 270 / 290 / 310 | 420 / 500 / 500 |

Pit villages depend on their pit. Boldon and Ravensfell reach the cap of four times only while their pit ships at least 60 % of its output by rail; below that they are held at the village cap of three times. When the pit closes (announced, event H3, between 1958 and 1968, up to ten years earlier if worked flat out), the village loses 3 % a year down to half its peak, unless a second employer within reach of its station is served. An unconnected pit village stops growing at 1.3 times and falls back to its 1900 size after the closure.

## 7. Three example networks

Unit prices from the code: ground track about £205,000 per km (the measured first line: £2.2 M for 10.8 km), halt £25,000, small station £45,000, engine £96,900, coach or wagon £21,000. One recommended train on a full line nets about £42,000 per 30 days (the measured P₀). Freight is given at today's fares and, in brackets, at the proposed ones.

| | Cautious: the north bank | Ambitious: over the gorge | Clever: two banks, no bridge |
|---|---|---|---|
| Lines | Newcastle, Wallsend, North Shields; coast branch to the Sands; sidings to pit and harbour | the cautious network plus the high bridge, the trunk to Sunderland, the Jarrow branch | the cautious network plus a separate south-bank railway Jarrow, Boldon, Sunderland |
| Length | 16.9 km | 41 km, of it 1.3 km bridges | 30 km, of it 0.3 km bridge |
| Track and structures | £3.45 M | £10.0 M | £6.5 M |
| Stations | £0.13 M | £0.33 M | £0.25 M |
| Trains | 2 passenger, 1 goods: £0.67 M | 4 passenger, 3 freight: £1.73 M | 3 passenger, 3 freight: £1.55 M |
| Total | £4.25 M | £12.1 M | £8.3 M |
| Net per 30 days | £135,000 (£110,000) | £400,000 (£300,000) | £300,000 (£230,000) |
| Payback | 2.6 years (3.2) | 2.5 years (3.3) | 2.3 years (3.0) |
| What it gives up | the steel chain and the largest pair of towns | cash: about £6 M of loans in stages on the 6.0 M start of the middle level | Newcastle to Sunderland, the strongest passenger pair; engines cannot move between the two halves |

The clever company later joins its halves with the Dunston low bridge when ring 3 opens, and that bridge then also carries Ravensfell coal and the Blaydon traffic. All three pay back faster than the three to five years the first-line test demands of a single line. That is the freight generosity again, plus longer trains than the measured one. It supports cutting the bulk rate before this map ships.

## 8. What generator and region definition must learn

- **A second content version, with the first kept.** The registry keys content as `tyne-wear-coast@1/world-1`. Register `@2/world-2` beside it, as Norway does with its V2 and V3. Old saves resolve to version 1 and see no change; new games start on version 2. The height file, seed and 32 km size are shared, so no new download and no new terrain size.
- **Rivers.** The height data has the Tyne and Wear as land at 1 to 15 m; only the sea is water. Generator version 2 lowers a channel along two centrelines stored in the region definition, the way `rhineCentreline` does for the Rhine: Tyne 240 m wide above Newcastle and 320 to 480 m below, Wear 160 m. Version 1 heights stay bit for bit the same, and a terrain fingerprint test like Norway's should pin both versions.
- **Places by type.** A site needs type, ring, start population, unserved rate and cap, served cap, and a building plan of its own (today all towns start with 54 buildings and a cap of 90; nine places on that plan would draw 490 to 810 buildings). Proposed start and cap: capital 54 and 90, market town 40 and 70, village 12 and 36, hamlet 5 and 12.
- **Sites without residents.** Tourist halt with an attraction weight; edge junction with a demand weight, a buy list and a transit timetable.
- **Works sited by definition.** Fixed coordinates in place of the spiral search, each checked at build time by the siding survey, with the shore test kept for quays. `mode:'any'` for harbours, the two new recipes, house coal, the navigable reach, a workings zone per pit.
- **Rules that must ship with it** (from `PLAYABILITY.md`): demand split over conceded places, the keyed demand map, a cap on served growth, concessions.

## 9. Art

Reuse from the packs: `tyne-colliery-1900-1` for all three pits, `tyne-staith-1900-1` for both staiths, `tyne-fish-quay-1900-1` at North Shields, `shared-harbour-quay-1900-1`, `shared-harbour-crane-1900`, `shared-yard-crane-1900` and `shared-ship-coaster-1900` for the ore quay and harbour, `shared-fishing-boat-1900` at Cullercoats, `shared-brickworks-1900-1`, `rhine-quarry-1900-1` at Heworth, `tyne-terrace` and `tyne-brick-house` for the villages, the works shunter and tub wagons at the pits.

New models:

1. Shipyard: building slip with a hull on the stocks in three states, plate shed, a tall yard crane.
2. Pier and pavilion for Whitley Sands, with bathing huts and a bandstand as staffage.
3. Miners' row: a long single-storey terrace with back lanes, as a variant of `tyne-terrace`.
4. Winding gear: check whether the existing colliery model has a headframe with turning wheels; if not, add one, plus a small drift entrance for Ravensfell.
5. Rope incline as scenery: engine house, drum, a rake of tubs on the slope.
6. High-level bridge spans for the 1.0 km crossing (the `tyne-bridge-span` role exists) and a low girder span for Dunston.
7. Oil wharf: two tanks and a jetty, from 1908.
8. Edge junction: signal box and a board naming the line beyond.
9. Ground decal for workings zones (one hatched texture, as the event design asks).

## Open questions

1. Draw the lower Tyne as water? It is what makes staiths, yard and bridge decisions look right, but it ends today's direct coal and ore line from North Shields to Sunderland in version 2.
2. Keep North Shields and Sunderland at 4,100 and 5,500, above the market-town band, or shrink them in version 2 and gain room for a third town and a shorter leg to Sunderland?
3. May a company run a railway that is not joined to its first one (the clever network)? I did not check whether trains can be bought for an isolated line.
4. Is one edge junction before 1960 enough, given that the brief asked for north, south and west?
5. The bulk rate: £12 + £4 per km still repays a wagon in about 18 months. Lower it further, or raise wagon upkeep?
6. Blaydon Junction and the Shields Main site need a survey run; the heights at the west edge change from 5 m to 60 m within 400 m.
