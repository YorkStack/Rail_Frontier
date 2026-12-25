// Owner D. Technique 6: light shining through leaves. Tags the materials here; the shader part
// lives in sun-receiver.ts, next to the terrain shadow that uses the same light loop.
import type * as THREE from 'three';
import {tierLevel} from '../graphics-quality.js';
import {tagAssetMaterial} from './asset-lookup.js';
import {markTranslucent,patchSunReceivers} from './sun-receiver.js';
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';

export interface RealismAsset {readonly id:string;readonly kind:'vehicle'|'station'|'building'|'vegetation'|'rock'|'infrastructure';readonly lod:number}

/** Runs once per distinct material of a loaded GLB level, before meshes are merged. The
 * renderer clones materials afterwards and `Material.clone` keeps userData but drops shader
 * hooks, so this only leaves tags. Idempotent. */
export function prepareFoliageMaterial(material:THREE.Material,asset:RealismAsset,_shared:RealismShared):void {
  tagAssetMaterial(material,asset);
  if(asset.kind==='vegetation'&&!/bark|metal|wood|stone|sand/i.test(material.name))markTranslucent(material,asset.lod===0?'crown':'distant-crown');
}

export function createFoliage(context:RealismContext,shared:RealismShared):RealismTechnique {
  return {
    update(){if(tierLevel(shared.quality.translucency)>=2)patchSunReceivers(context.scene,shared.uniforms);},
    dispose(){}
  };
}
