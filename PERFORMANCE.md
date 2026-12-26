# Performance evidence and budgets

## Pass split on the integrated build, 2026-12-26

Norway, preset high, 1440x900, headless Chrome on an Apple M-series machine that was running other jobs. Counts only; frame times were not measured for this table.

The renderer's own counters add up every pass of a frame. Earlier figures of 2.9 to 3.3 million triangles for the village and forest-edge views were that sum. The view itself stays inside the budget of 2.0 million triangles and 300 calls. The second large item is the water reflection, which draws the terrain and the trees again at full detail. Shadow maps are small because trees and houses cast through stand-ins.

| View | main calls | main triangles | shadow calls | shadow triangles | reflection calls | reflection triangles | post calls | all passes |
|---|---|---|---|---|---|---|---|---|
| entry | 66 | 1.11 M | 36 | 0.02 M | 49 | 1.03 M | 8 | 2.16 M |
| village | 99 | 1.66 M | 30 | 0.02 M | 54 | 1.58 M | 8 | 3.25 M |
| waterfall | 50 | 1.08 M | 4 | 0.00 M | 0 | 0 | 8 | 1.08 M |
| regional | 113 | 1.13 M | 0 | 0 | 0 | 0 | 8 | 1.13 M |
| shore | 127 | 1.51 M | 39 | 0.04 M | 51 | 1.34 M | 8 | 2.90 M |
| forest-edge | 101 | 1.58 M | 34 | 0.02 M | 47 | 1.40 M | 8 | 3.01 M |
| station | 65 | 1.11 M | 36 | 0.02 M | 44 | 1.02 M | 8 | 2.15 M |
| train (followed) | 64 | 1.15 M | 31 | 0.03 M | 45 | 1.03 M | 8 | 2.22 M |

`__railProbe.graphics()` reports these as `calls.main`, `calls.shadow`, `calls.reflection`, `calls.post` and `triangles.main`, `triangles.shadow`, `triangles.reflection`. `stats().calls` and `stats().triangles` cover the view and its shadow maps, as they did before the reflection existed; `frameCalls` and `frameTriangles` are the sum of all passes.

Open point: the reflection pass has a call budget (60) but no triangle budget. It costs about as much geometry as the view. Reflecting a coarser terrain, or skipping the pass when no water is on screen (the forest-edge view shows none), would be the place to save.

## Realism techniques (studio/gfx)

Measured 2026-12-25 on the Apple M2 Pro with headless Chrome at 1440×900, DPR 1, simulation paused, 150 frames per view, through `tools/capture-realism.ts`. The machine was shared with other builds and browsers during every run (load average 10 to 12), and frame time is capped by vsync, so these numbers show draw-call and triangle deltas reliably and frame time only roughly. Single 33 ms p95 readings appeared at every tier including low. In an alternating low/high run of 600 frames on the two regional views, high dropped more frames than low in most rounds (Norway 68, 18, 65 against 25, 76, 0 frames over 20 ms; Arizona 289, 234, 63 against 140, 48, 32). The 16.8 ms p95 limit for high is therefore not proven on a quiet machine yet. `gpuMs` from the timer query varied between 3 and 110 ms for the same view under this load and is not reported.

### Technique 9: atmosphere, sky and height haze

The sky dome adds one draw call to the scene pass. The post chain adds two fullscreen draws (haze and resolve, output). The scene renders into a half-float target with 4× MSAA and a depth texture. Images: `docs/art/realism/<world>-<view>-low.jpg` (before) and `-atmosphere.jpg` (after).

| View | low: calls (scene + post) | triangles | frame p95 ms | atmosphere high, bloom off: calls (scene + post) | triangles | frame p95 ms |
|---|---|---|---|---|---|---|
| norway-entry | 212 + 0 | 0.95 M | 16.8 | 213 + 2 | 0.95 M | 16.7 |
| norway-settlement | 247 + 0 | 1.84 M | 16.8 | 248 + 2 | 1.84 M | 16.8 |
| norway-landmark | 159 + 0 | 0.99 M | 16.7 | 160 + 2 | 0.99 M | 16.8 |
| norway-regional | 245 + 0 | 1.05 M | 16.7 | 246 + 2 | 1.05 M | 16.8 |
| norway-train | 233 + 0 | 0.95 M | 16.7 | 234 + 2 | 0.95 M | 16.8 |
| norway-shore | 297 + 0 | 1.65 M | 16.7 | 298 + 2 | 1.65 M | 16.8 |
| arizona-entry | 123 + 0 | 0.87 M | 16.8 | 124 + 2 | 0.87 M | 16.7 |
| arizona-settlement | 132 + 0 | 0.91 M | 33.4 | 133 + 2 | 0.91 M | 16.7 |
| arizona-landmark | 107 + 0 | 0.83 M | 16.8 | 108 + 2 | 0.83 M | 16.8 |
| arizona-regional | 121 + 0 | 0.84 M | 16.7 | 115 + 2 | 0.83 M | 16.8 |
| arizona-train | 111 + 0 | 0.84 M | 16.7 | 105 + 2 | 0.84 M | 33.4 |

### Technique 10: emissive windows, lamps and bloom

Bloom is a compact chain of six fullscreen draws (bright pass at a quarter of the resolution, two separable blurs at a quarter and an eighth, additive composite), for eight post draws in total against a budget of 20. A first version with `UnrealBloomPass` (13 draws) dropped 73 to 118 of about 1,100 frames in a 20 s camera sweep where low dropped 0 to 13; the compact chain dropped 0 and 7 where low dropped 50 and 2 in the same alternating run. Emissive materials add no draw calls. Images: `-atmosphere.jpg` (before) and `-high.jpg` (after).

| View | before (bloom off): calls (scene + post) | triangles | frame p95 ms | preset high: calls (scene + post) | triangles | frame p95 ms |
|---|---|---|---|---|---|---|
| norway-entry | 213 + 2 | 0.95 M | 16.7 | 213 + 8 | 0.95 M | 16.8 |
| norway-settlement | 248 + 2 | 1.84 M | 16.8 | 248 + 8 | 1.84 M | 16.7 |
| norway-landmark | 160 + 2 | 0.99 M | 16.8 | 160 + 8 | 0.99 M | 16.7 |
| norway-regional | 246 + 2 | 1.05 M | 16.8 | 246 + 8 | 1.05 M | 16.8 |
| norway-train | 234 + 2 | 0.95 M | 16.8 | 234 + 8 | 0.95 M | 16.8 |
| norway-shore | 298 + 2 | 1.65 M | 16.8 | 298 + 8 | 1.65 M | 16.7 |
| arizona-entry | 124 + 2 | 0.87 M | 16.7 | 124 + 8 | 0.87 M | 16.8 |
| arizona-settlement | 133 + 2 | 0.91 M | 16.7 | 133 + 8 | 0.91 M | 16.7 |
| arizona-landmark | 108 + 2 | 0.83 M | 16.8 | 108 + 8 | 0.83 M | 16.8 |
| arizona-regional | 115 + 2 | 0.83 M | 16.8 | 115 + 8 | 0.83 M | 33.3 |
| arizona-train | 105 + 2 | 0.84 M | 33.4 | 105 + 8 | 0.84 M | 16.7 |

### Integrated state: atmosphere, bloom, water, reflection, terrain and track

Preset high after merging `studio/gfxb` and `studio/gfxc`, same method and same busy machine. Budgets: 300 scene, 60 reflection, 20 post. Images: `docs/art/realism/<world>-<view>-combined.jpg`.

| View | scene calls | reflection calls | post calls | triangles (all passes) | frame p95 ms |
|---|---|---|---|---|---|
| norway-entry | 211 | 56 | 8 | 1.78 M | 16.8 |
| norway-settlement | 244 | 56 | 8 | 2.66 M | 16.7 |
| norway-landmark | 158 | 0 | 8 | 0.98 M | 16.7 |
| norway-regional | 242 | 0 | 8 | 1.03 M | 16.8 |
| norway-train | 232 | 56 | 8 | 1.78 M | 16.7 |
| norway-shore | 294 | 56 | 8 | 2.89 M | 16.7 |
| arizona-entry | 124 | 0 | 8 | 0.87 M | 16.7 |
| arizona-settlement | 133 | 0 | 8 | 0.91 M | 16.8 |
| arizona-landmark | 108 | 0 | 8 | 0.83 M | 16.7 |
| arizona-regional | 115 | 0 | 8 | 0.83 M | 16.7 |
| arizona-train | 105 | 0 | 8 | 0.84 M | 16.7 |

`graphics-composition.spec.ts` at preset high on this busy machine: the 60 s camera sweep (1× and 8×) and the four fixed views pass, with 0 frames over 20 ms in a replica of the sweep at high, medium and low. The stress fixture at the end (20,000 trees, 2,000 buildings, 100 train proxies at 8×) fails its frame p95 limit by a hair, 33.4 ms against 33.3 ms, in four of four runs at high. The same spec passes at `?gfx=low`, where the fixture's tick p95 alone is already 17.6 ms, more than one 60 Hz frame. The fixture is bound by simulation time and the post chain and reflection tip it over the 5 % mark. This is an open item: it needs a run on a quiet machine before anyone changes either the limit or the tiers.

Separately, in ad hoc runs of more than about 40 s of continuous camera sweep at 8×, the page slowed down at every tier including low (1,196, 815, then 90 frames in three consecutive 20 s windows at low, render submission 2 to 6 ms throughout). That is simulation-side and predates this work.

## GFX-007 Norway production scene

Measured 2026-09-20 on the same Apple M2 Pro with installed headless Chrome 153 at 1440×900, DPR 1. A continuous 60-second regional-to-train camera path produced 16.8 ms frame p95 at both 1× and 8×. CPU render submission p95 was 5.4/4.4 ms; fixed-tick batch p95 was 0.7/9.1 ms. Camera-distance submission preserves all 28,000 deterministic tree placements while the four fixed normal views measure 199–245 calls and 1.05–1.95 million visible triangles. The 20k-tree/2k-building/100-proxy scale fixture measured 81 calls, 2.29 million triangles and 16.8 ms frame p95. Full evidence and limitations: [GFX007_COMPOSITION_PERFORMANCE.md](docs/art/GFX007_COMPOSITION_PERFORMANCE.md).

Measured 2026-09-13 on Apple M2 Pro / macOS arm64 / Node v25.8.0. Browser harness: installed Google Chrome 153, headless, 1440×900 CSS pixels, DPR 1, default WebGL2 backend. Also visually inspected in the Codex in-app browser. These are local technical spikes, not a complete supported-hardware matrix or independent GPU timer measurements.

## Browser results

Detailed output: docs/evidence/browser-benchmark.json; regenerate with npm run test:browser. Normal scene: 6,500 trees, 90 buildings, one GLB train and detailed rail. Scaled scene: 20,000 trees, 2,000 buildings, 100 train bodies (99 instanced proxies), 5,000 strategic rail segments, simulation speed 8×.

Latest reference run: normal p50/p95 frame time approximately 16.7/16.8 ms (121 samples); stress 16.7/16.8 ms (300 samples, about five seconds). Normal/stress draw calls 36/38; rendered triangles approximately 358k/922k. Stress p95 JavaScript render submission 0.6 ms; fixed-tick batch 0.2 ms. Render submission time is **not GPU execution time**. Frame timing is refresh limited. Initial compilation/camera transitions and longer thermal/resource sessions need later testing.

Reverting stress mode returns allocations to baseline: 32 geometries, 3 textures. Browser test checks full disposal reaches zero geometry count and explicitly releases the WebGL context. Three.js retained a texture counter of 1 after normal disposal; actual context release is asserted instead of assuming internal counters must all reset. Asset LOD0→LOD1 transition uses hysteresis. All rendered values are measured, not simulated FPS labels. Hidden-tab frames are excluded; visible slow frames remain in timing samples.

The 5k visual rail segments are a rendering load and do not constitute 5k working constructed routes. The 99 extra train bodies are rendering proxies. Full traction, reservations, cargo and economy are not included in this scene; do not claim the complete 100-train game has been benchmarked.

## Core scale results

npm run spike:network builds an actual 5,000-edge graph snapshot. Reference run: compile ~49.5 ms once; 100 end-to-end shortest-path queries ~103.2 ms total; 100 logical trains advanced for 1,200 ticks in ~4.1 ms total (~0.0034 ms per 100-train tick). These are distance-motion kernels with no economy or occupancy. Retain the cache across queries; do not compile inside the tick loop. Stage large graph rebuilds as application work, then swap at a tick boundary.

Earlier geometry/terrain microbenchmark: 1,000 curves / 257k samples ~64 ms, 100k terrain queries ~25 ms before the interpolation revision. Re-run npm run spike for current comparisons; historical timing is not a CI promise.

## Distribution and future targets

Build is static and fonts are bundled locally. The VEHICLE-002 production build reports app JavaScript 250.49 KB / 75.16 KB gzip, Three.js 640.71 KB / 160.48 KB gzip and CSS 23.28 KB / 6.10 KB gzip. The Norway campaign pack is loaded separately and contains 66 GLBs plus 12 PNGs (1.45 MiB downloaded; about 7.0 MiB decoded texture allocation including mipmaps). The 500 KB Three.js chunk advisory remains visible and is acceptable for this engine dependency; the complete initial payload is well below the 5 MB goal. Add menu/lazy campaign loading when content grows, not a warning suppression.

Targets remain preferred 60 FPS / minimum 30 on an explicitly tested device profile, simulation ≤4 ms at 1×, initial app/core under 5 MB compressed, Norway pack under 25 MB. Future tests must cover long sessions, real 100-train service/occupancy, weak GPUs, full 16 km terrain, larger saves and graphics-heavy production assets. Use uniform world buckets for coverage/collision, direct cells for terrain and bounded per-revision graph caches. Cluster vegetation spatially if culling becomes limiting; avoid individual object overhead.

## Quiet-machine check of the integrated build — 2026-12-26

Captured with `tools/capture-realism.ts` against commit `9e6efe5` (test build, headless Chrome, 1440×900, Apple M2 Pro, no other agents running, load average below 3). Images and raw numbers: `docs/art/realism/final/`.

| View (preset high) | Main calls | Shadow calls | Reflection calls | Main triangles | Frame p95 (ms) | Render submit p95 (ms) | GPU sample (ms) |
|---|---|---|---|---|---|---|---|
| Norway entry | 66 | 36 | 49 | 1.13 M | 16.7 | 6.6 | 6.6 |
| Norway settlement | 99 | 30 | 54 | 1.67 M | 16.7 | 6.6 | 9.7 |
| Norway landmark | 50 | 4 | 0 | 1.08 M | 16.7 | 4.2 | 4.7 |
| Norway regional | 113 | 0 | 0 | 1.13 M | 16.7 | 5.6 | 5.3 |
| Norway train | 64 | 31 | 45 | 1.18 M | 16.7 | 6.0 | 11.2 |
| Norway shore | 127 | 39 | 51 | 1.55 M | 16.7 | 5.8 | 16.8 |
| Arizona entry | 33 | 8 | 0 | 1.32 M | 16.7 | 4.0 | 7.9 |
| Arizona settlement | 31 | 14 | 0 | 1.31 M | 16.7 | 3.5 | 6.5 |
| Arizona landmark | 24 | 9 | 0 | 1.31 M | 16.8 | 3.1 | 7.2 |
| Arizona regional | 25 | 0 | 0 | 1.29 M | 16.7 | 3.3 | 7.2 |
| Arizona train | 30 | 0 | 0 | 1.27 M | 16.8 | 3.1 | 6.3 |

Frame p95 is vsync-capped at 60 Hz, so it shows that no view drops frames but not how much headroom remains. The single GPU timer sample of 16.8 ms in the shore view means that view has no headroom at preset high; the reflection pass still redraws terrain and trees at full detail and has no triangle budget of its own. Preset low stays at 16.7–16.8 ms with 38–174 calls.

Full browser suite on the same build: 92 of 95 passed in 23.0 min. `study.spec.ts:7` is a stale spec that needs a rewrite. Two `route-keyboard-gesture` tests missed a 5 s wait in the full run and all four passed when rerun alone.
