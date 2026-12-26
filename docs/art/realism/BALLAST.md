# Ballast bed

Owner feedback: the track looked like the moulded roadbed of a model railway. This replaces the ballast part of [TERRAIN_AND_TRACK.md](TERRAIN_AND_TRACK.md). It follows `quality.terrainDetail`: low keeps the flat track, medium draws the new bed, high adds loose stones and plants.

- `ballast-texture.ts`: 512² tile of 4,300 overlapping angular stones (slope, height, one random number per stone). Two sizes are pushed through each other in the shader and the higher stone wins. The random number gives each stone its colour.
- `track-material.ts`: a second height lookup toward the sun gives each stone its shadow. Rust sits next to the rails, a dark lane between them, earth in the joints, moss in damp patches, contact shade beside sleepers and rails, and some stones on the sleepers.
- Edge: stones thin out over about 0.9 m and that zone wanders by up to about a metre. Whole stones are kept or dropped by their number, so there is no line against the grass.
- `ballast-bed.ts`: the cross section slumps at 1:1.5 to the actual ground at every curve sample. Where the ground lies deeper than the formation, a turf bank fills the gap. The planner rule for bridges (over 6 m clearance, or water) decides where a bed on open ground ends; bridges and tunnels get a plain bed with no stray stones or plants.
- Sleepers: the ballast stands about 5 cm below their tops and covers their lower half.
- `track-cover.ts`: loose stones within 75 m and plants within 150 m of the camera, two instanced meshes for the whole network, seeded per edge and 12 m stretch.
- The bright ribbon still starts at 0.5 m per pixel, about 600 m away at 900 px height.

## Measured, high, 1440×900, simulation paused

| View | Main calls | Main triangles |
|---|---|---|
| Close track with train | 94 → 96 | 1151k → 1208k |
| Norway entry | 102 → 103 | 1108k → 1141k |
| Village | 129 → 130 | 1655k → 1721k |
| Train | 95 → 97 | 1148k → 1205k |
| Regional | 113 → 113 | 1132k → 1195k |
| Shore | 166 → 166 | 1511k → 1573k |
| Forest edge | 135 → 135 | 1581k → 1643k |
| Bridge | 48 → 48 | 1307k → 1369k |
| Built curve | 56 → 58 | 1243k → 1284k |
| Station platform | 77 → 79 | 1128k → 1167k |
| Rhine entry | 68 → 68 | 923k → 929k |
| Arizona regional | 25 → 25 | 1291k → 1291k |

Frame p95 was 16.7 to 16.8 ms before and after, which is the vsync cap.

The Norway preview company was authored without earthworks. Away from the stations its ground lies 0.1 to 0.2 m above the railhead, so the terrain covers the track there. Track built by a player is not affected.
