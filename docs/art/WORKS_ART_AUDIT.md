# Audit of works, harbour, yard, building-site and era models

Date: 2026-12-27. Branch `studio/art4`. The owner's screenshot of the old sawmill started it: a wheel with an empty flume on dry ground, a mill with both a wheel and two factory chimneys, smeared windows, a saw-gate roof on thin posts, wire outlines where lumber should lie, all on an artificial plateau.

Each model was checked for function, structure, openings, stock at fill 0, 0.5 and 1, ground contact, and scale against a 1.8 m figure. The checks use Blender renders of the finished GLBs. Nothing was checked in the running game, because another job was measuring frame times on the same machine.

## Defects that affected many models

| Defect | Fix |
|---|---|
| Every squared timber and iron beam in the authored models was wound inside out. The game draws one side of a face, so posts, braces, headframes and cranes would have looked black and hollow. Blender's importer hides this, so the older contact sheets looked right. | Winding corrected in `works_arch.py`. `review_works.py --inside` now counts faces seen from behind. |
| Generated bodies had melted walls and windows. | Buildings are drawn in Blender. Windows and doors have casings, sills and glazing bars. |
| Models needed a levelled yard. | Walls, posts and plinths reach 1.8 m below the floor. |
| Stockpiles at fill 0 left wire frames. | Bearers belong to the first layer and disappear with it. The bulk bunker keeps its solid plank walls. |
| Smoke empties hung beside their chimneys. | Every `smoke_origin` and `steam_origin` sits on a stack, pipe or vent. A script compared all of them with the mesh. |

## Works and harbour

Close-ups are in `docs/art/generated/review/<id>.jpg`, contact sheets in `docs/art/generated/<id>.png`.

| Model | Defects found | Fix, or why it stays |
|---|---|---|
| `norway-sawmill-1900-1` | Dry flume and wheel, two chimneys on a water mill, blotchy windows, floating saw roof | New timber mill. Leat, sluice, breast wheel in a stone pit, tailrace. The axle enters the building. The saw bay has posts, plate and braces. One small stove chimney. |
| `norway-mill-race-1900` (new) | First version was a stone tank whose water stood above its rear wall | Culvert, dammed pond between earth banks, grating, braced flume |
| `norway-sawmill-1900-2` | Wheel and steam mixed; gate 0.7 m above the ground without a step | Steam mill with boiler house, stack and engine wheel. Cart dock with steps, sawdust chute, sorting table from the gate |
| `norway-forestry-1900-1` | Melted hut, wire log racks | Log cabin with turf roof, wood store, log deck on braced posts |
| `norway-cooperative-1900-1` | Blotchy windows, stack without boiler | Dairy with loading platform and a brick boiler house under the stack |
| `norway-goods-shed-1900-1`, `shared-goods-shed-1900-1` | Canopy without support | Canopy on brackets, platform at wagon height, cart gates behind, stairs |
| `shared-cooperative-1900-1` | Roof of the hoist gable came out through the back of the main roof | Gable shortened and kept below the ridge |
| `rhine-cooperative-1900-1` | Diagonal timbers crossed the gable windows | Bracing moved to the outer bays and above the windows |
| `shared-farmstead-1900-1` | Dung heap black like coal | Brown heap; house, stable and barn have doors a cart can reach |
| `shared-workshop-1900-1` | Slot between wall and north lights | Glazing meets the wall. Boiler house carries the stack, smithy has its own chimney |
| `shared-brickworks-1900-1` | Kiln without firing floor or fuel | Ring kiln with wickets, firing floor, coal hoist, flue to the stack, clay incline to the press house, drying sheds |
| `rhine-mine-1900-1` | Holes at both ends of the rock face | Rock closed. Adit, tubs, incline, breaker house, chute above the wagon |
| `rhine-quarry-1900-1` | Same holes; turf too bright | Rock closed, turf darker. Derrick reaches face and tub line, crusher feeds the bin over the wagon |
| `tyne-colliery-1900-1` | Ropes and chutes ended in the air | Ropes run over the sheaves into the winding house. Chutes end above the wagons. Stack on the boiler house |
| `shared-steelworks-1900-1` | 111 m site with unconnected parts; skip hoist without head wheels; steam empty in the air; two smoke empties on one stack | Blast furnace only: stock bins, hoist with sheaves, stoves, blast mains, cast house, engine house with exhaust pipe |
| `shared-steel-rolling-mill-1900` (new) | Glow was an orange square in a doorway | Red-hot bars on a roller table; three furnaces under three stacks |
| `shared-cement-1930-1` | Conveyors without start or end | Hopper, incline, charging floor on three shaft kilns, mill, elevator, silos on posts, packing shed |
| `tyne-staith-1900-1` | Chutes without support, stairs to nowhere | Trestle, chutes hung from towers, hatches between the rails, stairs to the huts |
| `shared-harbour-quay-1900-1` | `crane_1` and `crane_2` did not match the crane | Empties lowered by 0.09 m so the crane wheels stand on the quay rails |
| `shared-harbour-crane-1900` | Brought its own sleepers onto the paving | Sleepers and rails removed. It needs a 3.0 m gauge track under it |
| `norway-fishing-harbour-1900-1` | Melted sheds and racks | Sheds on a piled wharf, stockfish racks as A-frames, hand crane at the landing stage |
| `tyne-fish-quay-1900-1` | Roof on nothing, smokehouse without vents | Market hall on iron columns, smokehouse with roof louvres, slipway to the bed |
| `shared-ship-coaster-1900` | Bulwark missing at bow and stern, rail in the air, deck edge cut through the hull | Bulwark from stem to stern, deck narrowed to the hull |
| `shared-fishing-boat-1900` | Same bulwark gap; far model open inside | Closed in both levels |

## Yard pieces, stock and figures

| Model | Defects found | Fix, or why it stays |
|---|---|---|
| `shared-lumber-stack` | Cover hovered above the boards on one row of blocks | Boarded cover nailed to three bearers |
| `shared-forestry-log-pile` | Frame visible when empty | Bearers and chocks come with the first layer |
| `shared-stockpile-bulk` | Sharp cones, stretched stones | Rounded heaps, even grain, fuller at fill 1 |
| `shared-farm-sheaves` | Looked like chess pieces | Sheaves lean in two rows and are bound at the waist |
| `shared-fish-crates` | Frame visible when empty | Pallet and barrels come with the first layer |
| `shared-forestry-stumps` | A stump grew through a log | Stumps keep clear of logs and brash |
| `shared-buffer-stop` | Open timber ends, a flat scrap of gravel | Closed ends, longer rakers, gravel at the feet |
| `shared-signal-semaphore-1900`, `shared-signal-light-1960`, `shared-switch-stand-1900` | Ladder and posts hollow | Closed with the general fix. The red back of the semaphore arm stays; at 7 m height it does not mislead |
| `shared-yard-ramp-1900`, `shared-yard-crane-1900` | Hollow timbers only | Closed with the general fix |
| `shared-forestry-horse-team-1900` | Bent log floated beside the horse | Straight log on the ground behind it, traces, swingletree and chain |
| `shared-farm-plough-team-1900` | Shapeless plough in the air, man beside it, crumbs under the horses | Plough with share, mouldboard and land wheel in the ground; both hands on the handles |
| `shared-works-labourer`, `shared-yard-porter`, `shared-forestry-feller-1900` | None that matter | Acceptable: right height, tools held, feet on the ground |

## Building sites

| Model | Defects found | Fix, or why it stays |
|---|---|---|
| `site-small-foundation`, `site-large-foundation` | Smeared walls, spikes | Stone footings with a door gap, first brick courses, profile boards with lines |
| `site-small-frame`, `site-large-frame` | Spiked rafters, melted walls | Brick storey with real window holes, joists, half a floor, posts, rafters, pole scaffold |
| `site-small-roofing`, `site-large-roofing` | Torn walls and scaffold | Walls to the eaves, tiles on part of the roof, battens on the rest |
| `site-small-frame-modern`, `site-large-frame-modern` | Looked like a ruin | Concrete frame, block infill, steel props, formwork, starter bars |
| `site-rubble-small`, `site-rubble-large` | Looked like a crumpled carpet | Wall stumps, brick heaps, broken beams |
| `site-sand-heap`, `site-handcart-1900` | Folded sand, spiky cart | Drawn new |
| Mixer, lorry, cranes, scaffold module, fence, brick pile, timber stack | None | Acceptable: drawn in Blender earlier, parts are complete and stand on the ground |

## Era buildings

| Model | Defects found | Fix, or why it stays |
|---|---|---|
| `norway-shop-1930` | Glass pane hung in the air beside the corner | Drawn new with a rounded glazed corner |
| `norway-house-1960-a` | Crumbs at the base, unsupported balcony | Drawn new; balcony on posts |
| `norway-house-1990-a` | Melted balcony in the air | Drawn new; balcony on posts over the door |
| `rhine-house-1960-a` | Melted balconies, a second eave at the back | Drawn new |
| `rhine-shop-1960` | Open melted shop front with loose wires | Drawn new |
| `rhine-shop-1990` | Shredded entrance canopy | Drawn new with a gabled porch |
| `tyne-house-1930-a` | Drooping gables | Drawn new with bays and paired doors |
| `tyne-house-1990-a` | Holes in the roof, yellow band | Drawn new |
| `tyne-shop-1960` | Torn window panels | Drawn new as a parade of five shops |
| `arizona-house-1930-a` | Melted porch columns | Drawn new with tapered posts on stone piers |
| `arizona-house-1960-a` | One loose post, broken floor slab | Drawn new with a porch on three posts |
| `norway-house-1930-a`, `norway-house-1930-b`, `norway-house-1960-b`, `norway-house-1990-b`, `norway-shop-1960`, `norway-shop-1990` | Slightly soft edges; blank rear wall on the 1960 shop | Acceptable: doors, windows and roofs are complete, and shop backs face other plots |
| `rhine-house-1930-a`, `rhine-house-1990-a`, `rhine-shop-1930` | Slightly uneven window casings | Acceptable at town distance |
| `tyne-house-1960-a`, `tyne-shop-1930`, `tyne-shop-1990` | One bricked-up window; blank end walls | Acceptable, both are common on real buildings |
| `arizona-shop-1930`, `arizona-shop-1960`, `arizona-shop-1990`, `arizona-house-1990-a` | Soft edges | Acceptable: they suit stucco |

## Siting requirements for the renderer

Runtime axes: +Y up, +Z front, metres, relative to the model origin. The rail side of all land models is +Z (`rail_side`). "Slope" is the steepest ground, falling towards +Z, that the building tolerates without a levelled yard. Along X keep half that value. Tracks inside a site are drawn flat, so sites with track need a level strip along the track.

| Model | Water | Rail access | Slope | Separate pieces and how they attach | Smoke and steam |
|---|---|---|---|---|---|
| `norway-sawmill-1900-1` | Required. Stream within 40 m behind (-Z) for the race. Tailrace leaves at `stream_out` (8.75, 0, 9.6) and must run on into a stream, ditch or lake | +Z, at least 11.5 m from the origin | 8 % | `norway-mill-race-1900` with the same rotation; its `stream_out` meets the mill's `stream_in` (8.75, 2.72, -13.2), so its origin lies at (8.75, 0, -21.2) | `smoke_origin_1` (3.6, 9.8, -1) |
| `norway-mill-race-1900` | Culvert at `stream_in` (0, 4.1, -9.1); the stream comes from uphill at -Z | none | 15 %, rising towards -Z | attaches to the mill as above | none |
| `norway-sawmill-1900-2` | none; use it where no stream is near | +Z, 14 m | 8 % | lumber stacks, log pile | `smoke_origin_1` (-7.6, 16.8, -10.6), `steam_origin_1` (-3, 6.6, -8.2) |
| `norway-forestry-1900-1` | none | +Z, 9.6 m | 10 % | log piles, stumps, horse team | `smoke_origin_1` (3.05, 5.7, -5.15) |
| `norway-cooperative-1900-1` | none | +Z, 9.2 m | 10 % | none | `smoke_origin_1` (9, 12.9, -2.2) |
| Goods sheds | none | +Z, 6.4 m (Norway), 6.7 m (shared) | 5 % along Z, level along the track | yard crane, ramp | `smoke_origin_1` (6.5, 8.3, -1.5) and (7.8, 8.6, -1.5) |
| `shared-cooperative-1900-1` | none | +Z, 8 m | 8 % | none | `smoke_origin_1` (9.2, 14.3, -1.9) |
| `rhine-cooperative-1900-1` | none | +Z, 11 m | 8 % | none | `smoke_origin_1` (-5.2, 13.9, -1.3) |
| `shared-farmstead-1900-1` | none | +Z, 9.5 m | 8 % | sheaves, plough team on fields | `smoke_origin_1` (8.65, 11.2, -5.6) |
| `shared-workshop-1900-1` | none | +Z, 10.5 m | 8 % | none | `smoke_origin_1` (12.8, 16.3, -4.6), `smoke_origin_2` (-15.5, 6.1, -1.2) |
| `shared-brickworks-1900-1` | none | +Z, 19.5 m | 4 % | none; brick stacks follow the fill | `smoke_origin_1` (-2, 31.3, -14.5) |
| `rhine-mine-1900-1` | none | +Z, 19.5 m; own siding at z 17 | 3 % in front; ground should rise by up to 9 m behind z = 0 | bulk stockpiles | `smoke_origin_1` (11.4, 7.9, 8) |
| `rhine-quarry-1900-1` | none | +Z, 20 m; own siding at z 16.6 | 3 % in front; ground should rise by up to 13 m behind z = -4 | none | `smoke_origin_1` (15.6, 9.7, 1.4) |
| `tyne-colliery-1900-1` | none | +Z, 21 m; own siding at z 16.9 | 4 % | bulk stockpiles | `smoke_origin_1` (-15.2, 30.3, -21.9), `steam_origin_1` (-3.6, 12.2, -13.5) |
| `shared-steelworks-1900-1` | none | +Z, 27 m; ladle track at z 23 | 3 % | `shared-steel-rolling-mill-1900` beside it, about 62 m towards -X, fronts in line | `smoke_origin_1` (0, 26.4, -2), `smoke_origin_2` (-9.7, 36.3, -18.4), `smoke_origin_3` (0, 13.1, 5.9), `steam_origin_1` (20, 13.1, -15.75) |
| `shared-steel-rolling-mill-1900` | none | +Z, 17 m | 5 % | belongs to the furnace | `smoke_origin_1..3` (-15, 30.3, -11), (0, 28.3, -11), (15, 26.3, -11) |
| `shared-cement-1930-1` | none | +Z, 19 m | 3 % | none | `smoke_origin_1`, `smoke_origin_2` on the kilns |
| `shared-harbour-quay-1900-1` | Water at -Z, `waterline` y 3.6, origin on the bed | +Z on the quay, y 6 | level | crane origin on `crane_1` (0, 5.91, -7.4) or `crane_2` (38, 5.91, -7.4); ship at `berth_1` | crane: `steam_origin_1` (0, 7.2, -2.4) |
| `norway-fishing-harbour-1900-1` | Water all round, `waterline` y 2.6 | landward +Z, deck y 4.6 | level | boats at `berth_1`, `berth_2` | `smoke_origin_1` (2.2, 11.8, 3.4) |
| `tyne-fish-quay-1900-1` | Water at -Z and at the slipway (+X), `waterline` y 3 | +Z, deck y 5 | level | boats at `berth_1`, crates | `smoke_origin_1..3` on the louvres |
| `tyne-staith-1900-1` | Water below, ships at -Z, `waterline` y 6.5 | tracks enter at -X, y 12.5 | level | ship at `berth_1` | none |
| `shared-stockpile-bulk`, `shared-lumber-stack`, `shared-yard-ramp-1900`, `shared-yard-crane-1900` | none | any | 8 % | place singly on the ground | none |
| `shared-forestry-log-pile`, `shared-fish-crates`, `shared-farm-sheaves` | none | any | 5 % | place singly on the ground | none |

### Changes the renderer needs

1. Place `norway-mill-race-1900` with the water mill. Without it the leat begins at a stone end wall and its water comes from nowhere. Without a stream nearby use `norway-sawmill-1900-2`.
2. Move the log pile that `works-catalogue.ts` puts at (12, 17.4) of the sawmill. It stands in the line of the tailrace.
3. Stop levelling a banked yard under land sites. Level only the strip under a site's own track.
4. Place `shared-steel-rolling-mill-1900` next to the furnace.
5. The horse team is now 7.1 m long instead of 3.5 m, the plough team 6.3 m instead of 4.4 m.
6. Update `halfM`: water mill 14.5 x 13.2, steam mill 24 x 14, forestry 9 x 7.4, steelworks 31 x 23, rolling mill 31 x 14.5, colliery 24 x 26, cement works 41 x 16, quarry 28 x 20, brickworks 24 x 17.5, mine 14.8 x 17.5.

### Footprints that changed by more than 10 percent

| Model | Before (x, z) | Now | Reason |
|---|---|---|---|
| `shared-steelworks-1900-1` | 111.0 x 58.6 | 58.9 x 45.8 | Rolling mill is a separate model |
| `norway-sawmill-1900-2` | 41.7 x 27.9 | 47.0 x 24.9 | Skidway and sorting table |
| `shared-farmstead-1900-1` | 27.9 x 23.8 | 26.9 x 15.4 | Compact yard |
| `norway-cooperative-1900-1` | 21.2 x 16.4 | 19.9 x 10.9 | Compact |
| `norway-forestry-1900-1` | 20.7 x 14.5 | 17.9 x 14.7 | Compact |
| `rhine-cooperative-1900-1` | 19.5 x 17.4 | 22.0 x 13.9 | Press lean-to at the side |
| `norway-goods-shed-1900-1` | 18.4 x 7.6 | 19.7 x 9.5 | Platform and canopy |
| `shared-workshop-1900-1` | 29.0 x 17.8 | 32.1 x 14.7 | Boiler house and smithy at the ends |
| `rhine-quarry-1900-1`, `shared-brickworks-1900-1`, `tyne-colliery-1900-1` | 57.4 x 35.1, 51.4 x 34.3, 48.2 x 50.1 | 50.1 x 36.8, 44.6 x 33.7, 44.2 x 42.0 | Compact |
| `shared-cement-1930-1` | 75.5 x 34.7 | 81.5 x 25.2 | Parts stand in line |
| `shared-harbour-crane-1900` | 8.6 x 13.7 | 5.0 x 13.5 | Own rails removed |
| `shared-buffer-stop` | 2.6 x 3.2 | 2.9 x 4.5 | Longer rakers |
| Horse teams | 1.2 x 3.5, 3.3 x 4.4 | 0.8 x 7.1, 2.2 x 6.3 | Load behind the animals |

## Budgets

Limits that rose: `shared-farm-sheaves` 640 triangles (was 620), `shared-farm-plough-team-1900` 1540/430 (was 1490/350), `norway-sawmill-1900-2` far model 670 (was 650), the large `site-*-frame`, `-frame-modern` and `-roofing` stages 2300/440 (were 2000/400), `site-rubble-large` far model 160 (was 150). Pack texture limits are unchanged. No credits were spent on this audit.
