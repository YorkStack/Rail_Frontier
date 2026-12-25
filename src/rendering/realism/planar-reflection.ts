// Owner B (water, reflection). Technique 7: planar reflection of the water plane.
// Step-0 stub: never renders.
import type {RealismContext,RealismFrame,RealismShared,RealismTechnique} from './shared.js';

export interface PlanarReflection extends RealismTechnique {
  /** Called every frame after all `update`s and before the main pass. Render the mirrored
   * scene into your own target and publish it through `shared.uniforms.rfReflectionMap`,
   * `rfReflectionMatrix` and `rfReflectionStrength`; set strength 0 when you skip the pass.
   * Contract with the pipeline:
   * - `renderer.info.autoReset` is false; do not call `info.reset()`. The pipeline measures
   *   the draw calls and triangles of this method (budget: 60 calls).
   * - Restore render target (null), `shadowMap.autoUpdate`, camera layers and any
   *   visibility you toggled before returning.
   * - Skip when `context.water().visible` is false or the tier is `off`/`low`. */
  render(frame:RealismFrame):void;
}

export function createPlanarReflection(_context:RealismContext,_shared:RealismShared):PlanarReflection {
  return {render(){},diagnostics:()=>({active:false}),dispose(){}};
}
