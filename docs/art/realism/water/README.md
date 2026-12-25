# Water and planar reflection (techniques 8 and 7)

`*-before.jpg` is `?gfx=low`, `*-after.jpg` is `?gfx=high`, same camera, 1440×900, UI hidden.

## Tiers

| | low | medium | high |
|---|---|---|---|
| Water | the previous shader, unchanged | wave textures, depth colour, soft edge, sun glint, scene fog | plus foam |
| Reflection | off | quarter resolution, at most 28 calls | half resolution, 4× MSAA, at most 56 calls |

## How it works

- `water-textures.ts` generates one 512² wave texture (slopes, height, foam cells) and one 128² gust texture. Both tile.
- It also bakes depth and signed shore distance from the heightfield into an RG16F texture, one texel per vertex. The shader rebuilds the terrain's own triangles from it, so foam and transparency end at the drawn shoreline. Earthworks resample only the cells they touch.
- Each wave layer fades out when a pixel covers too much of its tile. The lost slope variance widens the sun glint and lowers the Fresnel term instead.
- The surface has a polygon offset. With a 0.5 m near plane and 24 bit depth, one depth step is about 17 m at 12 km, and the sea bed used to show through in flakes. Tier low still shows that.
- `planar-reflection.ts` fits the mirror plane to the terrain's water levels, because the Rhine drops 12 m across the map.
- Each frame it picks the largest visible objects until the call cap is reached. Set `object.userData.noReflection=true` to keep an object and its children out.
- The pass is skipped when no water tile is in the frustum, when the water is hidden, and above 3,000 m (fading from 1,800 m).
- Reflection depth limits the distortion of things close to the water, so piers keep their shape and distant mountains break up.

`__railProbe.graphics().techniques.reflection` reports `reason`, target size and planned calls.
