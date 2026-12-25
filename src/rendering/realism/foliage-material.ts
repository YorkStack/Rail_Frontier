// Owner D (shadows, ground cover, translucency, foliage cards). Techniques 3 and 6.
// Step-0 stub: materials are left untouched.
import type * as THREE from 'three';
import {tagAssetMaterial} from './asset-lookup.js';
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';

export interface RealismAsset {readonly id:string;readonly kind:'vehicle'|'station'|'building'|'vegetation'|'rock'|'infrastructure';readonly lod:number}

/** Runs once per distinct material of a loaded GLB level, before meshes are merged and
 * instanced. The same material object is then shared by every instance batch, so one patch
 * covers all uses. Must be idempotent. For translucency wrap `onBeforeCompile` and extend
 * `customProgramCacheKey` the way `setTerrainPortalOpenings` does; for leaf cards set
 * `alphaTest`, `side` and friends here. Read tiers from `shared.uniforms.rfTierTranslucency`. */
export function prepareFoliageMaterial(material:THREE.Material,asset:RealismAsset,_shared:RealismShared):void {tagAssetMaterial(material,asset);}

export function createFoliage(_context:RealismContext,_shared:RealismShared):RealismTechnique {
  return {dispose(){}};
}
