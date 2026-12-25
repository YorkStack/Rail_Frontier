import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {europeHeightfield,regionalWaterLevel} from '../src/world/europe.js';
import {Heightfield} from '../src/world/terrain.js';
import {mirrorCamera,reflectionTier,waterInView,waterPlane} from '../src/rendering/realism/planar-reflection.js';

const camera=()=>{const result=new THREE.PerspectiveCamera(42,1.6,.5,50000);result.position.set(120,60,300);result.lookAt(0,5,0);result.updateMatrixWorld();return result;};

test('the reflection plane follows the sloping Rhine and is absent without water',()=>{
  const plane=waterPlane(europeHeightfield('rhine'))!;assert.ok(plane.normal.y>.999);
  for(const z of [0,9000,32000])assert.ok(Math.abs(plane.distanceToPoint(new THREE.Vector3(5000,regionalWaterLevel('rhine',z)+.13,z)))<.01);
  assert.equal(waterPlane(new Heightfield(2,2,25,new Float64Array(4))),null);
});

test('a point on the water projects to the same place in view and reflection',()=>{
  const main=camera(),virtual=new THREE.PerspectiveCamera(),texture=new THREE.Matrix4(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),-2);mirrorCamera(main,plane,virtual,texture);
  assert.ok(virtual.matrixWorld.determinant()>0,'the mirrored basis must keep its winding');
  const height=20,above=new THREE.Vector3(10,2+height,-40),below=new THREE.Vector3(10,2-height,-40),uv=new THREE.Vector4(above.x,above.y,above.z,1).applyMatrix4(texture);
  // The mirrored camera must see a pier top where the main camera would see its mirror image, flipped in X.
  const seen=below.clone().project(main),u=uv.x/uv.w*2-1,v=uv.y/uv.w*2-1,scale=virtual.projectionMatrix.elements[0]!/main.projectionMatrix.elements[0]!;
  assert.ok(Math.abs(u+seen.x*scale)<1e-6);assert.ok(Math.abs(v-seen.y*scale)<1e-6);
  const clipZ=(point:THREE.Vector3)=>{const p=new THREE.Vector4(point.x,point.y,point.z,1).applyMatrix4(virtual.matrixWorldInverse).applyMatrix4(virtual.projectionMatrix);return p.z/p.w;};
  assert.ok(clipZ(new THREE.Vector3(0,1.5,0))<-1,'below the surface is clipped');assert.ok(clipZ(new THREE.Vector3(0,2.5,0))>-1);assert.ok(Math.abs(clipZ(new THREE.Vector3(30,2,-10))+1)<1e-6);
});

test('the pass is planned only for upper tiers and only with water in the frustum',()=>{
  assert.equal(reflectionTier('off'),null);assert.equal(reflectionTier('low'),null);assert.equal(reflectionTier('medium')!.scale,.25);assert.equal(reflectionTier('high')!.scale,.5);assert.ok(reflectionTier('high')!.maxCalls<=60);
  const main=camera(),frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(main.projectionMatrix,main.matrixWorldInverse)),tile=(z:number)=>({minX:-50,maxX:50,minZ:z,maxZ:z+50,level:0});
  assert.equal(waterInView([tile(-100)],frustum),true);assert.equal(waterInView([tile(5000)],frustum),false);assert.equal(waterInView([],frustum),false);
});
