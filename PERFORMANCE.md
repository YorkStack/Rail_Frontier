# Performance evidence and budgets

## Stabilization of the integrated build, 2026-12-27

Build under test: `94dc7e9` (bank, town growth, organic streets, junctions and loops, station tracks and level crossings, works, ballast bed, tunnel view, sloped earthworks). Apple M2 Pro, installed Chrome 159 headless through Playwright, 1440×900 at pixel ratio 1, simulation paused, test-mode production build. Raw numbers: `docs/evidence/stabilization/`.

### How frame time is measured, and what the machine does to it

Three things about the reference machine decide how far a number can be trusted. All three were found during this work.

1. The lid was closed and the built-in display was asleep for every run (`AppleClamshellState = Yes`). `caffeinate -d -u` turned the display on for ten seconds and it went off again.
2. In that state the GPU changes speed by a factor of about 2.5 from time to time. The village view cost 4.35 ms per frame drawn back to back for 60 s, then 10.95 ms, with no change in the scene. Under vsync the same switch shows as GPU utilisation going from 40 % to 80 % and the GPU timer query going from 8 to 10 ms to a constant 19.3 ms, at an unchanged 63 frames a second. Preset low makes the same jump (55 % to 85 %). A single GPU timer reading therefore says which state the GPU was in, not what the view costs. The 60 ms and 76 ms samples in the evidence run of 94dc7e9 are of this kind.
3. Other sessions ran on the machine for much of the day (Blender in the background at 230 to 370 % CPU, a CAD test suite, load average 8 to 83). They cost frames and seconds. Every table below says when it was taken.

The tools account for this as follows.

- `frame p95` and `frames over 20 ms` come from 240 frames under vsync. They say whether frames were dropped. They do not say how much room is left.
- `back to back` is `__railProbe.benchmark(20)`: twenty frames rendered without waiting, then a one-pixel read-back that waits for the GPU, least of five rounds, in ms per frame. It is CPU submission plus GPU execution with the GPU saturated and is the cost figure used for comparisons. It still moves with the GPU's state, so comparisons bracket every variant between two baseline measurements and repeat when those disagree by more than 12 % (`tools/perf/attribute-gpu.ts`, `tools/perf/experiment.ts`).
- The GPU timer median is recorded and loosely limited. It is not a budget.

The stated goal for preset high was a frame p95 of 16.8 ms and a GPU median of about 12 ms in every fixed view. The first holds. The second cannot be stated as a fact on this machine in this state: in the fast state every view reads 4 to 9 ms, in the slow state the heaviest read 12 to 15 ms while drawing 60 frames a second. Someone has to repeat the capture with the lid open and nothing else running before that figure is quoted.

### What the frame costs, by technique (before)

Share of one frame's cost at preset high that disappears when the item is lowered or hidden. Negative means the frame got dearer. Shares overlap (hiding the terrain also empties the reflection), so a row does not add up to 100.

| View | ms per frame | terrain | scene target and post | reflection | grass, staffage, street furniture | shadows | forest, rocks | track | towns, streets | works | terrain detail at low | preset medium | preset low |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| norway-entry | 3.70 | 41 % | 23 % | 9 % | 13 % | 8 % | 9 % | 1 % | 3 % | 0 % | -64 % | 18 % | 17 % |
| norway-settlement | 4.48 | 44 % | 19 % | 11 % | 12 % | 2 % | 14 % | 2 % | 0 % | 1 % | -62 % | 17 % | -6 % |
| norway-landmark | 2.45 | 32 % | 34 % | 2 % | 3 % | 15 % | 5 % | -1 % | 0 % | 1 % | -64 % | 14 % | -14 % |
| norway-regional | 7.97 | 64 % | 14 % | 0 % | -4 % | 10 % | 6 % | 3 % | 0 % | -1 % | -99 % | 7 % | -116 % |
| norway-train | 3.65 | 47 % | 23 % | 8 % | 18 % | 9 % | 2 % | 9 % | 2 % | 0 % | -50 % | 17 % | 16 % |
| norway-shore | 4.73 | 51 % | 18 % | 13 % | 6 % | 10 % | 8 % | 0 % | 0 % | -1 % | -84 % | 14 % | -10 % |
| norway-sundvik-grown | 4.83 | 50 % | 17 % | 8 % | 1 % | 7 % | 12 % | 1 % | -2 % | -1 % | -83 % | 16 % | -12 % |
| norway-two-track-station | 4.51 | 34 % | 28 % | 13 % | -3 % | 10 % | 8 % | 15 % |  | -7 % | -37 % | -4 % | 39 % |
| norway-level-crossing | 5.36 | 38 % | 24 % | 8 % | 19 % | 10 % | 3 % | 4 % |  | -1 % | -23 % | 22 % | 40 % |
| norway-passing-loop | 3.77 | 28 % | 18 % | 24 % | 8 % | 7 % | 18 % | 5 % |  | 0 % | -30 % | 23 % | 28 % |
| arizona-entry | 3.66 | 43 % | 27 % | 1 % | 6 % | 7 % | 13 % |  |  |  | -87 % | 13 % | -44 % |
| arizona-settlement | 3.12 | 41 % | 27 % | -1 % | 2 % | 10 % | 17 % |  |  |  | -115 % | 11 % | -83 % |
| arizona-landmark | 3.31 | 49 % | 25 % | 0 % | 0 % | 14 % | 7 % |  |  |  | -163 % | 11 % | -120 % |
| arizona-regional | 3.96 | 60 % | 15 % | 0 % | 1 % | 11 % | 0 % |  |  |  | -204 % | 8 % | -180 % |
| arizona-train | 2.73 | 47 % | 29 % | 1 % | 5 % | 12 % | -1 % |  |  |  | -112 % | 15 % | -66 % |
| tyne-colliery | 3.02 | 40 % | 42 % | 1 % | 23 % | 11 % | 4 % |  |  | -3 % | -41 % | 14 % | 21 % |
| rhine-steelworks | 3.89 | 46 % | 26 % | 24 % | 13 % | 10 % | 6 % |  |  | -1 % | -51 % | 25 % | 40 % |

Reading the table:

- The features merged in the last days (towns and streets, street furniture, works, construction sites, staffage) cost 0 to 3 % of a frame. The slowness reports were not caused by them.
- The terrain is 28 to 64 % of the frame. It was one mesh of 857,000 triangles, drawn whole in the view and again in the reflection.
- The half-float scene target with 4× multisampling is the largest single item after the terrain: turning the post chain off saves 14 to 42 %, and an experiment with 0 samples saved 27 to 29 % (2 samples: 12 to 14 %).
- The reflection pass ran in views that show no water (passing loop: 24 % of the frame, 1.54 M triangles).
- Tier low of the terrain was dearer than tier high by 23 to 204 %. Preset low as a whole was slower than preset high in 9 of 17 views, by up to 2.8 times in Arizona. The classic terrain program read 26 textures per pixel.

### What changed

| Change | Effect | Visible |
|---|---|---|
| Classic terrain program (tier low) reads each atlas layer only where it has weight; roughness blends four family constants | Preset low against high: Arizona regional from 180 % dearer to 21 % cheaper, Norway regional from 116 % dearer to 10 % cheaper, passing loop from 28 % to 45 % cheaper | Mean difference to the old low image 0.13 to 1.19 of 255. On the far Arizona plain a faint ring pattern replaces fine grain when zoomed to pixel level |
| No reflection pass when no open water is in line of sight (terrain sampled along sight lines to the wet tiles) | Passing loop 3.77 → 3.13 ms, two-track station 4.06 → 3.67 ms; 1.0 to 1.5 M triangles less in those views | No. Water at any distance in sight keeps its reflection; a first version that dropped it beyond 2.6 km turned far water pale and was withdrawn |
| Reflection target without multisampling | About 4 % of a frame at the shore | No difference found in side-by-side crops |
| Scene target multisamples 2× instead of 4× from a pixel ratio of 1.25 | 12 % of a frame on a 2× display (9.5 ms back to back at the shore before) | Edges on a 2× display are smoothed with two samples at 1.5 times the pixel density. Not compared on a physical display |
| Terrain drawn in about ten chunks per side, culled per pass; wide views fall back to one call | Main triangles: entry 1.03 → 0.26 M, train 1.08 → 0.30 M, passing loop 1.75 → 1.00 M. Draw calls up by 6 to 13 in close views | No (mean image difference 0.00 to 0.59 of 255) |
| Reflection mirrors a stand-in with every second grid vertex | Reflection triangles 0.94 → 0.28 M at the shore | No difference found at the shoreline |
| Reflection textures are taken off all texture units before the pass draws | Removes about 50 `GL_INVALID_OPERATION: Feedback loop` warnings per change of graphics quality | No |

### Fixed views before and after

Preset high, one capture run each with `tools/capture-realism.ts`; "before" at 08:07, "after" at 08:37, both while the machine was mostly quiet. Norway regional, train and shore were measured while the GPU was in its slow state in both runs, which is why they read 7 to 8 ms back to back; bracketed measurements of the same views in the fast state gave 4.8, 3.7 and 4.7 to 5.0 ms.

| View | main calls | main triangles | reflection triangles | frame p95 ms | frames over 20 ms of 240 | GPU timer median ms | back to back ms |
|---|---|---|---|---|---|---|---|
| norway-entry | 78 → 84 | 1.03 M → 0.26 M | 0.94 M → 0.29 M | 16.8 → 16.7 | 1 → 0 | 6.8 → 6.1 | 3.80 → 3.61 |
| norway-settlement | 148 → 161 | 1.58 M → 0.86 M | 1.28 M → 0.63 M | 16.8 → 16.7 | 0 → 0 | 11.7 → 5.9 | 4.45 → 4.08 |
| norway-landmark | 89 → 89 | 1.04 M → 1.04 M | 0.00 M → 0.00 M | 16.8 → 16.8 | 0 → 0 | 4.7 → 4.3 | 2.67 → 2.73 |
| norway-regional | 179 → 179 | 1.13 M → 1.13 M | 0.00 M → 0.00 M | 16.7 → 16.8 | 0 → 0 | 12.7 → 12.7 | 7.42 → 7.76 |
| norway-train | 69 → 75 | 1.08 M → 0.30 M | 0.93 M → 0.27 M | 16.7 → 16.7 | 0 → 0 | 15.8 → 7.2 | 7.03 → 6.74 |
| norway-shore | 195 → 195 | 1.51 M → 1.51 M | 0.94 M → 0.28 M | 16.7 → 16.8 | 0 → 0 | 17.6 → 12.2 | 8.23 → 8.28 |
| norway-sundvik-grown | 194 → 194 | 1.62 M → 1.62 M | 0.94 M → 0.29 M | 16.8 → 16.8 | 0 → 0 | 11.7 → 8.1 | 4.99 → 4.97 |
| norway-two-track-station | 195 → 208 | 1.39 M → 0.67 M | 1.05 M → 0.00 M | 16.8 → 16.8 | 0 → 0 | 9.8 → 5.8 | 4.06 → 3.67 |
| norway-level-crossing | 83 → 90 | 1.04 M → 0.27 M | 0.88 M → 0.25 M | 16.7 → 16.7 | 0 → 0 | 9.6 → 5.2 | 3.61 → 3.40 |
| norway-passing-loop | 105 → 114 | 1.75 M → 1.00 M | 1.54 M → 0.00 M | 16.7 → 16.7 | 0 → 0 | 6.6 → 6.0 | 3.77 → 3.13 |
| arizona-entry | 42 → 42 | 1.00 M → 1.00 M | 0.00 M → 0.00 M | 16.8 → 16.7 | 0 → 0 | 6.9 → 6.6 | 3.56 → 3.69 |
| arizona-settlement | 29 → 29 | 0.92 M → 0.92 M | 0.00 M → 0.00 M | 16.8 → 16.8 | 0 → 0 | 6.3 → 6.9 | 3.23 → 3.29 |
| arizona-landmark | 23 → 23 | 0.95 M → 0.95 M | 0.00 M → 0.00 M | 16.8 → 16.8 | 0 → 0 | 6.9 → 6.0 | 3.37 → 3.52 |
| arizona-regional | 24 → 24 | 0.95 M → 0.95 M | 0.00 M → 0.00 M | 16.7 → 16.7 | 0 → 0 | 11.7 → 12.7 | 6.70 → 6.97 |
| arizona-train | 28 → 28 | 0.94 M → 0.94 M | 0.00 M → 0.00 M | 16.8 → 16.8 | 0 → 0 | 6.8 → 8.9 | 5.77 → 5.49 |
| tyne-colliery | 42 → 54 | 0.71 M → 0.43 M | 0.00 M → 0.00 M | 16.8 → 16.7 | 0 → 0 | 4.6 → 5.3 | 3.16 → 3.02 |
| rhine-steelworks | 49 → 49 | 0.55 M → 0.55 M | 0.46 M → 0.22 M | 16.7 → 16.8 | 0 → 0 | 8.4 → 5.1 | 3.89 → 3.12 |

No view dropped a frame in either run, before or after. The gain is in what a frame costs and in how much geometry it moves, mostly in close views. Wide views (regional, shore) cost what they did.

### Company start

`tools/perf/activation.ts`: click on "Free play" or "Continue latest" until the menu is hidden and until two animation frames later. Median of the runs. Taken at a load average of 8 to 16, so these are comparisons, not a quiet-machine record.

| Region | New company, first frame, before | after | Continue latest, before | after | Target |
|---|---|---|---|---|---|
| Norway | 2.85 s | 1.60 s | 2.85 s | 1.58 s | 2.5 s |
| Rhine | 2.49 s | 2.62 to 2.76 s | 2.37 s | 2.41 to 2.78 s | 4 s |
| Tyne | 1.59 s | 1.59 to 2.16 s | 1.54 s | 1.61 to 1.86 s | 4 s |

Norway by phase, before → after: terrain generation 0.55 s → 0 (the heightfield is kept per world definition), terrain mesh 0.57 to 0.60 → 0.45 s, terrain check 0.16 → under 0.01 s, model fetch and decode 0.24 → 0.02 s (the decoded pack is kept), forest and rocks 0.64 → 0.34 to 0.38 s, water 0.16 s unchanged, towns and streets 0.09 s unchanged.

The Rhine did not get faster. Its street network takes 1.3 to 1.5 s to plan and is planned in one piece on the main thread, at the start and again whenever the railway changes. The solid test inside it was made cheaper; the structure was not touched. See TECH_DEBT.md.

A start still blocks the main thread in tasks of 0.4 to 1.6 s. The page now shows "Preparing your railway" with the running step before the work begins, and yields a frame between steps.

A later run of the frame-time spec (10:58, load average 9 to 21, GPU in its fast state throughout) read all ten Norway views and all five Arizona views at 2.75 to 4.83 ms back to back and a GPU timer median of 4.5 to 7.7 ms, with no frame over 20 ms. Regional, train and shore were 4.77, 3.46 and 4.74 ms there.

### Guards

- `tests/browser/graphics-frame-time.spec.ts`: the 17 views at preset high. Counts (main calls 300, main triangles 2.0 M, reflection calls 60, reflection triangles 0.8 M, post draws 20) are asserted once. Frame p95 17.6 ms, at most 5 % of frames over 20 ms, back to back 12 ms and GPU timer median 25 ms get three attempts per view. A second test asserts that presets medium and low cost at most 8 % more than high in the two regional views.
- `tests/browser/session-start.spec.ts`: first frame within 3.5 s (Norway) and 5 s (Rhine, Tyne), two attempts, and that the loading indicator names its steps.
- Node: terrain chunks cover the index once and answer rays; a kept Norway heightfield equals a fresh one; the reflection coverage estimate; session progress order.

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
