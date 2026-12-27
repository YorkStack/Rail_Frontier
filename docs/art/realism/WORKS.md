# Works: production sites that move

Slices D0 and I1a of `docs/studio/NETWORK_AND_INDUSTRY_DESIGN.md`. Code in `src/rendering/works/`, tests in `tests/works.test.ts` and `tests/browser/works.spec.ts`.

## What is drawn

A site is drawn only for an industry that exists in the simulation. The older stand-in buildings (`norway-sawmill`, `norway-timber-yard`, `norway-boathouse`, `norway-barn`, `norway-stabbur` at industries; `mine`, `factory`, `warehouse`, `crates`, `crane` of Rhine and Tyne) are left out wherever the catalogue has a model. They stay where it has none.

| Region | Industry | Models | Moves while producing |
|---|---|---|---|
| Norway | Forest | `norway-forestry-1900-1`, two log piles, three stump fields, two fellers, a horse team, two men at the cabin | cabin smoke; log piles follow the timber in store |
| Norway | Sawmill | `norway-sawmill-1900-1` (`-2` from level 2), three lumber stacks, a log pile, labourer and porter | water wheel, flume, saw frame, chimney smoke; stacks follow lumber, the pile follows timber |
| Rhine, Tyne | Brickworks | `shared-brickworks-1900-1`, two men | conveyor, wagon, chimney smoke; its own brick piles follow the store |
| Rhine | Iron mine | `rhine-mine-1900-1`, two ore heaps, two men | wagon, conveyor, smoke |
| Rhine, Tyne | Steelworks | `shared-steelworks-1900-1`, a coal and two ore heaps, two men | skip, wagon, three furnace glows, three smoke plumes, steam |
| Rhine | Coal wharf | goods shed, three coal heaps, yard crane and porter at the industry; quay with harbour crane and three men at the river | cranes, steam, quay door |
| Rhine | Export harbour | goods shed, yard crane and porter at the industry; quay with two harbour cranes at the river | cranes, steam, quay door |
| Tyne | Colliery | `tyne-colliery-1900-1`, two coal heaps, two men | both headframe wheels, conveyor, wagon, chimney smoke, steam |
| Tyne | Export harbour | goods shed, yard crane and porter at the industry; on the coast a quay with two cranes, a coaster at the berth, two fishing boats and the coal staith | cranes, staith chutes and wagon, ship and boats on the swell, funnel smoke |

Not drawn by this module, because the catalogue has no model for them: the oil terminals of both regions and the Tyne iron mine. They keep their older buildings.

### Scenery only

These have no simulation behind them yet:

- Norway: two fishing boats and a coaster lie off Sundvik and bob. No industry owns them.
- Tyne: the quay, the staith, the coaster and the fishing boats stand on the open coast about 3 km east of the export harbour. Their cranes run and stop with that industry, but no ship calls and nothing is loaded. The simulation has no harbours yet (design section H).
- Rhine: the two quays stand at the river below their industries, 160 to 200 m away. They are bound to their industries in the same way, and no ship calls there either.
- The goods shed and yard crane at a wharf or harbour are set dressing for the label on the map.

### Registered, not placed

`worksRegisteredOnly` in `works-catalogue.ts` lists every works model of the packs that nothing places, with the reason. Farmstead, sheaves, plough team, the three cooperatives, workshop, fishing harbour, fish quay and fish crates wait for their industries. The Norway goods shed and the yard ramp wait for station growth. Signals, switch stand and buffer stop belong to the network programmer. The catalogue already holds entries for `cement-works` (from 1930), `quarry` and `cooperative`; they place nothing until the simulation creates such an industry.

## The motion hook

`work-motion.ts` is the one implementation of the motion contract in `ASSET_PIPELINE.md`: all eight kinds and the slew, for the vertex and its normal, in a hook chained onto the standard material. The shadow pass uses a depth material with the same hook, so a turning wheel casts a turning shadow and a hidden pile casts none. All patched materials share one program (`customProgramCacheKey` `rf-work-motion-v1-lit`); the sun-receiver hook wraps around it as it does for every material.

Nothing runs per frame in JavaScript. Parts move because the shared uniform `rfWorkTime` advances. Each instance has two `vec4` attributes that are written only when something changes:

| Attribute | x | y | z | w |
|---|---|---|---|---|
| `rfWorkA` | local time at the last start or stop | work clock at that moment | running 0 or 1 | fill 0 to 1 |
| `rfWorkB` | state before the last change | state after it | work clock at the change | glow scale |

Freezing works through a local time per instance. Every sine and spin of an instance uses its own local time. While the works runs, local time advances with the clock. When it stalls, local time coasts to a halt over 4 s and stays. On restart it speeds up again from that value. With `d = clamp((rfWorkTime - switchAt) / 4, 0, 1)`:

```
starting: local = base + 4 * d²/2 + max(rfWorkTime - switchAt - 4, 0)
stopping: local = base + 4 * (d - d²/2)
```

A start or stop evaluates the formula once in TypeScript (`workLocalTime`), stores the result as the new `base` and the clock as `switchAt`. A wheel therefore slows down, stands, and picks up where it stood.

State-driven parts have rate 0 in the model: semaphore arm, switch stand, doors, signal lamps. They follow `rfWorkB` and take 1.4 s to move. A lamp with phase 0 is lit at state 0 (red), one with phase 1 at state 1 (green).

The work clock `rfWorkTime` follows simulation time, at most at twice real time, and rests while the game is paused. `WorksRenderer` writes it each frame.

Motion has its own graphics technique, `works` (`graphics-quality.ts`; label "Industrie-Animation" / "Industry animation" in the locale files, for the day the settings list single techniques). On `low`, and for players who ask for reduced motion, `rfWorkMotion` is 0: every part stands in its drawn pose and there is no smoke. Fill and state still apply, and a state change is then instant.

### Using it for signals, switch stands and site cranes

```ts
import {WorkBatch,workUniforms} from './works/work-motion.js';

const batch=new WorkBatch(geometry,material,capacity,workUniforms(shared)); // from the merged asset level
scene.add(batch.mesh);
batch.place(index,matrix,{running:true});   // once per instance
batch.setState(index,1);                    // arm to "clear", lamp to green, door open
batch.setRunning(index,false);              // a crane stops smoothly
batch.setFill(index,.5);                    // reveal piles
```

`WorkBatch` copies geometry and material, shares the texture, and becomes a plain instanced batch when the geometry has no motion attributes. Pass `depthMaterial:createWorkDepthMaterial(uniforms)` once per renderer if the moving parts should cast moving shadows. Two batches of the same model (near and far level) may share one `WorkInstances`, so a change is one write. `applyWorkMotion(material,uniforms)` patches a material for a non-instanced mesh; such a mesh always runs and is always full.

## State binding

`works-state.ts`. An industry runs while its recipe can complete a cycle: every input is there and the output fits into the store. Missing input and a full store both stop it, and a full store is also what an unserved producer ends in. Piles show a quarter, half, three quarters or all of their layers, the first as soon as anything is stored. The renderer compares a signature of each site twice a second and writes attributes only for a site that changed. `stats().works.writes` counts those writes.

The simulation has no industry levels. `industryLevel` returns 1 and reads `operations.industryState[id].level` once a later schema stores it; a changed level or year that selects another model rebuilds the scenery.

Furnaces glow with their own texture colour, scaled by `rfWindowGlow` and the bloom tier, and burn low while the works stands. Quay lamps are sprites in the smoke batch and light up with the window glow.

## Placement

`works-placement.ts` is pure and deterministic.

A land site gets a levelled yard near the industry. The search tries positions up to 160 m away and sixteen headings, and weighs height difference, distance, turning away from the nearest track (or the town while there is no track), and a rail side dug into the hill. The yard keeps 6 m from the formation, 34 m from a station and clear of house plots. Up to 3 m of height difference it sits on the highest ground and is banked all round. On steeper ground it is cut in: half of the rest is fill, half disappears into the hill.

A shore group goes to the nearest bank of open water, first within 360 m, then up to 4.5 km. Water counts as open when it reaches 130 m out from the bank and 55 m to both sides. The height model leaves puddles in flat country, and the Tyne export harbour sits beside two of them; a ship in a puddle looks absurd, so the quay goes to the coast. On a shelving beach the quay reaches up to 17 m further out until a ship floats at its berth.

Trees, bushes and rocks are left out of the yards. The yards enter the plot list that grass, animals and village paths avoid.

## Sharing the ground with the towns

Houses, construction sites and fixtures are drawn by `TownScene` (`src/rendering/town/`), industries by this module. They meet in four places:

1. `FjordRenderer.replaceAuthoredScenery` plans the works first. The obstacles are every plot of `townPlotPlan`, reserve plots for later growth included, and its fixtures. A yard therefore never takes ground a town will build on.
2. `TownScene` asks its host `skip(plot)` before it draws a fixture. The host answers with `works.replaces(plot)`, which is true for the industry stand-ins of the plot plan where the catalogue draws the industry.
3. `TownScene` passes `yards()` to `planTownLayout`. The road planner takes each yard as an obstacle, and the yards join `roadPlots`, the list that grass, animals and shadow stand-ins read.
4. The works are built once per scenery rebuild, after the streets exist. A town that grows goes through `growTowns`, which touches neither plan nor meshes of the works. A scenery rebuild (new track, new era) keeps the local time, running flag and state of every instance, so wheels do not restart.

The construction-site cranes of the town keep their own shader hook (`animate` in `town/sites.ts`). Its program key (`town-sites-…`) and its names (`aPivot`, `rfSite…`) do not meet those of the works hook (`rf-work-motion-v1-…`, `_rf_…`, `rfWork…`), and the works hook chains whatever hook a material already has; a unit test patches a shader with both.

## Cost

One instanced draw per model and level, one merged mesh for all yards, one batch for smoke. Each level of a model is culled by the instances it shows. Props are shown to 450 m, figures to 220 m; buildings switch level at 300 m with 15 % hysteresis.

Smoke: 8 puffs per chimney, at most 96 instances on high and 48 on medium, none on low. A puff has no state; its age is `fract(rfWorkTime / life + seed)`. An emitter carries the clock window in which puffs are born, so a chimney that stops lets its last smoke drift away.

Measured on the test build at 1440 × 900, graphics high, every site forced to run. "Works" is the difference between the frame with and without this module.

| View | Main calls | of which works | Main triangles | of which works |
|---|---|---|---|---|
| Norway preset entry | 76 | 6 | 1,112k | 6,591 |
| Norway preset regional | 178 | 4 | 1,210k | 1,427 |
| Norway preset shore | 192 | 4 | 1,588k | 1,443 |
| Norway preset village | 131 | 6 | 1,652k | 2,135 |
| Norway forest camp, close | 115 | 9 | 1,557k | 7,089 |
| Norway sawmill, close | 54 | 7 | 1,126k | 6,203 |
| Rhine preset regional | 48 | 6 | 861k | 4,532 |
| Rhine preset industry | 38 | 5 | 874k | 3,815 |
| Rhine iron mine, close | 48 | 8 | 979k | 9,574 |
| Rhine steelworks, close | 42 | 7 | 912k | 11,458 |
| Rhine brickworks, close | 48 | 7 | 1,017k | 8,725 |
| Rhine quay, close | 42 | 6 | 935k | 11,998 |
| Tyne preset industry | 47 | 5 | 1,110k | 3,520 |
| Tyne colliery, close | 39 | 6 | 1,175k | 8,636 |
| Tyne steelworks, close | 43 | 5 | 1,182k | 8,460 |
| Tyne quay and coaster, close | 33 | 8 | 1,071k | 16,130 |
| Tyne staith, close | 34 | 9 | 1,046k | 7,748 |

Limits: 10 calls and 60,000 triangles for the works, 300 calls and 2.0 M triangles for the view. The browser spec checks every preset and every site in all three regions against them. No textures are added.

## Diagnostics

`window.__railProbe.stats().works`: sites, instances, animated, active, stalled, particles, calls, triangles, writes, motion, workTimeS, skipped, models.

`window.__railProbe.works` (development and test builds): `sites()`, `diagnostics()`, `instances()`, `force(industryId, 'active' | 'stalled' | null)`, `look(target, offset)`, `show(visible)`.

## Evidence

In `docs/art/realism/works/`:

- `norway-sawmill-running-a.jpg` and `-b.jpg`, half a second apart: the wheel has turned, the smoke has risen.
- `norway-sawmill-stalled-full.jpg`: no timber, the store full of lumber. The wheel stands, the chimney is cold, the stacks show all four layers and the log cradle is empty.
- `norway-forest-camp.jpg`, `rhine-brickworks.jpg`, `rhine-steelworks.jpg`, `tyne-colliery.jpg`, `tyne-staith.jpg`.
- `tyne-harbour-a.jpg` and `-b.jpg`, 0.7 s apart: cranes, ship and boats have moved.

## Known limits

- The Rhine steelworks stands on a 13 % slope. Its yard is banked about 12 m on the valley side and cut as deep into the hill. Only siting by slope (design C.5) cures that.
- A yard is drawn on top of the terrain; the terrain is not cut. On the cut side the ground covers the back of the building.
- The work clock rests while the game is paused, so nothing at the works moves during the paused building phase. Water and clouds do, because they use the wall clock.
- At 8× speed the works run at twice real time, as the design asks.
- Felling coupes, fields, the falling tree and moving ships (design C.6, H.5) are not built.
- For the artist: two models carry `smoke_origin_1` beside the chimney in mid air: `norway-sawmill-1900-1` (9 m off) and `shared-steelworks-1900-1` (about 10 m off). The renderer moves such an emitter to the nearest high point of the mesh; the models should be corrected (move the empty onto the chimney top: about (-3.5, 12.9, 1.0) in the sawmill, about (-18, 33.1, 9) in the steelworks, runtime axes). The snap stays as a fallback.
