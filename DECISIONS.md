# Decision log

| ID | Decision | Rationale / evidence |
|---|---|---|
| D01 | Clone supplied remote into empty requested folder | No pre-existing work to overwrite; MIT preserved |
| D02 | Work on architecture/foundation | Main remains unchanged; local meaningful checkpoints |
| D03 | Strict TypeScript simulation independent of graphics | Pure core tests, stable serializable boundaries |
| D04 | Astra/Sol are coding models; choose Three.js r186 | User clarification resolved incorrect engine assumption; actual MIT renderer verified |
| D05 | Metres, X east/Y up/Z south; no exaggeration | Graph/terrain/physics/imports use one convention |
| D06 | Cubic Bézier with arc tables and conservative constraints | Tangent control, tested radius/grade/cusp rejection; no initial clothoid dependency |
| D07 | Track elevation independent of terrain | Bridges/tunnels/earthworks; split at exact triangle and clearance boundaries |
| D08 | 20 Hz fixed physics and compressed economic calendar | Frame-rate-independent motion; visibility pause; tested saves |
| D09 | Integer ledger + per-train running-cost remainder | Avoid rounding drift and support auditable revenue/costs |
| D10 | Typed stable IDs and schema 2 operational state | Explicit v1→v2 migration; references/finance/reservations checked |
| D11 | IndexedDB atomic slots behind SaveStore | Actual browser reload test; production management UI remains |
| D12 | Scripted Blender GLB pipeline with two LODs | Real imports validate size, axes, normals/materials and hysteresis |
| D13 | Original game art + licensed local fonts | No proprietary game assets; runtime notices distributed |
| D14 | Norway passenger loop before freight/content expansion | Architecture study proves integration without broad unfinished gameplay |
| D15 | Stop at validated Astra→Sol handoff | User requires explicit pause before routine implementation |
| D16 | Triangular terrain queries match GPU topology | Eliminates bilinear/mesh discrepancy; <0.001 m raycast agreement |
| D17 | RailNetwork immutable per-revision adjacency/heap cache | 5k-edge/100-query scale proof; no path compilation per simulation tick |
| D18 | Prototype composition belongs in spikes/ | Prevent automatic demo shuttling and fixed world becoming production architecture |
| D19 | Exclusive station-to-station corridor reservation first, signals later | Deterministic train-ID arbitration is implemented; blocks, platforms and priorities remain later work |
| D20 | Vite + native DOM; no large UI framework | Small study/control surface; typed application boundary supports later UI growth |
| D21 | Explicit WebGL context release on complete renderer disposal | Resource test revealed residual texture counter after normal dispose; context release verified directly |
| D22 | Route planner offers ground construction first; tunnels and bridges are marked alternatives | A dragged first-ride sketch defaulted to a 500–1,700 m tunnel beside a feasible ramp and cutting. Limits named: cutting 9 m, embankment 6 m, grade per track class. Details in docs/construction/DRAWN_ROUTE_PLANNING.md |
| D23 | Terrain operations carry their own formula version; alignment version 2 adds graded slopes | New track gets a closed surface while the terrain of existing saves keeps its heights |
| D24 | Works of the map stand on ground graded with the world, stored as `works-bench` terrain operations | The owner asked for cut and fill as a builder would do it, not a masonry table. The heightfield stays the truth for planner, picking and quotes, so the bench is a saved operation layered over the base terrain like a station pad, not a drawing. It is made for new companies only and is free; old saves keep their ground and their plinth. Siting for graded sites moved to `src/world/works-ground.ts`, which the content layer calls; the renderer only seats the models on what it finds. |
| D24 | "Suggest a route" draws a terrain-following wish path when the straight line needs a structure | The Rhine suggestion was 28 million of tunnel beside a 5 million bank route. The walk is only a sketch; the normal planner certifies it. Rhine start cash 20 million, aid 15 million |
| D25 | Suggested halts turn toward their partner within 3 m of extra relief | A platform across the connecting line made the Tyne opening depend on a retry and broke dragged sketches |
| N1 | Trains reserve from one waiting place to the next and hold the track they stand on | A second train on a single line earned less than one. With platform tracks and passing-loop tracks as waiting places, two trains and a loop earn more (see docs/studio/NETWORK_IMPLEMENTATION.md). Grants are saved, because a train keeps its track until its tail has left |
| N2 | Platform occupancy is real; old saves keep running through a breaker | Before, a dwelling train held nothing and a second train stopped inside it. Now a platform holds one train. Two trains on a line without a loop lock each other, so after 200 ticks without any way forward the lowest train ID may pass the train in its way, as all trains did before. This is a deliberate change of behaviour for existing companies: they keep earning, with a 10 s wait per meeting, and the office offers the loop |
| N3 | A turnout is a marked node; old junctions keep the loose rule | Path search follows the rails and never passes from one leg of a turnout into the other. Junction nodes built before schema 15 carry no mark and still allow any continuation, so no route that worked stops working |
| N4 | Flat crossings are refused | A new line within 2.6 m of existing track at less than 6.5 m height difference is rejected with the reason. Crossings already in a save are left alone |
| N5 | Loop tracks carry a running direction | Each track of a passing loop serves one direction. With that, a single line with loops cannot lock while one waiting place stays free, which gives the capacity rule "waiting places minus one" |
| S1 | A station keeps its layout record and gains optional tracks and one freight facility | The design proposed a new layout kind. Seventeen files read `single-platform`; optional fields give the same result without touching them, and the migration changes no station |
| S2 | The dispatcher picks the platform track when the one a train heads for is taken | Routes name stations, never tracks. A train is sent to a free track of the same station at the moment its request is refused. An idle train on track 1 therefore no longer blocks a running one where a second track exists |
| S3 | Freight is limited per stop, not gated by facility | 80 units of a cargo per stop, 160 with a goods shed. Nothing a station could load before is refused; large flows need the shed. Arrival and departure of one stop share the limit |
| S4 | Growth is offered on one card at a time and never bought by the game | Triggers are measured: 400 ticks of waiting for a platform in 10 days, 120 units of freight left behind in 10 days, or a small town with two trains. A dismissed card stays away 30 days. The one exception is S5 |
| S5 | Level crossings are saved records that open the rails for streets | Where a wished street meets ground-level track, a crossing may be built for 1,500. The road planner sees a gap in the rails there. A line the player builds through a town gets its crossings with it, named with their price in the review; an existing cut is offered on a card |
| S6 | Station tracks may follow tighter approaches than turnouts on the open line | First version: 300 m like every turnout. Halts placed by the interface often have a bend right behind them, and the offer was refused. Station tracks are run at 40 km/h and now accept approaches down to 110 m and their own radius down to 85 m |

No open architectural escalation. Known implementation limitations and remaining acceptance gates live in TECH_DEBT.md, RISK_REGISTER.md and IMPLEMENTATION_PLAN.md.
