# Junctions, station growth and industries

Design for review, based on `629b08a`. Nothing here is built. Amounts are whole NOK as the player sees them (code stores minor units, 100 times larger). A day is 1,200 ticks (60 s at 1x). Effort: S is a local change, M spans several files and tests, L also changes the save format.

Schema numbers are assigned in merge order. Town growth takes 13 and the bank 14. This document proposes 15 (network), 16 (station tracks), 17 (industry state), 18 (farm goods), 19 (heavy industry), 20 (yards and sidings), 21 (eras). If the order of merges changes, the next slice takes the next number.

## Summary of decisions

| Area | Decision | Reason |
|---|---|---|
| A | A route may start or end on any open line. The game inserts a turnout there. Passing loops are one click. No flat crossings | The command layer can already split an edge; the missing parts are geometry rules, the interface and safe train routing |
| A | Automatic blocks between waiting places (platform tracks and loop tracks). Trains reserve from one waiting place to the next. Signals are drawn, never built | It is the smallest model in which a second train earns money, and the player has nothing to configure |
| B | A station keeps its class as "size" and gains two independent things: tracks (1 to 4) and one freight module (shed, then yard). Growth is offered on a card and the player pays | Track 2 fits the existing 18 m pad, so the first expansion needs no earthworks |
| C | Four new cargo kinds (`produce`, `food`, `stone`, `goods`). Cement makes the planned `materials`. Industries have levels 1 to 3 driven by service | Each region gets 3 or 4 short chains, and the first chain per region has one or two steps |
| C | Felling areas, fields, quarry faces and spoil heaps are decoration derived from saved counters. They never change the heightfield | The heightfield is the planner's truth; a pit would need a new terrain operation, quotes and migrations for a visual gain only |
| D | Animation data is baked into vertex attributes by the Blender importer. One shader animates all works from one time uniform. No glTF clips | The runtime merges parts by material and instances them, which destroys node hierarchies and clips |
| E | P1 is 30 models, about 240 to 290 credits | Leaves the town artist's 350 credits and a reserve |

## A. Junctions and branch lines

### A.1 What exists today

| Fact | Evidence |
|---|---|
| The build commands accept an anchor that lies on an existing edge and split it there | `planAnchor` returns `kind:'split'`, `commitAnchor` splits curve and infrastructure spans (`src/application/construction.ts`) |
| The interface never offers this. It offers station ports with a free side, open rail ends and existing junction nodes | `railConnectionNodes` hides every node of degree 2 (`src/ui/rail-connections.ts`) |
| A split is refused while any train's path uses the edge or a reservation exists on it | "Cannot split track used by a train path" in both handlers. A line in service can therefore never get a junction |
| Tangent continuity is checked only at open ends | `requireTerminalTangent` returns early unless exactly one edge meets the node. A branch at a junction node or a split may leave at any angle |
| Two anchors on the same edge are refused | "Both anchors cannot split the same edge". A passing loop needs exactly this |
| A turnout has no cost, no record and no geometry of its own | The handler posts only the track quote |
| Path finding is plain Dijkstra over nodes | `RailNetwork.findPath` (`src/rail/graph.ts`) would route a train from one leg of a turnout into the other by reversing direction at the node |
| A new line may cross an existing one at the same height without connecting and without an error | No intersection test exists in `construction.ts` or `planner.ts` |
| A train reserves every edge of the leg to the next station and keeps them until it arrives | `updateReservations` and `serviceLegEdges` (`src/simulation/occupancy.ts`) |
| A dwelling train holds nothing. A second train can reserve the same platform edges and stop inside the first train | Only `running` and `blocked` trains that have not arrived are considered |
| `attachmentCapacity:1` on station ports is stored but never read | Only written in `src/application/stations.ts` |
| The track mesh is built per edge | `createTrack(geometry,terrain,realism)` in `src/rendering/track-mesh.ts`; two edges that share a turnout would overlap sleepers and ballast |

Two trains on one single line work today only because they pass through each other in the stations. Real platform occupancy (below) removes that, so the same slice must give the player the passing loop.

### A.2 Player-facing design

Beginner level:

1. In the track tool, the pointer snaps to any existing open line within 15 m. A marker and the text "Abzweig hier" / "Branch here" appear. Starting or ending a drawn route there builds the turnout as part of the route. The price list shows "1 Weiche 12.000".
2. If the exact spot is not allowed (bridge, tunnel, curve too tight, too close to a station), the marker slides to the nearest valid spot within 60 m and says why: "Auf der Brücke geht keine Weiche. Abzweig 40 m weiter." If there is none, the marker turns to the invalid pattern with the reason.
3. "Ausweiche bauen" / "Build passing loop" is a button on the line card and in the warning that appears when a second train is put on a single line. The game proposes the spot (A.4), shows the loop as a preview with price, and the player confirms or drags it along the line.
4. Trains use loops and choose tracks by themselves. A waiting train says where and why: "Zug 2 wartet in der Ausweiche Granli Nord auf Zug 1." / "Train 2 is waiting in the Granli Nord loop for train 1."

Depth later: wye ("Gleisdreieck") as a one-click helper when a branch faces the wrong way (N2), extending a loop until it meets the next one, which is double track (N3), faster turnouts for regional and main lines.

Not offered: flat crossings and diamonds. A new line that meets an existing one at the same height is refused with "Kreuzung auf gleicher Höhe geht nicht. Zweige ab oder führe die Strecke mit Brücke darüber." A crossing with at least 6.5 m between the railheads is a normal bridge or tunnel and stays allowed. Existing saves that already contain a flat crossing are left alone.

### A.3 Turnout rules

Templates (new `src/content/turnouts.ts`):

| ID | Radius | Angle | Arc | Straight after frog | Speed on branch | Price | For track class |
|---|---|---|---|---|---|---|---|
| `T190` | 190 m | 1:9 (6.34°) | 21.0 m | 6 m | 40 km/h (11.1 m/s) | 12,000 | local |
| `T300` | 300 m | 1:12 (4.76°) | 24.9 m | 8 m | 60 km/h (16.7 m/s) | 18,000 | regional, mainline |

The through track keeps its speed. Upkeep per day is `round(price * 0.00005)` like other track.

Geometry. P is the toe on the host edge, t its unit tangent in the chosen direction and g the host grade at P.

- The branch direction along the host is the sign of `dot(hostTangent, firstWishSegment)` for a start on the line and of the last wish segment for an end on the line.
- The branch curve starts at P with tangent t and grade g, turns with the template radius to the side of the wish path through the template angle, then runs straight for the frog length. It is one cubic, generated by `turnoutCurve(host, P, direction, hand, template)` and certified with the template radius minus 5 m. It becomes the first curve of the `buildAlignment` command, so the existing tangent check between sections covers it.
- The planner receives the end of that curve as its start anchor with `tangents` and `endpointGrades` (both already exist in `CorridorAlternativeRequest`). The rest of the route is planned as today.
- The clearance point is where the centre lines are 3.5 m apart. It is found by sampling the two real curves every metre and stored in the record as `clearM`. For `T190` on straight track it is about 42 m from P.

A turnout zone is the host from P to `clearM` plus 10 m. Placement is valid when all of these hold:

| Rule | Value |
|---|---|
| Host span kind in the zone | `ground` only (no bridge, tunnel or station span) |
| Host horizontal radius in the zone | at least 300 m; branching to the inside of a host curve tighter than 600 m is refused |
| Host grade in the zone | at most 2.5%, change of grade within the zone at most 0.3% |
| Distance from P to a station port node | at least 80 m (room for a later station throat) |
| Overlap with another turnout zone | none |
| Trains | no part of a train within 60 m of the zone, no reservation of a moving train across P |
| New track beside existing track outside turnout and loop zones | never closer than 4.0 m for more than 10 m |

Splitting a line that trains use becomes legal. A new helper `rewriteSplitEdge(state, oldId, leftId, rightId)` replaces the old traversal in every train path by the two new ones in the right order, moves `leg` and `distanceM` of a train standing on it, and rewrites reservations. Routes name stations only and need no change.

### A.4 Passing loop rules

A loop is two turnouts and a second track parallel to the host at 4.5 m.

| Value | Rule |
|---|---|
| Usable length U | longest platform on the routes that use this line plus 20 m, at least 110 m |
| Total host length needed | U + 2 * (clear length + 30 m reverse curve), about U + 144 m with `T190` |
| Host radius over that length | at least 300 m |
| Host grade over that length | at most 1.5% |
| Host span kinds | `ground` only in the first version |
| Side | the side with the cheaper earthwork quote; the player can flip it |
| Proposed spot | among valid spots on the longest single-track section of the selected line, the one nearest the midpoint by running time |
| Price | 2 turnouts + planner quote of the second track (alignment operation version 2, so slopes are real terrain) |
| Name | nearest town plus compass direction from it, stored as `{townId, direction}` and rendered as "Ausweiche Granli Nord" |

The parallel track is fitted per host edge as offset cubics. The handler samples the pair every 5 m and refuses a spacing outside 4.5 ± 0.15 m. On straight host track the offset is exact. A typical loop of 130 m usable length costs 55,000 to 70,000 on gentle ground, less than half a second train.

### A.5 Train routing and blocks

Turn restrictions. Path finding moves from node states to edge-direction states: a train may go from traversal a to traversal b at a node only if `tangentCompatible(a,b)` holds. At a turnout this permits toe to either leg and forbids leg to leg. Nothing is stored for this. Junction nodes of degree 3 or more that exist in older saves get a `legacy` record and allow any transition below 90°, so old lines keep working. Reversal happens only at a station stop, as today. If no path exists without reversing, the route panel says "Der Abzweig zeigt in die Gegenrichtung. Gleisdreieck bauen?" (N2).

Sections. A derived `BlockMap`, rebuilt once per graph revision beside `RailNetwork` and never saved, cuts the graph at boundary nodes (degree other than 2, station ports) into sections. A section is one of:

- waiting section: a platform track of a station, or one of the two tracks of a recorded passing loop if the train fits its usable length;
- line section: everything else.

Reservations stay per edge in `operations.reservations`, so the saved shape does not change.

Dispatcher (replaces the body of `updateReservations`, in a new `src/simulation/dispatch.ts`):

1. Every train, including dwelling and idle ones, holds the edges under its body. Edges behind the tail are released once the head is the train length plus 10 m past them.
2. A train asks for authority from where it stands to the next waiting section on its path, all edges or none. Requests are served in order of `waitingSinceTick`, then train ID. This is deterministic and nobody starves.
3. Track choice in a waiting place: in a loop and in a through station with two tracks, the track is fixed by direction of travel (right-hand running in Norway, on the Rhine and in Arizona, left-hand on the Tyne). In a terminus and on extra tracks any free track that fits is taken, lowest index first. Trains without passenger capacity prefer tracks marked `freight`.
4. A moving train asks for the next authority when its remaining authority is shorter than its braking distance plus 150 m. If the line ahead is free it runs through the loop without stopping. Otherwise it stops 12 m before the clearance point. `stepTrain` replaces the boolean `reservedNext` by `authorityEndM`.
5. The reason for a refusal is stored on the train service as `hold` and shown in the interface.

Capacity and deadlock. With direction-fixed tracks, a single line with stations and loops is a ring of waiting slots that trains pass in order. It cannot lock while at least one slot is free. `lineCapacity(route) = waitingSlots - 1`, at least 1. Assigning more trains than that shows a warning with the button "Ausweiche bauen" and does not forbid the purchase.

As a safety net for branches, mixed routes and old saves, a breaker runs when every train of a connected group has been held for 200 ticks: the train with the lowest ID may enter the occupied platform track it waits for, as trains do today, and the station card shows "Bahnhof überfüllt. Zweites Gleis bauen?". The game can therefore never stop for good, and the overlap is tied to a visible offer.

Signals are scenery. One signal stands at each exit of a waiting section: a semaphore before 1960, a colour light from 1960. Its state comes from the reservation of the section beyond. Players cannot place, remove or configure signals.

Cost per tick: moving trains only release tail edges; requests are evaluated for trains at or near the end of their authority. With 100 trains and 50 edges per path this stays at the level of today's function. Test budget: below 0.2 ms per tick for 100 trains in Node.

### A.6 Data, saves and commands (schema 15)

```ts
// operations.network
interface NetworkState {
  version:1;
  turnouts:Record<Id<'node'>,{template:'T190'|'T300'|'legacy';hand:'left'|'right';clearM:number;builtYear:number;constructionCost:Money;maintenancePerDay:Money}>;
  loops:{key:string;nodeA:Id<'node'>;nodeB:Id<'node'>;usableLengthM:number;townId:Id<'town'>|null;direction:'n'|'ne'|'e'|'se'|'s'|'sw'|'w'|'nw'}[];
}
// operations.trainServices[id] gains
hold:null|{reason:'line'|'platform'|'loop'|'no-path'|'traction';stationId:Id<'station'>|null;loopKey:string|null;otherTrainId:Id<'train'>|null};
waitingSinceTick:number|null;
```

Turnout legs are not stored. They follow from the tangents at the node, so later splits cannot leave stale edge IDs. Migration 14 to 15 adds an empty network, writes a `legacy` turnout for each node of degree 3 or more and sets `hold` and `waitingSinceTick` to null. Validation: every turnout node exists and has degree 3; loop nodes exist and are joined by exactly two sections.

Commands:

| Command | Change |
|---|---|
| `buildAlignment` (existing) | A split anchor now requires the turnout rules, a tangent-compatible first curve, the template price in the quote and writes the record. Flat crossings and close parallels are refused |
| `buildPassingLoop {edgeId, atDistanceM, side, usableLengthM, quotedCost, expectedRevision}` | New. Splits the host twice in sequence, adds the loop track, terrain operation, two turnouts and the loop record in one atomic step |
| `removePassingLoop {key}` | New, N2. Only when no train holds any of its edges; no refund |

### A.7 Rendering and interface

- New `src/rendering/track/turnout-mesh.ts`: `createTurnout(record, through, diverging)`. `createTrack` gains an `omit` list of distance ranges so that plain sleepers and ballast are left out inside turnout zones. The turnout draws long timbers at 0.6 m spacing whose length grows from 2.7 m to 5.2 m, four running rails, two tapered switch blades of 6 m, the frog where the inner rails cross, two check rails of 4 m opposite the frog, and one ballast ribbon whose shoulder is the outer envelope of both tracks. The ribbon writes the same bed coordinate as `realism/ballast-bed.ts` (`BED_SHOULDER`, `BED_TOE`, `BED_REACH`), so the existing ballast shader and stray stones apply. A switch stand with lamp stands 2.2 m outside the toe.
- Blade position and signal arm are instance attributes (state and change time) written when a reservation changes. No per-frame script.
- Low tier: rails and timbers only, signals static.
- Track tool: snap marker, reason text, turnout line in the price list. Line card: capacity "Platz für 1 Zug", button "Ausweiche bauen". Train card and train label: the hold sentence. Loops appear in the line overlay as a short double stroke with their name.
- The X-ray tunnel view needs no change because turnouts and loops stay on the ground in this version.

### A.8 Tests, risks, effort

Node tests: turnout curve meets radius, tangent and grade at P for both hands and directions; each placement rule refuses with its own reason; split under a running train keeps position and reservations; path finding never goes leg to leg; legacy junctions still route; two opposing trains cross in a loop; three trains on two slots never lock over 20 game days; breaker fires only after 200 ticks; a train longer than a loop runs through; save and load during a crossing continues with identical bytes; migration 14 to 15 on a save with two trains on one line keeps both running; two trains with a loop earn more over 360 days than one train (today they earn less).

Browser tests: draw a branch from the middle of the first line to a third station; build a loop from the warning card; follow a train and see it wait and read the hold text in German and English; screenshots of a turnout at close range in all three tiers.

| Risk | Answer |
|---|---|
| Real platform occupancy stalls old saves with two trains on one line | Breaker rule, plus a one-time card that offers a loop |
| Offset cubics drift on curved host track | Sampled spacing check; radius limit 300 m |
| Conservative rules refuse many spots on mountain lines | Sliding marker with reason; later slices relax bridge and curve rules |
| Edge rewrite corrupts a path | The rewrite is one pure function with property tests over random splits |

Effort: L (two programmers can split it, see F).

## B. Station growth

### B.1 What exists today

- Six classes in `src/content/stations.ts` with price, upkeep, catchment (900 to 3,200 m), storage (500 to 10,000) and platform length (90 to 400 m).
- Every built station is `single-platform`: one stop node at the pad centre, two internal edges and two ports (`src/domain/model.ts`, `src/application/stations.ts`). The pad is 18 m wide (`STATION_PAD_WIDTH_M`), the track on its centre line, the platform edge 1.75 m from the track and 7.5 m wide (`src/rendering/station-platform.ts`).
- An upgrade that needs a longer platform is refused: "A longer platform requires rebuilding the station" (`src/rail/station-upgrade.ts`).
- Freight moves between a train and the inventory of every industry in the station's catchment, in unlimited quantity within the fixed dwell of 60 ticks (`src/simulation/transfer.ts`, `station-service.ts`).
- `docs/construction/STATION_EXPANSION_AND_YARDS.md` plans tracks, turnouts, freight modules, stabling and individual wagons (STX-01 to 06). This design takes over its site identity, real track geometry, automatic track choice with a stated reason, and the rule that capacity is never faked. It leaves out stabling, wagon inventory and train re-forming (see G).

### B.2 Player-facing design

A station has a size (the existing class), a number of tracks and at most one freight module.

| Module | What the player gets | Price | Upkeep per day |
|---|---|---|---|
| Track 2 | Two trains at once, trains can cross here | 60,000 + 2 turnouts + earthworks, about 85,000 | 40 |
| Bay track (terminus, or when one approach is unsuitable) | One more train, dead end with buffer stop | 35,000 + 1 turnout | 25 |
| Tracks 3 and 4 (town station and larger) | One more train each | 70,000 + turnout + pad widening quote | 45 |
| Goods shed (Güterschuppen) | Freight per stop 80 → 160 units, industry buffer +200 | 40,000 | 30 |
| Freight yard (Güterbahnhof), replaces the shed | Freight per stop 400, industry buffer +600, one freight track of the platform length so goods trains leave the platforms free | 180,000 + turnouts | 120 |
| Longer platform (S2) | Next class length; pad and tracks are extended | class price difference + earthworks | by class |

A separate freight station is the existing `freight-terminal` class built somewhere else with a yard. Nothing new is needed for it.

Growth is offered on a card, one at a time, and never during the first ride. The player pays or dismisses; a dismissed card stays away for 30 days. The game never spends on its own. The same options are always available in the station panel under "Ausbauen".

| Card | Shown when |
|---|---|
| "Sundvik braucht ein zweites Gleis. Für 85.000 ausbauen?" | Trains waited for a platform here for 600 ticks or more within 10 days, or the route capacity warning is active and this station is the cheapest place to add a slot |
| "Güterschuppen für Granli? Züge mussten 3-mal Fracht stehen lassen." | Freight was left behind on 3 stops within 10 days because of the per-stop limit, or the town has 2 sites waiting for material |
| "Sundvik ist jetzt eine Stadt. Ein Güterbahnhof hält die Bahnsteige frei." | Town phase 4 (from `TOWN_GROWTH_DESIGN`), or 2,000 freight units handled in 30 days, or two freight routes call here |
| "Bahnsteig verlängern?" | A train purchase or coach extension was refused for platform length |

Private siding (Anschlussgleis): the industry card has one button, "Gleis anschließen". The game plans a branch from the nearest valid point of the nearest line to the industry's rail side (C.5), shows price and route, and the player confirms. The end is a loading point that serves only this industry, has no catchment and no passengers, and loads 240 units per stop. Price: 25,000 plus track and one turnout.

### B.3 Geometry rules

Offsets are measured from track 1, positive toward the station building.

| Track | Offset | Platform | Earthworks |
|---|---|---|---|
| 1 | 0 | house platform, +1.75 to +9.25 m | none |
| 2 | -4.5 m | side platform, -6.25 to -9.0 m | none: fits the 18 m pad |
| 3 | -9.0 m | island between 3 and 4 is not built; 3 uses the side platform moved outward | pad widened by 9 m |
| 4 | -13.5 m | side platform | same widening |
| freight | on the building side behind the forecourt or beyond track 4, chosen by lower earthworks | loading ramp | own pad strip 9 m |

- Throat. Each connected end gets a turnout on the approach edge outside the port, followed by a 30 m reverse curve onto the new track. The approach must satisfy the turnout zone rules over 72 m. If one approach fails, the game offers a bay track from the other side and says why. If the port is unconnected, that side simply ends in a buffer stop.
- Ports stay as they are: two nodes with stable IDs and one attachment each. They do not multiply. A further line joins through a junction on the approach (section A). The unused `attachmentCapacity` field keeps its value.
- The new track edges are owned by the station. The throat turnouts are normal network turnouts with records.
- Pad widening writes a new `station-pad` terrain operation with the larger width and the next sequence number. `surveyStationSite` takes the width as a parameter and quotes it with the existing cut and fill rates.
- Nothing is rebuilt under a train: the command is refused while a train is within the station or holds its throat.
- Usable length of each track comes from built geometry and limits the trains that may use it.

### B.4 Effects on operation

- Trains at once: number of tracks. Opposite trains cross in a station exactly as in a loop.
- Freight per stop and kind: `min(room on train, stock, limit)` with limit 80, 160 or 400 by module, 240 at a private siding. The base of 80 covers two Norwegian wagons or three open mineral wagons, so no line that exists today loads less than before.
- Industry buffer: the storage cap of each industry served by the station rises by the module's buffer. Nothing is moved to a second store.
- Passenger storage and catchment stay with the class.
- Cargo kinds are not gated by facility. A halt can load timber. A gate would break the first Norwegian freight goal and adds a rule to explain; the per-stop limit already makes large flows need a shed or yard.

### B.5 Data and commands (schema 16)

```ts
type StationLayout=
  | {kind:'legacy-node';version:1}
  | {kind:'platform-tracks';version:2;orientationRad:number;ports:[StationPort,StationPort];
     pad:{center:Vec3;lengthM:number;widthM:number;maxReliefM:number};
     tracks:StationTrack[];                       // 1..5, index 1 first
     freight:null|{kind:'goods-shed'|'freight-yard';side:1|-1;builtYear:number;constructionCost:Money};
     siding:null|{industryId:Id<'industry'>}};    // set only for loading points
interface StationTrack {index:number;stopNodeId:Id<'node'>;edgeIds:Id<'edge'>[];offsetM:number;usableLengthM:number;
  use:'platform'|'freight';direction:'a-to-b'|'b-to-a'|'any';bay:null|'a'|'b'}
// operations.stationStats[stationId]
{platformWaitTicks:number[];freightLeftBehind:number[];freightHandled:number[]}   // 10, 10 and 30 daily buckets
// operations.advice
{dismissedUntilDay:Record<string,number>}
```

Migration 15 to 16 turns every `single-platform` layout into `platform-tracks` with one track and the same node and edge IDs. `station.nodeId` stays the stop node of track 1, so coverage and old tests keep working. All readers go through `stationTracks(station)`.

Commands: `expandStation {stationId, option:'track'|'bay'|'goods-shed'|'freight-yard'|'lengthen', side, quotedCost, expectedRevision}`, `connectIndustry {industryId, curves, from, quotedCost, expectedRevision}`, `dismissAdvice {key}`. Advice itself is a pure function `stationAdvice(state)` evaluated once a day.

Station service: `advanceDwell` asks the dispatcher for the arrival track of the next stop and paths to that track's stop node. A route still lists stations, never tracks.

### B.6 Looks and models

Stations keep the era family of their building year (before 1920, 1920 to 1959, from 1960). Modules use the family of the year they are built, so an old station can have a concrete side platform from 1965. Side platforms, extra track, buffer stops and ramps are procedural like today's platform. New models: goods sheds, loading ramp, yard crane, buffer stop, signals, switch stand (list in E).

### B.7 Tests, risks, effort

Node tests: track 2 on a 90 m halt and on a 400 m terminal; bay when one approach curves; refusal under a train; two trains dwell on different tracks and never share an edge; per-stop limit leaves the rest in the industry and counts it; migration keeps IDs, routes and cash; advice appears at the thresholds and stays away after dismissal; a repeated command charges once.

Browser tests: accept the card for track 2 and watch two trains cross in Sundvik; build a goods shed and see the limit change in the station panel; connect the sawmill with one click.

| Risk | Answer |
|---|---|
| Approach geometry rarely allows a full loop track at small halts | Bay track fallback; suggested stations (D25) already point at their partner, which gives straight approaches |
| Cards annoy | One at a time, 30-day silence, none in the first ride |
| The per-stop limit changes existing balances | Base 80 is above every consist the office can sell today; a balance run per region is part of S1 |

Effort: S1 (track 2, bay, shed, cards) L. S2 (yard, siding, lengthening, tracks 3 and 4) L.

## C. Production areas and industries

### C.1 What exists today

- `IndustryRecipe {inputs, outputs, cycleTicks, storageCapacity}` and `advanceIndustries` run every tick; a cycle needs all inputs and room for the output (`src/simulation/industry.ts`).
- Norway: forest (20 timber a day) at (4890, 5030) and sawmill (10 timber to 7 lumber per half day) at (2420, 3290), fixed in `addNorwayIndustries`.
- Rhine and Tyne: coal wharf or coal mine, iron mine, steelworks, oil terminal and export harbour, placed by a spiral search around the towns (`addRegionalIndustries`). The harbour needs steel and oil together for a cycle. If only one arrives, its store fills to 600 and deliveries stop for good.
- Arizona has no industries.
- Wagons: Norway has one freight wagon (timber, lumber 40). Rhine and Tyne have open mineral wagon (coal, ore 25), hopper from 1935 (45), covered van (lumber, steel 28), stake wagon (timber, steel 35) and tank wagon (oil 28).
- Freight pays `30 + 4 per km` per unit on delivery (`src/content/tariffs.ts`).
- Drawing: Norway uses the `norway-sawmill` model; Rhine and Tyne place `mine`, `factory` or `warehouse` models with crates, a crane and a barge (`src/rendering/regional-placement.ts`). Trees keep 58 to 65 m away from industries. Nothing moves, and the forest industry has no visible site.
- Planned elsewhere and not repeated here: cargo `materials`, a brickworks for Rhine and Tyne, the town store of 120 units, construction sites and the freight forecast of the bank.

### C.2 Cargo and wagons

New kinds: `produce` (grain, milk, grapes, cattle: "Agrarprodukte"), `food` ("Lebensmittel"), `stone` ("Gestein") and `goods` ("Waren"). Cement works make `materials`, so towns need no further building cargo. `paper` follows in P3.

| Cargo | Existing wagon that carries it (capacity added, no new model) |
|---|---|
| produce, food, goods | Covered goods van 24 (Rhine, Tyne); Fjord freight wagon 30 (Norway, until the covered van exists) |
| stone | Open mineral wagon 25, hopper 45 |
| materials | as planned: covered van 28, open mineral wagon 25; Fjord freight wagon 40 |

New wagons, in order of need: `fjord-covered-van` (1900, produce, food, goods, materials 30; P2), `*-silo-wagon` (1960, produce and materials 50; P3), Arizona stock car (P3).

### C.3 Catalogue

Rates are per cycle at level 1 in the steam era. A cycle of 1,200 ticks is one day.

| Definition | Inputs | Outputs | Cycle | Store | Workers | Notes |
|---|---|---|---|---|---|---|
| `forest` (exists) | | timber 20 | 1,200 | 500 | 20 | Felling area, C.6 |
| `sawmill` (exists) | timber 10 | lumber 7 | 600 | 500 | 40 | |
| `farm` | | produce 12 | 1,200 | 300 | 15 | Fields, C.6 |
| `cooperative` | produce 12 | food 10 | 1,200 | 400 | 30 | Dairy in Norway, wine cooperative on the Rhine, grain store on the Tyne |
| `brickworks` (schema 13) | | materials 20 | 1,200 | 600 | 60 | Owned by the town design |
| `quarry` | | stone 24 | 1,200 | 600 | 50 | Hillside face |
| `cement-works` (from 1920) | stone 12, coal 4 | materials 16 | 1,200 | 600 | 80 | |
| `coal-mine`, `iron-mine`, `coal-terminal`, `oil-terminal` (exist) | | 20 | 1,200 or 1,600 | 600 | 120 | |
| `steelworks` (exists) | coal 10, ore 15 | steel 12 | 900 | 600 | 300 | |
| `workshop` | lumber 6 (Norway) or steel 6 | goods 5 | 1,200 | 300 | 25 | Called "Fabrik" from 1930 |
| `freight-port` (exists) | steel 8, oil 4; on the Tyne also coal 20 | | 600 | 600 | 100 | Becomes an `any` sink |
| `pulp-mill` (Norway, from 1960, P3) | timber 20 | paper 10 | 1,200 | 600 | 150 | Paper goes to the harbour |

`IndustryRecipe` gains `mode:'all'|'any'`. `any` consumes each input on its own and is used for sinks; it removes the harbour trap described above.

Towns consume `food` at `population / 200` and `goods` at `population / 500` units a day (goods from phase 2), each with a store of 7 days. A delivery pays the freight fare plus 10 per unit. In the activity table of the town design, each adds 5 points on a day when the store is not empty, and activity stays capped at 100. The fastest possible growth is unchanged; a town with poor passenger share gets a second way to reach it.

### C.4 Chains per region

The first chain is the one the tutorial text, the first freight goal and the goods overlay point at.

| Region | First chain | Further chains | Later |
|---|---|---|---|
| Norway | Granli forest → Sundvik sawmill → lumber for building sites (exists) | Farm → dairy cooperative → food for towns. Sawmill lumber → workshop → goods | Pulp mill 1960; granite quarry → harbour |
| Middle Rhine | Brickworks → building material for towns (one step) | Vineyards and farms → wine cooperative → food. Coal wharf + iron mine → steelworks → harbour and, from 1960, towns. Slate and basalt quarry → cement works (1920) → materials | Steel → engineering works → goods. Oil terminal → harbour stays as it is |
| Tyne & Wear | Colliery → coal staith at the harbour (one step) | Colliery + iron mine → steelworks → harbour (shipyard). Brickworks → towns. Farm → grain store → food | Limestone quarry → cement works; engineering works |
| Arizona (P3) | Ranch → packing house → food | Copper mine (`ore`) → smelter (`steel`, labelled "Metall" by a campaign cargo label) → depot | Irrigated farms from 1920 |

The Middle Rhine was not a steel region. The existing steel chain stays because it is built and tested, and ironworks near Koblenz make it defensible. The regional character comes from wine, slate and river shipping.

### C.5 Siting

Sites are chosen once when a company is created, by a new pure module `src/content/industry-siting.ts`, from terrain masks and town positions only. Each rule scores candidate points on a 50 m grid and takes the best one, with the point's coordinates as the tie break.

| Industry | Rule |
|---|---|
| Farm | Slope below 6%, forest below 0.15, rock below 0.1, within 40 m height of the town, 500 to 1,400 m from the town centre. One per town, two for towns above 3,000 |
| Cooperative | 250 to 600 m from a town centre on the side of its farm, slope below 5% |
| Forest | Forest mask above 0.5 over a 320 m circle, slope below 35%, 1.5 to 5 km from the sawmill |
| Sawmill | Within 250 m of water (river power in 1900), slope below 6%, 300 to 900 m from a town |
| Mine | Slope 10 to 30%, rock above 0.3, 1.5 to 4 km from the nearest town, at least 60 m above it. Tyne colliery: flat ground allowed |
| Quarry | Slope 25 to 60% rising behind the site, rock above 0.4, 1 to 3 km from a town |
| Cement works | Within 600 m of the quarry and 300 m of water, slope below 5% |
| Steelworks | Slope below 5%, within 250 m of river or sea, 1.2 to 3 km from a town |
| Harbour, wharf, staith | Shore test of today's `addRegionalIndustries` |

Every site also needs a rail side: a strip of 150 by 12 m with slope below 4% beside the buildings, stored as an angle. Sidings and suggested halts aim at it. Sites keep 250 m from each other, 300 m from town centres (cooperatives and workshops excepted) and 120 m from the generator's principal corridor.

Existing companies: Norway keeps its two saved sites. When a later schema adds industries to a running company, the same search runs once in the migration with the player's tracks and stations as extra obstacles (60 m). A site that finds no place is skipped and reported on a card. This differs from the town design's advice against adding a factory to a running world; the clearance test removes its reason.

Footprints: the buildings of a site (60 by 40 m for most, 120 by 80 m for steel and cement) block new track. The planner refuses with "Das Gleis führt durch das Sägewerk." The rail side stays free. The check is the same hook that tests flat crossings.

### C.6 Visible areas

All of this is derived by the renderer from saved numbers. The simulation and the planner see no difference.

Felling area. The forest site has 12 coupes: sectors of 30° between 70 m and 320 m around it, without water, slopes above 35% and the 30 m rail clearance. `coupeIndex = floor(totalProduced / 600) mod 12`, so a coupe is felled every 30 days at level 1 and the rotation takes a game year. `totalProduced` only rises while the forest produces, and it stops producing when its store is full. Trees fall only while the railway hauls timber away.

| Coupe age (in coupes felled since) | Shown |
|---|---|
| 0, current | Trees removed one row at a time over the 600 units, stumps, brash, fellers, a horse team or tractor, log piles at the rail side |
| 1 to 3 | Stumps and saplings at 0.25 to 0.6 scale |
| 4 to 11 | Normal forest |

One tree in twelve stays as a seed tree. The renderer tags each tree instance of the site's quadrant with its coupe once, then rewrites only that coupe's instance matrices when `floor(totalProduced / 50)` changes. This is at most a few hundred matrices every two and a half days. The forest price factor for construction is not changed.

Fields. A farm has 4 to 6 parcels of about 60 by 90 m within 250 m, laid along the contours on slopes below 10%, clear of water, buildings and 12 m of track. They are one draped mesh per region with one shader. A uniform `rfSeason` (day of year divided by 360) picks ploughed, green, gold or stubble per parcel with a hash offset of a few days. Ground cover and trees are excluded through the existing blocked-ground mask. Track built later across a parcel clips it.

Quarry and spoil. The quarry model is a worked rock face placed against the slope the siting rule requires, with a derrick and crusher in front. Spoil heaps and stockpiles are models on the ground. No pit is cut. A real pit would be a new terrain operation kind with its own patch generator, quotes, validation and migration, and the planner would then route around a hole that exists for looks only.

### C.7 Levels

State per industry in `operations.industryState` (schema 17):

```ts
{level:1|2|3;score:number;producedToday:number;shippedToday:number;cyclesToday:number;
 totalProduced:number;daysHigh:number;daysLow:number;builtEra:'steam'|'transition'|'motor'|'modern';rebuildUntilDay:number|null}
```

- Target per day, 0 to 1000. Producer: `1000 * shippedToday / producedToday`, or 0 on a day without production. Processor: the lower of `1000 * cyclesToday / possibleCycles` and its shipped share. Sinks use the cycle share only.
- `score += trunc((target - score) / 14)`, the same smoothing as town satisfaction.
- Level 2 after 45 days in a row with a score of 700 or more, level 3 after a further 90 days at 750 or more. A level is lost after 90 days below 150, with a warning card at day 60. Level 1 is never lost.
- Output per cycle: 1, 1.5 and 2.25 times the table (written out as integers in content). Inputs scale the same way. Store: 1, 1.5, 2 times. Workers: 1, 1.6, 2.5 times.
- `advanceIndustries` keeps its loop and calls `recipeFor(definitionId, level, era)` in place of `industryDefinition`.
- A level change swaps the building model with the cross-fade of the town design and shows a banner: "Das Sägewerk Sundvik wächst: 50 % mehr Bretter."

Workers. From I2 an active industry at a station draws commuters from the nearest town that has a station on a shared route: `floor(workers / 4)` passengers a day in each direction, held for at most 3 days, paid at the passenger fare. They live in a small queue of their own, `operations.commuters`, handled by a new `src/simulation/commuters.ts` with one call from `servicePassengers`. A stalled industry sends nobody.

### C.8 Eras

Eras use the boundaries of `settlementEra`: 1900, 1920, 1960, 1980.

| Industry | steam 1900 | transition 1920 | motor 1960 | modern 1980 |
|---|---|---|---|---|
| Sawmill | Water wheel, frame saw | Electric mill, band saw, chimney for the kiln | Industrial plant with conveyor and chip silo | same, new cladding |
| Forestry | Axe, horse team | Crosscut saw, crawler tractor | Chainsaw, forwarder, timber lorry | Harvester |
| Farm and cooperative | Plough team, barn, hand hoist | Tractor, grain store with elevator | Combine, concrete silo with conveyor | Steel silos |
| Mines | Timber headframe, steam winder | Steel headframe | Concrete winding tower | Decline, see below |
| Steel | Blast furnace with hand-charged hoist | Skip hoist, more stoves | Converter hall | Electric arc hall |
| Cement | not available | Shaft kilns | Rotary kiln and silos | Preheater tower |
| Harbour | Steam crane | Level-luffing crane | same | Container gantry (P3) |

Rules:

- Output multiplier by era: 1, 1.25, 1.6, 1.6. Worker multiplier: 1, 0.9, 0.6, 0.4. Commuter traffic falls while freight grows.
- A site is rebuilt in the new look on its next level change, or by itself in a year fixed by a hash of its ID within 8 years after the era begins. A rebuild lasts 20 days, shows scaffolding from the town site models and produces at half rate.
- Decline. Tyne collieries and the Rhine iron mine produce 0.75 times from 1960 and 0.4 times from 1980, announced on their card 5 game years ahead: "Die Zeche wird ab 1960 weniger fördern." From 1960 the coal wharf and the harbour offer imported coal and ore at the full rate, so the steelworks can be supplied by a new line. Nothing closes completely and no track is removed.
- With today's calendar a player reaches 1920 after 15 hours at 8x. The "Epochentempo" option of the town design applies here unchanged.

### C.9 Bank forecast and goals

The bank's forecast counts freight "only when source, buyer and a suitable wagon exist, limited by daily production". A pure helper `freightPotential(state, stationIds)` in a new `src/simulation/industry-forecast.ts` returns, per cargo, `min(source rate at its current level, sink rate, wagon capacity * trips per day)`. The bank calls it. Level growth is left out, in line with its cautious 0.9 factor.

First freight goals, placed after the first passenger goal: Norway "Bring 40 Stämme zum Sägewerk", then "Liefere 40 Bretter nach Granli" (both types exist). Rhine: "Liefere 60 Baustoffe nach St. Goar". Tyne: "Bring 100 Kohle zum Hafen". New goal type: `industryLevel`.

### C.10 Interface

Industry card: name and level ("Sägewerk Sundvik · Stufe 2"); "Braucht: Stämme 10" and "Liefert: Bretter 7" with store bars; one status line ("läuft", "wartet auf Stämme", "Lager voll: wartet auf Wagen", "wird umgebaut"); who buys the output and how far away; workers; the next level as a progress bar with one sentence of advice; buttons "Gleis anschließen" and "Strecke vorschlagen". Until an industry is served, the card shows only the first three lines and the buttons.

Goods overlay "Warenfluss": an arrow from each producer to its nearest buyer, coloured by cargo, as thick as the units per day moved by rail; a grey dashed arrow where nothing is carried yet. Before the first freight train only the first chain of the region is drawn.

### C.11 Tests, risks, effort

Node tests: every recipe at every level and era conserves integers; `any` sinks consume one input alone; score and levels are exact over 200 days and identical after save and load; a stalled forest does not advance its coupes; siting is identical for the same seed, respects every rule and never lands on Norway's suggested first line; migration siting avoids player track; food and goods deliveries pay once and never exceed the store; forecast stays within 0.5 to 1.1 of a simulated freight line; 720-day run stays below the 2 ms per tick limit of `ledger-growth.test.ts`.

| Risk | Answer |
|---|---|
| Too many goods confuse a beginner | Overlay and card show one chain until the first freight train runs |
| Decline punishes a line the player built | Announced 5 years ahead, never to zero, imports give the same works a new source |
| Levels make freight a money printer | Sinks are bounded by town stores and port cycles; a balance run per region closes each slice |

Effort: I1 M, I2 L, I3 L, eras L.

## D. Animated buildings

### D.1 Constraints found

- Imported models are joined into one mesh per material (`import_generated_asset.py` calls `object.join`; the loader merges by material before instancing). Node hierarchies do not survive, so glTF clips have nothing to drive.
- `AnimationMixer` needs a script update per object and frame and cannot be instanced.
- All realism shaders already share `rfTime` (`RealismUniforms` in `src/rendering/realism/shared.ts`), which runs on while the game is paused.
- Fixed views today: 50 to 170 main calls and 1.1 to 1.7 million triangles; limits 300 and 2.0 million. Decoded textures as reported by `npm run validate:assets`: 123.6, 115.3 and 123.6 MiB against the 128 MiB limit of the three large packs, and 37.5 against Arizona's 40.

Decision: no glTF animation clips anywhere. Moving parts are authored as separate objects in Blender, and the importer bakes their motion into vertex attributes before joining.

### D.2 Standard for the artist

A moving part is its own object, named `<kind>_<name>`, with its origin at the pivot and its local Z along the axis. The importer spec lists it under `animated` with rate and amplitude. Generated meshes are fused, so parts are either cut out by a box given in the spec or authored as simple geometry, as the importer already does for canopies and pantographs (`keep_parts`).

| Kind | Node names | Motion in the vertex shader | Parameters |
|---|---|---|---|
| 1 `spin` | `spin_wheel`, `spin_rotor`, `spin_headframe_wheel`, `spin_saw`, `spin_kiln`, `spin_drum` | Rotation about the axis through the pivot, `angle = rate * t` | rate in rad/s |
| 2 `swing` | `swing_jib`, `swing_door`, `swing_arm` | `angle = amplitude * sin(rate * t + phase)` | amplitude, rate |
| 3 `slide` | `slide_sawframe`, `slide_hook`, `slide_piston`, `slide_carriage` | Translation along the axis, `amplitude * sin(rate * t + phase)` | amplitude in m, rate |
| 4 `bob` | `bob_barge`, `bob_logs` | Vertical sine plus a small roll | amplitude, rate |
| 5 `scroll` | `scroll_conveyor`, `scroll_flume` | Fragment shader shifts U by `rate * t` | rate in UV/s; the part's UVs run along the belt |
| 6 `flicker` | `flicker_furnace`, `flicker_forge`, `flicker_weld` | Emissive strength from two sines and a hash | base, depth |
| 7 `reveal` | `reveal_pile_1` to `reveal_pile_4` | Vertex collapses to the pivot when the instance fill is below the part's threshold | threshold 0 to 1 |

Empties (not meshes): `smoke_origin_<n>`, `steam_origin_<n>`, `door` (as today), `rail_side` (where track meets the site), `worker_<n>` (standing spots).

Baked attributes, on animated models only: `_RF_PIVOT` (vec3, model space), `_RF_AXIS` (vec3) and `_RF_ANIM` (vec4: kind, rate, amplitude or threshold, phase). Static vertices carry kind 0. The first task of slice D0 is to prove that Blender 4.0.2 exports these and that the installed `GLTFLoader` delivers them. If either fails, the same ten numbers go into `TEXCOORD_1` to `TEXCOORD_3` and `COLOR_0`, which both ends are known to keep. `tools/validate-assets.ts` checks that every `animated` entry of a spec appears in the attributes and that pivots lie inside the model bounds.

### D.3 Renderer

New folder `src/rendering/works/`:

- `anim-material.ts` patches the standard material once (`onBeforeCompile`, keeping the alpha test chunk) with the seven kinds. All animated works share this program.
- Each instance has `instanceWork` (vec4: time offset, freeze time or -1, fill 0 to 1, intensity). The effective time is `(freeze >= 0 ? freeze : rfWorkTime) - offset`. When an industry stops, the script writes the current time into `freeze`. When it starts again, it adds the stopped duration to `offset`, so wheels continue from where they stood.
- `works-state.ts` compares industry snapshots at most once a second and writes instance attributes only for industries whose status, level or fill bucket (quarters of the store) changed. No script runs per building and frame.
- `rfWorkTime` is a new shared uniform: it advances with game speed capped at 2x and stands still while paused. The town design needs the same clock for cranes and mixers; whoever lands first adds it to `RealismUniforms`.
- `smoke.ts`: one instanced batch of camera-facing quads. Cap 96 particles on high, 48 on medium, none on low. The 16 active emitters nearest the camera target within 1,500 m get 6 puffs each, chosen again twice a second. A puff's age is `fract(rfWorkTime * rate + seed)`; position, size and fade follow from age, wind and origin in the vertex shader. Steam uses the same batch with a white tint, short life and a burst pattern. Furnace glow is `flicker` plus the existing bloom.
- State mapping: producing means animation and smoke on; waiting for input or store full means frozen, no smoke, lamps on at dusk; level sets intensity (smoke rate, number of lit windows) and the `reveal` fill of stockpiles follows the store.
- One-shot events: the falling tree in the active coupe is one spare tree instance with a `swing` whose start time the script sets, at most once every 20 s and only when the camera is within 600 m. The logging team, plough team and yard workers are staffage placed once a day through new roles `felling`, `field`, `quarry` and `yard` in `staffage-placement.ts`.

### D.4 Budgets

| Item | Limit |
|---|---|
| Added main draw calls with industries in view | 10: up to 4 building batches, 1 merged props mesh, 1 smoke, 1 fields, 1 signals and switch stands, 2 spare |
| Materials per industry model | 1 at each LOD (facade, windows and emissive in one texture; no separate glass meshes) |
| Triangles, normal works | 3,400 at LOD 0, 600 at LOD 1 |
| Triangles, large works (steel, cement, colliery, staith) | 6,000 and 900 |
| Triangles, props and staffage | 600 and 150 |
| Added triangles in an industry view | 60,000 |
| LOD switch | 300 m with 15% hysteresis; animation and smoke only at LOD 0; props to 600 m; fields to 2,500 m then a flat tint |
| Texture per model | 256 px base colour at LOD 0 (0.33 MiB decoded with mips), 128 px at LOD 1; props share one 512 px atlas per region |
| Texture per region for all of P1 | 6 MiB |
| Reflection pass | works are left out except at the shore |

The packs do not have 6 MiB free. Before P1 models land, the artist runs `tools/blender/glb_webp.py --edge 256` on the far LODs and small props that still embed 512 px textures until each region has 8 MiB of headroom. The limits in `validate-assets.ts` stay at 128 and 40 MiB.

Tiers: high has everything. Medium has no smoke beyond 48 particles, no falling tree and no field seasons beyond colour. Low compiles the static shader path: nothing moves, stockpile fill and site stages still show because they carry information. Reduced motion equals low for movement.

Tests: shader compiles on all tiers; a frozen instance does not move between two frames; restart continues without a jump; particle count never exceeds the cap; fixed views with a level 3 sawmill, a steelworks and a farm stay within calls and triangles; `validate:assets` passes with the new packs.

Effort: D0 S, the full renderer M.

## E. Asset list

Names: `<region|shared>-<industry>-<era>-<level>` for buildings (era is the art year 1900, 1930, 1960 or 1990), `<region|shared>-<group>-<object>` for props and staffage. `shared` models are entered in each pack through `tools/share-generated-assets.ts`. Each model has LOD 0 and LOD 1 and a provenance entry in `licenses/HIGGSFIELD_GENERATED_ASSETS.md`. Estimate: 8 credits a model on average, 10 for large works, plus 15% for repeats.

### P1: 30 models, 240 to 290 credits

| # | ID | Footprint m | Nodes | For |
|---|---|---|---|---|
| 1 | `shared-signal-semaphore-1900` | 1 x 1 | `swing_arm` | N1 |
| 2 | `shared-signal-light-1960` | 1 x 1 | lamp material | N1 |
| 3 | `shared-switch-stand-1900` | 1 x 1 | `swing_arm` (target) | N1 |
| 4 | `shared-buffer-stop` | 3 x 3 | | S1 |
| 5 | `norway-goods-shed-1900-1` | 18 x 8 | `swing_door`, `worker_1` | S1 |
| 6 | `shared-goods-shed-1900-1` (brick, Rhine and Tyne) | 20 x 9 | `swing_door`, `worker_1` | S1 |
| 7 | `shared-yard-ramp-1900` | 14 x 5 | | S1 |
| 8 | `shared-yard-crane-1900` | 5 x 5 | `swing_jib`, `slide_hook` | S1 |
| 9 | `shared-yard-porter` (staffage with barrow) | | | S1 |
| 10 | `norway-sawmill-1900-1` (replaces `norway-sawmill`) | 26 x 14 | `spin_wheel`, `slide_sawframe`, `scroll_flume`, `smoke_origin_1`, `rail_side` | I1 |
| 11 | `norway-sawmill-1900-2` | 40 x 18 | as 10 plus `slide_carriage` | I1 |
| 12 | `norway-forestry-1900-1` (camp hut and loading ramp) | 20 x 12 | `smoke_origin_1`, `rail_side` | I1 |
| 13 | `shared-forestry-log-pile` | 8 x 4 | `reveal_pile_1` to `_4` | I1 |
| 14 | `shared-forestry-stumps` (patch with brash) | 10 x 10 | | I1 |
| 15 | `shared-forestry-horse-team-1900` | | | I1 |
| 16 | `shared-forestry-feller-1900` | | | I1 |
| 17 | `shared-lumber-stack` | 6 x 3 | `reveal_pile_1` to `_4` | I1 |
| 18 | `norway-cooperative-1900-1` (dairy) | 22 x 12 | `swing_door`, `smoke_origin_1`, `rail_side` | I2 |
| 19 | `shared-cooperative-1900-1` (brick store with hoist) | 24 x 12 | `slide_hook`, `swing_door`, `rail_side` | I2 |
| 20 | `shared-farm-plough-team-1900` | | | I2 |
| 21 | `shared-farm-sheaves` | 6 x 6 | `reveal_pile_1` to `_3` | I2 |
| 22 | `tyne-colliery-1900-1` (large) | 50 x 30 | `spin_headframe_wheel` (2), `smoke_origin_1`, `steam_origin_1`, `rail_side` | I3 |
| 23 | `rhine-mine-1900-1` (adit and tipple on a slope) | 30 x 20 | `slide_carriage`, `scroll_conveyor`, `rail_side` | I3 |
| 24 | `shared-steelworks-1900-1` (large) | 110 x 60 | `flicker_furnace`, `slide_carriage` (hoist), `smoke_origin_1` to `_3`, `rail_side` | I3 |
| 25 | `rhine-quarry-1900-1` (face, derrick, crusher) | 60 x 40 | `swing_jib`, `slide_hook`, `spin_wheel`, `rail_side` | I3 |
| 26 | `shared-cement-1930-1` (large) | 80 x 40 | `smoke_origin_1`, `smoke_origin_2`, `scroll_conveyor`, `rail_side` | I3 |
| 27 | `tyne-staith-1900-1` (coal drops at the river, large) | 60 x 12 | `swing_arm` (chute), `rail_side` | I3 |
| 28 | `shared-stockpile-bulk` (tinted for coal, ore, stone) | 12 x 8 | `reveal_pile_1` to `_4` | I3 |
| 29 | `shared-harbour-crane-1900` (replaces the static cranes) | 8 x 8 | `swing_jib`, `slide_hook`, `steam_origin_1` | I3 |
| 30 | `shared-works-labourer` (staffage with shovel) | | | I3 |

Reused without credits: `norway-barn`, `norway-stabbur`, `norway-house-farm`, `rhine-barn` and `tyne-barn` as farms; `rhine-factory` and `tyne-factory` as workshops; `rhine-warehouse`, `tyne-warehouse`, barges, crates, tanks; `staffage-hay-cart`; the town design's `works-brickworks` (we ask its artist to add `smoke_origin_1` and `rail_side`), its `site-*` scaffolds for rebuilds and its `build-pile-*` props.

Order of generation: 10, 13, 14, 16 (D0 and I1), then 1 to 4, then 5 to 9, then 11, 12, 15, 17, then I2 and I3.

### P2: 24 models, about 200 credits

Sawmill 1930-2 and 1960-3; cooperative 1930-2 (elevator) and 1960-3 (silo, conveyor); colliery 1930-2 and 1960-3; steelworks 1960-2; cement 1960-2; quarry for the Tyne; `shared-workshop-1900-1` and `shared-factory-1930-2`; goods shed 1960; yard gantry crane 1960; harbour crane 1960; signal box 1900 and 1960; crawler tractor 1930, forwarder 1960, farm tractor 1930, combine 1960; `fjord-covered-van`; Norway dairy 1930; water tower with `swing_arm` spout; lineside hut.

### P3: about 20 models, not funded by the current credits

Norway pulp mill 1960; logging tramway (small locomotive and bogies); harvester 1990; modern silos and arc furnace hall; container gantry; silo wagon; Arizona ranch, packing house, copper mine, smelter and stock car; engineering works 1960; granite quarry for Norway.

Credits: about 900 available, up to 350 in use by the town artist. P1 and its reserve fit in the remainder with about 250 left, which pays for P2. P3 needs a new allowance.

## F. Implementation plan

Running streams and the files they hold: town simulation (schema 13: `simulation/town-development.ts`, `city.ts`, `transfer.ts`, `domain/*`, `persistence/save.ts`, `application/trains.ts`), bank (schema 14: `finance.ts`, `accounting.ts`, `ledger-compaction.ts`, `save.ts`), town rendering (`src/rendering/town/*`, settlement and road files), preview company (`content/norway-preview.ts`). `main.ts`, `fjord-renderer.ts`, `domain/model.ts`, `operations.ts`, `save.ts` and the locale files are shared and must be touched by one slice at a time.

| Slice | Start | Owner | Files owned | Schema | Effort | Depends on |
|---|---|---|---|---|---|---|
| D0 Animation standard | now | Artist + industry rendering | new `src/rendering/works/anim-material.ts`, `tools/blender/import_generated_asset.py` (animated parts), spec for model 10, `tools/validate-assets.ts` (new check only) | none | S | nothing |
| A-P1 Models | now | Artist | `tools/blender/generated/*`, packs, licence file; texture diet first | none | L | D0 for animated ones |
| N1a Network core | now | Network programmer | new `src/rail/turnout.ts`, `passing-loop.ts`, `blocks.ts`, `src/content/turnouts.ts`, `src/simulation/dispatch.ts`; edits `src/rail/graph.ts` (turn restrictions), `src/simulation/occupancy.ts`, `simulation/trains.ts` (authority); new `src/rendering/track/turnout-mesh.ts` | none (reservations keep their shape; loops come from a test fixture) | L | nothing |
| I1a Works rendering | now | Industry rendering | new `src/rendering/works/*` (placement, state, smoke, felling), new staffage roles | none | M | D0 |
| N1b Branch and loop in the game | after 14 merges | Network programmer | `application/construction.ts`, `ports.ts`, `domain/*`, `save.ts` (15), `ui/rail-connections.ts`, new `ui/branch-tool.ts`, `main.ts`, `track-mesh.ts` (`omit`), locales | 15 | L | N1a |
| I1b Forestry visible | after 15 | Industry sim + industry rendering | `simulation/industry.ts`, new `content/industry-levels.ts`, `ui/industry-status.ts`, `fjord-renderer.ts` hook, `save.ts` (17) | 17 | M | I1a, 13 |
| S1 Second track and goods shed | after N1b | Station programmer | `rail/station-layout.ts`, `station-upgrade.ts`, `application/stations.ts`, `simulation/station-service.ts`, `transfer.ts` (limit), new `simulation/station-advice.ts`, `rendering/station-platform.ts`, new `ui/advice-card.ts`, `save.ts` (16) | 16 | L | N1b, 13 |
| I2 Farms and cooperative | after I1b | Industry sim + rendering + town sim owner for the activity lines | new `content/industry-siting.ts`, `simulation/commuters.ts`, `works/fields.ts`; `content/industries.ts`, vehicles, `city.ts` or `town-development.ts` (food, goods), goods overlay | 18 | L | I1b |
| I3 Coal, ore, steel, stone, cement | after I2 | Industry sim + rendering | `content/industries.ts` (`any` sinks, new sites), `europe.ts` goals, `simulation/industry-forecast.ts`, models 22 to 30 | 19 | L | I2, 14 for the forecast |
| S2 Freight yard, siding, longer platform | after S1 | Station programmer | as S1, plus `connectIndustry` | 20 | L | S1, I1b |
| N2 Wye, remove loop, loops on bridges | after N1b | Network programmer | `rail/*`, `construction.ts` | none | M | N1b |
| E1 Eras and decline | after I3 | Industry sim + artist P2 | `content/industry-levels.ts`, works placement | 21 | L | I3, calendar option of the town design |
| N3 Double track | last | Network programmer | `rail/passing-loop.ts`, dispatcher | none | L | N2 |

Three programmers and the artist can start today on D0, A-P1, N1a and I1a without touching a file of the running streams. N1a must tell the town stream that `simulation/trains.ts` is taken.

Acceptance, as what the player can do:

- D0: the Sundvik sawmill's wheel turns and its saw frame moves while it has timber, and both stop when the store is empty. Tests: attribute check in `validate:assets`, one browser screenshot pair. Low tier is static.
- N1a (seen through a test scene `?scene=loop`): two trains on a prepared line cross in a loop and never share an edge. Tests as in A.8 without the interface.
- N1b: the player draws a branch from the middle of the Sundvik to Granli line to Fjellhavn, sees the turnout and its price, builds a loop from the capacity warning with one click, and reads why a train waits. Two trains now earn more than one.
- I1b: the player sees the forest thin out coupe by coupe while timber is hauled, sees it stop when trains stop, and gets the sawmill to level 2 with its larger building.
- S1: the player accepts "Sundvik braucht ein zweites Gleis", watches two trains stand side by side, builds a goods shed and loads twice as much per stop.
- I2: the player finds a farm with fields that change through the year, carries produce to the cooperative and food to a town, and sees the town card credit it.
- I3: on the Tyne the player carries coal to the staith as a first goal, then feeds the steelworks; on the Rhine the player supplies the cement works from the quarry and building sites from the cement works. Furnace glow and smoke show which works run.
- S2: the player connects the sawmill with "Gleis anschließen" and turns a busy station into one with a freight yard.
- E1: with the fast calendar, the player sees the sawmill rebuilt as an electric mill and gets the colliery warning 5 years ahead.

Every slice ends with `npm run check`, its Node tests, one browser journey in German and English, the fixed-view budget probe and, where money changes, a 360-day balance run per region.

## G. Beginner guardrails

- The first ride does not change. Its seven steps never show a snap marker on track, a loop button, an advice card or an industry level. All of these unlock after the first fare.
- A feature appears when the player meets its problem: the loop with the second train, track 2 with waiting trains, the shed with freight left behind, the goods overlay with the first freight wagon.
- One click each: "Ausweiche bauen", "Zweites Gleis", "Güterschuppen", "Gleis anschließen", "Strecke vorschlagen" from an industry card. Each shows a preview and a price before it spends.
- Every refusal names the reason and the next step in one sentence, in German and English, with text and pattern as well as colour.
- Trains choose tracks and obey blocks without settings. The game cannot lock up, because of the capacity warning and the breaker.
- Freight is never refused for a missing facility. A facility makes it faster.
- One card at a time, and never one that spends without a click.
- Industry cards and the overlay start with one chain and three lines.

Not to build:

- Player-built signals, signal types, path or priority settings.
- Shunting, stabling tracks, locomotive run-rounds, individual wagon stock and re-forming trains (STX-05 of the older plan). "Add a coach" from the town design is enough.
- Manual platform assignment per route.
- Flat crossings, slip switches, three-way turnouts, curved turnouts.
- Terrain pits, mining subsidence, deforestation that changes prices or terrain.
- Passenger classes, timetables, cargo ageing or spoilage.
- Industry ownership, industry construction by the player, prices that follow supply and demand.
- Closing industries or removing track as an event.
- Road vehicles that carry cargo. Carts and lorries stay scenery.

## H. Harbours, shipping and fishing (addendum)

### H.1 What exists today

- Rhine and Tyne each have three water-side industries: a coal wharf (Rhine only, a source), an oil terminal (source) and the export harbour `freight-port` (sink for steel and oil). `addRegionalIndustries` places them with a shore test: land 2 m above water, water within 200 m, slope below 16%.
- The renderer draws them as a warehouse with crates, a static crane and a barge (`regional-placement.ts`). Nothing moves and no ship ever calls.
- Boats exist only as staffage with the role `mooring`: rowing boat, steam launch, Rhine passenger steamer, Tyne tug (`staffage-placement.ts`). Water has reflection and waves.
- Norway has no harbour and Arizona has no navigable water.
- Section C adds the Tyne coal staith as the first Tyne chain and the `any` sink mode.

### H.2 Design

A harbour is an industry site on the shore where cargo leaves or enters the map. The railway serves it like any other industry. Ships are traffic the player watches and never controls.

- Export quay: an `any` sink. It pays the normal freight fare plus an export bonus per unit, and its store limits how much it takes.
- Import quay: a source for cargo the region lacks. It pays the plain freight fare when the railway delivers the cargo inland.
- Fishing harbour: a source of the new cargo `fish`. Towns accept fish as food, one for one, in the food store of section C.3. Fish does not spoil in this version; the town's 7-day store is the only limit. A cannery (from 1920, P2) turns fish 10 into food 12.
- Ships call in step with the cargo handled. A ship arrives on a fixed lane, moors, the cranes work, and it leaves. On the Rhine the same lane carries barges and the existing steamer as scenery between calls.

Export and import sites are separate industry records that share one quay, as the Rhine wharf, terminal and harbour already are. The player sees one card, "Hafen Fjellhavn", with an export and an import list.

| Region | Export (sink) | Import (source) | Fishing |
|---|---|---|---|
| Norway | Fjellhavn: lumber, stone, goods, later paper | Fjellhavn: coal, produce (grain) | Sundvik fishing harbour |
| Middle Rhine | River port: steel, materials, goods (existing `freight-port`) | Coal wharf and oil terminal (exist), produce | none |
| Tyne & Wear | Coal staith: coal. Harbour: steel, goods | Ore from 1960 (C.8), produce | North Shields fish quay |
| Arizona | none | none | none |

The first freight chain per region does not change: forest to sawmill in Norway, brickworks on the Rhine, colliery to staith on the Tyne. Harbours are the second step: they give lumber, steel and goods a buyer that does not depend on town size, and they feed towns that have no farm.

### H.3 Rules

Recipes at level 1, per cycle of 1,200 ticks:

| Definition | Mode | Inputs taken | Outputs | Store |
|---|---|---|---|---|
| `harbour-export` | `any` | coal 20, ore 20, stone 20, lumber 14, steel 12, goods 8, materials 12, paper 10 (only the kinds in the region table) | | 600 |
| `harbour-import` | | | per region table: coal 10, ore 10, produce 10 | 400 |
| `fishing-harbour` | | | fish 14 | 300 |
| `cannery` (P2) | `all` | fish 10 | food 12 | 300 |

- Export bonus per delivered unit, added to the freight income of the same delivery: coal 6, ore 6, stone 4, materials 6, lumber 10, paper 14, steel 18, goods 20. The cap is the store: when it is full the harbour accepts nothing until the next cycle empties it.
- Imports run at half the rate of a local producer and carry no bonus, so a local mine or farm stays the better source.
- Levels follow C.7 with the cycle share as the score. Level 2 and 3 take and deliver 1.5 and 2.25 times as much and add a second and third berth.
- Fish: towns count fish toward the food need `population / 200`. The delivery bonus is the food bonus of 10.
- Wagons: `fish` rides in the covered van (24) and the Fjord freight wagon (30).
- Ship calls are a function of a saved counter and need no state of their own. One shipload is 120 units. With `f = (totalHandled mod 120) / 120`, the lane is empty for `f < 0.4`, a ship approaches from 0.4 to 0.5, lies at the quay with working cranes from 0.5 to 1, and leaves when `f` wraps. A reload shows the same ship in the same place. If cargo stops, the ship waits at the quay.

Siting, in `industry-siting.ts`:

| Rule | Value |
|---|---|
| Quay strip | 120 by 25 m (fishing harbour 60 by 20 m), slope below 3%, 1.5 to 3 m above water |
| Depth at the quay | at least 3 m (water level minus heightfield) along the quay line, 40 m out |
| Shelter | open water in at most 150° of the horizon within 2 km; fishing harbours prefer bays |
| Lane | a path over water cells at least 5 m deep (2 m for fishing boats and Rhine barges) from the quay to a map edge, found once by breadth-first search and cached; no lane, no harbour |
| Rail access | a rail side of 150 by 12 m behind the quay, and a ground route without bridge or tunnel from it to the nearest town, tested with the terrain walk of "Suggest a route" |
| Distance | 400 to 2,500 m from a town centre; 250 m from other sites, except the records of the same quay |

Station relation: a harbour within a station's catchment is served there with the per-stop limit of B.4. The harbour siding is the private siding of section B ("Gleis anschließen", 240 units per stop) and ends on the quay's rail side.

Eras:

| Era | Ships | Cranes | Fishing |
|---|---|---|---|
| 1900 | Steam coaster, sailing ketch | Wooden derrick, hand hoist | Open boats, drying racks |
| 1920 | Steam coaster | Steam crane on rails | Steam drifter, smokehouse, cannery |
| 1960 | Motor coaster | Level-luffing portal crane | Trawler, ice works |
| 1980 | Container feeder | Gantry; a level 3 harbour and a station freight yard beside it become a container terminal (per-stop limit 600 for goods and food) | Stern trawler |

### H.4 Data and schema

Schema 22 in the list of this document (merge order decides the real number). It adds `fish` to `CargoKind`, the four definitions, and a harbour record:

```ts
// operations.harbours
{key:string;townId:Id<'town'>|null;industryIds:Id<'industry'>[];quayAngleRad:number;totalHandled:number}[]
```

`totalHandled` rises with every unit an export record consumes or an import or fishing record ships. Migration: on the Rhine and the Tyne the existing wharf, terminal and `freight-port` records get one harbour record each at their saved positions, and `freight-port` switches to the `harbour-export` recipe of its region. Norway and running companies get new sites through the migration siting of C.5. Lanes are derived from terrain and site and are not saved. No command is needed.

### H.5 Rendering and assets

- New `src/world/ship-lanes.ts` (pure lane search) and `src/rendering/works/harbour.ts`. A ship moves along its lane by one matrix write per frame, and only while it is under way; at most three ships move in a view. This is the one exception to the rule of no per-frame script, and it costs less than a train. Hull motion is the `bob` kind.
- Cranes use the section D kinds: slew is `swing_jib`, luffing is `swing_boom`, hoist is `slide_hook`. They run while a ship lies at the quay and the harbour is active, and freeze otherwise.
- Quay stockpiles use `reveal` with the export store. Fishing boats lie at the pier when the store is full and are out on the lane otherwise.
- Budgets: ships 4,000 and 700 triangles, quay 6,000 and 900, one material each, 256 px textures. A harbour view adds at most 4 calls on top of D.4.

| Priority | ID | Nodes | Credits |
|---|---|---|---|
| H-P1 | `shared-harbour-quay-1900-1` (quay wall, warehouse, 120 x 25 m) | `swing_door`, `reveal_pile_1` to `_4`, `rail_side` | 10 |
| H-P1 | `shared-harbour-crane-1900` (number 29 of the P1 list; add `swing_boom`) | `swing_jib`, `swing_boom`, `slide_hook`, `steam_origin_1` | counted in P1 |
| H-P1 | `shared-ship-coaster-1900` (45 m) | `bob_hull`, `smoke_origin_1` | 10 |
| H-P1 | `norway-fishing-harbour-1900-1` (pier, sheds, drying racks) | `rail_side`, `smoke_origin_1` | 8 |
| H-P1 | `tyne-fish-quay-1900-1` (brick sheds, slipway) | `rail_side`, `smoke_origin_1` | 8 |
| H-P1 | `shared-fishing-boat-1900` | `bob_hull` | 8 |
| H-P1 | `shared-fish-crates` | `reveal_pile_1` to `_3` | 6 |
| H-P2 | `shared-ship-ketch-1900`, `shared-harbour-crane-1930` (steam), `shared-cannery-1930-1`, `shared-ship-coaster-1960`, `shared-trawler-1960` | | about 45 |
| H-P3 | Container gantry, feeder ship, container stacks, stern trawler | | about 35 |

H-P1 is 6 new models and about 50 to 60 credits with repeats. It comes out of the 250 left after P1, which leaves about 190 for P2. The Rhine reuses `rhine-barge`, `rhine-passenger-steamer` and `rhine-warehouse`; the Tyne reuses `tyne-steam-tug`.

### H.6 Slice H1 "Hafen + Fischerei"

| Part | Start | Owner | Files | Effort |
|---|---|---|---|---|
| H1a lanes, ship sequence, cranes | after D0, parallel to anything | Industry rendering | new `world/ship-lanes.ts`, `rendering/works/harbour.ts` | M |
| H-P1 models | after P1 models 10 to 17 | Artist | specs, packs | M |
| H1b simulation, siting, card, schema 22 | after I3 (needs `any` sinks, `food`, the siting module) | Industry sim | `content/industries.ts`, `industry-siting.ts`, `transfer.ts` (bonus, fish as food), `ui/industry-status.ts`, `save.ts` | M |

The player can then carry lumber from the Sundvik sawmill to Fjellhavn harbour, watch a coaster come up the fjord, moor and be loaded by the crane, and bring fish from the fishing harbour to Granli as food. Tests: lane search is identical for the same seed and never crosses land; every harbour has a ground route; `any` export takes one cargo alone and stops at the store cap; bonus is paid once; ship phase is the same before and after save and load; fish fills the town food store and never exceeds it; migration keeps Rhine and Tyne positions and cash.

Risks: no valid quay in a narrow fjord arm (the site is skipped and reported, as in C.5); exports make freight too rich (bonus is a balance value, checked in the 360-day run); ships clip the shore at low tiers (lane keeps 20 m from land cells).

## I. Advisor hooks (addendum)

The advisor of the bank stream ranks opportunities and feeds the loan decision. The systems of this document give it facts through pure functions. They read state, write nothing, return whole numbers, and each must stay below 1 ms so that the advisor can call all of them once a day. They quote costs but leave income to the advisor's forecast. Each lives in the file of its owner.

Saved inputs they need: `operations.lineStats[routeId].heldTicks` (30 daily buckets, written by the dispatcher for the hold reasons `line` and `loop`; added to schema 15), `operations.stationStats` (schema 16), `operations.industryState` (schema 17) and `operations.harbours` (schema 22).

```ts
// src/simulation/dispatch-stats.ts (network programmer)
lineDelay(state):{routeId:Id<'route'>;trains:number;capacity:number;heldTrainHours30d:number;worstSection:{from:Id<'node'>;to:Id<'node'>;lengthM:number}}[]
passingLoopProposal(state,terrain,routeId):{edgeId:Id<'edge'>;atDistanceM:number;side:1|-1;usableLengthM:number;cost:Money}|{reason:string}
// src/simulation/station-advice.ts (station programmer)
stationTrackBenefit(state,terrain,stationId):{platformWaitTicks10d:number;trainsCalling:number;option:'track'|'bay'|null;cost:Money;reason:string|null}
freightLeftBehind(state,stationId):{units10d:Partial<Record<CargoKind,number>>;limitPerStop:number;nextModule:'goods-shed'|'freight-yard'|null;cost:Money}
sidingProposal(state,terrain,industryId):{lengthM:number;cost:Money;limitPerStop:240}|{reason:string}
// src/simulation/industry-forecast.ts (industry-sim programmer)
industryPotential(state,industryId):{level:1|2|3;score:number;served:boolean;producedPerDay:number;shippedPerDay:number;unservedPerDay:number;nextLevelPerDay:number|null;daysToNextLevel:number|null;blocker:'inputs'|'storage'|null}
freightPotential(state,stationIds:Id<'station'>[]):{kind:CargoKind;unitsPerDay:number;farePerUnit:Money;limitedBy:'source'|'sink'|'wagons'}[]
townSupplyGap(state,townId):{kind:'food'|'goods'|'materials';neededPerDay:number;deliveredPerDay:number}[]
harbourCapacity(state,harbourKey):{exports:{kind:CargoKind;freePerDay:number;bonusPerUnit:Money}[];imports:{kind:CargoKind;availablePerDay:number}[]}
```

| Opportunity type | Facts used | Message to the player |
|---|---|---|
| `build-loop` | `lineDelay`, `passingLoopProposal` | "Zwischen Sundvik und Granli warten Züge 14 Stunden im Monat. Eine Ausweiche für 62.000 macht die Strecke frei." |
| `expand-station-track` | `stationTrackBenefit` | "In Sundvik stehen Züge vor dem Bahnhof. Ein zweites Gleis für 85.000 lässt zwei Züge gleichzeitig halten." |
| `add-freight-module` | `freightLeftBehind` | "In Granli blieben in 10 Tagen 140 Stämme liegen. Ein Güterschuppen für 40.000 verdoppelt die Ladung pro Halt." |
| `connect-industry` | `industryPotential` (not served), `freightPotential` | "Das Sägewerk Sundvik hat keinen Bahnanschluss. Eine Strecke dorthin bringt bis zu 14 Bretter am Tag." |
| `connect-siding` | `sidingProposal`, `freightLeftBehind` | "Ein Anschlussgleis zur Zeche für 48.000 lädt dreimal so viel pro Halt." |
| `strengthen-line` | `industryPotential` (unserved output), `freightPotential` limited by wagons | "Im Wald Granli warten täglich 12 Stämme. Ein weiterer Güterwagen holt sie ab." |
| `grow-industry` | `industryPotential` (days to next level) | "Das Stahlwerk erreicht in 20 Tagen Stufe 2, wenn die Kohle weiter pünktlich kommt." |
| `supply-town` | `townSupplyGap`, `freightPotential` | "St. Goar fehlen täglich 12 Lebensmittel. Die Genossenschaft bei Boppard kann sie liefern." |
| `export-via-harbour` | `harbourCapacity`, `industryPotential` | "Der Hafen Fjellhavn nimmt täglich 14 Bretter mehr ab und zahlt 10 Zuschlag je Stück." |
| `import-for-town` | `harbourCapacity`, `townSupplyGap` | "Im Hafen liegt Getreide für Granli. Eine Güterlinie bringt es in die Stadt." |

For the bank, `freightPotential` and `harbourCapacity` are the freight side of a loan plan, and `lineDelay` is a reason to finance a loop on a line that already earns. The advice cards of section B stay the place where the player first meets track 2 and the goods shed. Once the advisor ships, it takes over the wording and the ranking, and `stationAdvice` only supplies the facts above, so the player never gets the same hint from two voices.
