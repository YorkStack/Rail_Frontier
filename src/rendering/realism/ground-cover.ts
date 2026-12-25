// Owner D. Technique 4: instanced grass, flowers and stones near the camera.
// Step-0 stub: nothing is added to the scene.
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';

/** Add your InstancedMeshes to `context.scene` yourself and remove/dispose them in `dispose`.
 * `worldChanged(state,paths)` delivers the railway and settlement paths for exclusions;
 * `trackBuckets`, `closeToTrack` and `closeToOperations` are exported from
 * ../scenery-placement.ts. Report `instances` in `diagnostics()`. Geometry is procedural. */
export function createGroundCover(_context:RealismContext,_shared:RealismShared):RealismTechnique {
  return {diagnostics:()=>({instances:0}),dispose(){}};
}
