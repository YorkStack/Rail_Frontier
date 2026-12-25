// Owner D. Technique 5: fitted, texel-snapped sun shadow and baked terrain shadow mask.
// Step-0 stub: the renderer's fixed 2,048² PCF map stays as configured.
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';

/** `update` runs after FjordRenderer has moved `context.sun` to follow the camera target, so
 * this technique may override position, target and shadow camera each frame. Publish the
 * baked mask through `shared.uniforms.rfTerrainShadowMask` / `rfTerrainShadowStrength`
 * and rebuild it in `worldChanged` (terrain can be reshaped).
 * Do not use PCFSoftShadowMap (removed in r186, logs a warning) or the CSM addon
 * (it overwrites material.onBeforeCompile). */
export function createSunShadows(_context:RealismContext,_shared:RealismShared):RealismTechnique {
  return {dispose(){}};
}
