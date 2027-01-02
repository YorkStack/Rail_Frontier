# Larger maps and more places: critic's review

Date: 2027-01-02. Read only: no test, build or server was run, no code changed. I read `PLAYABILITY.md`, the three map papers, `BUILD_PLAN.md` and the code the arguments rest on (`simulation/demand.ts`, `coverage.ts`, `transfer.ts`, `trains.ts`, `content/town-growth.ts`, `tariffs.ts`, `stations.ts`, `engineering-rules.ts`, `rail/planner.ts`, `rendering/town/town-scene.ts`, `rendering/traffic/traffic-renderer.ts`, `content/europe.ts`). `PERFORMANCE.md` did not exist when I finished, so section 6 is my own reading of the code and not a measurement. Three things I could not verify: the depth of the Norwegian fjord bed, the triangle count of the simplified house models, and how many trains a single line with bought loops holds.

## Verdict on the owner's question

Larger maps lose: a train covers 1.3 km a day, so more distance adds waiting, planner failures and empty queues, and it adds no decisions. Denser maps gain, but only about seven or eight places per map earn their keep, and only after the demand rule stops splitting travellers over places no train reaches. Frame rate is not the limit, because houses are instanced per model across the whole map; the limits are the amount of new rules, new terrain and new art the three papers ask for, which is several times what one lead and two programmer agents can ship.

## 1. Place by place

The papers were written in parallel and each designer filled the quota of ten to twelve. About a third of the places are filler: they repeat a question the map already asks, or they exist to carry a rule nobody has built.

### Norway

| Place | Ruling | Reason |
|---|---|---|
| Sundvik, Granli, Fjellhavn | keep | today's game |
| Myrvoll | move | At 5890, 5810 it lies 1,498 m in a straight line from Granli. A town station covers 1,500 m (`stations.ts`), so Granli's station can serve it for nothing and the stop-or-pass question disappears. Put it halfway between Granli and Fjellhavn, at least 2.5 km from both |
| Øvredal | keep, enlarge | Merge Tindsetra into it: one village of about 700 with the second forest |
| Tindsetra | cut | 520 people up a 134 m ramp send 13 passengers a day. It repeats the gradient question Jernbotn and the upper valley already ask and needs a terrace, an inn and sæter huts |
| Jernbotn | keep, move | It is the reason ring 2 exists (ore nets about 41,000 per 30 days). But it stands on ground that is 850 m high today. Put the mine at the head of the existing valley, which the paper itself measured at 260 m and says nobody visits. That removes the largest authored landform |
| Storvågen | keep | the far goal; needs one authored flat |
| Kvitnes | cut | 900 people who need land raised out of the fjord, a ferry rule, a new cargo with a freshness rule, fishing huts, a beacon and a 1.6 M bridge. A deck at 8 m across the whole fjord also shuts either the Sundvik ore jetty or the Storvågen quay off from the sea, depending on which end is open water. The paper does not say |
| Nordstrand, Nordsund | postpone | Nordstrand only makes sense as a stop on the way to the junction, and the junction sells train paths the game cannot yet ration |
| Fossen halt | postpone | 1.2 km from the capital, needs earthworks, a hotel model and the attraction weight in the demand formula |

That leaves seven places with about 14,000 people: three market towns, a hamlet, a village, a mine settlement and the capital.

The engineering problem is Hammeren, and as priced it is not a choice. The rates are right (`planner.ts`: ground 120 a metre, bridge 1,200, tunnel 1,800, plus 15 per metre of cover or clearance), so the tunnel at 5.6 M and the saddle line at 1.1 to 1.75 M stand. But fares are paid on the distance a lot has travelled (`trains.ts` adds every metre to `lot.distanceM`, `transfer.ts` pays on it). Sundvik to Storvågen pays 56 NOK through the tunnel (4.5 km) and 90 over the saddle (8.8 km). The extra 4.3 km cost 284 NOK per train, under 5 NOK a passenger. A full train nets about the same on either route (the table in `PLAYABILITY.md`), so the saddle needs more trains and each of them is profitable. Interest on the 3.85 M difference is about 19,000 per 30 days, one train's profit. The tunnel loses on building cost and on income. It pays only if train paths over the saddle are scarce, which needs the capacity mechanic. The viaduct is dominated by the saddle as well, and its 3.2 M depends on a seabed depth nobody looked up: the quote charges 15 NOK per metre for every metre between rail and fjord bed. Cut the viaduct. Keep saddle and tunnel, and fix the fare basis (change 3 below).

### Middle Rhine

| Place | Ruling | Reason |
|---|---|---|
| Boppard, St. Goar, Bacharach | keep | today's game |
| Oberwesel | keep, ring 1 | A market town of 2,300 cannot be grey on the track between two ring 1 towns. The paper's own rule (served counts) means every player stops there on day one |
| Hirzenach | keep | the halt question; accept the 8.5 km leg |
| Bad Salzig | no | a thirteenth site to mend a spacing rule |
| Steeg | keep | the one branch with a gradient price |
| Engehöll | merge | A second 2 km side valley with 450 people is Steeg again. Keep the slate pit as a works within reach of Oberwesel, without residents |
| St. Goarshausen | keep, test first | 43 ha against Boppard's 90. Run `townPlotPlan` before anything else is drawn on the right bank |
| Kaub | cut | 8.5 km of rock from the capital, reached by a 5.7 km stub or its own 6.5 M bridge, for 1,100 people |
| Niederheimbach, Bingerbrück | postpone | a 250-person halt on the way to an edge rule that does not exist |
| Loreley halt | postpone | needs the attraction weight and a 400 m tunnel for a stop 1.7 km from the capital |

Seven places again. The bridge fails the "real choice" test three ways. At today's rate a 300 m Rhine bridge costs 0.36 M, so the paper invents a navigable class at 15,000 a metre, 12.5 times the code rate, to reach 6.2 M. The diet then pays 6 M, so the narrows bridge costs the player 0.2 M. The town bridge costs 12 M and, because fares follow distance at 42 Mark per km, earns 62 Mark per passenger where the narrows detour earns 259. It is twice the price for a quarter of the income. And the ferry's cap of 60 passengers a day is about what five trains can carry away from St. Goar on a 15 km line, so the cap does not bind until the trunk holds more trains than it can today. The sequence is forced: ferry, then the narrows with the grant. To make it a choice: two sites, a class rate near 8,000 to 10,000 a metre, a grant of half the bridge chosen, a ferry cap near 25 a day, and the fare fix.

### Tyne and Wear

| Place | Ruling | Reason |
|---|---|---|
| Newcastle, North Shields | keep | today's first line |
| Wallsend | keep | halves the 10.8 km leg |
| Cullercoats and Whitley Sands | merge | one fishing village with the sands, 2.9 km from North Shields. The separate halt 1.7 km further exists only for the attraction rule |
| Sunderland | keep, ring 2 | "Open in ring 1 but needs a river crossing and about £5 M" is not ring 1. Say so on the map |
| Jarrow | keep | the most interesting place in the three papers: quay, staith, yard |
| Boldon | keep | pit and junction |
| Heworth | cut | 250 people and a quarry in ring 3; put the quarry within reach of Boldon |
| Ravensfell | keep | the gradient problem |
| Blaydon Junction | postpone | as the other edges |

Eight places. The memorable problem is Ravensfell, not the bridge: the paper's own arithmetic shows the high bridge (£1.5 M) is £0.7 M cheaper than the low detour and 3.1 km shorter, so nobody hesitates in ring 2. The low bridge only wins once ring 3 gives the riverside line a second job. That is sequencing, and it is fine, but do not sell it as the map's decision.

### Role mix

All three have one capital, enough market towns and a works settlement. All three have too many places under 500 people. With square-root weighting, a hamlet of 300 pulls 30 % of what a town of 3,200 pulls, so every hamlet in the split taxes the trunk. One hamlet per map teaches stop-or-pass. A second adds a label.

## 2. The first hour

Ring 1 must stay bit for bit what it is today in Norway and on the Tyne north bank. Even a hamlet breaks that: under today's formula Myrvoll would take about 17 % of Sundvik's travellers (weights 12.3 against 27.2 for Granli and 31.8 for Fjellhavn) before any train stops there. So no place beyond today's three towns may enter the split until a station covers it.

Greyed places from day one: the planner's argument holds for the capital and fails for the rest. Ten labels and up to thirteen works on a map where critics found nine overlapping is noise. Show conceded places, the next ring greyed, and the capital always. Hide works and edge tabs of locked rings.

Rhine: move the opening. St. Goar, Oberwesel and Bacharach are 5.5 and 6.5 km apart, with the works among them. The veteran waited about 95 days for the first ticket on the 15 km line to Boppard. Boppard and Hirzenach become ring 2. This changes the pinned first-line test and is the owner's call; version 1 saves are untouched because version 2 is a new campaign.

Tyne: drawing the rivers is correct and expensive. It needs generator version 2, ends the ring 1 steel chain, moves the oil terminal and the ore mine, and adds two recipes. Do it, but last of the three, and not before the freight rebalance of slice 2 has settled what a coal train earns. Until then the Tyne keeps version 1.

## 3. Consistency

- Population at the start agrees (16,270, 18,200, 18,950). Served sizes do not: by 1940 the tables sum to about 35,600 in Norway, 32,300 on the Rhine and 53,600 on the Tyne. Newcastle alone reaches 18,600. At 2.5 % that is 1,340 travellers a day on a map whose trains each offer about ten seats a day.
- Served caps: `PLAYABILITY.md` asks for one and gives no number. Norway uses 2 to 3 times the start, the Rhine uses hand-set sizes by hectares, the Tyne uses 2 to 4 times with a pit output rule and a decline after closure. The Tyne targets also ignore that a building holds 20 people and the plan caps at 90 buildings. One table is needed. I would take twice the start for every type and leave pit closures to the events design.
- Ring triggers: Norway says rank 2 or all three towns connected, the Rhine says rank 2, the Tyne says rank 2 or free play, the playability paper says rank 2 or a commission. Take Norway's. Rings must also exist in free play, opened by connections, or free play gets the diluted demand the whole exercise is meant to avoid.
- Ring 3 and region 2 both open at rank 3. The player gets two large things at once and the second region will win. Decide which comes first.
- Edge junctions are three different mechanics: a fee per foreign train that takes paths (Norway), a town of 8,000 without residents at half fare (Rhine), a town of 3,000 that buys coal and sends a transit train every six days (Tyne). Foreign trains on the player's track is a train-control feature in a game without signals. If an edge ever ships, it is a station-like site with a weight and a buy list, and the same on all maps.
- New cargo: fish with a freshness rule in Norway, produce and food on the Rhine with wine relabelled as food, none on the Tyne but two new recipe types with ships and launches. No new cargo kind belongs in the map slice. Ore already exists.
- Bridges over water: standard rate plus a partial-catchment ferry rule in Norway, a new price class on the Rhine, standard rate plus 24 m clearance on the Tyne. One navigable class with one rate and one clearance.
- Catchment across water: the Rhine forbids it (rightly: St. Goar and St. Goarshausen are 0.71 km apart and `townCoverage` is a plain radius), Norway invents 40 % cover across 820 m. One rule: catchment stops at navigable water. A ferry is a bought exception with a daily cap.
- Isolated networks: the Tyne's "clever" network and Norway's question 4 depend on them, and the Rhine adds a ferry fee for rolling stock. The code seems to allow them already: buying a train only requires track at the station (`application/trains.ts`), and a route only requires its own stops to be connected. Nobody has tested it. Test it, allow it, drop the ferry fee.

## 4. Hidden costs, dearest first

1. Capacity: placed loops and trains following each other. Its own slice. Unavoidable for any ring that needs more than about seven trains on one line, so for every capital.
2. Transfers at junctions. Avoidable: show per destination whether a direct train exists.
3. Tyne generator version 2 with carved rivers, resited works, two recipes, a navigable reach. Avoidable for now.
4. Norway's authored ground as written: a side valley cut through a cliff belt, seven flats, the saddle, a planed north bank, a headland raised from water (which breaks the rule that sea stays sea), mask overrides. With the cuts in section 1 this shrinks to the saddle and the Storvågen flat.
5. Art. The three lists come to roughly 40 to 45 new models: about 15 for Norway (hotel, church, stilt huts, mine head, ore wagon, inn, sæter huts, warehouse row, public building, snow shed, snow fence, viaduct span, ferry landing, beacon), about 13 for the Rhine, about 15 for the Tyne including a hull in three states. `HANDOFF.md` records 559 Higgsfield credits and the licence has not been reviewed. With the cuts it is about twelve, most of them re-skins in Blender: mine head and ore wagon, two capital buildings per region, the vintner's house, a ferry landing with boat, one long span, the miners' row.
6. The demand rewrite. Small in code, large in consequences: every pinned first-line figure, the adviser, the bank and all gates rest on it. Unavoidable, and first.
7. Place types with a building plan each and a cap on served growth. `townPlan` is keyed by biome today. Unavoidable.
8. Region definitions with places, rings and fixed works sites, campaign version 2 or 4 beside the old one, and a save step. Unavoidable. On the Rhine this includes freezing the three river guide points and giving each works a town id, as the paper found.
9. Tests: terrain equality in the core, the P₀ pin per region, deterministic growth, ring state in saves. Unavoidable.
10. Text in two languages for place types, ring states, concession messages and the new cards. I estimate 60 to 100 strings. Unavoidable, cheap.
11. Ferries, edge junctions, attraction weights, flood and rockfall bands in the planner, workings zones. All avoidable in this slice; the last three belong to the events work.

## 5. Growth without rail

The playability paper proves that the rule changes no decision: waiting costs 25,000 per 30 days and saves at most 4,700. For the capital the question does not even arise, because the player cannot reach it. What happens there instead is that a slow player finds a larger prize than a fast one, and every forecast for the capital line depends on the arrival date, which makes pinned tests harder.

The effect is also far smaller than the tables suggest. The rates are per 360 economic days, and the paper's own session of 1,500 economic days is four such years. By the time ring 3 opens, around day 600 to 1,000, Storvågen has grown 2 to 4 %. The 1940 column is 14,400 economic days away, 240 hours at normal speed.

So it is atmosphere, and worth about a day of work. Cheapest version: an unserved place opens one building site at a fixed interval set by its type, built at cart pace, 20 residents when the roof is on, up to 1.25 times the start. Three constants, with no accumulator, era factor or per-type cap, and without the Jernbotn exception or the pit-closure decline. Change the first-service bonus to "never served before". The cap on served growth is a separate bug fix and must ship regardless: natural growth at 15 per 100,000 per day compounds without limit today.

## 6. Performance risk as designed

- Houses. `TownScene` is one object for all towns. It batches houses per model in one instanced mesh with a near and a far level, so ten places with the existing house set add almost no draw calls. Triangles grow with the count, and because one batch spans the map nothing is culled per town: every house is submitted every frame, far ones at the simple level. The Rhine paper's 370 rising to 620 houses and the Tyne's 490 to 810 on today's plan (about 190 to 400 on its per-type plan) are probably affordable, but only a measurement can say, and the fjord's planar reflection draws the scene a second time. Norway has the largest relative jump, from 45 houses at the start to about 230.
- New models are the draw-call risk. Each adds a batch per level, in the colour, shadow and reflection passes. Forty models against a budget of 300 calls matters more than 600 houses.
- Building sites: up to four active per place, so 40 to 48 across a map against 12 today. I did not check whether site props are instanced.
- Street traffic runs for one town at a time, the one nearest the camera target. It does not scale with places.
- Labels: up to 12 places plus 10 to 13 works. This is the item players will notice first.
- Planner: legs under 5 km cost what they cost today. The risk is the structures: a bridge at +35 m between two tunnels at the narrows, the gorge into a side valley, a winding ramp at Ravensfell. These are the cases that already return "no buildable route", and an alignment is capped at 128 points. Every such line must be quoted by the planner before a quest names a price. None has been.
- Simulation: `generateDailyDemand` filters the whole list once per pair. Twelve places give 132 pairs over up to 924 entries, harmless in play and slow in a 3,600-day bot run. The keyed map is twenty lines. The adviser ranks every pair and should stop at three offers.
- World generation and save size: negligible for Norway and the Rhine. Plots for seven more places add to the "town plots" step, and the Tyne adds a siding survey per fixed works.

## 7. The smaller first step

Norway first. It has the shortest legs, its terrain is procedural and can be changed, the career starts there (slice 1), and the beginner problems were measured there.

Step zero is a measurement: how many trains does the 13 km valley hold with loops bought by the button? If it holds seven, rings 1 and 2 ship without the capacity mechanic.

Slice 4a, the dense valley: six playable places (Sundvik, Granli, Fjellhavn, Myrvoll moved, Øvredal enlarged, the mine at the valley head) and Storvågen visible and grey. Engine changes:

1. Demand: today's three towns stay in the split as now; every other place joins only when a station covers it. Keyed demand map. A test that pins the first line's income to today's figure.
2. Three place types (hamlet, market town, capital) with a building plan each, and a served cap of twice the start.
3. Rings as company state, opened by connection or by rank, with greyed labels as in section 2.
4. The fixed-interval growth site.
5. `norway-v4` as V3 plus the Storvågen flat and the saddle, with the core-equality test. Campaign version 4 beside version 3.
6. Ore in the Norwegian freight wagon, the mine recipe, the jetty as a buyer.
7. The town card shows for each destination whether a direct train runs.

Blind test with fresh players, two questions: did they find the second station as fast as before, and which place do they want to reach next and why.

Slice 4b: the capacity mechanic, then Storvågen with the saddle or the tunnel and the fare fix. Then the Rhine with the moved opening, then the Tyne.

Postponed: edge junctions, ferries, tourist halts, fish, wine, the shipyard, floods and rockfall in the planner, seeded candidate sites, everything after 1960.

## 8. Ten changes, in order

1. Ship the demand rule before any place, with today's first-line income pinned per region.
2. Cut to seven or eight places per map as in section 1. One hamlet each.
3. Stop paying for detours: pay on the distance travelled up to a ceiling tied to the straight distance between the two stations, or the long cheap route beats every tunnel and bridge in all three papers.
4. Split slice 4: the dense valley first, the capital only after the capacity mechanic.
5. One rule set for all maps: ring triggers, served caps, place types, navigable bridge class, catchment at water, isolated networks.
6. Norway: move Myrvoll out of Granli's catchment, put the mine on existing ground, cut Kvitnes, Tindsetra and the viaduct.
7. Rhine: open at St. Goar, Oberwesel and Bacharach; two bridge sites; a grant of half; test the capital's 43 ha first.
8. Tyne: keep version 1 until the freight rebalance is in; then rivers, Sunderland in ring 2, Whitley Sands merged into Cullercoats.
9. Growth without rail in its cheapest form, and the cap on served growth as a bug fix now.
10. Art to about twelve models, no new cargo kinds, and a planner quote for every line before a quest or a table names its price.

## Decisions only the owner can take

1. May the Rhine's opening line move to St. Goar, Oberwesel and Bacharach, which replaces a pinned test?
2. May the Tyne's rivers become water in a version 2, ending today's first freight chain, and may that wait until after the freight rebalance?
3. Should fares stop rewarding detours? It lowers income on every winding line, about 16 % on today's first Rhine line if the ceiling were the straight distance itself.
4. Is slice 4 allowed to split, so that the capital of each map arrives only with the capacity mechanic?
5. May Norway's generator author ground (the saddle and one town flat), and is raising land out of the fjord ruled out for good?
6. How many Higgsfield credits may this slice spend, and who reviews the licence before a generated model ships?
7. Rings in free play: opened by connections, or everything open as decided for regions?
8. At rank 3, which opens first: ring 3 at home or the second region?
9. Are unconnected second networks an official feature?
