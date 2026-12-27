# Gallery review fixes

Interim status, 2026-12-27, branch `studio/art5`. Sheets: `docs/art/generated/review/gallery-fixes/<id>.jpg`.

## The 13 notes

| # | Model | Status |
|---|---|---|
| 1 | norway-house | done: deleted (0a2fd8a), no `src/` edit needed |
| 2 | norway-house-charcoal-dark | not started |
| 3 | rhine-mine | retired; `rhine-mine-1900-1` still to be checked |
| 4 | rhine-station-modern | model done |
| 5 | rhine-warehouse | model done |
| 6 | rhine-villa | next |
| 7 | shared-cement-1930-1 | winding counted on every model, LOD1 fix open |
| 8 | site-lorry-1960 | done (586ef2b) |
| 9-13 | rubble and site stages | done (033fd2b) |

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
