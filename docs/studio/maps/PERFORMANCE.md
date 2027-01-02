# Larger maps and more places: what they cost

Written 2027-01-02 against `main` at `7928f1b`. Question from the owner: if a map gets 8 to 12 places instead of three towns, and places grow slowly without a railway, does the game lose performance, and how much?

Short answer. More places on today's terrain cost little per frame and a lot per click. The frame budget on the M2 Pro is not the first thing to break. What breaks first is the work the game redoes as a whole whenever something changes (terrain mesh, forest, streets of every town), then the 300 draw calls in the wide view once the network has many trains, then the 2.0 M triangles as soon as the heightfield grows. A larger heightfield at the same cell size is not affordable with today's code. A larger area at a coarser cell size is.

## Basis

Budget: 16.8 ms frame p95 on an M2 Pro at 1440×900, 300 draw calls and 2.0 M triangles in the main pass, 60 calls and 0.8 M triangles in the reflection, tiers low, medium and high.

No new browser baseline was taken for this document. The machine lock `~/RailFrontierStudio/.heavy.lock` was held by another session's browser suite from 09:25 to past 09:52, so the test build and the Chrome run were skipped after 27 minutes of waiting. Every frame figure below is either the recorded baseline of 2026-12-27 or an estimate, and is marked as such.

The recorded numbers come from the `PERFORMANCE.md` in the repository root (stabilization run of 2026-12-27, `docs/evidence/stabilization/`) and from `~/RailFrontierStudio/playtest/diag/*.log` (worker times, five simulated years in Node). For this document a Node probe timed street planning, plot plan and street meshes for 3, 6, 9 and 12 towns on the Rhine map, and the save. The machine was busy, so its absolute times are about three times the browser's. Triangles per model were read from the GLB headers.

Today's maps:

| | Norway | Rhine, Tyne | Arizona |
|---|---|---|---|
| Side length | 16 km | 32 km | 24 km |
| Cell size | 25 m | 80 m | 40 m |
| Heightfield vertices | 641² = 410,881 | 401² = 160,801 | 601² = 361,201 |
| Terrain triangles | 819,200 | 320,000 | 720,000 |
| Towns, works | 3, 2 | 3, 6 | 3, 0 |
| Buildings per town, start and cap (`content/town-growth.ts`) | 15, 60 | 54, 90 | 60, 60 |
| Trees, rocks, bushes placed | 28,000 | 26,000 | 10,500 |

The maps are already large. Norway uses one valley of its 16 km square. The cost driver is the number of heightfield vertices, and Norway has the most. Every limit below is therefore stated in vertices first and kilometres second.

Recorded baseline, preset high, 2026-12-27:

| View | Main calls | Main triangles | Reflection triangles | Back to back, ms per frame |
|---|---|---|---|---|
| Norway regional (far zoom) | 179 | 1.13 M | 0 | 4.8 fast GPU state, 7.8 slow |
| Norway settlement (close) | 161 | 0.86 M | 0.63 M | 4.1 |
| Norway shore | 195 | 1.51 M | 0.28 M | 4.7 to 8.3 |
| Norway, Sundvik grown | 194 | 1.62 M | 0.29 M | 5.0 |
| Rhine steelworks (close) | 49 | 0.55 M | 0.22 M | 3.1 |
| Tyne colliery (close) | 54 | 0.43 M | 0 | 3.0 |

No far-zoom view of the Rhine or the Tyne has been recorded. Frame p95 is 16.7 to 16.8 ms everywhere because vsync caps it. None of these views contained more than two trains.

## What scales with what

| Part | File and function | Grows with | Today | Remark |
|---|---|---|---|---|
| Heightfield | `world/norway-v3.ts`, `world/europe.ts`, `worldGenerator.generate` | vertices | Norway 0.55 s once, then kept; Rhine 1.07 s in Node with works siting | Rhine and Tyne elevation data ships as JSON in the JS bundle (637 and 542 KB); four times the vertices is 2.5 MB of the 5 MB payload goal |
| Terrain mesh | `rendering/terrain-mesh.ts`, `terrainMesh`, `rebuildTerrain` in `fjord-renderer.ts` | vertices | 0.45 s in Norway | One vertex buffer for the whole map, on the GPU and again in memory: about 80 MB in Norway, 31 MB on the Rhine (estimate from 72 bytes a vertex, 12 a triangle). Rebuilt as a whole whenever an earthwork changes, which is every piece of track and every station |
| Terrain draw | `updateTerrainDraw`, `TERRAIN_MAX_CHUNK_DRAWS` | vertices | up to 20 chunk calls, or 1 | Chunks are culled, but there is no coarser level. A view that sees more than 20 chunks draws every triangle of the map |
| Reflection | `attachTerrainChunks`, `realism/planar-reflection.ts` | vertices | 0.20 M triangles of terrain stand-in in Norway | A quarter of the terrain, uncut, in every frame that has water in sight |
| Water | `rendering/water-surface.ts`, `waterSurfacePositions` | vertices, wet share | 0.16 s | One depth texture of the size of the grid, 1.6 MB in Norway |
| Forest | `regional-placement.ts` `generateRegionalScenery`, `updateSceneryLod` | records | 0.34 to 0.38 s to place | The count is fixed per region, so a larger map thins the forest unless the count is raised. When the camera moves 50 m the loop visits every record on the CPU |
| Grass, people, shadows, street traffic | `realism/ground-cover.ts`, `staffage.ts`, `sun-shadows.ts`, `traffic/traffic-renderer.ts` | nothing | fixed budgets around the camera | Traffic runs in the nearest town only |
| Houses | `town/town-scene.ts`, `populate`, `updateLod` | buildings | 45 to 200 drawn | Instanced per model across all towns, so calls follow the number of models (42 to 45 per pack, 1.3 materials each, two levels), not the number of towns. Triangles: about 2,000 within 300 m, about 390 beyond, with no cut-off distance. A batch spans every town, so the houses of all other towns are submitted even in a close view |
| Streets | `settlement-roads.ts` `createVillageRoads`, `realism/road-technique.ts` | towns | measured: one mesh of 22,000 to 25,000 triangles per Rhine town, plus two furniture meshes | `growTowns` rebuilds the street meshes of all towns whenever the buildings of any town change |
| Street planning | `world/settlement-access.ts` `generateSettlementAccess`, called by `planTownBase` | towns, and far more with difficult ground | browser: 1.3 to 1.5 s Rhine, 0.3 s Tyne, 0.1 s Norway (TD16) | One piece, main thread, at the start and after every change to railway, stations or terrain |
| Plot plan | `town/plots.ts` `townPlotPlan` | plots squared | under 1 ms | 143 ms for 12 Rhine towns in Node, once per world. `norwayPlan` is written for exactly three towns (`compositions[townIndex]`) |
| Labels | `main.ts`, `frame`, `placeLabel` | places + works | 5 to 9 DOM signs | Projected and placed every frame. Cheap. Signs without a free slot are hidden, a reading problem before it is a cost |
| Trains, stations | `fjord-renderer.ts` `cloneLod`, `syncTrainModels`, `syncStationModels` | vehicles, stations | 0 to 2 trains | Every vehicle is its own object with its own copy of geometry and material: 1 to 7 calls, and about 1,400 triangles at the far level, at any distance. Not instanced |
| Track and the rest of the scene | `rebuildTracks`, `replaceAuthoredScenery` | track, records, towns | see "per click" | Any railway change rebuilds all track meshes, replaces the whole forest, plans the works again and replans the streets |
| Simulation per tick | `simulation/systems.ts` | trains, works, stations | Node: 0.05 ms a tick in Norway, 0.26 on the Rhine, 0.28 on the Tyne, each with two trains | Town economy and demand run once per game day. `generateDailyDemand` handles every pair of towns and filters the whole demand list for each; for 12 towns that is 132 pairs over 924 records, by estimate still under a millisecond per day |
| Route planner | `rail/terrain-window.ts` `captureTerrainWindow`, `rail/terrain-sketch.ts`, `workers/rail-planning.worker.ts` | route length, not map size | 0.18 to 0.89 s in the worker | The worker gets a window of at most 40,000 cells around the route; the sketch uses 36,000 coarse and 400,000 fine cells. On a 25 m map a route whose window exceeds about 5 km square is planned on 50 m cells or coarser |
| Station site and access | `workers/station-access.worker.ts`, `application/station-access-preview.ts` | vertices + towns | 0.34 to 1.5 s | A new worker per request. It generates the whole heightfield again, copies the game state and plans the streets of every town |
| Save | `persistence/save.ts` | track length, towns squared, ledger | 240 KiB for a 3 km line, 8 KiB for a new Rhine company | The heightfield is not saved. Each graded track edge stores an earthwork of about 9.3 KB, about 80 KiB per kilometre. Demand holds 7 × T × (T − 1) records. Limit 20 MB. Writing 240 KiB takes 3 to 4 ms |
| Model packs, textures | `PackLibrary`, `tools/validate-assets.ts` | models, not area | 128 MiB decoded limit per region | More places cost texture memory only if they bring new models |

The Node probe on the Rhine map, with synthetic towns on level ground 2.5 km apart:

| Towns | Plots drawn | Street planning | Street meshes, triangles | Street meshes, build |
|---|---|---|---|---|
| 3 (today) | 200 | 4.79 s | 74,014 | 0.82 s cold |
| 6 | 390 | 5.47 s | 139,558 | 0.27 s |
| 9 | 585 | 6.02 s | 204,248 | 0.30 s |
| 12 | 778 | 6.52 s | 267,930 | 0.34 s |

The three river-bank towns cost 1.6 s each in this run, a town on level ground 0.19 s. Scaled to the 1.3 to 1.5 s recorded in the browser, that is about 0.45 s and 0.06 s. A place on a river bank costs about eight times as much to plan as one on level ground.

The same probe stepped the simulation of a new Rhine company without trains for 20 game days: 3.7 µs per tick for three towns and six works. The run with more towns did not take place, for the same reason as the browser baseline.

## What a click costs today

This is not in the budget list, and it is where the game already feels slow. From the recorded start phases:

| Event | Redone | Norway | Rhine |
|---|---|---|---|
| Company start | everything | 1.6 s | 2.6 to 2.8 s |
| A piece of track or a station is built | terrain mesh, all track, forest, works plan, streets of all towns | about 1.0 s (estimate) | about 2 s (estimate) |
| A building or site changes in any town | street meshes of all towns, ground cover and shadow lists, traffic plan | under 0.1 s | about 0.1 s (estimate) |
| Station preview | heightfield, state copy, streets of all towns, in a worker | 0.9 to 1.2 s | 0.3 to 1.5 s |

Places that grow without a railway make the third row frequent. Twelve places that each finish a building stage every few days change the town signature on most game days, and each change rebuilds twelve street meshes (0.1 to 0.3 s with twelve towns). At 8× speed a game day lasts 7.5 s.

## Three scenarios

Assumptions: cell size as today; buildings per place as today (Norway type 15 growing to 60, Rhine type 54 growing to 90); 6 to 8 works; forest count raised with the area; a mature network with one station per place and 1.5 trains per place, each a locomotive and five vehicles (about 11 calls). Track length from the usual estimate for a spanning network, 0.65 × √(places × area), plus 30 % for detours. All figures are estimates from the baseline and the code, none is measured.

Norway type (25 m cells):

| | Today | (a) 16 km, 8 places | (b) 24 km, 10 places | (c) 32 km, 12 places |
|---|---|---|---|---|
| Heightfield vertices | 0.41 M | 0.41 M | 0.92 M | 1.64 M |
| Wide view, main triangles | 1.13 M | 1.35 M | 2.8 M | 4.7 M |
| Wide view, calls without trains | 179 | 215 | 225 | 235 |
| Wide view, calls with mature network | about 210 | about 350 | about 390 | about 430 |
| Reflection triangles at the shore | 0.28 M | 0.3 M | 0.55 M | 0.9 M |
| Back to back, wide view | 4.8 to 7.8 ms | 5 to 8.5 ms | 6 to 10 ms | 7 to 12 ms |
| Terrain in memory and on the GPU | 80 MB | 80 MB | 180 MB | 320 MB, plus 220 MB of garbage per rebuild |
| Company start, second time | 1.6 s | 1.9 s | 3.0 s | 4.8 s |
| Pause after building track | 1.0 s | 1.1 s | 2.3 s | 4 s |
| Route plan in the worker | 0.2 to 0.4 s | same | same, coarser cells on long routes | same |
| Station preview | 0.9 to 1.2 s | 1.0 to 1.5 s | 2 to 2.5 s | 3 to 4 s |
| Save, mature network | 0.25 to 1 MB | 3 MB (38 km of track) | 5 MB (64 km) | 7.5 MB (94 km) |

Rhine type (80 m cells):

| | Today | (a) 32 km, 8 places | (b) 48 km, 10 places | (c) 64 km, 12 places |
|---|---|---|---|---|
| Heightfield vertices | 0.16 M | 0.16 M | 0.36 M | 0.64 M |
| Wide view, main triangles | about 0.55 M | 0.9 M | 1.45 M | 2.2 M |
| Wide view, calls with mature network | about 120 | about 260 | about 300 | about 340 |
| Back to back, wide view | 3 to 5 ms | 3.5 to 6 ms | 4 to 7 ms | 5 to 8 ms |
| Terrain in memory and on the GPU | 31 MB | 31 MB | 70 MB | 125 MB |
| Company start | 2.6 to 2.8 s | 3.0 to 5.0 s | 3.5 to 6 s | 4.5 to 7.5 s |
| Pause after building track | 2 s | 2.2 to 4.5 s | 2.8 to 5 s | 3.5 to 7 s |
| Station preview | 0.3 to 1.5 s | 1.8 to 4 s | 2 to 5 s | 2 to 6 s |
| Save, mature network | about 2 MB | 6 MB (76 km) | 10 MB (128 km) | 15 MB (187 km) before branches and second tracks |

The ranges for the Rhine type run from "new places on level ground" to "new places on river banks like the three that exist".

What breaks first:

- (a) Nothing in the per-frame counts while the network is small. With a mature network the wide view passes 300 draw calls on the Norway type, because vehicles and stations are single objects. The pause after each build grows by 10 % on level ground and doubles on river banks. Norway needs code before it can hold a fourth town at all.
- (b) On the Norway type the triangle budget: the terrain alone has 1.84 M triangles and a wide view draws all of them. The company start misses its 2.5 s target, and a first start also misses the 3.5 s that `session-start.spec.ts` allows. The Rhine type stays inside the counts and fails on start time and on the pause after building.
- (c) Both types exceed 2.0 M triangles. The Norway type also exceeds the reflection budget with the terrain stand-in alone, needs 320 MB for terrain, and stands still for about four seconds after every piece of track. The Rhine type comes within sight of the 20 MB save limit.

Frame time itself stays inside 16.8 ms in all three on the M2 Pro, as far as an estimate can say. When the terrain was cut into chunks, 0.77 M fewer triangles saved 0.2 ms, so this GPU is bound by pixels, not by vertices. The triangle budget protects weaker GPUs, and the estimate does not cover them. Two per-frame risks are not in the table because nothing measures them yet: the forest loop on the CPU when the camera moves (four times the records, four times the loop), and the simulation. Two trains on the Rhine cost five times as much per tick as two trains in Norway, while idle towns and works cost almost nothing, so the cost of a train seems to grow with the length of its line. Eighteen trains on 150 km of track at 8× speed may not fit into a frame.

## Techniques

| Technique | Work | Gain | Verdict |
|---|---|---|---|
| Towns beyond a distance: hide houses, streets and furniture past about 4 km, and split house batches per town so that the frustum test works | 2 to 3 days | Up to 0.45 M house and 0.27 M street triangles less in wide views at twelve places; other towns cost nothing in a close view | Do first |
| Far level for vehicles and stations: one instanced stand-in per vehicle type beyond about 1.5 km (the stress fixture already has such proxies) | 2 to 3 days | 100 to 200 calls in the wide view of a mature network | Do, it decides the call budget |
| Street planning per town, kept while the town's surroundings are unchanged (TD16); keep the station worker and its heightfield alive between requests | 4 to 6 days | Pause after building track falls from the whole street plan (1.4 s on the Rhine) to the towns touched; station preview loses 0.5 to 2 s | Do before any map gets more than five places on difficult ground |
| Terrain levels: a coarse index per chunk for far chunks, with skirts against cracks | 4 to 6 days | Wide view terrain from 0.82 M to about 0.25 M triangles; pays for 2.25 times the vertices | Needed only for a larger heightfield |
| Earthworks patch the terrain instead of rebuilding it | 3 to 4 days | 0.45 s per build to under 50 ms, independent of map size | Needed for a larger heightfield, welcome today |
| Forest in spatial cells (TD14) | 2 to 3 days | The camera loop visits cells in range, not every record; allows a forest count that grows with the area | With a larger heightfield |
| Growing the map in rings | 2 to 3 days on top of terrain levels; 8 to 10 days if rings are to save memory and start time, because that needs one buffer per chunk | Fewer triangles only through the levels it builds on | Worth it as a game rule, not as an optimisation |
| Label culling: group or hide signs by distance | 0.5 to 1 day | Readability; about 0.1 ms | Do with the first map of more than eight places |
| Far towns simulated less often | 1 to 2 days | Next to nothing. Towns already advance once per game day, and three idle towns with six works cost 3.7 µs per tick | Do not build. Profile the trains instead |
| Lazy model loading by era | 3 to 5 days | Memory and 0.1 to 0.3 s at the start; nothing per frame | Unrelated to map size |
| Route planner bounded by a corridor | none | Already so: 40,000 cells around the route | Nothing to do |

One rule costs nothing and removes the growth stutter: places without a railway grow in one step per place per year, on different days, without construction sites.

## Verdict and limits for the map designers

With today's code:

| Limit | Value | Reason |
|---|---|---|
| Heightfield | at most 641 × 641 vertices | Norway is there and has no room left: 1.5 to 1.6 M triangles in its heaviest views, 1.0 s pause per build |
| Side length | 16 km at 25 m cells, 24 km at 40 m, 32 km at 50 m, 48 km at 80 m | Follows from the vertices. Do not go coarser than 80 m |
| Places with a town plan | 8, of which at most 3 on steep or river-bank ground | Street planning of all towns on every build; call budget in the wide view |
| Buildings | 500 on the whole map at their caps; no place above 90 | 0.2 M triangles of far houses; a full town close up stays near 0.2 M |
| Works | 8 | Each is a label, a siding, a per-tick recipe and two or three models |
| Track at maturity | plan for 100 km | 8 MB save |

Norway cannot take a fourth place until `norwayPlan`, `isFarmTown`, the street surface rule for `state.towns[1]` and the industry placement by town index are rewritten for a list of places. The Rhine and Tyne plan takes any number.

With the first three techniques of the table (towns and vehicles at a distance, street planning per town):

| Limit | Value |
|---|---|
| Heightfield | still 641 × 641 vertices |
| Places | 12, ground as the design wants it |
| Buildings | 900 on the whole map at their caps, for example 4 towns of 90, 5 villages of 60 and 3 hamlets of 40 |
| Works | 10 |
| Track at maturity | 150 km |

A heightfield of up to 961 × 961 vertices (24 km at 25 m, 48 km at 50 m, 64 km at 67 m) needs the terrain levels and the patching of earthworks as well, about two more weeks, and a measured wide view before anyone designs for it.

`NORWAY_MAP.md` keeps the 16 km square and asks for ten places and two sites. That is inside these limits once the three techniques exist, and it does not need a larger heightfield.

## Open questions

1. A baseline on a quiet machine with the lid open: far zoom on the Rhine and the Tyne has never been recorded, and no view has been measured with more than two trains.
2. Why does a train cost five times as much per tick on the Rhine as in Norway? Nothing above says how many trains a large map can run at 8× speed.
3. How many buildings should a hamlet have? The limits count buildings, and the design documents count people.
4. Do places without a railway show construction sites? If yes, the street meshes have to be rebuilt per town first.
5. Are the draw call and triangle budgets meant for the M2 Pro or for a weaker machine? On the M2 Pro the frame has room; the counts do not say how much on an integrated GPU.

## Measured baseline, 2027-01-02 (added by the lead)

Taken on a quiet machine after the paper was written, test build, preset high, headless Chrome at 1440x900.
Frame pacing sat on the display interval (p95 16.7 to 16.8 ms, no frame over 20 ms) in all nine views.

| World | View | Main calls | Main triangles | Back to back | Ready |
|---|---|---|---|---|---|
| Norway | regional | 162 | 1.11 M | 4.9 ms | 3.9 s |
| Norway | village | 150 | 0.83 M | 4.1 ms | |
| Norway | shore | 182 | 1.49 M | 4.6 ms | |
| Rhine | regional | 33 | 0.45 M | 3.5 ms | 3.4 s |
| Rhine | settlement | 57 | 0.33 M | 3.5 ms | |
| Rhine | coast | 29 | 0.45 M | 3.0 ms | |
| Tyne | regional | 30 | 0.50 M | 3.1 ms | 2.4 s |
| Tyne | settlement | 57 | 0.41 M | 3.1 ms | |
| Tyne | coast | 29 | 0.51 M | 2.8 ms | |

Rhine and Tyne have far more headroom than Norway (a quarter of the triangles, a fifth of the calls in the wide
view). Street planning from nothing on the Tyne: 1.7 s for 6 towns, 2.6 s for 9, 3.5 s for 12; on a kept base
3 to 5 ms. That confirms the paper: the cost of more places is the replanning pause, not the frame.
Still unmeasured: any view with more than two trains, and the cost per train per tick on the Rhine.
