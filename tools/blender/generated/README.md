# Generated-asset specs

One JSON file per raw generation. Run one with:

```sh
"/Applications/Blender.app/Contents/MacOS/Blender" --background --factory-startup --python tools/blender/import_generated_asset.py -- tools/blender/generated/<spec>.json <raw-directory>
```

`<raw-directory>/<source>/raw.glb` is the downloaded generation. `<raw-directory>/old/<id>_lod0.glb` is the replaced asset: its attachment empties are copied, `keep` parts are taken from it (the station also needs `_lod1`), and it appears on the contact sheet. Raw files are not committed. Download them again by job id from the owner's Higgsfield library; the pre-replacement GLBs are in git at commit 4e3af28. Do not run two specs of the same region at once, because each one rewrites the manifest.

| Field | Meaning |
|---|---|
| `rotate`, `size`, `offset`, `pivot`, `sink` | Degrees, final metres (source axes, +Z up, +Y forward; `null` keeps proportion), shift, stem pivot, slice at ground |
| `parts`, `mirror`, `tile`, `clamp`, `thin` | Several placed copies, reflect the good half, repeat a bay, flatten protrusions, thin a dense region |
| `lod0`, `lod1`, `cards`, `rebake` | Triangle targets; `cards` builds a tree LOD1 from cutout cards and an opaque crown; `rebake` (`voxel`, `reach` in metres) skins, decimates and re-bakes LOD1 |
| `lamps` | Glowing `RF_Lamp_Head` discs `[x, y, z, radius]` |
| `texture`, `normal`, `colours` | Texture edge per LOD, normal-map edge, palette size |
| `gamma`, `saturation`, `tint`, `neutral`, `recolor`, `retrim` | Colour grading; `recolor` repaints red cladding, `retrim` pale trim, so one mesh yields several finishes |
| `glass`, `panes` | Detect window frames and lay `RF_Glass*` / `RF_Station_Glass` panes, or place panes explicitly |
| `keep`, `nodes`, `directory` | Hybrid parts, attachment overrides, alternative output folder (probes) |
