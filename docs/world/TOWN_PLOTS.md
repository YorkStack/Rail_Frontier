# Town plots, growth and construction sites

How towns are placed and drawn since the town-growth simulation (save schema 13). Code: `src/rendering/town/`. Design: [TOWN_GROWTH_DESIGN.md](../studio/TOWN_GROWTH_DESIGN.md).

## Fixed plots

`townPlotPlan(terrain, state)` in `plots.ts` gives every town a fixed list of plots. The plan depends on world seed, towns and industries. Railway and stations do not enter it, and it reads the terrain as it was before any earthworks.

- Slots 0 to `startingBuildings - 1` are the houses of day one, placed by the same rules and random streams as before. Their ids are unchanged.
- The remaining slots are reserve plots from a separate random stream per town: gaps in the old rows first, then longer rows, then new rows, yards or grid rows. A town has 1.6 times its building cap in plots where the land allows it (Sundvik 96, Granli 90, Fjellhavn 96, Rhine and Tyne towns 144, Arizona 96).
- In Norway the reserve begins with two rings of plots around the middle of the town, where a station usually goes. They are what fills first once the station stands there.
- About a third of the reserve is marked `spare`. Spares are spread through the town and are not handed out to new ordinals.
- A slot is `roomy` if it has room for an 18 x 10 m building even when a reserve neighbour carries one as well. Only roomy slots take models of that class.

The simulation numbers buildings and knows no positions (`slot` equals `ordinal`). `growthSlots` orders the non-spare reserve by distance to the town's first station (lowest station id with that `townId`), so ordinal `startingBuildings + n` owns the n-th nearest plot and a town grows toward its station.

## Placement

Buildings and sites are placed one after the other by ordinal (`placeEntry`). Each takes its own plot if that plot is usable. If not, it takes the nearest free reserve plot: nearest to its old place for a day-one house, nearest to the station for a newer building. A plot is unusable when a track centre line passes within 30 m, when it lies on a street or lane, or when no lane can be found for it.

Because each placement depends only on the entries before it, a new building never moves an older one. A new track moves the buildings whose plots it covers and, where a moved building takes the plot a later ordinal would have owned, that later building takes the next one.

## Paths

`planTownLayout` in `layout.ts` works in two steps.

1. The day-one buildings that stand on their own plot, the fixtures and the stations go through the road planner (`generateSettlementAccess`) as before. This result depends on railway, stations and terrain only and is cached.
2. Every other building and site gets a lane from the street side of its plot to the network that exists at that moment (bent slightly with `growCurve`, marked `site` while the building is under construction), and a threshold from the door of its model to the start of that lane. The lane depends on the plot alone. A replacement therefore changes only the threshold, and a layout computed from scratch equals one computed step by step.

If the door of a new model cannot be reached (a wall or water in the way), an older model stands in: the previous one on that plot, then the region's 1900 houses.

Placements are remembered per town for as long as the railway does not change, so a day on which a site opens costs one lane search (about 5 to 30 ms in Norway).

## What changed on day one

Nothing in Norway, Tyne and Arizona: plots, models, rotations and ids of a new company are identical (the test compares digests against the old generators).

Bacharach on the Rhine shows 54 houses instead of 48. The old search found room for 48, but the simulation counts 54 from the start, so six stand on the next plots.

Companies that already have track see differences where houses had been pushed aside. The old generators moved to the next lattice position and renumbered everything after it. Now only the covered houses move, to reserve plots, and keep their ids. Town buildings in Rhine, Tyne and Arizona now keep 30 m from a track like the Norwegian ones (it was footprint plus 16 m, and nothing in Arizona).

## House detail levels

Houses are instanced per model with a detailed and a simple level. A house switches to the detailed model within 300 m of the camera and back beyond 380 m. A level with no instances is hidden, because an empty instanced mesh still costs a draw call.

Main pass, preset high, 1440 x 900, day one. Before is main at `9a6a841`.

| View | Calls before | Calls after | Triangles before | Triangles after |
|---|---|---|---|---|
| Norway entry | 73 | 75 | 1.12 M | 1.03 M |
| Norway village | 130 | 147 | 1.67 M | 1.58 M |
| Norway shore | 193 | 196 | 1.60 M | 1.51 M |
| Norway forest-edge | 132 | 132 | 1.59 M | 1.48 M |
| Norway regional | 179 | 180 | 1.23 M | 1.13 M |
| Rhine entry | 52 | 60 | 0.93 M | 0.56 M |
| Rhine settlement | 50 | 54 | 0.96 M | 0.66 M |
| Tyne settlement | 34 | 40 | 1.14 M | 0.80 M |
| Arizona settlement | 31 | 29 | 1.27 M | 0.92 M |

After includes the new streets of `studio/roads`, which add one to three calls per view. A view that has houses on both sides of the 300 m line draws both levels of a model, which is where the extra calls in the village and Rhine views come from. Raw numbers: `docs/art/realism/towns/measure-before.json` and `measure-after.json`.

## Construction sites

`site-composition.ts` decides what stands on a site from the site id alone: the stage model, hoarding along the street side with a gap for the lane, material piles, scaffold, a derrick (to 1959) or tower crane, a handcart or lorry, one or two workers. Everything that stands outside the footprint is tested against paths and neighbouring plots and moved or left out.

A site that waits for material has no workers and no vehicle. Its crane is parked, its piles and scaffold are covered, and it is drawn grey.

`sites.ts` draws all sites of a town as one mesh with one material and one atlas texture, so a town in view costs one draw call in the main pass and one in the shadow pass. Sites are left out of the water reflection. The mesh is rebuilt when the town state changes, which the renderer checks once per game day.

Movement runs in the vertex shader from the shared time uniform: the crane jib slews, a new stage rises out of the ground over three seconds, tarpaulins sway, and a finished building carries a topping-out tree for sixteen seconds. No JavaScript runs per site per frame. At graphics preset low nothing moves and only stage models, fences and covers are drawn. At medium the tarpaulins stand still.

The site models are captured when the pack loads, before the renderer merges meshes by material, so the crane's `jib` stays separate from its `mast`.

## Reading the town state

`town-state.ts` is the only module that reads `operations.townDevelopment`. It uses `townBuildings` and `siteProgress` from the simulation. `TownFastForward` runs the real town rules ahead on a private copy of the state, with every town served. The test probe and the tests use it. It writes nothing back.

Probe: `__railProbe.towns()` reports plots, buildings, sites, eras, relocated, unplaced and unconnected counts per town, the site list, house levels and missing models. `__railProbe.townFastForward(days, 'supplied' | 'unsupplied' | 'mixed')` draws the towns that many days ahead. `__railProbe.lookFrom(target, offset)` sets a close camera.

## Guarantees and their limits

`tests/town-growth.test.ts` grows all four regions for up to 80 years with a railway built in two steps and checks after every step:

- one building per plot, plot discs never overlap;
- no building or site within 30 m of a track;
- no path through a building or site, no path across a track;
- every building or site that was built, moved or replaced has a door with a route to the town hub;
- a building keeps its plot while the railway is unchanged;
- a fresh layout equals the incremental one.

Limits:

- A day-one house that a new track cuts off from its town stays where it is and has no path. There are no level crossings yet.
- A town cut in half by a track runs out of reachable plots. The buildings that find none are not drawn (`unplaced` in the probe). With the straight preview line through Granli, 21 of 60 are missing after two years.
- In towns where the road planner reaches less than two thirds of the day-one doors (St. Goar: 39 of 54 unconnected on day one), new buildings are built without a path and reported as unconnected.
- Arizona's day-one models have no doors, so their successors get a lane only where one can be found.
- The first layout after a railway change still runs the whole road planner: about 0.1 s in Norway and about 5 s on the Rhine, as before this work.

## Images

In `docs/art/realism/towns/`, from the preview company (railway through all three towns), drawn with the probe's fast-forward and full material supply:

- `sundvik-day-1.jpg`, `sundvik-year-1.jpg`, `sundvik-year-10.jpg`: entry camera
- `granli-day-1.jpg`, `granli-year-1.jpg`, `granli-year-10.jpg`: village camera
- `site-close.jpg`: a site in Sundvik on day 44
- `tyne-year-10.jpg`: Newcastle at its cap of 90 buildings

`tools/town-capture.ts` takes them and `tools/town-measure.ts` reads calls and triangles of the fixed views.
