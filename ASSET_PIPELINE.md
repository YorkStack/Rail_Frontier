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

Decoded-texture budgets in `tools/validate-assets.ts` (external plus embedded, with mipmaps): Norway 144 MiB (139 used), Arizona 64 MiB (62 used), Rhine and Tyne 144 MiB each (131 and 126 used). The European packs had no embedded-texture limit before. `node`-side tests load GLB geometry through `tests/glb-geometry.ts`, which drops embedded images.

Still authored on purpose: El 1 (the generation was a three-axle shunter), Di 4 (rounded nose instead of the documented angular cab), Rhine V 100 (no centre cab) and Tyne class 91 (not attempted), plus the Arizona windpump, headframe and freight shed, the Rhine terrace, and the interwar and modern Rhine and Tyne stations.

### Far LODs of generated assets

- **Trees and shrubs** (`cards` in the spec): two or three crossed cutout cards around a small opaque crown, 78 triangles per tree and 38 per shrub, in one mesh, one material and one 256 px (shrub 128 px) palette PNG with a `tRNS` alpha chunk. Cards alone were tried and rejected: from the game's steep camera they turn see-through. The cards are duplicated back to back with upward-leaning custom normals, so both sides light like the crown and no double-sided material is needed.
- **Alpha handling**: the GLB material is `alphaMode: MASK`, `alphaCutoff: 0.4`. Three.js `GLTFLoader` maps this to `material.alphaTest = 0.4` with `transparent = false`; `material.clone()` keeps it, so the instanced batches stay in the opaque queue and write depth. Do not set `transparent` on these materials. Code that replaces `onBeforeCompile` must keep the `alphatest_fragment` chunk. If far crowns look thin after a change to mip or anisotropy settings, lower `alphaTest` or use `alphaToCoverage` with MSAA.
- **Buildings, vehicles, people and animals** (`rebake`): the near mesh is voxel-skinned, decimated without UV constraints, unwrapped again and the near colours are baked onto it. This avoids the torn textures of plain decimation; houses stay at or below 600 triangles.
