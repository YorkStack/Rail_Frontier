# Street vehicles

Scenery traffic for the towns: carriages, cars, buses, lorries and trams of 1900, 1930, 1960 and 1990. All models are drawn in Blender by `tools/blender/generate_street_vehicles.py` with the kit `tools/blender/street_kit.py`. Nothing was generated with Higgsfield. The four packs share one set of files in `assets/runtime/models/street/`.

Contact sheets: `docs/art/generated/street/<id>.jpg` (near, far, close-up, rear; the orange post is 1.8 m tall). They are Blender renders with back faces hidden. Nothing was checked in the running game.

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
| `street-lorry-1930` | 5.78 x 2.05 x 2.18 | 1392/257 | front 0.43, rear 0.43 | - | headlamp_l, headlamp_r | #733629 #2f4a5c #4a5a38 #5a5a5a |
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
