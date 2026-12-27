# Gallery review fixes

Interim status, 2026-12-27, branch `studio/art5`. Paused before any model was changed. No GLB, manifest, validator, `src/` or test file differs from the base (`origin/studio/works2`).

## The 13 notes

| # | Model | Status | Known so far |
|---|---|---|---|
| 1 | norway-house | not started | Still in the Norway pack (100/36 triangles, no texture). `src/rendering/fjord-renderer.ts` uses it in `legacyAuthoredBuildings` and `setStress`; `generate_norway_pack.py` still builds it. |
| 2 | norway-house-charcoal-dark | not started | Generated model, 768/128 px. Siblings to check: charcoal-white, red-dark, white-dark. |
| 3 | rhine-mine | in progress | Not in the Rhine pack. The only `src/` mention found is the retired list in `works-catalogue.ts`. Its old spec `rhine-mine.json` remains. Sharpness of `rhine-mine-1900-1` not checked. |
| 4 | rhine-station-modern | not started | Old blockout, 1094/890 triangles, no embedded texture. |
| 5 | rhine-warehouse | not started | Old blockout, 626/530 triangles, no embedded texture. |
| 6 | rhine-villa | not started | Generated model, 2786/576 triangles, 768/128 px. |
| 7 | shared-cement-1930-1 | not started | LOD1 not examined. `review_works.py --inside` already renders both LODs, so it needs no extension for that. |
| 8 | site-lorry-1960 | not started | Authored in `generate_site_props.py` with a 128 px atlas; its docstring says no lettering. |
| 9 | site-rubble-large | not started | 708/153 triangles, 256/64 px. |
| 10 | site-rubble-small | not started | 628/145 triangles, 256/64 px. |
| 11 | site-small-frame | not started | 1602/366 triangles, 256/128 px. |
| 12 | site-small-frame-modern | not started | 1540/298 triangles, 256/128 px. |
| 13 | site-small-roofing | not started | 1682/328 triangles, 256/128 px. |

No note has been judged as already fixed by the audit: the overview renders exist but have not been looked at.

## What remains

1. Look at the overview, `artifacts/sheets/page0.jpg` to `page9.jpg` (111 models, LOD0 beside LOD1). These files are ignored by git and exist only in this worktree; `artifacts/overview.py` and `artifacts/pages.sh` make them again.
2. Fix the 13 notes, with before/after sheets in `docs/art/generated/review/gallery-fixes/`.
3. Same complaint likely, by triangle counts alone: `rhine-station-interwar`, `tyne-station-interwar`, `tyne-station-modern`, `tyne-warehouse`, `tyne-half-timber`, the Arizona stations, and the carts, trucks, barges and water towers of Rhine and Tyne.
4. Run the winding check on every LOD1.
5. Run `validate:assets`, `check` and `test`. None has been run on this branch.

## Constraints found

- Both LODs of a station must embed identical images; the validator compares their hashes.
- `tests/settlement-materials.test.ts` requires the Norway and Arizona stations to have `RF_Station_Wall` with a normal map, at least eight images, and the window, door glazing and chimney nodes.
- The town renderer draws near site stages and rubble in 512 px atlas tiles, other near site props in 256 px and far levels in 128 px. Larger source textures gain nothing there.

## Texture memory now

`python3 tools/blender/pack_inventory.py` (new) reports Norway 117.03 MiB, Rhine 123.05, Tyne 121.34, Arizona 34.84.
