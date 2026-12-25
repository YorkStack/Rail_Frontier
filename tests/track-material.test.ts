import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createTrack} from '../src/rendering/track-mesh.js';
import {createTrackMaterials,disposeTrackMaterials} from '../src/rendering/realism/track-material.js';
import {graphicsPresets,type GraphicsQuality} from '../src/rendering/graphics-quality.js';
import type {RealismShared} from '../src/rendering/realism/shared.js';
import {compileCurve,sampleDistance} from '../src/rail/geometry.js';
import {Heightfield} from '../src/world/terrain.js';

function stub(quality:GraphicsQuality):{shared:RealismShared;set:(quality:GraphicsQuality)=>void;listeners:Set<(quality:GraphicsQuality)=>void>} {
  const listeners=new Set<(quality:GraphicsQuality)=>void>(),shared={quality,subscribe(listener:(quality:GraphicsQuality)=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};}} as unknown as RealismShared;
  return {shared,listeners,set(next){shared.quality=next;for(const listener of [...listeners])listener(next);}};
}
const terrain=new Heightfield(3,3,500,new Float64Array(9).fill(12));
const curve=(z:number)=>compileCurve({p0:{x:100,y:13,z},p1:{x:200,y:13,z},p2:{x:300,y:14,z:z+40},p3:{x:400,y:14,z:z+90}});
const meshes=(group:THREE.Group)=>group.children.filter((child):child is THREE.Mesh=>child instanceof THREE.Mesh);

test('all edges share materials that survive the disposal of a track group',()=>{
  for(const quality of [graphicsPresets.low,graphicsPresets.high]){
    const {shared}=stub(quality),a=createTrack(curve(100),terrain,shared),b=createTrack(curve(600),terrain,shared);
    const used=(group:THREE.Group)=>new Set(meshes(group).map(mesh=>mesh.material));assert.deepEqual(used(a),used(b));
    let released=0;for(const material of used(a)){(material as THREE.Material).addEventListener('dispose',()=>released++);(material as THREE.Material).dispose();}
    assert.equal(released,0,'a track rebuild must not drop shared programs');disposeTrackMaterials(shared);assert.equal(released,used(a).size);
  }
  assert.notEqual(createTrackMaterials().rail,createTrackMaterials().rail,'without a pipeline the caller owns the materials');
});

test('detailed track needs fewer draws, keeps the railhead on the saved path and follows the tier',()=>{
  const {shared,set,listeners}=stub(graphicsPresets.low),geometry=curve(300),track=createTrack(geometry,terrain,shared),drawn=()=>meshes(track).filter(mesh=>!(mesh instanceof THREE.InstancedMesh)||mesh.count>0).length;
  assert.equal(drawn(),4);set(graphicsPresets.high);assert.equal(drawn(),2);
  track.updateMatrixWorld(true);const p=sampleDistance(geometry,geometry.lengthM/2),next=sampleDistance(geometry,geometry.lengthM/2+1),length=Math.hypot(next.x-p.x,next.z-p.z),x=p.x+(next.z-p.z)/length*.7175,z=p.z-(next.x-p.x)/length*.7175;
  const hits=new THREE.Raycaster(new THREE.Vector3(x,p.y+5,z),new THREE.Vector3(0,-1,0)).intersectObject(track,true);
  assert.ok(Math.abs(hits[0]!.point.y-p.y)<.02,'railhead height');
  const position=meshes(track)[0]!.geometry.getAttribute('position');for(let i=0;i<position.count;i++)assert.ok(Number.isFinite(position.getX(i))&&Number.isFinite(position.getY(i)));
  set(graphicsPresets.medium);assert.equal(drawn(),2);set(graphicsPresets.low);assert.equal(drawn(),4);assert.equal(listeners.size,1);
  for(const mesh of meshes(track))mesh.geometry.dispose();assert.equal(listeners.size,0,'a disposed track stops listening');
});
