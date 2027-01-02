# Norway: the larger fjord map

Date: 2027-01-02. Written from the repository at `~/RailFrontierStudio/rf` (branch `main`), read only. No test, build or server was run. Terrain heights were sampled from `norwayV3Elevation` with seed 140919 through a throwaway bundle outside the repository, so every height marked "measured" is what the generator produces today. Costs use the rates in `rail/planner.ts` and `content/stations.ts`, incomes use `content/tariffs.ts` and the train table in `PLAYABILITY.md`. Amounts are whole NOK. Lengths of lines that do not exist yet are straight distances plus a margin, not planner quotes.

Limits taken from `PLAYABILITY.md`: the terrain stays 16 km square, ten places with 15,000 to 20,000 people, rings of 4 + 3 + 3, no service over 18 km before 1960. `PERFORMANCE.md` did not exist when this was written.

## 1. Concept and sketch map

The 16 km square is already there and three quarters of it are empty. Today's game uses one valley of 7.8 km between Sundvik and Fjellhavn. The same valley continues for another 4.5 km to a head at 260 m that nobody visits, the fjord has 16 km of shore on each side, and south of Sundvik lies a low strand the player never sees. The design fills this square with seven more places and two sites: a hamlet between the existing towns, an upper valley with a dairy hamlet, an ore branch and a fell village, a north shore with a village and the junction to the national railway, and beyond a 200 m headland called Hammeren the regional capital Storvågen with its quay, the waterfall halt and a fishing village across the water. The valley stays the cheap trunk. Hammeren is the obstacle that separates the first ten years from the rest.

Axes: x runs east, z runs south (the Europe importer uses the same convention), so north is up and the south-west corner is x = 0, z = 16000. One character is 267 m wide and 533 m high. The ground symbols are printed from the generator; the side valley, the headland and the saddle are additions of this design.

```
:.~~~~~~~N:^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^   N edge
:.~~~~~~.::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
:.~~~~~~O::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
:.~~~~~~:::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
..~~~~~~:::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
..~~~~~~.s:::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
..~~~~~~S....:::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
:.~~~~~~:.......:::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
:.~~~~~~#:::x.....f:::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
:.~~~~~~~.::::::.G...:::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
::.~~~~~~..:^^^::::...M::::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
::.~~~~~~~W::^^^^^:::...h..:::^^^^^^^^^^^^m^^^^^^^^^^^^^^^^^
^:.~~~~~~~..::^^^^^^^:::.....:::^^^^^^^^::J^^^^^^^^^^^^^^^^^
^:...K..~~~V::^^#^^^^^^^::::..::::^^^^:::^^^^^^^^^^^^^^^^^^^
^:c.~~~~~~~q:^^^^^^^^^^^^^:::::F.::^^::^^^^^^^^^^^^^^^^^^^^^
^::.~~~~~~~~.:^^^^^^^^^^^^^^^::::::::#^^^^^^^^^^^^^^^^^^^^^^
^::.~~~~~~~~b::^^^^^^^^^^^^^^^^::::+:::#^^^^^^^^^^^^^^^^^^^^
^::.~~~~~~~~~.::^^^^^^^^^^^^^^^^^^::::::^^^^^^^^^^^^^^^^^^^^
:::..~~~~~~~~.::^^^^^^^^^^^^^^^^^^^^::::D::::^^^^^^^^^^^^^^^
^^:#.~~~~~~~~~.:^^^^^^^^^^^^^^^^^^^^^^::::o::T:^^^^^^^^^^^^^
^^^::~~~~~~~~~.::^^^^^^^^^^^^^^^^^^^^^^^^::::::^^^^^^^^^^^^^
^^^::~~~~~~~~~.::^^^^^^^^^^^^^^^^^^^^^^^^^^::^^^^^^^^^^^^^^^
^^^:..~~~~~~~~.::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
^^^::.~~~~~~~~.::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
^^^::.~~~~~~~~.::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
^^^^:..~~~~~~~.::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
^^^^::.~~~~~~~.::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
^^^^^:.~~~~~~~~::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
^^^^^:.~~~~~~~~::^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
^^^^^::.~~~~~~~.:^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^   S edge
```

Legend. Ground: `~` fjord, `.` below 140 m, `:` 140 to 520 m, `^` fell above 520 m, `#` cliff belt. Places: `S` Sundvik, `G` Granli, `F` Fjellhavn, `M` Myrvoll, `D` Øvredal, `J` Jernbotn, `T` Tindsetra, `V` Storvågen, `K` Kvitnes, `O` Nordstrand. Sites: `W` Fossen halt at the waterfall, `N` Nordsund junction on the north edge. Works: `f` Granli Forest, `s` Sundvik Sawmill and ore jetty, `o` Øvredal Forest, `m` mine, `q` Storvågen quay and steam sawmill, `b` Strand Forest, `c` Kvitberg quarry. Terrain: `h` Myrbotn hollow, `x` Hammerskaret saddle, `+` junction of the ore branch. The `#` south of Sundvik is Hammeren.

| Place | World x, z (m) | km east, north of SW corner | Height above fjord |
|---|---|---|---|
| Sundvik | 2200, 3200 | 2.2, 12.8 | 28 m (measured) |
| Granli | 4700, 4900 | 4.7, 11.1 | 72 m (measured) |
| Fjellhavn | 8500, 7800 | 8.5, 8.2 | 132 m (measured) |
| Myrvoll | 5890, 5810 | 5.9, 10.2 | 83 m (measured) |
| Øvredal | 10720, 9820 | 10.7, 6.2 | 218 m (measured) |
| Jernbotn | 11200, 6500 | 11.2, 9.5 | 250 m (new side valley; 850 m today) |
| Tindsetra | 12050, 10400 | 12.05, 5.6 | 352 m (measured bench) |
| Storvågen | 3150, 7400 | 3.15, 8.6 | 8 m (strand measured 4 to 14 m; town flat is new) |
| Kvitnes | 1500, 7350 | 1.5, 8.65 | 12 m (new headland; water today) |
| Nordstrand | 2330, 1300 | 2.3, 14.7 | 62 m (bank measured 57 to 77 m) |
| Fossen halt | 2740, 6200 | 2.75, 9.8 | 21 m (measured) |
| Nordsund junction | 2400, 60 | 2.4, 15.95 | 62 m (measured 66 m) |

## 2. The places

Ten places with 16,270 people, and two sites without residents. Level ground is rated against `STATION_MAX_RELIEF_M` of 12 m on a 90 m pad; the figure in brackets is the measured relief in the best direction on today's terrain.

| Place | Type | People 1900 | Growth character | Demands and supplies | Station ground | Neighbours (rail km, height difference) | Decision for the player |
|---|---|---|---|---|---|---|---|
| Sundvik | market town on the fjord | 1,800 | steady; junction of three lines later | lumber and passengers out, timber in; ore jetty from ring 2 | easy (0 m) | Granli 3.0 km, +44 m; Nordstrand 1.9 km, +34 m; Fossen 3.3 km by tunnel | where the three lines meet and how many platform tracks |
| Granli | forest town | 1,250 | steady | timber out, passengers, lumber in | easy (0 m) | Myrvoll 1.5 km, +11 m | none new; it is the first line |
| Fjellhavn | market town | 3,200 | blooms with the upper valley behind it | passengers, mail, lumber in, fish in | easy (0 m) | Myrvoll 3.3 km, −49 m; branch junction 1.2 km, +35 m | hub for two upper lines, or through trains only |
| Myrvoll | hamlet | 320 | slow | passengers, milk by quest | easy (1.9 m) | on the existing line | stop or pass: a halt costs 25,000 and 0.47 day per train |
| Øvredal | dairy hamlet | 380 | slow, doubles when served | passengers, mail; second forest beside it | easy (2.8 m) | Fjellhavn 2.8 km, +86 m (2.9 % mean) | end the valley line here or carry on to the fell |
| Jernbotn | mine settlement | 700 | stagnates without rail, triples with it | ore out, pit props (timber) and lumber in, miners as passengers | needs earthworks in the new valley | branch junction 2.8 km, +83 m (3 %) | the branch: local class only, loaded trains run downhill |
| Tindsetra | fell village with an inn | 520 | slow; tourist weight in summer | passengers, mail, lumber in | only on a terrace (8 m; 14.8 m at the first spot tried) | Øvredal 3.4 km at 4 % or 5.4 km at 2.5 %, +134 m | steep and short or gentle and long, or wait for the 1922 electric |
| Storvågen | regional capital and harbour | 6,500 | blooms; the far goal | passengers, mail, lumber in and out by ship, ore and stone out by ship | only on the strand (6.3 m); the town flat 150 m inland has 14.6 m today and must be made | Fossen 1.2 km, level; Sundvik 4.5 km by tunnel or 8.8 km over the saddle | how to pass Hammeren, and a large first loan |
| Kvitnes | fishing village on a headland | 900 | slow without a bridge | fish and stone out, passengers | only on a terrace (3.4 m on the old shore) | Storvågen 1.7 km, 820 m of it water | ferry landing at 40 % for nothing, or a bridge for 1.6 M |
| Nordstrand | village on the north bank | 700 | moderate | passengers, mail | needs earthworks (8.2 m) | Sundvik 1.9 km, +34 m; Nordsund 1.3 km, level | stop the through trains here or not |
| Fossen | tourist halt, Hotel Fossen | 0 | pull of a town of 1,600 in summer | about 60 visitors a day (quest N05) | needs earthworks (5.7 m) | Storvågen 1.2 km | one halt; the quest pays for it |
| Nordsund | junction at the map edge | 0 | grows with the national timetable | through passengers, a buyer for ore, fish and lumber | needs earthworks (4.8 m) | Sundvik 3.2 km | how much track capacity to sell to trains that are not the player's |

Where this misses the playability limits, and why:

- Ring 1 is 7.8 km long, not 6. The three towns exist and stay where they are.
- Granli has 1,250 people, 50 above the village band. It is counted as the third market town.
- Myrvoll, Nordstrand and Fossen are closer than 2.5 km to a neighbour. All three are stop-or-pass places on a line that would be built anyway.
- Storvågen to Tindsetra is 18.5 km by the shortest route, 0.5 km over the limit. Tindsetra trades with Fjellhavn (8 km) and should have no direct train to the capital before 1960.
- If the player crosses Hammeren over the saddle, Storvågen to Jernbotn is 20.6 km. That is intended: the cheap crossing keeps the ore at the Sundvik jetty.

## 3. Works and chains

Existing: Granli Forest (20 timber a day) and Sundvik Sawmill (10 timber into 7 lumber per half day). Added, with the ring in which they appear:

| Works | Where | Ring | Recipe | Status in code |
|---|---|---|---|---|
| Øvredal Forest | 11350, 10350 | 2 | 20 timber a day | existing `forest` |
| Jernbotn mine | 11450, 6250 | 2 | 4 timber in, 20 ore out per day | new recipe; `iron-mine` with a timber input |
| Sundvik ore jetty | 2050, 3300 | 2 | buys 20 ore a day | new sink, built like `freight-port` with one input |
| Storvågen quay | 2950, 7700 | 3 | buys lumber, ore and stone; a ship every 40 days (N13) | new sink; needs "any input" where `freight-port` needs all |
| Storvågen steam sawmill | beside the quay | 3 | as Sundvik | existing `sawmill` |
| Strand Forest | 3450, 8800 | 3 | 20 timber a day | existing `forest` |
| Kvitberg quarry | 750, 7700 | 3 | 20 stone a day, carried as `materials` | recipe new, siding spec `quarry` exists |
| Kvitnes fish landing | on the headland | 3 | 12 fish a day | new cargo `fish`, the only new kind |

Buyers. Timber has three: the Sundvik sawmill, the mine (pit props, up the valley and away from the sawmill, so Granli becomes the middle of two opposite flows) and the Storvågen sawmill. Lumber has the towns and the quay, which pays per sailing and competes with town building for the same planks. Ore goes to the jetty in ring 2 (11.8 km, 113 a unit) and in ring 3 to the quay (16.3 km, 144 a unit) or the edge junction. Fish goes to Fjellhavn and Nordsund and should lose its premium after six days in a wagon. Stone only goes to the quay until cement exists.

Material supply follows the rule of one producer per 5,000 served people: 14 lumber a day for 6,570 people in ring 1, 21 with the sawmill expansion of `EXPANSION_DESIGN.md` in ring 2, 35 to 42 with the second sawmill in ring 3, against about 40 a day of use at full size. Planks stay a little short throughout, and export makes it worse by choice.

The Norwegian freight wagon carries only timber and lumber today. It needs ore, stone and fish capacity, or an ore wagon.

## 4. Terrain as content

The valley line. Sundvik to Fjellhavn climbs 104 m in 7.8 km on a floor that is level across for about 100 m either side of the axis (measured 8 m of rise at 100 m, 25 m at 250 m). The north shore to Nordsund is the second cheap line once the bank is made (section 8).

One trap in the cheap valley already exists. At 6600, 6360 the floor drops to 4 m, a hollow 90 m deep and 1.2 km across where the tributary trench of the generator crosses the valley. I call it Myrbotn. A line across the bottom is the shortest and lies where the flood event N8 wants a victim; a line around the rim at 80 m is about 500 m longer.

The gradient decision comes twice. The upper valley from Fjellhavn to its head rises 128 m in 4.46 km, a mean of 2.87 %. A local line (4 %) follows the floor. A regional line (3 %) has no slack, and a main line (2.25 %) needs 1.2 km of extra length in curves. The larger case is Hammeren. Between Sundvik and the southern strand the shore rises to 199 m within 20 m of the water (measured at z = 4400) and is higher inland. Three answers:

| Route | Length Sundvik to Fossen | Rough cost | What it costs in play |
|---|---|---|---|
| Hammer tunnel, 1.5 km at 15 to 30 m, cover up to 180 m | 3.3 km | 5.6 M (tunnel 1,800 a metre plus 15 per metre of cover) | nothing afterwards; level, fast, free of rockfall and snow |
| Cliff-foot viaduct, 1.8 km over water | 3.4 km | 3.2 M | rockfall from the cliff above, salt and storm |
| Over Hammerskaret, a saddle cut to 120 m one kilometre inland | 7.6 km at 2.5 %, 4.8 km at 4 % | 1.75 M or 1.1 M | 4.3 km and three days more per trip; at 4 % heavy trains crawl |

The saddle does not exist today. Without it the surface route would need 15 km of loops, and the choice would shrink to tunnel or viaduct.

The fjord gap. Opposite Storvågen the fjord is 2.0 km wide (measured). A headland added from the west shore leaves 820 m. Before a bridge, a ferry landing rule applies: a station within 400 m of the landing on the Storvågen side serves Kvitnes at 40 % of its passengers and mail and none of its freight. The bridge with approaches costs about 1.6 M at a deck height of 8 m and brings fish, stone and the other 60 %. Quest N12 belongs here.

The branch. Jernbotn, 2.8 km up a side valley at 3 %, entered through a gorge in the cliff belt on the north-east side of the upper valley. Ore alone nets about 41,000 per 30 days to the jetty.

The map edge. Nordsund, 3.2 km north of Sundvik. Through traffic runs between the national line and the steamer at Storvågen, 7.7 km over the player's track through Sundvik junction and across Hammeren. It pays a fee per train and takes paths the player's own trains want.

Exposed places for the events: snowdrift at Tindsetra and on the ramp above Øvredal; rockfall under the three cliff belts (upper valley, viaduct, quarry); flood in Myrbotn and on the Storvågen strand.

## 5. Rings

Every place is on the map from the first day with name, type and population, greyed where the company has no concession. Demand, adviser offers and goals count only conceded or served places. In free play everything is open.

| Ring | Places and works | Trigger | What the player does there |
|---|---|---|---|
| 1 | Sundvik, Granli, Fjellhavn, forest, sawmill. Myrvoll is conceded but the adviser first names it when two towns are joined | start | today's first hour, unchanged |
| 2, the upper valley | Øvredal, Jernbotn, Tindsetra, Øvredal Forest, ore jetty | rank 2, or all three towns connected | first freight chain with a choice of buyer, first branch, first steep line |
| 3, the fjord | Storvågen, Kvitnes, Nordstrand, Fossen, Nordsund, quay, second sawmill, Strand Forest, quarry | rank 3; the county's Hammeren commission is offered at the same time | the large loan, the crossing, through traffic |

The southern half of the square stays empty. It is the reserve for the years after 1960, when the diesel covers 2.2 km a day: a south-edge junction 8.6 km beyond Storvågen along a strand that is measured and buildable.

## 6. Growth without rail

Unserved rates and caps are those of `PLAYABILITY.md`: hamlets 0.7 % per 360 days up to 1.25 times the start, villages and market towns 1.1 % up to 1.3 times, the capital 1.4 % up to 1.4 times. The connected column is a proposal that needs a building plan per type and a cap on served natural growth: 2 times the start for hamlets and the capital, 2.2 for market towns, 2.5 for villages, 3 for the mine settlement.

| Place | 1900 | Unserved 1910 | 1920 | 1940 | Served 1910 | 1920 | 1940 | Verdict |
|---|---|---|---|---|---|---|---|---|
| Sundvik | 1,800 | 2,010 | 2,240 | 2,340 | 2,900 | 3,600 | 3,960 | grows |
| Granli | 1,250 | 1,395 | 1,555 | 1,625 | 2,000 | 2,500 | 2,750 | grows |
| Fjellhavn | 3,200 | 3,570 | 3,985 | 4,160 | 5,000 | 6,400 | 7,040 | blooms |
| Myrvoll | 320 | 343 | 368 | 400 | 450 | 560 | 640 | stagnates |
| Øvredal | 380 | 407 | 437 | 475 | 530 | 670 | 760 | stagnates |
| Jernbotn | 700 | 700 | 700 | 700 | 1,200 | 1,700 | 2,100 | stands still, then blooms |
| Tindsetra | 520 | 580 | 647 | 676 | 800 | 1,050 | 1,300 | slow |
| Storvågen | 6,500 | 7,470 | 8,585 | 9,100 | 9,400 | 11,700 | 13,000 | blooms either way |
| Kvitnes | 900 | 1,004 | 1,120 | 1,170 | 1,400 | 1,900 | 2,250 | grows; ferry landing alone gives about half the served gain |
| Nordstrand | 700 | 781 | 871 | 910 | 1,100 | 1,450 | 1,750 | grows |

Jernbotn departs from the paper's rule on purpose: a mine that cannot ship does not hire. Hamlets lose people from 1960 whether served or not.

## 7. Three networks

Unit figures: ground track 170 to 260 a metre, a halt 25,000, a small station 45,000, a city station 135,000, a passenger train 180,000, an ore train with five wagons 240,000. A full passenger train nets 20,000 to 30,000 per 30 days. Today's finished valley cost 2.4 M with four trains and earns 100,000 to 125,000 per 30 days (both from `BALANCE_REVIEW.md`).

| | Cautious: the valley company | Ambitious: everything | Clever: staged |
|---|---|---|---|
| Builds | ring 1, Myrvoll halt, Øvredal, the Jernbotn branch, ore to the jetty | all of it: Hammer tunnel, Storvågen, Kvitnes bridge, north shore, Tindsetra at 2.5 % | the valley company, then over Hammerskaret at 2.5 %, the ferry landing, the north shore; tunnel later |
| Length | 13.4 km | 28.2 km | 25.4 km |
| Rough cost | 4.45 M | 16.3 M | 8.6 M |
| Trains | 5 passenger, 2 ore | about 14 passenger, 5 freight | about 11 passenger, 3 freight |
| Earns per 30 days | about 175,000 (5.3 P₀) | about 400,000 (12 P₀) | about 310,000 (9.4 P₀) |
| Money | fits the 5.0 M opening capital with no loan | needs about 11 M of credit and profit over ten years | one loan of 2 to 3 M |
| Weakness | stops at the R4 gate; the capital stays grey | thin cover in the tunnel years; a bad winter hurts | ore cannot reach the quay in one period; N25 (the tunnel) is the later fix |

The incomes assume that a line holds the trains listed. Today's whole-section reservation does not allow fourteen trains on this network, which is the capacity condition of `PLAYABILITY.md`.

## 8. What generator and region definition must learn

A new generator, `norway-v4`, computed as V3 plus authored landforms, with the same seed, 16 km and 25 m cells. Inside a core it returns V3 unchanged: within 450 m of the line Sundvik, Granli, Fjellhavn and within 200 m of the watercourse. A test compares the core cell by cell. The landforms use the primitives V2 and V3 already have:

1. A second valley polyline, Jerndalen: 9400, 8600 (167 m), 10300, 7500 (208 m), 11200, 6500 (250 m), cut through the cliff belt.
2. Settlement flats for seven places, with a radius by type (today 90 to 340 m for all). Storvågen needs the largest and a small delta; Tindsetra and Nordstrand need a bench.
3. The Hammerskaret notch: the hump near 3300, 4700 lowered from about 200 m to 120 m.
4. The north bank: the hump at z = 1900 to 2900 (190 m at the shore) planed to the 60 m bank that exists further north.
5. The Kvitnes headland. This raises land out of water, so the rule "below zero stays seabed" gets one authored exception and `waterCrossSection` must report it.
6. Mask overrides: pasture at Tindsetra, bog in Myrbotn.

The region definition needs a `places` list with type (capital, market town, village, hamlet, works settlement, tourist halt, edge junction), ring, start population, growth plan, an attraction weight for sites without residents and an optional ferry landing; a ring table with triggers; works with a ring; and edge junctions. `towns` today has only id, name, position and population. The station finder should receive a height band for shore places (`suggestedStationSite` already takes `level`), or it proposes the slope behind the strand.

Fixed or seeded. All ten places and both sites are fixed, because their ground is authored. The company seed may choose among two or three candidate spots for Myrvoll, the three new forests and the quarry.

Saves and fingerprint. V3 stays registered beside V2, as V2 is today, and campaign version 3 keeps its three towns. A V3 world definition is untouched, so its cache key and fingerprint do not change. New careers start on campaign version 4. An old save may be offered the new map if every edge, station pad and works of it lies on cells where V4 equals V3; a save with track on Hammeren or in the upper valley simply stays on V3. New places take fresh ids above `nextEntityId`. Because they start unconceded, they must not enter the demand split, or the upgrade cuts the first line's income by two thirds.

Three quests need correcting against the terrain. N05: the lip of the falls is at 300 m behind a 660 m ridge and cannot be reached; the foot can, from the south only. N12: the Sundvik narrows are 1.6 km wide, not 700 m. N13: Fjellhavn lies 6 km inland at 132 m and cannot have a quay.

## 9. Art needs

Reusable from the packs: `norway-fishing-harbour-1900-1`, `shared-harbour-quay-1900-1`, `shared-harbour-crane-1900`, `shared-ship-coaster-1900`, `norway-steam-launch`, `shared-fishing-boat-1900`, `shared-fish-crates`, `norway-rowing-boat` (the ferry), `norway-cooperative-1900-1` and `shared-farmstead-1900-1` (Øvredal, Myrvoll), `norway-forestry-1900-1`, both sawmills, `shared-goods-shed-1900-1`, `shared-stockpile-bulk`, `rhine-quarry-1900-1` and `tyne-mine` or `rhine-mine-1900-1` as a base for re-skins, the reindeer and sheep for the fell, and all Norwegian houses, stations, bridge span and tunnel portal.

New models:

1. Hotel Fossen, a wooden hotel with verandas.
2. A stave-church-like landmark for Fjellhavn or Øvredal, so the upper valley is recognisable from afar.
3. Fishing huts on stilts with drying racks for Kvitnes.
4. A Norwegian mine head with ore bins, and an ore wagon.
5. A mountain inn and two or three turf-roofed sæter huts for Tindsetra.
6. Town buildings for the capital: a three-storey wharf warehouse row and a stone public building. Storvågen should not look like a large Granli.
7. A snow shed and a snow fence segment (the events paper asks for the shed as well).
8. A masonry viaduct span for the cliff foot, if the steel span looks wrong over rock.
9. A small ferry landing with a waiting hut, and a lighthouse or beacon on the Kvitnes point (`tyne-lighthouse` may do as a base).

## Open questions

1. North: is z south in Norway as in the Europe maps? The sketch assumes it.
2. Is the capital behind Hammeren right, or should ring 3 be reachable without a structure of 1.75 M or more? The alternative is a capital on the north bank, which is cheaper and much duller.
3. May V4 raise land out of the fjord for the headland, or should Kvitnes stay 2.0 km away with a bridge of about 3.8 M as a late megaproject?
4. Isolated networks: can a company run trains on the south strand before Hammeren is crossed? If so, the viaduct and tunnel become a choice of when as well as how.
5. Recipes consume all inputs together. Does the quay get an "any input" rule, or three separate buyers on one site?
6. Fish as a new cargo with a freshness rule, or as mail-like express goods in coaches?
7. Jernbotn without growth while unserved: accepted as an exception to the growth rule?
8. None of the lengths for new lines has been through the planner. The Hammerskaret line, the gorge into Jerndalen and the Tindsetra ramp should be quoted before numbers go into quests.
