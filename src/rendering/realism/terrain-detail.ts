// Owner C. Techniques 1 and 2: lifecycle for terrain and track resources.
// The terrain shader itself lives in ../terrain-material.ts (createTerrainMaterial receives
// `shared` as its second argument) and the track mesh in ../track-mesh.ts.
// Step-0 stub: nothing to do.
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';
import {disposeTrackMaterials} from './track-material.js';

/** Use this for resources that outlive a single terrain material (procedural detail
 * textures) and for per-frame terrain work. The terrain mesh is rebuilt when the player
 * reshapes terrain: `context.landscape()` is live and `worldChanged` fires afterwards. */
export function createTerrainDetail(_context:RealismContext,shared:RealismShared):RealismTechnique {
  return {dispose(){disposeTrackMaterials(shared);}};
}
