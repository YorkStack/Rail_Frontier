import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {bakeTerrainShadowMask} from '../src/rendering/realism/terrain-shadow-mask.js';
import {shadowHalfWidth,snapToTexels} from '../src/rendering/realism/sun-shadows.js';
import {receiveTerrainShadow} from '../src/rendering/realism/sun-receiver.js';

const ridgeMap=(sun:{x:number;y:number;z:number})=>{
  const columns=41,rows=41,heights=new Float32Array(columns*rows);
  for(let z=0;z<rows;z++)heights[z*columns+20]=100;
  const mask=bakeTerrainShadowMask({columns,rows,cellM:25,heights,sun});return (x:number,z=20)=>mask[z*columns+x]!;
};

test('a ridge shades the ground on the side away from the sun, as far as the sun angle says',()=>{
  // 45 degrees from the west: a 100 m ridge shades 100 m, that is four cells.
  const at=ridgeMap({x:-1,y:1,z:0});
  assert.equal(at(18),255);assert.equal(at(10),255);
  assert.ok(at(22)<20,`behind the ridge: ${at(22)}`);assert.equal(at(27),255);
  const opposite=ridgeMap({x:1,y:1,z:0});assert.ok(opposite(18)<20);assert.equal(opposite(22),255);
});

test('a lower sun reaches further and a diagonal sun stays symmetric along the ridge',()=>{
  const low=ridgeMap({x:-2,y:1,z:0});assert.ok(low(25)<60);assert.equal(low(31),255);
  const a=ridgeMap({x:-1,y:.6,z:.7}),b=ridgeMap({x:-1,y:.6,z:-.7});for(let x=0;x<41;x++)assert.ok(Math.abs(a(x)-b(x))<=1);
});

test('a sun overhead lights everything and a sun below the horizon nothing',()=>{
  assert.equal(ridgeMap({x:0,y:1,z:0})(21),255);assert.equal(ridgeMap({x:-1,y:-.1,z:0})(5),0);
});

test('the shadow map size keeps its rung while the camera zooms a little',()=>{
  const first=shadowHalfWidth(200,0);assert.ok(first>=200&&first<200*1.27);
  assert.equal(shadowHalfWidth(first*.98,first),first);assert.equal(shadowHalfWidth(first*.7,first),first);
  assert.ok(shadowHalfWidth(first*1.01,first)>first);assert.ok(shadowHalfWidth(first*.5,first)<first);
  assert.equal(shadowHalfWidth(1e6,0),2600);assert.equal(shadowHalfWidth(1,0),45);
});

test('camera pans move the shadow map by whole texels only',()=>{
  const sun=new THREE.Vector3(-1200,2600,1400).normalize(),basis=new THREE.Matrix4().lookAt(sun,new THREE.Vector3(),new THREE.Vector3(0,1,0)),right=new THREE.Vector3().setFromMatrixColumn(basis,0),up=new THREE.Vector3().setFromMatrixColumn(basis,1),texel=.0879;
  for(let i=0;i<50;i++){
    const point=new THREE.Vector3(4700+i*.37,80+i*.02,4900-i*.61),snapped=snapToTexels(point,right,up,texel);
    for(const axis of [right,up]){const cells=snapped.dot(axis)/texel;assert.ok(Math.abs(cells-Math.round(cells))<1e-6);}
    assert.ok(snapped.distanceTo(point)<=texel*Math.SQRT1_2+1e-9);
  }
});

test('lit shaders receive the terrain shadow exactly once',()=>{
  const once=receiveTerrainShadow(THREE.ShaderLib.standard.fragmentShader);
  assert.equal(once.split('directLight.color*=rfSunVisibility(').length-1,1);assert.equal(once.split('rfShadowFade(vDirectionalShadowCoord').length-1,1);
  assert.equal(receiveTerrainShadow(once),once);
  // A shader that already reads the baked mask (the terrain) is left alone: a second declaration would not compile.
  const terrain=THREE.ShaderLib.standard.fragmentShader.replace('void main() {','uniform sampler2D rfTerrainShadowMask;\nvoid main() {');assert.equal(receiveTerrainShadow(terrain),terrain);
  assert.equal(receiveTerrainShadow(THREE.ShaderLib.basic.fragmentShader),THREE.ShaderLib.basic.fragmentShader);
});

test('translucent materials add one transmission term to the sun and keep the shadow',()=>{
  for(const kind of ['crown','blade'] as const){
    const shader=receiveTerrainShadow(THREE.ShaderLib.standard.fragmentShader,kind);
    assert.equal(shader.split('reflectedLight.directDiffuse+=rfTransmission(').length-1,1);assert.ok(shader.indexOf('rfOpenSun=')<shader.indexOf('rfShadowFade(vDirectionalShadowCoord'));
    assert.ok(shader.indexOf('reflectedLight.directDiffuse+=')>shader.indexOf('rfShadowFade(vDirectionalShadowCoord'));
  }
});
