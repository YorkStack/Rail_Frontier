import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {europeHeightfield,regionalWaterLevel} from '../src/world/europe.js';
import {Heightfield} from '../src/world/terrain.js';
import {mirrorCamera,reflectedWaterCoverage,reflectionTier,REFLECTION_MIN_COVERAGE,waterInView,waterPlane} from '../src/rendering/realism/planar-reflection.js';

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

test('the pass is skipped for water behind a ridge and for a far sliver, and fades in with the visible water',()=>{
  const main=camera(),frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(main.projectionMatrix,main.matrixWorldInverse)),focalPx=900/(2*Math.tan(THREE.MathUtils.degToRad(21))),screenPx=1440*900;
  const lake=[{minX:-200,maxX:200,minZ:-200,maxZ:200,level:0}],flat=()=>-5,coverage=(tiles:typeof lake,ground:(x:number,z:number)=>number)=>reflectedWaterCoverage(tiles,frustum,main.position,focalPx,screenPx,ground);
  assert.equal(coverage(lake,flat),REFLECTION_MIN_COVERAGE[1],'a lake in front of the camera counts in full');
  // A ridge 80 m high halfway between camera and lake hides every sight line.
  const ridge=(x:number,z:number)=>z>230&&z<270?80:-5;assert.equal(coverage(lake,ridge),0);
  // The same lake twelve kilometres away is lost in the haze and not worth a pass.
  const far=new THREE.PerspectiveCamera(42,1.6,.5,50000);far.position.set(0,170,12000);far.lookAt(0,0,0);far.updateMatrixWorld();
  const farFrustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(far.projectionMatrix,far.matrixWorldInverse));
  assert.equal(reflectedWaterCoverage(lake,farFrustum,far.position,focalPx,screenPx,flat),0);
  // A pond at middle distance covers a little: the strength lies between nothing and full.
  const pond=[{minX:-4,maxX:4,minZ:-4,maxZ:4,level:0}],some=coverage(pond,flat);assert.ok(some===0||(some>=REFLECTION_MIN_COVERAGE[0]&&some<=REFLECTION_MIN_COVERAGE[1]));
  assert.equal(coverage([],flat),0);assert.equal(reflectedWaterCoverage(lake,frustum,{x:120,y:-3,z:300},focalPx,screenPx,flat),0,'a camera below the surface sees no mirror');
});
