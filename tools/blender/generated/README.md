# Generated-asset specs

One JSON file per raw generation. Run one with:

```sh
"/Applications/Blender.app/Contents/MacOS/Blender" --background --factory-startup --python tools/blender/import_generated_asset.py -- tools/blender/generated/<spec>.json <raw-directory>
```

`<raw-directory>/<source>/raw.glb` is the downloaded generation. `<raw-directory>/old/<id>_lod0.glb` is the replaced asset: its attachment empties are copied, `keep` parts are taken from it (the station also needs `_lod1`), and it appears on the contact sheet. Raw files are not committed. Download them again by job id from the owner's Higgsfield library; the pre-replacement GLBs are in git at commit 4e3af28. Do not run two specs of the same region at once, because each one rewrites the manifest.

| Field | Meaning |
|---|---|
| `rotate`, `size`, `offset`, `pivot`, `sink` | Degrees, final metres (source axes, +Z up, +Y forward; `null` keeps proportion), shift, stem pivot, slice at ground |
| `trim`, `align` | Cut stray rails or duplicates (fractions of the raw bounds); square a slanted generation to the axes |
| `parts`, `mirror`, `tile`, `clamp`, `thin` | Several placed copies, reflect the good half, repeat (`n`) or remove (`0`) a bay, flatten protrusions, thin a dense region |
| `lod0`, `lod1`, `cards`, `rebake` | Triangle targets; `cards` builds a tree LOD1 from cutout cards and an opaque crown; `rebake` (`voxel`, `reach` in metres) skins, decimates and re-bakes LOD1 |
| `row` | Far LOD for a hedge or vine row: two side cards and a top card |
| `stretch` | Lengthen one zone along an axis: `[axis, [from fractions], [to fractions]]` |
| `quality` | WebP quality, default 82 |
| `rebakeNear` | The same skin-and-bake for LOD0; keeps vehicle stripes straight |
| `lamps` | Glowing `RF_Lamp_Head` discs `[x, z, radius, end]`, snapped to the front (+1) or rear (-1) face |
| `dull` | Replace a hue range `[low, high, factor]`, for example purple running gear |
| `texture`, `normal`, `colours` | Texture edge per LOD, normal-map edge, palette size |
| `gamma`, `saturation`, `tint`, `neutral`, `recolor`, `retrim` | Colour grading; `recolor` repaints red cladding, `retrim` pale trim, so one mesh yields several finishes |
| `glass`, `panes` | Detect window frames and lay `RF_Glass*` / `RF_Station_Glass` panes, or place panes explicitly |
| `keep`, `nodes`, `directory` | Hybrid parts, attachment overrides, alternative output folder (probes) |
| `folder` | Model folder when it differs from the manifest region (`site`) |
| `beside` | Runtime GLB shown for scale on the contact sheet |
| `openings` | Windows per facade (`front`, `right`, `back`, `left`) as `[left, right, sill, head, columns, rows]` in metres, seen from outside; panes are laid on the reduced wall |
| `openRoof` | Untiled stretch with rafters and battens: ridge `axis`, `from`, `to`, `ridge`, `eave`. Its triangles come on top of `lod0` |
| `scaffold` | Straight pole scaffolding per `runs`, and an optional raw timber storey `frame` `[half x, half y, bottom, top]`. Its triangles come on top of `lod0` and `lod1` |
| `wheels` | Plain wheels `[x, y, radius, width]` for LODs where spokes disappear |
| `rebake.crumbs` | Drop loose skin islands below this share of the vertices |
| `bodies` | Generated meshes of an animated works, each with its own `source`, `job`, `rotate`, `size`, `offset`, `trim`, `lod0`, `lod1`, `rebakeNear`, `rebake` and `share` of the facade texture |
| `recipe`, `options`, `slots` | Function in `works_sites.py`, `works_town.py` or `works_recipes.py` that adds authored and moving parts, its arguments, and the small patterns it needs in the texture |
| `animated` | Moving regions of a generated body: `name` (`<kind>_<name>`), `box`, `pivot`, `axis`, `rate`, `amplitude`, `phase` in source axes |
| `authored`, `clip`, `glass` | No raw file needed; cut faces at the texture edge for atlases that cannot repeat; add `RF_Glass` panes |
