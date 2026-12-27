# Street vehicles

Scenery traffic for the towns: carriages, cars, buses, lorries and trams of 1900, 1930, 1960 and 1990. All models are drawn in Blender by `tools/blender/generate_street_vehicles.py` with the kit `tools/blender/street_kit.py`. Nothing was generated with Higgsfield. The four packs share one set of files in `assets/runtime/models/street/`.

Contact sheets: `docs/art/generated/street/<id>.jpg` (near, far, close-up, rear; the orange post is 1.8 m tall). They are Blender renders with back faces hidden. Nothing was checked in the running game.

## Models

Status: a model in this table is finished, checked and in all four packs.

<!-- table -->
| Model | Length x width x height m | Triangles near/far | Wheels: part and radius m | Other moving parts | Empties | Paint, then alternatives |
|---|---|---|---|---|---|---|
| `street-car-1930-a` | 3.78 x 1.58 x 1.66 | 1208/248 | front 0.35, rear 0.35 | - | headlamp_l, headlamp_r | #334c6b #5a2a2a #3c4a3a #7a6a4c |
| `street-car-1930-b` | 3.70 x 1.58 x 1.76 | 1076/248 | front 0.35, rear 0.35 | - | headlamp_l, headlamp_r | #405e4a #4d5a66 #6b3a2c #8a7b58 |
| `street-car-1960-a` | 4.30 x 1.70 x 1.41 | 1308/220 | front 0.31, rear 0.31 | - | headlamp_l, headlamp_r | #5c8085 #b9a987 #7d3b34 #8b9474 |
| `street-car-1960-b` | 4.48 x 1.76 x 1.53 | 1350/212 | front 0.32, rear 0.32 | - | headlamp_l, headlamp_r | #b59e73 #6b7f8c #a34f3c #59664f |
| `street-car-1990-a` | 3.83 x 1.80 x 1.62 | 1068/220 | front 0.3, rear 0.3 | - | headlamp_l, headlamp_r | #3b5c82 #8a2f2c #d2cec2 #3f5d49 |
| `street-car-1990-b` | 4.59 x 1.84 x 1.42 | 1076/220 | front 0.31, rear 0.31 | - | headlamp_l, headlamp_r | #858c8c #6d2d33 #c9c4b4 #2f4d57 |
<!-- /table -->
