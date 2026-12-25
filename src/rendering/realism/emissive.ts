// Owner A. Technique 10: lit windows and lamps.
// Step-0 stub: materials are left untouched.
import type * as THREE from 'three';
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';
import type {RealismAsset} from './foliage-material.js';

/** Runs once per loaded GLB level, before meshes are merged by material. Give meshes that
 * must glow on their own (for example names containing `Lamp` or `Headlamp`) a cloned,
 * uniquely named material here; after the merge mesh names are gone. */
export function prepareEmissiveMeshes(_group:THREE.Object3D,_asset:RealismAsset,_shared:RealismShared):void {}

/** Runs once per distinct material of a loaded GLB level, after prepareEmissiveMeshes.
 * Must be idempotent. Drive brightness from `shared.uniforms.rfWindowGlow`. */
export function applyEmissive(_material:THREE.Material,_asset:RealismAsset,_shared:RealismShared):void {}

export function createEmissive(_context:RealismContext,_shared:RealismShared):RealismTechnique {
  return {dispose(){}};
}
