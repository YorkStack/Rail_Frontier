# Shadows, ground cover, translucency and staffage (techniques 5, 4 and 6)

`*-before.jpg` is commit `38bba28`, `*-after.jpg` this branch. Same camera, 1440×900, `?gfx=high`, UI hidden.

`regional-low-sun` is the exception. Both images use a temporary 22° sun that is not in the code, because the midday sun at 55° casts almost no mountain shadow. Its "before" image is `?gfx=low`, so its water differs too.

## Tiers

| | low | medium | high |
|---|---|---|---|
| Shadow map | 2048, fixed 700 m half width | 2048, fitted to the view | 4096, fitted, plus railway earthworks |
| Terrain shadow | off | baked mask | baked mask |
| Ground cover | off | up to 5,900 plants and stones, 230 m | up to 11,700, 340 m |
| Transmission | off | 70 % | 100 % |
| Staffage | off | on | on |

Staffage follows the ground cover switch.

## Shadows

- `sun-shadows.ts` marches a few screen rays against the terrain and fits a square around the visible ground. The size changes in steps of 26 %, and the square moves by whole texels, so edges do not crawl when the camera pans.
- `terrain-shadow-mask.ts` sweeps the heightfield once and writes one byte per vertex to `rfTerrainShadowMask`: 255 is lit, 0 is shaded. Submerged vertices use the water level, so water can read it too. A bake takes 10 to 40 ms and runs again when the terrain or the sun direction changes.
- `sun-receiver.ts` adds the mask to every `MeshStandardMaterial` in the scene. It checks each frame, because cloned materials lose their shader hooks.
- `shadow-casters.ts` draws trees, rocks and houses into the shadow map with their LOD1 shape. Trees beyond 360 m use a 12-triangle spindle. These meshes are visible during the shadow pass only.
- Natural slopes are not in the shadow map. A clipped patch of hillside drew a hard straight edge across the valley next to the soft mask.

## Ground cover

- `ground-cover-placement.ts` generates candidates per 20 m cell from a hash. Each has a rank. A plant shrinks into the ground when its rank exceeds the density allowed at its distance.
- `blocked-ground.ts` keeps track, roads, houses, platforms and forecourts free. Water, steep slopes, rock and snow are excluded as well.
- Colours come from the vertex colours and atlas of the drawn terrain.

## Staffage

`staffageCatalogue` in `staffage-placement.ts` lists every figure. To add one, put its GLB in the asset pack and add a line with ID, role, count and spacing. Roles are `platform`, `staff`, `street`, `pasture`, `shore` and `mooring`. The model needs a single mesh with one base colour texture and must look along −z.

All figures share one `BatchedMesh` and an atlas painted at load time. That is one draw call plus one for shadows.

## Measured at high, before and after

Shadow and main pass, same view order in both runs.

| View | Calls | Triangles (M) |
|---|---|---|
| Norway entry | 123 → 109 | 1.206 → 1.164 |
| Shore | 206 → 192 | 2.074 → 1.988 |
| Regional | 165 → 137 | 1.293 → 1.140 |
| Forest edge | 170 → 158 | 2.209 → 2.100 |
| Village | 156 → 145 | 2.316 → 2.269 |
| Station | 130 → 116 | 1.200 → 1.161 |
| Train | 141 → 119 | 1.205 → 1.174 |
| Arizona street | 101 → 66 | 1.023 → 0.979 |
| Rhine town, close | 145 → 91 | 0.856 → 0.737 |
| Tyne town | 125 → 70 | 1.352 → 1.036 |

Forest edge and village are still above the 2.0 M limit, as they were before. Ground cover adds at most 106,000 triangles.
