// Owner A. Technique 10 (bloom, output pass) and the host for the atmosphere pass.
// Step-0 stub: inactive, so the pipeline renders directly to the canvas as before.
import type {RealismContext,RealismFrame,RealismShared,RealismTechnique} from './shared.js';

export interface PostChain extends RealismTechnique {
  /** While false the pipeline calls `renderer.render(scene,camera)` itself. May change at
   * runtime (quality change); the pipeline reads it every frame. */
  readonly active:boolean;
  /** Draw the scene through the chain to the default framebuffer.
   * Contract with the pipeline:
   * - `context.camera.layers` already excludes UI_LAYER; do not change camera layers.
   * - `renderer.info.autoReset` is false; do not call `info.reset()`.
   * - Leave `renderer.setRenderTarget(null)` on return. The pipeline then draws UI_LAYER
   *   on top without clearing, so the final pass must write the whole canvas.
   * - Report the number of fullscreen draws of the last frame as
   *   `diagnostics().fullscreenCalls` (budget: 20) so the pipeline can split the counters.
   * - Keep ACES and sRGB: use OutputPass, which reads renderer.toneMapping/outputColorSpace. */
  render(frame:RealismFrame):void;
}

export function createPostChain(_context:RealismContext,_shared:RealismShared):PostChain {
  return {active:false,render(){},diagnostics:()=>({fullscreenCalls:0}),dispose(){}};
}
