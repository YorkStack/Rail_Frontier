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
| 4 | rhine-station-modern | present | Rebuilt: glazed entrance, window bands with coloured panels, brick gable ends, slab canopy, name boards, clock, benches, gutters. 1396 near and 238 far triangles. |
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
- Works and yards: 37 authored models exported again for the clearer far levels.

## Checked and left

| Model | Reason |
|---|---|
| `rhine-castle`, `tyne-lighthouse` | Generated, but a ruin and a round tower suit it. Their far levels read clearly. |
| `site-brick-pile`, `site-timber-stack`, `site-scaffold-module`, `site-hoarding-fence`, both site cranes, `site-sand-heap` | Clean geometry near. The far levels of pile and stack are plain blocks. |
| Eleven era buildings drawn by the audit | Near levels are crisp. They were not exported again, so their far levels still have the older, streakier paint. |
| Horse teams and workers | Figures, not buildings. |
| Locomotives, wagons, boulders, bridge spans, tunnel portals, signals, fences | Outside this review; see the winding check. |

