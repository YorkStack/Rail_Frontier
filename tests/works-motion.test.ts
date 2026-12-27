import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {loadGlbGeometry} from './glb-geometry.js';

/** The motion contract of ASSET_PIPELINE.md: what the Blender importer bakes must arrive in Three.js unchanged. */
const kinds=['static','spin','swing','slide','bob','scroll','flicker','reveal'];
interface Move {name:string;kind:string;pivot:number[];axis:number[];anim:number[];slew:number[]}
interface Entry {id:string;lods:{path:string}[]}
const animated=[...new Map(['norway','rhine','tyne','arizona'].flatMap(region=>(JSON.parse(readFileSync(`assets/runtime/packs/${region}.json`,'utf8')) as {assets:Entry[]}).assets).filter(asset=>asset.lods.some(lod=>readFileSync(`assets/runtime${lod.path}`).includes('_RF_ANIM'))).map(asset=>[asset.id,asset])).values()];

test('animated models deliver pivot, axis, motion and slew per vertex and survive a merge by material',async()=>{
  assert.ok(animated.length>=3);
  for(const asset of animated)for(const lod of asset.lods){
    const {scene}=await loadGlbGeometry(`assets/runtime${lod.path}`),meshes:THREE.Mesh[]=[];scene.updateMatrixWorld(true);scene.traverse(object=>{if(object instanceof THREE.Mesh)meshes.push(object);});
    const declared=meshes.flatMap(mesh=>JSON.parse((mesh.userData.rf_animated as string|undefined)??'[]') as Move[]);
    for(const mesh of meshes)assert.equal(mesh.geometry.getAttribute('color'),undefined,`${asset.id} must not tint by a motion attribute`);
    const parts=meshes.map(mesh=>mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)),merged=mergeGeometries(parts);assert.ok(merged,`${asset.id} geometries must merge`);
    const count=merged.getAttribute('position').count,read=(name:string,size:number)=>{const value=merged.getAttribute(name);assert.ok(value,`${asset.id} lacks ${name}`);assert.equal(value.itemSize,size);assert.equal(value.count,count);return value;};
    const pivot=read('_rf_pivot',3),axis=read('_rf_axis',3),anim=read('_rf_anim',4),slew=read('_rf_slew',4);merged.computeBoundingBox();const box=merged.boundingBox!.clone().expandByScalar(.6),seen=new Set<string>();
    for(let index=0;index<count;index++){
      const kind=kinds[anim.getX(index)];assert.ok(kind,`${asset.id} kind ${anim.getX(index)}`);if(kind==='static')continue;
      const move=declared.find(item=>item.kind===kind&&[...item.pivot,...item.axis,...item.anim,...item.slew].every((value,at)=>Math.abs(value-[pivot.getX(index),pivot.getY(index),pivot.getZ(index),axis.getX(index),axis.getY(index),axis.getZ(index),anim.getX(index),anim.getY(index),anim.getZ(index),anim.getW(index),slew.getX(index),slew.getY(index),slew.getZ(index),slew.getW(index)][at]!)<2e-3));
      assert.ok(move,`${asset.id} vertex ${index} carries an undeclared ${kind}`);seen.add(move.name);
      assert.ok(Math.abs(new THREE.Vector3(axis.getX(index),axis.getY(index),axis.getZ(index)).length()-1)<1e-3);
    }
    assert.deepEqual([...seen].sort(),declared.map(item=>item.name).filter((name,at,all)=>all.indexOf(name)===at).sort(),`${asset.id} declared parts`);
    for(const move of declared)if(move.kind!=='scroll'&&move.kind!=='flicker')assert.ok(box.containsPoint(new THREE.Vector3(...move.pivot)),`${asset.id} ${move.name} pivot lies outside the model`);
  }
});
