// Owner D. Finds loaded GLB levels without a hook in FjordRenderer. `prepareAsset` hands every
// material to foliage-material.ts, which tags it; `Material.clone` copies the tag, so the
// merged levels in the hidden asset library can be recognised later.
import * as THREE from 'three';
import type {RealismAsset} from './foliage-material.js';

interface AssetTag {readonly id:string;readonly lod:number}
export function tagAssetMaterial(material:THREE.Material,asset:RealismAsset):void {material.userData.rfAsset={id:asset.id,lod:asset.lod} satisfies AssetTag;}

const tagOf=(root:THREE.Object3D):AssetTag|null=>{
  let tag:AssetTag|null=null;
  root.traverse(object=>{if(tag||!(object instanceof THREE.Mesh))return;const material=Array.isArray(object.material)?object.material[0]:object.material;tag=(material?.userData.rfAsset as AssetTag|undefined)??null;});
  return tag;
};
const cache=new WeakMap<THREE.Object3D,{size:number;levels:Map<string,THREE.Object3D>}>();

/** Merged level of a loaded asset, or null while assets are still loading or unknown. */
export function assetLevel(scene:THREE.Scene,id:string,lod:number):THREE.Object3D|null {
  for(const child of scene.children){
    if(child.visible||!(child instanceof THREE.Group)||child.userData.noReflection)continue;
    let entry=cache.get(child);
    if(!entry||entry.size!==child.children.length){
      entry={size:child.children.length,levels:new Map()};
      for(const level of child.children){const tag=tagOf(level);if(tag)entry.levels.set(`${tag.id}:${tag.lod}`,level);}
      cache.set(child,entry);
    }
    const level=entry.levels.get(`${id}:${lod}`);if(level)return level;
  }
  return null;
}
