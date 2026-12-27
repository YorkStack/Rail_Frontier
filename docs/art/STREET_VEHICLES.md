# Street vehicles

Scenery traffic for the towns: carriages, cars, buses, lorries and trams of 1900, 1930, 1960 and 1990. All models are drawn in Blender by `tools/blender/generate_street_vehicles.py` with the kit `tools/blender/street_kit.py`. Nothing was generated with Higgsfield. The four packs share one set of files in `assets/runtime/models/street/`.

Contact sheets: `docs/art/generated/street/<id>.jpg` (near, far, close-up, rear; the orange post is 1.8 m tall). They are Blender renders with back faces hidden. Nothing was checked in the running game.

## Axes and scale

The brief asked for +Z as the front. The existing vehicles (rail stock, `site-lorry-1960`) face runtime **-Z**, and so do these. `forward_probe` is at (0, 0, -1). Y is up, +X is the right side, one unit is one metre. The origin is on the ground at the middle of the vehicle. For teams it is the middle of horse and vehicle together, and for `tram-1990` it is the joint.

Doors of `street-bus-1960`, `street-bus-1990`, `tram-1960` and `tram-1990` are on the right side, so a town with left-hand traffic shows them towards the middle of the road.

## Models

Status: a model in this table is finished, checked and in all four packs.

<!-- table -->
| Model | Length x width x height m | Triangles near/far | Wheels: part and radius m | Other moving parts | Empties | Paint, then alternatives |
|---|---|---|---|---|---|---|
| `street-carriage-1900` | 5.55 x 1.70 x 2.35 | 1399/260 | front 0.46, rear 0.58 | `swing_leg_*` (4) | headlamp_l, headlamp_r | #541c1f #20303c #2c3a2c #3a3026 |
| `street-cart-1900` | 5.49 x 1.68 x 2.36 | 1396/257 | front 0.42, rear 0.52 | `swing_leg_*` (4) | - | #3d5c73 #3d5a4a #7a3b2e |
| `street-handcart-1900` | 2.61 x 1.28 x 1.73 | 610/142 | axle 0.46 | `swing_leg_*` (2) | - | #4c6b54 #7a3b2e #4a5a66 |
| `tram-horse-1900` | 8.97 x 2.16 x 2.79 | 1532/391 | front 0.38, rear 0.38 | `swing_leg_*` (4) | headlamp | #33546e #7a2f2a #3a5846 |
| `tram-electric-1905` | 8.12 x 2.28 x 5.50 | 1130/321 | front 0.41, rear 0.41 | - | headlamp, wire_contact | #2b5447 #7a2f2a #5f6b3e |
| `tram-pole-1905` | 2.89 x 0.37 x 6.78 | 388/40 | - | - | wire | fixed |
| `street-bus-1930` | 7.14 x 2.60 x 2.86 | 1416/308 | front 0.46, rear 0.46 | - | headlamp_l, headlamp_r | #335745 #7a3b2e #2f4a5c #6b6a48 |
| `street-car-1930-a` | 3.78 x 1.58 x 1.66 | 1208/244 | front 0.35, rear 0.35 | - | headlamp_l, headlamp_r | #334c6b #5a2a2a #3c4a3a #7a6a4c |
| `street-car-1930-b` | 3.70 x 1.58 x 1.76 | 1076/244 | front 0.35, rear 0.35 | - | headlamp_l, headlamp_r | #405e4a #4d5a66 #6b3a2c #8a7b58 |
| `street-lorry-1930` | 5.78 x 2.05 x 2.18 | 1392/259 | front 0.43, rear 0.43 | - | headlamp_l, headlamp_r | #733629 #2f4a5c #4a5a38 #5a5a5a |
| `tram-1930` | 9.90 x 2.24 x 5.49 | 834/245 | front 0.42, rear 0.42 | - | headlamp, wire_contact | #853329 #2f4f63 #66703f |
| `street-bus-1960` | 10.58 x 2.96 x 2.90 | 1230/282 | front 0.5, rear 0.5 | - | headlamp_l, headlamp_r | #8c3029 #35566b #5d6b45 #8a6a35 |
| `street-car-1960-a` | 4.30 x 1.70 x 1.41 | 1308/220 | front 0.31, rear 0.31 | - | headlamp_l, headlamp_r | #5c8085 #b9a987 #7d3b34 #8b9474 |
| `street-car-1960-b` | 4.48 x 1.76 x 1.53 | 1350/212 | front 0.32, rear 0.32 | - | headlamp_l, headlamp_r | #b59e73 #6b7f8c #a34f3c #59664f |
| `street-lorry-1960` | 6.55 x 2.48 x 2.82 | 1122/234 | front 0.43, rear 0.43 | - | headlamp_l, headlamp_r | #386b78 #7a3b2e #56683f #b08d4a |
| `tram-1960` | 13.84 x 2.56 x 5.49 | 1076/302 | front_a 0.34, front_b 0.34, rear_a 0.34, rear_b 0.34 | - | headlamp_l, headlamp_r, wire_contact | #4c6e87 #7a3a30 #3f6350 |
| `tram-pole-1960` | 3.13 x 0.26 x 8.02 | 176/50 | - | - | lamp, wire | fixed |
| `street-bus-1990` | 11.71 x 2.88 x 3.00 | 992/274 | front 0.48, rear 0.48 | - | headlamp_l, headlamp_r | #3d6b94 #3f6b57 #8c3b33 #c08a3a |
| `street-car-1990-a` | 3.83 x 1.80 x 1.62 | 1068/220 | front 0.3, rear 0.3 | - | headlamp_l, headlamp_r | #3b5c82 #8a2f2c #d2cec2 #3f5d49 |
| `street-car-1990-b` | 4.59 x 1.84 x 1.42 | 1076/220 | front 0.31, rear 0.31 | - | headlamp_l, headlamp_r | #858c8c #6d2d33 #c9c4b4 #2f4d57 |
| `street-lorry-1990` | 7.81 x 2.84 x 3.21 | 1072/220 | front 0.47, rear 0.47 | - | headlamp_l, headlamp_r | #405e8c #8c3b33 #3f6b57 #c9a13f |
| `tram-1990` | 26.10 x 2.41 x 5.49 | 918/368 | front_a 0.32, front_b 0.32, rear_a 0.32, rear_b 0.32 | - | joint, headlamp_l, headlamp_r, wire_contact | #993d33 #3f6b57 #a07a35 #4a5f86 |
| `tram-stop-sign` | 0.20 x 0.63 x 3.02 | 132/24 | - | - | - | fixed |
| `tram-track-straight` | 10.00 x 2.72 x 0.04 | 90/14 | - | - | - | fixed |
<!-- /table -->

The three buses and the longer trams stay well inside the bus and tram limits (2200/400). All others stay inside 1400/260. `tools/validate-assets.ts` checks this for every pack.

## Driving them

Every vertex carries the baked motion attributes of ASSET_PIPELINE.md. All rates are 0, which means the renderer supplies the state.

- **Wheels** are kind 1 (`spin_*`). `_rf_anim.z` holds the wheel radius in metres. The axis points to -X, so the angle is `distance / _rf_anim.z` with a positive distance for driving forward. One travelled distance per instance turns wheels of every size. The works shader ignores `anim.z` for kind 1 and would leave the wheels still.
- **Legs** are kind 2 (`swing_leg_*`), for horses and for the porter of `street-handcart-1900`. The angle is `_rf_anim.z * s`, with `s` between -1 and 1. The sign of `anim.z` already alternates between diagonal pairs, so `s = sin(2 * PI * distance / stride)` is enough. A stride of 1.8 m suits the horses and 1.4 m the porter. At `s = 0` they stand.
- **Bend of `tram-1990`**: both halves are rigid and are joined in one mesh. `_rf_slew` turns them about the vertical through `joint`, with `w` 0.5 for the front half and -0.5 for the rear half. Place the tram on the joint, give it the mean heading of both halves and turn each vertex by `_rf_slew.w * (front heading - rear heading)` after its own motion. The works shader skips the slew of vertices of kind 0, so street traffic needs its own rule. At 0 the tram is straight. The overlapping bellows were not tested at an angle.

## Paint

The texture shows the first colour of the table. `_rf_tint` is 1 on body paint and 0 on everything else (glass, tyres, chrome, roofs, lettering, people). For another colour, set the instance colour to `alternative / first colour`, both converted to linear, and multiply in the fragment shader by `mix(vec3(1.0), instanceColour, tint)`. Components may be above 1, so keep the instance colour as floats. The plain Three.js instance colour without the mask would tint the whole vehicle. The body mesh lists the colours in `userData.rf_paint` and `userData.rf_colours`. Handles and thin trim lines painted into the side texture take the tint too.

## Materials

| Mesh | Material | Use |
|---|---|---|
| `RF_Street_Body` | `RF_Street_<id>` | everything textured, 256 x 128 px near and 128 x 64 px far (both poles 64 x 32) |
| `RF_Street_Window` | `RF_Glass` | windows, lit by the existing emissive code |
| `RF_Street_Lamp` | `RF_Lamp_Head` | headlamp lenses, the coach lamps and the street lamp of `tram-pole-1960`; the mesh name contains "Lamp", which is what `emissive.ts` looks for |

That is up to three draw calls per model and level. Tail lamps are painted red and do not glow.

## Trams

- The contact wire is at 5.50 m. `wire_contact` on the electric trams and `wire` on the poles mark it.
- The poles reach towards their front (-Z): the wire hangs 2.55 m (`tram-pole-1905`) or 2.85 m (`tram-pole-1960`) from the mast.
- `tram-track-straight` is 10 m long, 2.6 m wide between its bevels, 1.435 m gauge, and rises 4 cm. The near level has five equal lengths, so it can follow a gentle bend. There is no separate rail strip texture, because the model covers that.
- `tram-stop-sign` can be read from both directions.

## Regions

All four packs use the same models. Lettering is neutral or invented: "STATION", "CITY LINE", and the merchants VELTRA, HALVEN and TRANSVIK. The 1930 cars, bus and lorry with upright radiator and open wings, and the open-platform tram with clerestory roof, also suit Arizona. The vehicles of 1960 and 1990 look European. No Arizona-only models were made.

## Checks

- `review_works.py --inside` on both levels of every model, four views each. The pixels it counts are thin parts seen edge-on: the backs of far bumpers, far coach wheels, spokes and the timetable of the far stop sign.
- `check_folds.py` lists none of these models at its default limit.

## Rebuild

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python tools/blender/generate_street_vehicles.py -- all
npx tsx tools/share-generated-assets.ts
python3 tools/blender/street_table.py
python3 tools/blender/street_sheet.py <id>... --inside
```
