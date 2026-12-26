# Terrain detail and track materials (techniques 1 and 2)

Controlled by `quality.terrainDetail`. Tier low compiles the GFX-R03 terrain program and builds the flat track; 19 of 19 fixed views hash identically to the branch base. Medium and high share one terrain program and differ by the uniform `rfTierTerrain`. Switching between low and the other two recompiles the terrain once and rebuilds the track meshes in place.

## Terrain

Files: `terrain-detail-shader.ts` (GLSL), `terrain-look.ts` (colours and thresholds per biome), `terrain-detail.ts` (textures and lifecycle), `../terrain-material.ts` (host material).

- Two procedural textures: 256² noise with its slope, 512² fractured rock relief. Both have mipmaps and anisotropy. The GFX-R03 atlases are only sampled at tier low.
- Rock normals are triplanar at 257, 47 and 8.3 m tiles (171, 47 and 8.3 m on medium). High adds one parallax step on rock within 150 m and moss on shaded rock.
- Colour comes from the forest, rock and urban masks, altitude and slope, broken up by noise at tile sizes from 6,100 m to 1.1 m. Each layer fades to its average before its tiles can be counted. Vertex colours are ignored above tier low.
- Snow line: Norway only, 1,035 m ± 95 m, moved by noise and shade, shed on steep faces.
- Shore: gravel up to about 4 m above water, wet and glossier up to about 3 m.
- Field parcels surround settlements in Norway and cover open lowland on the Rhine and Tyne maps.
- Arizona strata are computed from height per pixel, so they no longer follow the 40 m grid.
- `rfTerrainShadowMask` is sampled when `rfTerrainShadowStrength` is above 0. Convention: R8, one texel per heightfield vertex, row = Z, 1 = lit, 0 = shadowed. It scales direct light only.

## Track

The ballast bed was replaced later, see [BALLAST.md](BALLAST.md).

- Ballast and both rails are one mesh per edge, sleepers one instanced mesh. That is two draw calls per edge instead of four. All edges share materials, which ignore `dispose()` from the renderer's track rebuild and are released with the pipeline.
- The railhead stays at the saved path height. The bed has shoulders; sleepers vary in tint, offset and skew.
- Beyond roughly 0.4 m per pixel rails and sleepers fold away. The bed never gets narrower than 3.6 CSS pixels and turns into a light ribbon with dark edges.

## Measured

Apple M2 Pro, headless Chrome, 1440×900, simulation paused, machine under load from other work (load average 7 to 27). Frame p95 is capped by vsync. Single GPU timer samples varied between 2 and 50 ms for the same view, so they are not reported as a result.

| View | Main calls low → high | Main triangles low → high | Frame p95 low / high, ms | CPU submit p95 low / high, ms |
|---|---|---|---|---|
| Norway entry | 212 → 210 | 951k → 940k | 16.8 / 16.8 | 1.1 / 1.9 |
| Norway regional | 245 → 241 | 1051k → 1027k | 16.7 / 16.8 | 1.7 / 3.1 |
| Norway shore | 297 → 293 | 1652k → 1627k | 16.7 / 16.8 | 1.4 / 2.3 |
| Norway waterfall cliff | 159 → 157 | 991k → 977k | 16.7 / 16.7 | 0.9 / 1.4 |
| Norway train | 231 → 229 | 951k → 940k | 16.7 / 16.8 | 1.3 / 1.9 |
| Norway track close | 231 → 229 | 950k → 939k | 16.8 / 16.8 | 2.3 / 2.5 |
| Arizona regional | 121 → 121 | 838k → 838k | 16.8 / 16.8 | 0.6 / 0.8 |
| Arizona escarpment | 80 → 80 | 811k → 811k | 16.8 / 16.8 | 0.5 / 0.8 |
| Arizona settlement and mesa | 123 → 123 | 902k → 902k | 16.7 / 16.7 | 0.6 / 1.1 |
| Rhine coast | 170 → 170 | 680k → 680k | 16.7 / 16.8 | 0.7 / 1.0 |
| Tyne coast | 179 → 179 | 836k → 836k | 16.7 / 16.7 | 0.7 / 1.0 |

The low and high runs were made at different times and loads, so the CPU column is only a rough indication.

The main-pass triangle limit of 2.0 M in `graphics-composition.spec.ts` depends on where the train happens to be: the unchanged low tier reached 2.03 M in the `train` view at one of five sampled positions.

Before (left, low) and after (right, high): `terrain/*.jpg`.

## Known limits

- Bridge decks reach up to the railhead and are not pitched with the track, so close up they cover the track on long bridges. This is placement code in `fjord-renderer.ts` and predates this work.
- Parcels follow a fixed grid direction with warped edges and know nothing about roads or buildings.
- Cliff silhouettes keep the 25 to 80 m heightfield steps; only shading changed.
