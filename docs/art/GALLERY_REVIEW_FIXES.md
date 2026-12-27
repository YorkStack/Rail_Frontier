# Gallery review fixes

2026-12-27, branch `studio/art5`. The owner reviewed the building models in the 3D gallery and wrote 13 notes. This page records what was done about each, and which similar models were fixed without a note.

Sheets are in `docs/art/generated/review/gallery-fixes/<id>.jpg`: old model above, new model below, each as near level, far level and close-up from one camera. All checks were made on Blender renders with back faces hidden, as the game draws them. Nothing was checked in the running game or the gallery.

The owner's notes 7 and 9 to 13 describe the models the game had before the art audit. Their sheets compare against `origin/main`. The audit had already replaced those models, but its versions still had soft brick, streaky far levels and gaps, so they were fixed too.

## The 13 notes

| # | Model | Before this branch | Now |
|---|---|---|---|
| 1 | norway-house | present | Deleted: both GLBs, manifest entry, generator code. No `src/` edit was needed; see below. |
| 2 | norway-house-charcoal-dark | present | Rebuilt in slate grey boards with stone-grey trim and white windows. The other seven finishes were rebuilt the same way. |
| 3 | rhine-mine | already retired by the audit | Not in any pack; its spec is deleted. `rhine-mine-1900-1` was checked close up and its near level is crisp. Its far level got clearer slates and roof undersides. |
| 4 | rhine-station-modern | present | Rebuilt: glazed entrance, window bands with coloured panels, brick gable ends, slab canopy, name boards, clock, benches, gutters. 1596 near and 282 far triangles. |
| 5 | rhine-warehouse | present | Rebuilt: brick piers, factory windows, loading doors with hoists, dock with canopy and goods, ridge vent. 3818 near and 326 far triangles. |
| 6 | rhine-villa | present | Rebuilt with quoins, cornices, shutters, balcony, slate mansard and stone dormers. |
| 7 | shared-cement-1930-1 | dents already gone since the audit | Far shafts have 12 sides instead of 8, far roofs have undersides, hoops now touch the shafts. |
| 8 | site-lorry-1960 | present | Rebuilt: panelled cab, windscreen and side glass, chrome grille, round lamps with rim and lens, wings, hubs, load bed. Lettering "BRENNIK TRANSPORT" is an invented haulier. |
| 9 | site-rubble-large | re-authored by the audit, still soft | Stepped wall stumps, lumps of wall, single bricks and beams as geometry. |
| 10 | site-rubble-small | re-authored by the audit, still soft | As above. |
| 11 | site-small-frame | re-authored by the audit, brick still soft | Sharp courses that run on past the openings, lintels and sills, closed rafter ends. |
| 12 | site-small-frame-modern | re-authored by the audit, far walls streaky | Clear blockwork, footing and earth strip, formwork edge at both levels, closed far corners. |
| 13 | site-small-roofing | re-authored by the audit, brick still soft | As 11, and the tiled roof has closed edges at both levels. |

### Note 1: what the game does without the model

`src/rendering/fjord-renderer.ts` still names `norway-house` in `legacyAuthoredBuildings` and `setStress`. Both uses are guarded by `assetLevels.has('norway-house')`, so type check and tests pass. The normal Norway view uses the finished houses. Only the stress view changes: it falls back to the coloured boxes of `createBuildings`. To keep modelled houses there, replace the id in both functions by `norway-house-red-white`.

## Why models looked washed out

- Generated houses had melted walls and smeared photo-like textures. They are drawn in Blender now.
- Authored walls were painted at 256 px with thin, low-contrast joints. Town models now give the two unused texture rows to walls and roofs, joints are lighter, and site stages use 384 px. The town renderer draws near stages at 512 px and far ones at 128 px.
- Far levels squeezed 30 bricks into a few pixels and stretched them over a whole wall, which gave vertical streaks. They are painted with fewer, larger joints now.
- Far roofs were single sheets without an underside or edge. They have both now.

## Similar models fixed without a note

- Building sites: the four large stages, `site-small-foundation`, `site-handcart-1900`, `site-cement-mixer`.
- Stations: all twelve eras of the four regions. Near levels have doors, posts, benches, boards and gutters; far levels keep walls, windows and canopy.
- Houses and shops of 1900: Rhine and Tyne villa, brick, stone and half-timbered houses, terraces and shops; all Norway finishes; four Arizona houses, both stores.
- Houses and shops of 1930 to 1990: the sixteen that were still generated. `norway-house-1960-b` had torn balconies in its far level.
- Arizona depot, freight shed, water tower and mine headframe. The headframe's far level was inside out and drew black; the shed's was torn.
- `tyne-warehouse`, `tyne-mine`, and in Rhine and Tyne the church, barn, crane, water tower, cart, truck, barge and crates. Cart, truck, barge and crates had been plain boxes at both levels.
- Works and yards: 37 authored models exported again for the clearer far levels, and the eleven era buildings the audit had drawn.

## Checked and left

| Model | Reason |
|---|---|
| `rhine-castle`, `tyne-lighthouse` | Generated, but a ruin and a round tower suit it. Their far levels read clearly. |
| `site-brick-pile`, `site-timber-stack`, `site-scaffold-module`, `site-hoarding-fence`, both site cranes, `site-sand-heap` | Clean geometry near. The far levels of pile and stack are plain blocks. |
| Horse teams and workers | Figures, not buildings. |
| Locomotives, wagons, boulders, bridge spans, tunnel portals, signals, fences | Outside this review; see the winding check. |

## Winding check

`review_works.py --inside` paints faces seen from behind magenta. It rendered both levels from four sides, 420 x 260 px each: first every building, station, works, site and infrastructure model, vehicle and figure (216 models), then all 152 buildings, stations, works, site and yard models again after the rebuild. `check_folds.py` compares every triangle's winding with its shading normals.

- Found and fixed: `arizona-mine-headframe` far level inside out (14,032 px), `arizona-freight-shed` far level torn (4,086 px), hollow far roofs, missing roof edges on `site-*-roofing`, open tray rims, open sleeper ends, and the new station valances, which faced away from the platform.
- After the last fixes every rebuilt model stays at or below 300 px in each view. Between 150 and 300 px remain on thin edges of the far levels of `shared-workshop-1900-1` (299), `shared-ship-coaster-1900` (245), the two warehouses (203), three site stages (up to 191), `norway-sawmill-1900-1`, `shared-farm-sheaves` and `shared-fishing-boat-1900`, and on the near levels of `shared-signal-light-1960` (249) and `shared-workshop-1900-1` (216).
- No rebuilt model has a folded face above 0.2 percent of its surface.
- Not changed: `shared-yard-porter` (511 px) and `shared-farm-plough-team-1900` (432 px), generated figures; the far levels of `rhine-coach`, `rhine-mail` and their Tyne twins (up to 731 px); boulders and outcrops, whose far levels have 6 to 10 percent of their surface in faces that disagree with their smooth normals. These belong to rolling stock and scenery and need their own pass.

## Budgets

Decoded texture memory in MiB; the limits are unchanged.

| Pack | Before | Now | Limit |
|---|---|---|---|
| Norway | 117.0 | 94.2 | 128 |
| Rhine | 123.1 | 118.7 | 128 |
| Tyne | 121.3 | 117.8 | 128 |
| Arizona | 34.8 | 34.0 | 40 |

Triangle limits live in the pack manifests. Raised, near/far:

| Models | Old | New | Highest actual |
|---|---|---|---|
| Site stages | 2300/440 | 3000/500 | 2962/458 |
| Rubble | 800/160 | 1700/280 | 1320/274 |
| Lorry | 800/150 | 1500/320 | 1334/286 |
| Handcart, mixer | 800/150 | 900/180 | 644/170 |
| Heritage stations of Rhine and Tyne, all Arizona stations | 3900/1100, 3000/1600 | 4500/1300 | 2822/419 |
| Houses and shops | 2800 to 3400/600 | 3300 to 3900/900 | 3228/704 |
| Works, far level only | 600 to 930 | 760 to 1150 | 990 |

The near levels of `rhine-warehouse` and `tyne-warehouse` (3818) and `rhine-terrace` (3590) are above the usual 3300 for buildings. The far level of a site stage cannot use more than a 128 px tile in the game.

In `tools/validate-assets.ts` only the Norway counts changed: 108 assets and 38 buildings instead of 109 and 39. `tests/settlement-materials.test.ts` described the old station files (separate chimney and door glass, eight images, a normal map). It now covers all four regions and asks for one shared texture, the body and the windows.
