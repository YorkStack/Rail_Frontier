# Realism plan: gap analysis and integration design

Status: step 0 (read-only analysis). No source file was changed. Implementation starts after CEO approval.

Scope: Norway and Arizona look more photorealistic and atmospheric. Rhine and Tyne benefit wherever they share code (they use the same `FjordRenderer`). Gameplay, simulation, saves, world fingerprints and heights stay untouched.

Baseline checked: branch `studio/playable-rework` at `94c73be`, Three.js 0.186.0 as installed in `node_modules/three`. Line numbers refer to `src/rendering/fjord-renderer.ts` (536 lines, many over 500 characters wide) unless another file is named.

All cost figures in this document are estimates made from reading the code. Nobody has measured them yet. Section D describes how to measure.

## Corrections to the brief

Four assumptions in the brief do not match the code.

1. The animated water `ShaderMaterial` is not in `water-surface.ts`. That file only clips terrain triangles at the waterline (`waterSurfacePositions`) for Rhine and Tyne. The shader is inline in `FjordRenderer.createWater()` (lines 264 to 281).
2. `THREE.PCFSoftShadowMap` no longer exists as a working mode in r186. `WebGLShadowMap.js:99` logs "PCFSoftShadowMap has been removed. Using PCFShadowMap instead." Most browser specs fail on any console warning, so nobody should set it.
3. The `CSM` addon (`examples/jsm/csm/CSM.js`) replaces `material.onBeforeCompile` in `setupMaterial()` (line 443) and sets no `customProgramCacheKey`. It would silently remove the terrain shader hooks in `terrain-material.ts` and the tunnel portal cut-outs from `setTerrainPortalOpenings`. It is not usable here as shipped.
4. The game has no signal objects (decision D19 defers signals). "Glowing signals" in technique 10 has nothing to attach to and is out of scope until signals exist.

One more fact matters for every measurement: all recorded frame times (16.7/16.8 ms) are capped by vsync. A p95 of 16.8 ms means "no dropped frame at 60 Hz" and says nothing about headroom. See D.4.

## A. Status of the ten techniques

Calls and frame time are deltas against today's four Norway views (199 to 245 calls, 1.05 to 1.95 M triangles). "GPU ms" is an estimate for Apple M2 Pro at 1440×900, tier high.

| # | Technique | Status | Evidence in code | Files affected | Est. calls | Est. GPU ms | Relation to GFX-R08/R09 |
|---|---|---|---|---|---|---|---|
| 1 | Mountain fine detail | Partial | Heightfield is the only geometry (`terrainMesh`, mesh named `authoritative-terrain`); `verifyTerrain()` checks raycast agreement. Triplanar rock colour and roughness exist (`MAP_FRAGMENT`, `terrainWeights`). The normal map is sampled on the XZ plane only, also on cliffs (`NORMAL_FRAGMENT`), with `normalScale` 0.14. 1,800 instanced rock modules exist (`generateNorwayScenery`, category `rock`, 16 m track clearance). No parallax, no macro normal. | `terrain-material.ts`, `terrain-textures.ts` | 0 | +0.2 to 0.4 | R09 asks for "prominent exposed cliffs" and no repeating carpet. This closes the remaining shading gap. No new world version needed. |
| 2 | Procedural textures | Partial | Atlases of four families exist (`createTerrainAtlases`). Snow exists only as a vertex colour at 25 m resolution (`snowWeight` in `terrain-mesh.ts`, driven by `surface.snowLineM`, slope and noise). No moss, no wetness, no shore darkening. Track uses flat colours: `railMaterial` `#647474`, `ballastMaterial` `#827c6e`, sleeper `#4e5145` in `createTrack`; new materials are created per edge. | `terrain-material.ts`, `terrain-mesh.ts` (only if a new attribute is needed), `track-mesh.ts` | 0 (track can drop calls by sharing materials) | +0.2 to 0.4 | R08 counts decoded texture memory. All new maps must be procedural `DataTexture`s and reported. |
| 3 | Alpha-cut foliage | Missing | Crowns are solid displaced icospheres (`ico()` and `clustered_crown()` in `tools/blender/generate_norway_scenery.py`). No `alphaTest`, `alphaMap` or transparent foliage material exists in `src/rendering`. The manifest has no alpha texture role (`PackTexture.role` is `baseColor`, `normal` or `roughness`). | `tools/blender/generate_norway_scenery.py`, `generate_regional_catalogues.py`, `tools/validate-assets.ts`, `assets/runtime/packs/*.json`, loader code at line 155 | 0 to +5 | +0.5 to 1.5 (overdraw near forest) | R08 requires foliage alpha overdraw to be reported separately. R09 "branching crowns and foliage texture". Needs Blender 4.0+ on the build machine. |
| 4 | Ground cover instancing | Missing | Norway has 12,000 GLB shrubs and ferns (`understorey`, hysteresis 220/320 m, culled beyond 1,800 m in `updateSceneryLod`). Arizona has grass among 10,500 objects (`createSouthwestVegetation`, `updateSouthwestLod`). Nothing dense exists near the camera. Exclusion helpers exist but are private: `closeToTrack`, `closeToOperations` in `scenery-placement.ts`. | new module, `scenery-placement.ts` (export two helpers) | +3 | +0.4 to 1.0, +150k to 250k triangles | R08 triangle limit is 2.0 M and one view already sits at 1.95 M. Ground cover must switch off above roughly 400 m camera height. |
| 5 | Soft shadows over distance | Partial | `PCFShadowMap`, one 2,048² map, fixed half-width `shadowRadius` 700 m (360 m on the 4 km fixture), `normalBias` 1.2 (lines 120 to 121, `configureWebGLRenderer`). The sun follows `controls.target` (line 507) without texel snapping. The terrain receives but does not cast (`mesh.receiveShadow=true` only), so cliffs never shadow anything. The regional view sees shadows in a 1.4 km square only. Texel size is 0.68 m, which is coarse next to a train. | new module, 2 lines in renderer | 0 near, up to +1 with terrain caster | +0.3 to 1.0 | R08 "shadow reach before sacrificing near silhouettes"; R09 "grounded contact". R09 also asks for a test on shadow depth bounds. |
| 6 | Foliage translucency | Missing | No back-lighting term anywhere. Foliage materials are plain glTF `MeshStandardMaterial`s (Blender keys `needle`, `pine`, `leaf`, `leaf_light`). The hook pattern to copy is `setTerrainPortalOpenings` (wraps `onBeforeCompile`, extends the cache key). | new module | 0 | under 0.2 | Supports R09 "legible materials under normal lighting". |
| 7 | Planar reflection | Missing | No render target in the code base. The single `renderer.render` call is at line 511. `Reflector.js` and `Water.js` exist in the installed addons and show the mirror camera maths (`Reflector.js` lines 116 to 250). | new module, water material | +30 to 60 (hard cap) | +1.5 to 3.0 | Biggest threat to the R08 limit of 300 calls. Needs its own counter and cap. |
| 8 | Animated water normals | Partial | `createWater()` has two analytic sine waves moving in opposite directions (`a`, `b`), Fresnel (`pow(1-dot, 3.2)`) and a sun sparkle. Missing: texture-based normal layers, shore foam, depth colour, fog. The shader ignores scene fog, so far water does not haze. `createShoreContact()` is a static translucent band, Norway only. | new module, `createWater()` body | 0 | +0.2 to 0.4 | R09 "shoreline/terrain agreement" test stays valid, the geometry does not change. |
| 9 | Height fog and time of day | Partial | `scene.fog=new THREE.FogExp2(palette.haze, .00018/scale)` and a flat background of the same colour (line 119). Sun direction is hard coded as `sunOffset=(-1200,2600,1400)*scale` (line 120); colours come from `profile.lighting`. `CampaignPresentation` has no time-of-day field. | new module, `content/presentation.ts`, `content/registry.ts`, 1 line in renderer | +1 (fullscreen) | +0.4 to 0.8 | R09 "entry feels situated inside a region, no board edge". |
| 10 | Emissive and bloom | Missing | No `emissive` anywhere in `src/rendering`. No `EffectComposer`. ACES and sRGB are set on the renderer (`configureWebGLRenderer`). Glass materials already exist in the GLBs: `RF_Glass` (16 files), `RF_Station_Glass` (6 files), Arizona key `glass`. Lamps exist as meshes (`RF_Loco_Lamp`, `RF_Di3_Headlamp`) but share paint materials. | new modules, 3 lines in renderer | +14 to 16 (fullscreen triangles) | +1.5 to 2.5 | R08 "report actual frame times". R09 needs before/after images for every preset. |

Do not rebuild: terrain atlases and triplanar rock, the heightfield contract, 28,000-tree LOD buffers with hysteresis, rock modules, the waterfall, Fresnel in the water shader, ACES/sRGB setup, `disposeObject`, the probe and the camera presets.

## B. Integration design

### B.1 One facade, small hooks

All new code lives in `src/rendering/realism/`. The renderer talks to one object, `RealismPipeline`, and never to individual techniques.

| New file | Exports | Three.js | Called by |
|---|---|---|---|
| `src/rendering/graphics-quality.ts` | `GraphicsQuality`, `GraphicsTier`, `graphicsPresets`, `resolveGraphicsQuality(raw)`, `withPreset(preset)` | no | `ui/preferences.ts`, `main.ts`, pipeline, Node tests |
| `realism/realism-pipeline.ts` | `class RealismPipeline`, `UI_LAYER`, `markUiLayer(object)` | yes | `FjordRenderer` only |
| `realism/post-chain.ts` | `createPostChain(renderer, scene, camera, quality)` returning `{render, setSize, dispose, calls}` | yes | pipeline |
| `realism/atmosphere.ts` | `resolveAtmosphere(presentation)`, `sunOffsetFor(presentation, scale)`, `class AtmospherePass` | yes | pipeline, renderer line 120 |
| `realism/sun-shadows.ts` | `class SunShadows` with `update(camera, target)`, `bakeTerrainShadowMask(terrain, sunDirection)` | yes | pipeline |
| `realism/water-material.ts` | `createWaterMaterial(profile, terrain, quality)`, `waterDepthTexture(terrain)`, `waterNormalTexture()` | yes | `createWater()` |
| `realism/planar-reflection.ts` | `class PlanarReflection` with `render(renderer, scene, camera)`, `texture`, `textureMatrix`, `dispose()` | yes | pipeline |
| `realism/ground-cover.ts` | `class GroundCover` with `update(camera)`, `rebuildExclusions(state, paths)`, `dispose()`; pure `groundCoverCell(seed, cellX, cellZ, terrain, exclusions)` | yes (pure part without) | pipeline |
| `realism/foliage-material.ts` | `applyFoliageTranslucency(material, shared)` | yes | pipeline |
| `realism/emissive.ts` | `prepareEmissiveMeshes(group, assetId)`, `applyEmissive(material, mood)` | yes | pipeline |

`RealismPipeline` surface:

```ts
interface RealismContext {
  renderer:THREE.WebGLRenderer; scene:THREE.Scene; camera:THREE.PerspectiveCamera;
  sun:THREE.DirectionalLight; terrain:GridTerrain; content:CampaignContent;
  landscape:()=>THREE.Mesh; water:()=>THREE.Mesh; controlsTarget:()=>THREE.Vector3;
}
class RealismPipeline {
  constructor(context:RealismContext, quality:GraphicsQuality);
  prepareAsset(group:THREE.Object3D, assetId:string, kind:string):void; // before merge
  worldChanged(state:Readonly<GameState>, paths:SettlementAccess):void; // exclusions
  render(timeS:number):void;      // shadows fit, reflection, main or composer
  resize(width:number, height:number, pixelRatio:number):void;
  diagnostics():RealismDiagnostics;
  dispose():void;
}
```

### B.2 Exact hooks in `fjord-renderer.ts`

Ten small edits. Each is one to three short statements at a named anchor.

| # | Anchor (existing text) | Edit |
|---|---|---|
| H1 | constructor signature, `sharedRenderer?:THREE.WebGLRenderer` | add trailing parameter `quality:GraphicsQuality=graphicsPresets.high` |
| H2 | line 120, `this.sunOffset=new THREE.Vector3(-1200,2600,1400).multiplyScalar(scale)` | replace the vector with `sunOffsetFor(content.presentation,scale)`; the default returns today's vector |
| H3 | line 141, after `this.verifyTerrain();` | `this.realism=new RealismPipeline({...},quality);` |
| H4 | `loadAssets`, the statement `const optimized=this.optimizedAssetLevel(group,asset.id);` | insert `this.realism.prepareAsset(group,asset.id,asset.kind);` directly before it. Materials are shared by reference into every clone and instance batch afterwards, so one patch covers all uses. |
| H5 | `createWater()`, `const material=new THREE.ShaderMaterial({...});` (lines 265 to 277) | replace the literal with `const material=createWaterMaterial(this.profile,this.terrain,this.quality);` |
| H6 | `rebuildTracks`, after `this.scene.add(this.trackGroup);` and at the end of `addVillageRoads` and `rebuildTerrain` | `this.realism?.worldChanged(state,this.settlementPaths);` |
| H7 | `update()`, `this.renderer.render(this.scene,this.camera);` (line 511) | `this.realism.render(current.tick*.05);` Lines 508 and 509 (time uniforms) can stay. |
| H8 | `resize()` | append `this.realism.resize(width,height,this.renderer.getPixelRatio());` |
| H9 | `stats()` and `RenderStats` (line 41) | add field `realism:RealismDiagnostics`; take `calls` and `triangles` from `this.realism.diagnostics()` (see D.3) |
| H10 | `dispose()`, before `disposeObject(this.scene)` | `this.realism.dispose();` |

UI geometry (route preview, markers, port handles, selection ring, overlays) must not receive fog or bloom. Call `markUiLayer(group)` at the five places that add it: `this.preview=group;this.scene.add(group)` (two sites, near lines 395 and 412), `setMarker`, `this.portHandles=group`, `syncSelectionMarker`, and `this.scene.add(this.overlay)`. The pipeline draws layer 1 after the post chain. Picking is safe: `pick()` raycasts `this.landscape` only and `pickEntity()` raycasts train and station roots only.

`CampaignRenderHost` gets a `quality` field, a constructor parameter and `setQuality(next)`. `create()` passes it on. Changing quality at runtime rebuilds the pipeline only (`realism.dispose()` then a new one); it does not rebuild the scene. Techniques that patch shared asset materials (6, 10) read tier values from uniforms, so a tier change needs no recompilation.

`main.ts`: pass `initialPreferences.graphics` into `new CampaignRenderHost(...)`, add one `<select id="graphics-setting">` next to `#ui-scale-setting` wired like `scaleSetting.onchange`, and add `graphics:()=>view.stats().realism` and `setGraphics(q)` to the `__railProbe` object at line 715.

### B.3 The `GraphicsQuality` object

```ts
export type GraphicsTier='off'|'low'|'medium'|'high';
export type GraphicsPreset='low'|'medium'|'high'|'custom';
export interface GraphicsQuality {
  preset:GraphicsPreset;
  terrainDetail:GraphicsTier;   // 1 and 2
  foliageCards:GraphicsTier;    // 3
  groundCover:GraphicsTier;     // 4
  shadows:GraphicsTier;         // 5
  translucency:GraphicsTier;    // 6
  reflection:GraphicsTier;      // 7
  water:GraphicsTier;           // 8
  atmosphere:GraphicsTier;      // 9
  bloom:GraphicsTier;           // 10
}
```

`graphicsPresets.low` reproduces today's image exactly (every technique at `low` means "current behaviour", `off` exists for reflection, ground cover and bloom). That keeps a one-click fallback and gives the before images for free.

| Technique | low | medium | high |
|---|---|---|---|
| Terrain detail | today | triplanar normal, shader snow line, shore wetness | plus moss, macro normal, parallax on rock within 150 m |
| Foliage cards | solid crowns | cards on LOD0 | cards on LOD0, alpha to coverage |
| Ground cover | off | 15,000 instances, 160 m | 40,000 instances, 240 m |
| Shadows | today (2,048², 700 m) | fitted and snapped map, baked terrain shadow mask | 4,096² map, terrain also casts below 1,500 m radius |
| Translucency | off | on | on |
| Reflection | off | quarter resolution, terrain and buildings | half resolution, plus bridges, trains, far trees |
| Water | today | normal textures, depth colour, fog | plus shore foam, reflection sampling |
| Atmosphere | FogExp2 | height haze pass, sky gradient | plus sun in-scatter |
| Bloom | off (direct render) | composer, half-resolution bloom, no MSAA | composer with 4× MSAA target |

Storage: extend `PresentationPreferences` in `src/ui/preferences.ts` with `graphics:GraphicsQuality`, parsed by `resolveGraphicsQuality(parsed.graphics)` with the same defensive pattern as `scaleFrom`. The key stays `rail-frontier:presentation:v1`; a missing field resolves to the default preset, so old stored values keep working. Nothing goes into `GameState` or the save schema. A URL override `?gfx=low|medium|high` (read where `?lang=` is read, `main.ts` line 61) lets the browser harness pick a tier without touching storage. Default preset: `high`, with an automatic step down to `medium` proposed in D.5.

Time of day belongs to content. Add to `CampaignPresentation`:

```ts
readonly atmosphere?:Readonly<{timeOfDay:'day'|'golden-hour'|'dusk';sunAzimuthDeg:number;sunElevationDeg:number;hazeBaseM:number;hazeFalloffM:number;windowGlow:number}>;
```

`registry.ts` sets it per presentation (Norway: golden hour; Arizona: late afternoon). When absent, `resolveAtmosphere` returns today's sun vector and colours. `BiomeDefinition` in `src/world/profiles.ts` stays unchanged because world validation compares biomes.

### B.4 Diagnostics for tests

Browser specs read everything through `window.__railProbe`, which exists when `import.meta.env.DEV` or the Vite mode is `test` (`main.ts` lines 714 to 716). `probe.stats()` returns `view.stats()` and `probe.metrics()` adds frame, render and tick samples. Extend that path only:

```ts
interface RealismDiagnostics {
  quality:GraphicsQuality;
  calls:{shadowAndMain:number;reflection:number;post:number;ui:number;total:number};
  triangles:{main:number;reflection:number};
  renderTargets:number; shadowMapSize:number; shadowRadiusM:number;
  groundCoverInstances:number; reflectionActive:boolean; composerActive:boolean;
  gpuMs:number|null; // EXT_disjoint_timer_query_webgl2 when the context offers it
}
```

Node tests can import `graphics-quality.ts`, `groundCoverCell` and `resolveAtmosphere` directly because they do not import Three.js. `tests/terrain-material.test.ts` already imports Three.js in Node for the terrain material, so material cache-key tests can follow that file.

### B.5 Design notes per technique

1 and 2, terrain. Work inside the existing chunks of `terrain-material.ts`. Use `terrainWeights` for a triplanar normal on steep faces. Compute snow in the fragment shader from `vTerrainWorld.y`, `terrainN.y` and `terrainMacro`, gated by a `TERRAIN_SNOW` define for Norway; lower the vertex snow contribution in `terrain-mesh.ts` at the same time so the two do not double up. Wetness darkens colour and lowers roughness within about 2.5 m above water level. Bump the cache key to `rail-frontier-terrain-v3-${profile.id}-${tier}`. No displacement of any kind: `verifyTerrain()` and the planner depend on the mesh matching the heightfield.

2, track. In `track-mesh.ts`, hoist the three materials to module level so all edges share them, and build them in a small `createTrackMaterials()` with procedural ballast and sleeper textures plus a low-roughness, high-metalness strip for the railhead. The ribbons have no UVs today; add `uv` (across, distance along) in `ribbon()`. Module-level materials need an exported `disposeTrackMaterials()` called from `RealismPipeline.dispose()`, otherwise `disposeObject(this.trackGroup)` disposes them on every rebuild and they recompile.

3, foliage cards. Add a `card_crown()` helper to `generate_norway_scenery.py` that emits crossed quads with UVs, and generate one original leaf and one needle alpha atlas in the same script (drawn with Blender image pixels, like the existing PBR maps). Export with `alphaMode: MASK`. Extend `PackTexture.role` and `validate-assets.ts` to accept it. Keep solid crowns in LOD1. The shadow depth material picks up `alphaTest` and `map` by itself in Three.js.

4, ground cover. Geometry is generated in code (three crossed blades, a five-vertex flower, a low-poly pebble), which matches the existing procedural vegetation in `createSouthwestVegetation`. Placement is a deterministic hash per 32 m cell and independent of any RNG stream. Rebuild only when the camera crosses a cell, with a ring radius of `near` and removal at `near*1.25` for hysteresis. Exclusions: track samples and operations (export `trackBuckets`, `closeToTrack`, `closeToOperations` from `scenery-placement.ts`), `settlementPaths.paths`, `sample.urban>.2`, water, slope above 0.7, snow. No shadow casting. If the CEO wants these as GLBs through the Blender pipeline, the placement code stays the same and only the geometry source changes.

5, shadows. Keep one `DirectionalLight`. `SunShadows.update()` sets the frustum half-width from camera distance (`clamp(distance*0.9, 120, 3500)`), snaps the light target to whole texels in light space, scales `normalBias` with texel size and sets `shadow.radius` for PCF softness. It runs inside `realism.render()` after line 507, so that line stays. For mountain shadows at regional zoom, bake a terrain shadow mask once per scene: march each heightfield vertex toward the sun on the CPU, store an R8 `DataTexture` at grid resolution and multiply it into direct light in the terrain shader. Time of day is static per presentation, so the bake stays valid. Cost is roughly 50 to 100 ms once and zero per frame.

6, translucency. Wrap `onBeforeCompile` the way `setTerrainPortalOpenings` does: keep the original hook in a `WeakMap`, call it first, then add `pow(saturate(dot(viewDir,-sunDir)),4)*thickness*sunColor*diffuse` to outgoing light. Append `-sss1` to the existing cache key. Sun direction and strength are shared uniform objects.

7 and 8, water. `createWaterMaterial` returns a `ShaderMaterial` with the same uniform names `time`, `deep`, `light`, `sky` so line 508 keeps working. Two scrolling samples of a procedural tileable normal texture replace the sine normal. `waterDepthTexture(terrain)` bakes `waterLevel - elevation` into an R8 texture at grid resolution; the shader uses it for depth colour and shore foam, so no depth pre-pass is needed. `PlanarReflection` ports the mirror camera and oblique clip plane from `Reflector.js` and renders with a layer mask and `shadowMap.autoUpdate=false`, as the addon does at lines 223 to 236. Skip the pass when `water.visible` is false (Arizona has no water level today), when the water bounds are outside the frustum, or when the camera is above 3,000 m.

9, atmosphere. A global `ShaderChunk` patch is tempting and wrong here: built-in programs are cached by `shaderID` (`WebGLPrograms.getProgramCacheKey`), so chunk changes after first compile do not apply, and extra uniforms cannot reach built-in materials. Use a fullscreen `AtmospherePass` in the post chain that reads the composer depth texture, reconstructs world height and applies height haze, sun in-scatter and a sky gradient where depth is 1. This also fogs the water and waterfall `ShaderMaterial`s, which ignore `scene.fog` today. `FogExp2` stays as the low tier and, at reduced density, as the far fade.

10, emissive and bloom. Chain: `RenderPass` → `AtmospherePass` → `UnrealBloomPass` (half resolution) → `OutputPass` → UI layer render. `OutputPass.js` lines 93 to 109 read `renderer.toneMapping`, `toneMappingExposure` and `outputColorSpace`, so ACES and sRGB are preserved without changes to `configureWebGLRenderer`. The composer target is `HalfFloatType`, with `samples:4` on high. `prepareEmissiveMeshes` runs before the merge in H4 and gives meshes named `*Lamp*` or `*Headlamp*` their own cloned material, because they share paint materials today. `applyEmissive` sets `emissive` and `emissiveIntensity` on `RF_Glass`, `RF_Station_Glass` and the Arizona glass material, scaled by `atmosphere.windowGlow`. Headlamps are always lit.

## C. Implementation order and ownership

### C.1 Order by visual impact per effort

| Step | Technique | Why here | Effort |
|---|---|---|---|
| 0 | Scaffold: `graphics-quality.ts`, empty `RealismPipeline`, hooks H1 to H10, preferences, probe, split call counters | Unblocks everybody; one owner touches `fjord-renderer.ts` once | 1 day |
| 1 | 9 Atmosphere and time of day, with the bare post chain | Golden-hour sun, haze in the valleys and a sky gradient change every screenshot at once | 1.5 days |
| 2 | 8 Water normals, depth colour, foam, fog | The fjord fills the Norway entry view | 1 day |
| 3 | 5 Shadows fitted, snapped, terrain mask | Low sun from step 1 needs long, stable shadows | 1.5 days |
| 4 | 10 Emissive and bloom | Warm windows at golden hour; chain already exists | 1 day |
| 5 | 2 Terrain snow, wetness, moss, track materials | Close views of the player's own track | 1.5 days |
| 6 | 7 Planar reflection | Strong effect, highest performance risk, needs 8 | 1.5 days |
| 7 | 1 Triplanar and macro normals, parallax | Cliff close-ups | 1 day |
| 8 | 4 Ground cover | Near views only | 1.5 days |
| 9 | 6 Translucency | Subtle, cheap | 0.5 day |
| 10 | 3 Foliage cards | Needs Blender, asset regeneration and validator changes | 2 to 3 days |

The brief asks for stops after technique 5 and technique 10 in its numbering. With this order the equivalent checkpoints are after step 4 (the "first impression" set: atmosphere, water, shadows, bloom) and after step 10. The CEO should confirm which numbering governs. Each step is one commit with its switch, its tiers, before/after images of all presets and a `PERFORMANCE.md` entry.

### C.2 File ownership for parallel work

Step 0 has landed: the facade, all hooks and one stub module per technique exist, and every stub already has its final exported signature and is already called. From here on nobody edits `fjord-renderer.ts`, `realism/realism-pipeline.ts` or `realism/shared.ts`. If a hook turns out to be missing, report it to the architect.

| Owner | Techniques | Files owned |
|---|---|---|
| A | 9 atmosphere, 10 post chain, bloom, emissive | `realism/atmosphere.ts`, `realism/post-chain.ts`, `realism/emissive.ts`, `content/registry.ts` (the `atmosphere` block of each presentation) |
| B | 8 water, 7 reflection | `realism/water-material.ts`, `realism/planar-reflection.ts` |
| C | 1 and 2 terrain detail, track materials | `realism/terrain-detail.ts`, `realism/track-material.ts`, `terrain-material.ts`, `terrain-textures.ts`, `terrain-mesh.ts`, `track-mesh.ts` |
| D | 5 shadows, 4 ground cover, 6 translucency, 3 foliage cards | `realism/sun-shadows.ts`, `realism/ground-cover.ts`, `realism/foliage-material.ts`, `scenery-placement.ts`, `tools/blender/*`, `tools/validate-assets.ts`, `assets/runtime/packs/*`, `assets/runtime/models/*`, `assets/runtime/textures/*` |

Each owner adds their own specs and Node tests in new files. Shared docs (`PERFORMANCE.md`, `RENDERING_CAPABILITIES.md`, `CURRENT_STATUS.md`) are edited by whoever merges, one technique at a time.

### C.3 How to add your technique

1. Open your stub in `src/rendering/realism/`. Replace the body and keep the exported signature. The header comment of each stub states its contract with the pipeline.
2. Technique objects implement `RealismTechnique` from `realism/shared.ts`. All callbacks are optional except `dispose`: `sceneReady()`, `update(frame)`, `resize(width,height,pixelRatio)`, `worldChanged(state,paths)`, `qualityChanged(quality)`, `diagnostics()`. Per frame the pipeline runs every `update`, then `reflection.render`, then the main pass (the post chain when `post.active`, a direct render otherwise), then the UI layer.
3. Read your tier from `shared.quality.<technique>` each time you need it. Tier `low` must reproduce the image from before this work; `off` exists for ground cover, reflection and bloom. Test with `?gfx=low`, `?gfx=medium` and `?gfx=high`, or call `window.__railProbe.setGraphics('medium')`.
4. Shared values travel as uniform objects in `shared.uniforms` (`rfTime`, `rfSunDirection`, `rfSunColor`, `rfHaze*`, `rfWindowGlow`, `rfReflectionMap`, `rfReflectionMatrix`, `rfReflectionStrength`, `rfTerrainShadowMask`, `rfTerrainShadowStrength`, `rfWorld`, `rfTier*`). Put the object itself into your shader's uniforms. The comment on each entry names the module that writes it.
5. Materials created outside a technique get `shared` as an argument: `createWaterMaterial(shared,profile,terrain)`, `createTerrainMaterial(profile,shared)`, `createTrackMaterials(shared)`. Use `shared.subscribe` to react to quality changes there. `shared` is undefined in Node tests for terrain and track; that path must keep the classic material.
6. Asset materials: `prepareEmissiveMeshes`, `prepareFoliageMaterial` and `applyEmissive` run once per GLB level before meshes are merged by material. They must be idempotent.
7. Every `onBeforeCompile` hook chains the previous hook and extends `customProgramCacheKey` (pattern: `setTerrainPortalOpenings`). Tier values go into uniforms.
8. Dispose what you create, including render targets, `DataTexture`s and textures that live only in `ShaderMaterial` uniforms. Leave no state on the shared `WebGLRenderer` after a call returns.
9. Diagnostics: `window.__railProbe.graphics()` returns `RealismDiagnostics` with call and triangle subtotals and one entry per technique. The post chain reports `fullscreenCalls`, ground cover reports `instances`.
10. One commit per technique with before/after images of every preset and a `PERFORMANCE.md` entry.

### C.4 Step 0 as built, where it differs from section B

- The pipeline is created right after the lights (before the terrain mesh), because the terrain, water and track materials need `shared` at construction. `realism.sceneReady()` followed by one `worldChanged` runs at the end of the constructor.
- Graphics quality is stored under its own key `rail-frontier:graphics:v1` through `readGraphicsQuality` and `writeGraphicsQuality` in `ui/preferences.ts`. `PresentationPreferences` is unchanged, so existing callers and tests keep working.
- `prepareAsset` also receives the LOD index. `terrainMesh`, `createTerrainMaterial` and `createTrack` take an optional `RealismShared` argument.
- UI geometry is on layer 1 (`UI_LAYER`). While the post chain is inactive the camera sees both layers and the frame is drawn in one pass as before. The second UI pass in `RealismPipeline.renderUiLayer` was checked once with a throwaway chain (`RenderPass` plus `OutputPass` on a 4× MSAA half-float target, not committed): the catchment overlay drew on top of the composed frame, the counters read 212 main, 1 post, 1 UI, and no console warning appeared. Lit previews (station ghost) in that pass are untested.
- `gpuMs` uses `EXT_disjoint_timer_query_webgl2` when the context has it and stays `null` otherwise.
- CEO decisions recorded: budgets are 300 calls for shadow plus main, 60 for reflection, 20 for post (`graphics-composition.spec.ts` now asserts the split); ground cover geometry is procedural; no stop points, order as in C.1; default preset `high`, no automatic step down; Blender 4.0.2 is at `/Applications/Blender.app/Contents/MacOS/Blender`.

### C.5 Techniques 9 and 10 as built

- Time of day is the optional `atmosphere` block of `CampaignPresentation`, authored in `content/registry.ts` and `content/europe.ts`. `sunOffsetFor` still returns the classic midday offset; the atmosphere technique moves the sun each frame when its tier is medium or high. Tier low and a missing block both give the earlier image (verified by identical screenshot hashes for four Norway views).
- The chain does not use `EffectComposer`. `post-chain.ts` renders the scene into its own half-float target (4× MSAA, depth texture), runs one haze and resolve pass, adds a compact six-draw bloom onto the resolved target and finishes with `OutputPass`. `UnrealBloomPass` was tried first and dropped frames in the camera sweep. This avoids the composer's buffer swapping, which makes the depth texture hard to track.
- The haze pass also applies a small grade (saturation 1.16, midtone contrast 1.07) before tone mapping.
- Owners B, C and D: with the chain active your materials render into a linear HDR target, so `tonemapping_fragment` and `colorspace_fragment` are no-ops there and tone mapping happens once in `OutputPass`. Values above 1.05 bloom. Scene fog still applies in your shaders through `scene.fog`; the height haze is added afterwards from depth, so transparent surfaces without depth write take the haze of what lies behind them. `shared.uniforms.rfSunDirection` and `rfSunColor` now follow the authored time of day.
- Owner B: the sky dome (`realism-sky-dome`) carries `userData.noReflection=true`; mirror the sky from `shared.uniforms.rfSkyZenith` and `rfSkyHorizon` instead. It draws at depth 1.
- Owner D: at golden hour the sun stands 30° above the horizon in Norway. Shadows are long, and the fixed 700 m shadow box is the next visible limit.

## D. Risks and measurement

### D.1 Disposal

`tests/browser/graphics-regression.spec.ts` replaces the scene six times and asserts: geometry spread per source at most 3, texture spread at most 1, at most 240 geometries, exactly one WebGL context, then `geometries===0` and `contextLost===true` after `probe.dispose()`. `session-switch.spec.ts` asserts the context survives a campaign switch.

- `disposeObject` only finds textures that are direct properties of a material. It misses textures in `ShaderMaterial.uniforms`, every `WebGLRenderTarget`, baked `DataTexture`s and anything not attached to the scene. `RealismPipeline.dispose()` must release all of these itself: composer (`EffectComposer.dispose()` frees its two targets and the copy pass only; call `dispose()` on every pass too), reflection target, depth texture, water normal and depth textures, terrain shadow mask, ground cover meshes if detached.
- `FullScreenQuad.dispose()` disposes a module-level shared geometry (`Pass.js` line 123 and 157). Disposing it is safe and it is recreated on next use, but it counts as one geometry while alive. The 240 limit has little headroom: check the count after step 0.
- Asset materials carry `userData.assetLibrary` textures that survive scenery rebuilds. Emissive and translucency patches must be idempotent, because `prepareAsset` runs once per load while the materials are reused across rebuilds.
- `ActiveSessionHost.replace()` constructs the next renderer before disposing the previous one, on the same shared `WebGLRenderer`. Two pipelines exist briefly. Neither may keep state on the renderer (for example `info.autoReset`, `shadowMap.autoUpdate`, a render target binding) beyond its own `render()` call, and `dispose()` must call `renderer.setRenderTarget(null)`.

### D.2 Shader program cache keys

- Built-in materials are keyed by `shaderID` plus `customProgramCacheKey()`. Every `onBeforeCompile` change needs a key that encodes the variant. Follow `rail-frontier-terrain-v2-${profile.id}` and the `-portal-openings-${count}` suffix.
- Wrappers must chain: keep the previous hook and key, call them first, as `setTerrainPortalOpenings` does with its `WeakMap`. Order of wrapping must be fixed (terrain base, then shadow mask, then portals) or two orders produce different shaders under the same key.
- Put tier values in uniforms. A tier encoded in the key multiplies programs and causes a compile hitch on each change.
- Shaders built for the composer target compile with tone mapping off; the same material rendered to screen at tier low compiles with ACES. Three.js handles this in its own key, but switching tier at runtime compiles every program once. Expect a hitch of about a second and reset metrics afterwards.
- Console warnings fail many specs. GLSL warnings and `THREE.WebGLShadowMap` warnings count.

### D.3 Post-processing against existing call sites

- There is one render call (line 511). No picking, readback or `toDataURL` exists; Playwright screenshots capture the composited page, so the final pass must draw to the default framebuffer every frame.
- `renderer.info` resets on every `renderer.render()`. With a composer, `info.render.calls` would report only the last fullscreen pass and every budget test would pass by accident. The pipeline must set `info.autoReset=false` during its `render()`, call `info.reset()` once at the start, record subtotals after each stage and restore the flag. `stats().calls` then reports the true total, and the split goes into `RealismDiagnostics.calls`.
- `graphics-composition.spec.ts` asserts at most 300 calls for every sweep sample and fixed view and at most 2,000,000 triangles per view. With 199 to 245 calls today, reflection (up to 60) plus post (about 16) can exceed 300. Proposal for approval, in line with R08's "separately report shadow work": keep the 300 limit for shadow plus main, add limits of 60 for reflection and 20 for post, and keep 2.0 M triangles for the main pass with reflection triangles reported separately. This changes a test and needs the CEO's decision; it must not be done quietly.
- MSAA: the canvas uses `antialias:true`. A composer target without `samples` loses it; thin geometry (catenary `LineSegments`, rails) will shimmer. Tier medium should be reviewed on the `train` preset before it is accepted.
- `resize()` passes `false` for style updates and the pixel ratio is `min(devicePixelRatio,1.5)`. The composer and reflection target must follow both.
- The water shader includes `tonemapping_fragment` and `colorspace_fragment`; these become no-ops in the composer target, which is correct. Verify that water brightness matches between tier low and medium.
- Bloom works on linear HDR values. Snow and the water sun sparkle can cross the threshold. Start with threshold 1.0, strength 0.35, radius 0.6 and tune on the Norway `regional` and `shore` presets.

### D.4 Performance traps and how to measure

- Vsync hides everything below 16.7 ms and the first sign of trouble is a jump to 33 ms. Add two signals: `gpuMs` from `EXT_disjoint_timer_query_webgl2` where the context offers it (availability in headless Chrome is unverified), and a perf-only Playwright project that launches Chrome with `--disable-gpu-vsync --disable-frame-rate-limit` so p95 shows real headroom. Until one of them works, treat `renderMs` p95 (CPU submit, 5.4 ms today) plus the capped p95 as necessary but not sufficient.
- `updateSceneryLod` already walks all 41,800 records when the camera moves more than 50 m or rotates. Ground cover must not add a second full walk; it works per cell.
- A terrain shadow caster adds about 819,000 triangles to the shadow pass (640×640 cells). Use it only on high and only at small radius; rely on the baked mask elsewhere.
- The reflection pass re-submits instanced forests. Mask out detailed trees, understorey, ground cover and UI; draw far crowns only.
- Half-float targets at 1440×900 with 4× MSAA cost roughly 80 MB. At DPR 1.5 this more than doubles. Clamp post resolution to DPR 1 on medium.
- `arizona-terrain.spec.ts` asserts fewer than 220 calls for Arizona (116 recorded at entry). The post chain adds about 16, which fits; ground cover and any future water reflection must stay inside that limit or the limit needs an approved change.

Specs that measure:

| Spec | Measures |
|---|---|
| `tests/browser/graphics-composition.spec.ts` | 60 s camera sweep at 1× and 8×: frame p50/p95, render p95, tick p95; calls and triangles for `regional`, `shore`, `forest-edge`, `train`; stress fixture. Writes `artifacts/evidence/gfx-007/runtime.json`. This is the reference for the 16.8 ms figure. |
| `tests/browser/graphics-regression.spec.ts` | Six scene replacements, resource spread, context count, final disposal |
| `tests/browser/study.spec.ts` | Older benchmark and LOD checks (`docs/evidence/browser-benchmark.json`) |
| `tests/browser/graphics-scenery.spec.ts` | Detailed and simplified tree counts per preset |
| `tests/browser/arizona-terrain.spec.ts` | Arizona presets and call counts, screenshots for ten presets |
| `tests/browser/terrain-material-v2.spec.ts`, `graphics-materials.spec.ts` | Terrain material presence and close views |
| `tests/browser/session-switch.spec.ts` | Context survival across campaign switches |

Procedure per technique: run `npm run test:browser` with `?gfx=low` and the new tier, record both in `PERFORMANCE.md`, capture every camera preset of Norway and Arizona with UI on and off, and look at each image. A new spec `tests/browser/graphics-realism.spec.ts` should loop over tiers, assert the split counters and write `artifacts/evidence/realism/<technique>/<tier>/<preset>.png`.

### D.5 Open decisions for the CEO

1. Budget wording: "high must not exceed 16.8 ms p95" can only be checked honestly with the uncapped run or GPU timer from D.4. Approve adding that measurement.
2. Call budget split in D.3 (300 main, 60 reflection, 20 post) or a hard 300 total, which would restrict reflection to terrain and buildings.
3. Ground cover geometry generated in code, or routed through Blender and the manifest.
4. Stop points: the brief's "after technique 5 and 10" against the impact order in C.1.
5. Default preset `high` with a step down to `medium` when measured frame p95 over the first 120 frames exceeds 20 ms. This would be new behaviour and should be confirmed.
6. Technique 3 needs Blender 4.0+ on the machine that regenerates assets. It was not verified in this session that the documented path `/Applications/Blender.app` is present.
