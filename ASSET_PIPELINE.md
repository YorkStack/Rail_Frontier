# Asset pipeline

Graphics enhancement, 2026-09-14: [Norway graphics handoff](docs/art/NORWAY_GRAPHICS_PLAN.md) now includes completed Blender generators for fractured rocks, mixed vegetation, period timber architecture and detailed current rolling stock with shared PBR maps. Composition and performance continue in GFX-007.

Texture extension: [Norway timber and rolling stock](docs/art/NORWAY_TEXTURES_AND_ROLLING_STOCK.md) defines curated wall/trim/door palettes, original colour/normal/roughness maps, shared texture ownership, UV/LOD and residency limits, current steam/coach/freight detail, and separately dated future diesel/electric briefs. The current stock and building deliverables are generated and validated; later vehicle classes remain separate content work.

Verified locally: Blender 4.0.2, Python 3.10.13, glTF 2.0 exporter, background CLI. Executable: `/Applications/Blender.app/Contents/MacOS/Blender`. Python and glTF export operator were inspected through the actual running application.

Generate:

```sh
"/Applications/Blender.app/Contents/MacOS/Blender" --background --factory-startup --python tools/blender/generate_probe.py
"/Applications/Blender.app/Contents/MacOS/Blender" --background --factory-startup --python tools/blender/generate_norway_pack.py
"/Applications/Blender.app/Contents/MacOS/Blender" --background --factory-startup --python tools/blender/generate_norway_scenery.py
"/Applications/Blender.app/Contents/MacOS/Blender" --background --factory-startup --python tools/blender/generate_norway_architecture.py
"/Applications/Blender.app/Contents/MacOS/Blender" --background --factory-startup --python tools/blender/generate_arizona_architecture.py
npm run validate:assets
```

Use an equivalent Blender executable path on other machines. Script targets Blender 4.0+; other versions need the same validation before adoption. No manual editing is required.

Directories: `tools/blender/` contains authoritative generators; `assets/source/blender/` contains generated editable `.blend` intermediates (ignored); `assets/runtime/models/core/` retains the isolated architecture probes; `assets/runtime/models/norway/` and `assets/runtime/models/arizona/` contain the tracked production GLBs; and `assets/runtime/packs/norway.json` plus `assets/runtime/packs/arizona.json` are the selected-campaign manifests. Generated runtime models are intentional distribution source assets, not bundled build output.

Units: metres, Blender scale_length=1. Source: +Z up and +Y vehicle forward. Runtime glTF: +Y up and −Z forward, right handed. X remains X. Runtime transform from source is `(x,z,-y)`. The exporter performs this conversion once; do not apply it a second time in the importer. Object scale applied, no nonuniform runtime scale. Root coordinate (0,0,0) is wheel-contact plane at vehicle center. Position origin remains identical across LODs.

Wagon test: 10 m body, 2.8 m width, 3.2 m overall height; forward-colored marker extends total length to 10.1 m. Named empty nodes: coupler_front, coupler_rear, forward_probe, up_probe. Tests confirm +6 m source-forward maps to runtime Z=−6 and +2 m source-up maps to runtime Y=2. Couplers are at ±5.2 m longitudinal distance. Proxy wheels are boxes; they are not production vehicle art.

Materials: three shared, original solid-color PBR materials, roughness .65, no textures, opaque. Names prefixed `RF_`. Mesh names identify component purpose. Mesh normals exported and NORMAL accessor count verified. Both GLBs now load through the actual Three.js GLTFLoader. Imported finite normal buffers, material count, lit appearance, dimensions and axis markers were checked; the close-camera screenshot is part of browser evidence. Textured/tangent-space normal maps remain outside this solid-color probe.

LOD0: body/chassis/marker/wheel proxies, 84 triangles, 11,736 bytes. LOD1: remove wheel proxies, 36 triangles, 5,672 bytes. Both have matching pivot, material names and attachment coordinates; geometry bounds intentionally differ where wheels are removed. Production uses Three.js LOD with a 180 m vehicle transition, longer prop thresholds and 15% hysteresis. Trees, houses and bridge parts use instancing rather than individual scene objects.

Validation checks GLB header/version/length, JSON structure, finite transforms, applied rotation/scale, bounded dimensions, positions/normals accessor presence/counts, material count, triangles, file size, attachment existence and axis marker positions. This structural CLI test intentionally reports engineImportValidated=false because it does not launch a browser. Separately, npm run test:browser proves runtime import, finite vertex normals, visual shading inspection, LOD switches and resource replacement/disposal. Untested extensions are not assumed supported. Initial probe limit: <2,000 triangles, ≤4 materials, <100 KB per LOD.

Production pack after GFX-006B: 32 original asset types / 64 GLBs plus 12 shared PNG maps total 1.19 MiB. The railway kit is joined by mixed scenery, eight curated residential finishes and five farm/industry structures. The current Nord has 1,204/236 triangles, the coach 536/36 and the freight wagon 452/72. Every vehicle preserves front/rear couplers and axis probes across LODs; props preserve ground, footprint, platform, track or span anchors. All remain below their per-file triangle and byte budgets.

VEHICLE-002 extends that pack to 33 asset types / 66 GLBs and 1.45 MiB without adding textures. The `nord-di-3b` GLBs use the same axes, probes and rolling-metal map bindings as current stock. They measure 2,652/756 triangles, 207,912/64,848 bytes and seven/five materials; see [the model record](docs/art/VEHICLE002_DI3B.md).

Runtime selection: Three.js first requests `/packs/norway.json`, then loads exactly that manifest's model and shared texture files in parallel. Blender parts are merged by shared material before distance-switched vehicle/station cloning or prop instancing. Detailed vegetation and rocks use deterministic, frustum-cullable 8 km quadrants; a matching sampled distant-canopy representation serves regional views. Houses and bridge parts remain instanced. Texture role, colour space, repeat and material-prefix bindings live in the manifest. Collision remains on logical footprints and the track graph. GFX-007 records 187–226 calls and 1.45–1.77 million triangles across its four fixed normal views. No compression extension is used.

GFX-R07 adds the required `/packs/arizona.json` selection path. Its ten original architecture types use 20 LOD GLBs and nine shared timber, masonry and weathered-roof PNG maps (base colour, normal and roughness), totaling roughly 652 KiB. Runtime placement builds 180 deterministic, street-oriented plots and clones the requested near/far assets through the same loader. Validation additionally checks UV coverage, roof ridge height and type-specific windows, doors, awnings, porches, tanks or headframe details. The fixed entry scene records 116 calls and 1,110,250 main-pass triangles.

Status: Blender → GLB → Three.js is validated for the architecture probe and both production Norway and Arizona packs. Blender 4.0.2 generated the checked-in artifacts locally; the browser validated all normals, bounds, UVs, LODs, selected-pack requests, close/strategic views and complete WebGL disposal. Astra is a Codex model, not an engine. GLB remains the runtime asset format.

## Generated assets (2026-12-25)

Norway trees, shrubs, rocks, houses, farm and industry buildings and all three station eras; the Rhine and Tyne houses, shops, villas, barns, churches, factories, mines, cranes and heritage stations; the Rhine castle; seven Arizona houses and shops, depot and water tower; most rolling stock; two boats and twelve staffage figures are generated models imported by `tools/blender/import_generated_asset.py` from the specs in [tools/blender/generated](tools/blender/generated/README.md). Contact sheets against the replaced models are in `docs/art/generated/`; provenance is in `licenses/HIGGSFIELD_GENERATED_ASSETS.md`.

The older generators still write the same file names. Running `generate_norway_scenery.py`, `generate_norway_architecture.py`, `generate_arizona_architecture.py`, `generate_station_architecture.py` or `generate_regional_catalogues.py` overwrites the generated replacements, so re-run the matching specs or restore the GLBs and manifests from git afterwards.

Generated buildings embed their own facade texture and do not use the shared `RF_Wall_` / `RF_Roof_` bindings. Window panes are separate meshes whose materials start with `RF_Glass` or `RF_Station_Glass`. Lamps are separate discs with the material `RF_Lamp_Head`.

Decoded-texture budgets in `tools/validate-assets.ts` (external plus embedded, with mipmaps): Norway, Rhine and Tyne 128 MiB each, Arizona 40 MiB. `node`-side tests load GLB geometry through `tests/glb-geometry.ts`, which drops embedded images.

The gallery review of 2026-12-27 replaced the generated buildings: every house, shop, station, church, barn, warehouse, crane and yard prop of the four packs is drawn in Blender now, except the Rhine castle and the Tyne lighthouse. Trees, rocks, rolling stock, boats of 1900, people and animals are still generated. See [the review](docs/art/GALLERY_REVIEW_FIXES.md) and the authored-models section below.

Still authored on purpose: El 1 (the generation was a three-axle shunter), Di 4 (rounded nose instead of the documented angular cab), Rhine V 100 (no centre cab), Tyne class 91, the Arizona windpump (thin lattice does not survive generation), yucca and grass, and the interwar and modern Rhine and Tyne stations.

### Building sites and era buildings (2026-12-26)

Site models live in `assets/runtime/models/site/` and are registered in all four packs under the same ids. `tools/share-generated-assets.ts` copies the entries, so run it after changing one. Generated models come from the specs in `tools/blender/generated/`; `tools/blender/generate_site_props.py` authors the two cranes, scaffold module, hoarding, brick pile, timber stack and lorry, because thin or repeating parts did not survive generation.

Two plot classes, front towards runtime +Z, origin at the plot centre on the ground:

| Class | Footprint | Largest model | Used by |
|---|---|---|---|
| small | about 9 x 12 m (`footprint_nw` to `footprint_se`; wide houses 10 to 11.5 x 8 to 11 m) | 13.1 x 13.1 m | `site-small-*`, all `-house-` ids except `norway-house-1960-b`, `rhine-shop-1960` |
| large | 18 x 10 m | 20 x 12.2 m | `site-large-*`, the other `-shop-` ids, `norway-house-1960-b` |

`x` of the footprint nodes tells the classes apart: a footprint wider than 15 m is large. Sites and buildings carry `ground_origin`, `footprint_nw`, `footprint_se`, `entrance` and `entrance_outward`.

Stage order: `-foundation`, `-frame` (until 1959) or `-frame-modern` (from 1960), `-roofing`, then the finished building. Demolition uses `site-rubble-small` and `site-rubble-large`.

Animation pivots, runtime axes in metres. Both cranes turn about +Y through the origin of `jib`; the boom points to +Z at angle 0. `hook` is a child of `jib`, so its position is relative to the jib origin. The rope and hook block are part of the `jib` mesh.

| Model | `mast` | `jib` origin | `hook` in `jib` space | Reach |
|---|---|---|---|---|
| `site-derrick-1900` | static, origin 0, 0, 0 | 0, 9.15, 0 | 0, -0.70, 6.20 | 6.2 m |
| `site-tower-crane-1960` | static, origin 0, 0, 0 | 0, 18.25, 0 | 0, -6.92, 10.00 | 14 m, trolley at 10 m |

Both cranes and the drum of `site-cement-mixer` also carry the baked motion described below, so they can be merged and instanced; the nodes stay for code that prefers them. Both jibs clear their masts through 360 degrees. LOD1 has the same nodes and positions. `site-scaffold-module` repeats every 2.5 m along X and every 2.0 m upwards, wall side towards -Z. `site-hoarding-fence` repeats every 2.5 m along X, street side +Z.

Texture budget: far LODs that had 256 px opaque textures use 128 px, and rocks, hay cart and timber yard 256 px. Before the industry models the 1024 px houses of Norway, Rhine and Tyne went to 768 px, and the mine, factory and crane of Rhine and Tyne and the Arizona buildings to 512 px. Decoded textures were then 108.8 MiB (Norway), 112.2 (Rhine), 109.3 (Tyne) and 34.4 (Arizona).

### Baked motion (contract for the renderer)

Animated models use no glTF clips. The importer joins every part and writes the motion of each vertex into four attributes. They were tested with Blender 4.0.2 and Three.js r186; the extra UV set fallback is not needed. All values are 32-bit floats in **runtime axes and model space** (Y up, front +Z, metres, seconds, radians), so they stay valid after `applyMatrix4` with an identity rotation and after `mergeGeometries`. Every mesh of an animated model has all four.

| glTF name | Three.js name | Size | Content |
|---|---|---|---|
| `_RF_PIVOT` | `_rf_pivot` | vec3 | Pivot of the part |
| `_RF_AXIS` | `_rf_axis` | vec3 | Unit axis of the turn or travel |
| `_RF_ANIM` | `_rf_anim` | vec4 | x kind, y rate, z amplitude, w phase |
| `_RF_SLEW` | `_rf_slew` | vec4 | Second, outer turn about the vertical: x pivot X, y pivot Z, z rate, w amplitude; all 0 when unused |

`GLTFLoader` lower-cases custom names, and GLSL must declare them as `attribute vec4 _rf_anim`. With `t` the work clock in seconds:

| Kind | Motion of a vertex `p` with normal `n` | rate | amplitude | phase |
|---|---|---|---|---|
| 0 static | none; all four attributes are 0 | | | |
| 1 spin | turn about axis through pivot by `rate * t + phase` | rad/s | | rad |
| 2 swing | turn about axis through pivot by `amplitude * sin(rate * t + phase)` | rad/s | rad | rad |
| 3 slide | `p += axis * amplitude * sin(rate * t + phase)` | rad/s | m | rad |
| 4 bob | `p.y += amplitude * sin(rate * t + phase)`, then turn about axis through pivot by `0.12 * amplitude * sin(0.73 * rate * t + phase)` | rad/s | m | rad |
| 5 scroll | vertex stays; `uv.x -= fract(rate * t)` moves the load along the belt | UV/s | | |
| 6 flicker | vertex stays; emissive = base colour * `(1 - amplitude) + amplitude * noise(rate * t + phase)` | rad/s | depth 0 to 1 | rad |
| 7 reveal | vertex collapses to pivot while the fill of the instance is below `amplitude` | | threshold 0 to 1 | |

Order: own motion first, then the outer turn `slew.w * sin(slew.z * t)` about the vertical through `(slew.x, slew.y)`, for the vertex and for its normal. A jib that carries other parts has phase 0, so it stays together with them. Turns are right-handed. Scroll rows span the whole width of the texture; its wrap mode must stay `RepeatWrapping`, the glTF default. A rope between two moving parts has the motion of one part at one end and of the other part at the other end, so it stretches by itself.

Still vertices are stored through sparse accessors, which the loader expands. A joined mesh lists its parts in `userData.rf_animated` (JSON: name, kind, pivot, axis, anim, slew). Both LODs carry the attributes. `tests/works-motion.test.ts` loads every animated model with the real `GLTFLoader`, merges it, compares each vertex with this list and rejects a stray `COLOR_0`.

Authoring: a spec entry with `bodies` (generated meshes) and/or `recipe` (a function in `tools/blender/works_sites.py` for works, `works_town.py` for building sites and era houses, `works_recipes.py` for the mixer) goes through `build_works` in the importer. Parts are named `<kind>_<name>`. A generated body can also move: `animated: [{name, box, pivot, axis, rate, amplitude, phase}]` in source axes selects the faces inside a box.

### Authored models (`works_arch.py`)

Works, yard and harbour models, the building-site stages and eleven era buildings are drawn in Blender as real construction. Their texture is a trim sheet: strips of boards, brick, slate or stone run the full width and repeat every 8 m along U, windows and doors are cells behind real casings. Several specs run in one process:

```sh
"/Applications/Blender.app/Contents/MacOS/Blender" --background --factory-startup --python tools/blender/import_batch.py -- <raw-directory> [--no-sheet] tools/blender/generated/<id>.json ...
```

- Recipes by file: `works_sites.py` works and yards, `works_town.py` building sites, lorry and eleven era buildings, `works_station.py` stations of all eras and warehouses, `works_house.py` houses and shops of 1900, `works_era.py` houses and shops of 1930 to 1990, `works_west.py` Arizona, churches, barns, cranes, carts and barges. Style is data: a spec passes walls, roof, trim and sizes in `options`.
- Town and station models use a compact sheet: no belt and water rows, so each wall and roof skin gets up to twice the height. Far levels are painted with fewer, larger joints (`FAR` in `works_arch.py`), because the near courses blur into streaks at 64 to 192 px. A station paints one image for both levels, as the validator demands.
- `tools/blender/check_folds.py` lists faces whose winding disagrees with their normals at both levels. `tools/blender/pack_inventory.py` prints triangles, texture sizes and MiB per pack. `tools/blender/gallery_fix_sheets.py` writes specs for before and after sheets.
- `clip` in a spec cuts faces wherever U passes a whole number. Everything named `site-*` needs it, because the town renderer copies those textures into an atlas that cannot repeat.
- `glass` adds separate `RF_Glass` panes, which era buildings need for lit windows.
- `tools/blender/repair_teams.py` rebuilds the two horse teams from the generated GLBs (animals and ploughman) and authored log, plough and harness. The importer alone would bring the melted log and plough back.
- Models are single-sided in the game. Before a commit run `tools/blender/review_works.py -- <spec> --inside`: it paints faces seen from behind magenta and counts them. Blender's own importer hides this error. Near models should stay below about 350 pixels per view; far models show open roof undersides.
- `tools/blender/review_works.py -- tools/blender/review_sheets.json`, then `python3 tools/blender/review_montage.py tools/blender/review_sheets.json`, draws the close-ups in `docs/art/generated/review/` with the reveal rule and the motion contract applied (`fill`, `time`, `slope`, `with`).

### Industry, yard and harbour models (2026-12-27)

All models of `assets/runtime/models/works/` and `assets/runtime/models/yard/` have one mesh, one material and a texture of at most 384 px. Size gives the height above the floor; walls and posts of land models reach 1.8 m below it. Placement rules are in `docs/art/WORKS_ART_AUDIT.md`. The front with road and rails faces runtime +Z, which is where `rail_side` lies; waterside models have their water at -Z, their origin on the bed and a `waterline` empty at the height of the surface. Packs: N Norway, R Rhine, T Tyne, A Arizona.

- **Rate 0 means driven by state.** For `swing` parts with rate 0 (signal arm, switch target, doors) replace the sine by a state from 0 to 1: 0 is the drawn position, 1 is turned by the amplitude. The drawn signal arm means stop. The two lamps of `shared-signal-light-1960` are `flicker` with rate 0; phase 0 is red and phase 1 is green.
- `reveal` thresholds: a pile shows its first layer from 3 percent fill.
- `scroll_flume` and `scroll_conveyor` use the two rows at the bottom of the texture.
- `shared-stockpile-bulk` is neutral grey and meant to be tinted per instance for coal, ore or stone.
- Works have no separate window glass, as the design asks, so their windows do not glow with the `RF_Glass` materials.

| Model | Packs | Triangles | Size m (x, z, y) | Moving parts | Empties |
|---|---|---|---|---|---|
| `norway-cooperative-1900-1` | N | 1358/364 | 19.9 x 10.9 x 12.9 | `swing_door` | `smoke_origin_1`, `rail_side`, `worker_1` |
| `norway-fishing-harbour-1900-1` | N | 2898/653 | 48.1 x 31.0 x 11.6 | `swing_jib`, `slide_hook` | `smoke_origin_1`, `rail_side`, `waterline`, `berth_1`, `berth_2`, `worker_1`, `worker_2` |
| `norway-forestry-1900-1` | N | 1856/376 | 17.9 x 14.7 x 5.4 | `spin_grindstone` | `smoke_origin_1`, `rail_side`, `worker_1`, `worker_2` |
| `norway-goods-shed-1900-1` | N | 748/158 | 19.7 x 9.5 x 8.2 | `swing_door` | `smoke_origin_1`, `worker_1`, `rail_side` |
| `norway-mill-race-1900` | N | 509/229 | 12.4 x 19.7 x 5.6 | `scroll_flume`, `scroll_flume_2`, `scroll_flume_3` | `stream_out`, `stream_in` |
| `norway-sawmill-1900-1` | N | 1813/525 | 29.0 x 24.0 x 9.7 | `slide_sawframe`, `slide_carriage`, `spin_wheel`, `scroll_flume`, `scroll_flume_2`, `scroll_flume_3` | `smoke_origin_1`, `rail_side`, `worker_1`, `worker_2`, `stream_in`, `stream_out` |
| `norway-sawmill-1900-2` | N | 2429/690 | 47.0 x 24.9 x 16.8 | `slide_sawframe`, `slide_carriage`, `slide_sawframe_2`, `slide_carriage_2`, `spin_wheel`, `scroll_conveyor` | `smoke_origin_1`, `steam_origin_1`, `rail_side`, `worker_1`, `worker_2` |
| `rhine-cooperative-1900-1` | R | 2184/356 | 22.0 x 13.9 x 13.8 | `spin_screw`, `slide_hook` | `smoke_origin_1`, `rail_side`, `worker_1` |
| `rhine-mine-1900-1` | R | 1774/442 | 29.0 x 30.0 x 9.4 | `slide_carriage`, `scroll_conveyor` | `smoke_origin_1`, `rail_side`, `worker_1`, `worker_2` |
| `rhine-quarry-1900-1` | R | 2214/766 | 50.1 x 36.8 x 13.5 | `swing_jib`, `swing_boom`, `slide_hook`, `slide_carriage`, `scroll_conveyor`, `spin_wheel` | `smoke_origin_1`, `rail_side`, `worker_1`, `worker_2` |
| `shared-brickworks-1900-1` | RT | 3636/712 | 44.6 x 33.7 x 31.2 | `slide_hook`, `scroll_conveyor`, `slide_carriage`, `reveal_pile_1`, `reveal_pile_2`, `reveal_pile_3`, `reveal_pile_4` | `smoke_origin_1`, `rail_side`, `worker_1`, `worker_2` |
| `shared-buffer-stop` | NRTA | 275/155 | 2.9 x 4.5 x 1.4 | - | - |
| `shared-cement-1930-1` | RT | 3336/945 | 81.5 x 25.2 x 28.0 | `scroll_conveyor`, `spin_drum` | `smoke_origin_1`, `smoke_origin_2`, `rail_side`, `worker_1` |
| `shared-cooperative-1900-1` | RT | 2459/289 | 25.7 x 11.1 x 14.2 | `swing_door`, `slide_hook` | `rail_side`, `worker_1`, `worker_2`, `smoke_origin_1` |
| `shared-engine-shed-1900` | NRT | 1408/256 | 13.3 x 38.9 x 8.8 | - | `smoke_origin_1`, `rail_side`, `rail_door`, `worker_1` |
| `shared-farm-plough-team-1900` | NRT | 1513/402 | 2.2 x 6.3 x 2.3 | - | - |
| `shared-farm-sheaves` | NRT | 624/120 | 5.2 x 6.1 x 1.5 | `reveal_pile_1`, `reveal_pile_2`, `reveal_pile_3` | - |
| `shared-farmstead-1900-1` | NRT | 1851/303 | 26.9 x 15.4 x 11.1 | `swing_arm` | `smoke_origin_1`, `rail_side`, `worker_1` |
| `shared-fish-crates` | NT | 498/72 | 5.3 x 2.2 x 1.3 | `reveal_pile_1`, `reveal_pile_2`, `reveal_pile_3` | - |
| `shared-fishing-boat-1900` | NT | 715/243 | 4.1 x 11.7 x 8.6 | `bob_hull` | `waterline` |
| `shared-forestry-feller-1900` | N | 586/148 | 1.0 x 0.8 x 1.8 | - | - |
| `shared-forestry-horse-team-1900` | N | 544/160 | 0.8 x 7.1 x 2.1 | - | - |
| `shared-forestry-log-pile` | N | 592/108 | 7.4 x 4.4 x 1.9 | `reveal_pile_1`, `reveal_pile_2`, `reveal_pile_3`, `reveal_pile_4` | - |
| `shared-forestry-stumps` | N | 666/152 | 9.5 x 9.1 x 0.6 | - | - |
| `shared-goods-shed-1900-1` | RT | 1156/168 | 22.3 x 10.1 x 8.5 | `swing_door` | `smoke_origin_1`, `worker_1`, `rail_side` |
| `shared-harbour-crane-1900` | NRT | 762/226 | 5.0 x 13.5 x 11.8 | `swing_jib`, `swing_boom`, `slide_hook` | `steam_origin_1`, `worker_1` |
| `shared-harbour-quay-1900-1` | NRT | 4080/286 | 120.2 x 25.4 x 15.6 | `swing_door`, `reveal_pile_1`, `reveal_pile_2`, `reveal_pile_3`, `reveal_pile_4` | `lamp_1`, `lamp_2`, `lamp_3`, `lamp_4`, `rail_side`, `waterline`, `crane_1`, `crane_2`, `berth_1`, `worker_1`, `worker_2`, `worker_3` |
| `shared-lumber-stack` | NRT | 436/122 | 6.4 x 3.1 x 2.8 | `reveal_pile_1`, `reveal_pile_2`, `reveal_pile_3`, `reveal_pile_4` | - |
| `shared-ship-coaster-1900` | NT | 1506/348 | 10.3 x 45.0 x 18.0 | `bob_hull` | `waterline`, `smoke_origin_1` |
| `shared-signal-light-1960` | NRTA | 238/50 | 0.8 x 1.0 x 5.7 | `flicker_lamp_red`, `flicker_lamp_green` | - |
| `shared-signal-semaphore-1900` | NRTA | 380/114 | 2.1 x 1.3 x 7.9 | `swing_arm` | `lamp` |
| `shared-steel-rolling-mill-1900` | RT | 2346/526 | 57.7 x 28.2 x 30.2 | `flicker_furnace` | `smoke_origin_1`, `smoke_origin_2`, `smoke_origin_3`, `rail_side`, `worker_1` |
| `shared-steelworks-1900-1` | RT | 4549/990 | 58.9 x 45.8 x 36.2 | `slide_carriage`, `flicker_furnace`, `flicker_furnace_2`, `slide_carriage_2` | `smoke_origin_1`, `smoke_origin_2`, `smoke_origin_3`, `steam_origin_1`, `rail_side`, `worker_1`, `worker_2` |
| `shared-stockpile-bulk` | NRT | 462/114 | 12.2 x 7.5 x 2.4 | `reveal_pile_1`, `reveal_pile_2`, `reveal_pile_3`, `reveal_pile_4` | - |
| `shared-switch-stand-1900` | NRTA | 130/90 | 1.7 x 0.7 x 1.6 | `swing_arm` | - |
| `shared-works-labourer` | NRT | 582/148 | 0.8 x 0.7 x 1.8 | - | - |
| `shared-workshop-1900-1` | NRT | 1604/422 | 32.1 x 14.7 x 16.2 | `swing_door`, `spin_wheel`, `flicker_forge` | `smoke_origin_1`, `smoke_origin_2`, `rail_side`, `worker_1` |
| `shared-yard-crane-1900` | NRT | 376/116 | 2.8 x 5.9 x 6.0 | `swing_jib`, `slide_hook` | - |
| `shared-yard-porter` | NRT | 586/148 | 1.7 x 1.7 x 1.8 | - | - |
| `shared-yard-ramp-1900` | NRT | 354/90 | 14.2 x 5.0 x 2.6 | - | - |
| `tyne-colliery-1900-1` | T | 3820/896 | 44.2 x 42.0 x 30.2 | `spin_headframe_wheel`, `spin_headframe_wheel_2`, `slide_cage`, `slide_carriage`, `scroll_conveyor`, `scroll_conveyor_2` | `smoke_origin_1`, `steam_origin_1`, `rail_side`, `worker_1`, `worker_2` |
| `tyne-fish-quay-1900-1` | T | 1506/444 | 67.0 x 20.4 x 15.6 | `swing_jib`, `slide_hook` | `smoke_origin_1`, `smoke_origin_2`, `smoke_origin_3`, `rail_side`, `waterline`, `berth_1`, `worker_1`, `worker_2` |
| `tyne-staith-1900-1` | T | 3824/622 | 60.1 x 17.3 x 20.7 | `swing_arm`, `swing_arm_2`, `swing_arm_3`, `slide_carriage` | `rail_side`, `waterline`, `berth_1`, `worker_1`, `worker_2` |

`shared-engine-shed-1900` (2027-01-02, `tools/blender/generate_engine_shed.py`) is the level-1 railway works and lies along its own track, not beside one: the long axis and the 16 m stub run along runtime Z, the engine door is in the gable at -Z, `rail_door` marks the threshold at (0, 0, -11) and `rail_side` the end of the stub at (0, 0, -27). Its sheet is 192 px (far 64 px), because Rhine had 0.22 MiB of its 128 MiB texture budget left; with the shed Rhine stands at 134,201,488 of 134,217,728 bytes and Tyne at 133,196,608. The renderer does not place it yet.

The older static `norway-sawmill`, `norway-timber-yard` and the mine, factory, warehouse and crane of Rhine and Tyne stay until the renderer places the new works. Removing `norway-sawmill` and the four mines and cranes afterwards frees texture memory.

### Street vehicles

Carriages, cars, buses, lorries, trams and tram street furniture are in `assets/runtime/models/street/`, shared by all packs. `tools/blender/generate_street_vehicles.py` draws them. They face -Z, use the motion attributes with rate 0 (wheel radius in `_RF_ANIM.z`) and add `_RF_TINT`, a scalar that is 1 on body paint. See [the vehicle record](docs/art/STREET_VEHICLES.md).

### Texture format

Opaque textures inside GLBs are WebP through the required glTF extension `EXT_texture_webp`, which the installed Three.js `GLTFLoader` reads natively. `tools/blender/glb_webp.py` does the conversion; the importer calls it after every export, and it can be run on existing files (`--edge N` also shrinks them, `--tiles N` limits small repeating tiles). Cutout foliage stays PNG, because lossy WebP discards the colour under transparent texels and gives dark fringes. Validation accepts both formats.

### Sharing one model between packs

Campaign packs load separately, so an id only has to be unique within its pack and an entry may point at a model in another region's folder. `npx tsx tools/share-generated-assets.ts` holds the mapping (common trees, rocks, the rowing boat and the staffage figures, always under the same staffage ids) and copies the source entry's LOD paths and limits. Run it again after re-importing a shared source.

### Far LODs of generated assets

- **Trees and shrubs** (`cards` in the spec): two or three crossed cutout cards around a small opaque crown, 90 triangles per tree and about 46 per shrub, in one mesh, one material and one 256 px (shrub 128 px) palette PNG with a `tRNS` alpha chunk. Cards alone were tried and rejected: from the game's steep camera they turn see-through. Each card is cut to the outline of the tree, because the shadow stand-ins draw this geometry without its alpha; a rectangular card would cast a rectangular shadow. The cards are duplicated back to back with upward-leaning custom normals, so both sides light like the crown and no double-sided material is needed.
- **Alpha handling**: the GLB material is `alphaMode: MASK`, `alphaCutoff: 0.4`. Three.js `GLTFLoader` maps this to `material.alphaTest = 0.4` with `transparent = false`; `material.clone()` keeps it, so the instanced batches stay in the opaque queue and write depth. Do not set `transparent` on these materials. Code that replaces `onBeforeCompile` must keep the `alphatest_fragment` chunk. If far crowns look thin after a change to mip or anisotropy settings, lower `alphaTest` or use `alphaToCoverage` with MSAA.
- **Buildings, vehicles, people and animals** (`rebake`): the near mesh is voxel-skinned, decimated without UV constraints, unwrapped again and the near colours are baked onto it. This avoids the torn textures of plain decimation; houses stay at or below 600 triangles.
