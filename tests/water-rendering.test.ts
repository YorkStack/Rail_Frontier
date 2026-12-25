import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {Heightfield} from '../src/world/terrain.js';
import {europeHeightfield} from '../src/world/europe.js';
import {arizonaBiome,norwayBiome} from '../src/world/biome.js';
import {graphicsPresets,type GraphicsQuality} from '../src/rendering/graphics-quality.js';
import {bakeWaterDepth,gustTexels,packDepth,waveTexels,wetTiles} from '../src/rendering/realism/water-textures.js';
import {createWaterMaterial,createWaterTechnique,waterResources} from '../src/rendering/realism/water-material.js';
import {resolveAtmosphere} from '../src/rendering/realism/atmosphere.js';
import type {CampaignPresentation} from '../src/content/presentation.js';
import type {RealismContext,RealismShared,RealismUniforms} from '../src/rendering/realism/shared.js';

/** Largest step between neighbouring texels, inside the tile and across its seam. */
function steps(data:Uint8Array,size:number,channel:number):{inside:number;seam:number} {
  let inside=0,seam=0;const at=(x:number,z:number)=>data[(z*size+x)*4+channel]!;
  for(let i=0;i<size;i++){for(let j=0;j+1<size;j++)inside=Math.max(inside,Math.abs(at(j,i)-at(j+1,i)),Math.abs(at(i,j)-at(i,j+1)));seam=Math.max(seam,Math.abs(at(size-1,i)-at(0,i)),Math.abs(at(i,size-1)-at(i,0)));}
  return {inside,seam};
}

test('wave and gust textures tile without a seam and average to flat water',()=>{
  const size=128,waves=waveTexels(size),gusts=gustTexels(64);
  for(const channel of [0,1,2,3]){const {inside,seam}=steps(waves,size,channel);assert.ok(seam<=inside,`wave channel ${channel}: seam ${seam} > ${inside}`);}
  for(const channel of [0,1]){const {inside,seam}=steps(gusts,64,channel);assert.ok(seam<=inside,`gust channel ${channel}`);}
  for(const channel of [0,1]){let sum=0;for(let i=0;i<size*size;i++)sum+=waves[i*4+channel]!-128;assert.ok(Math.abs(sum/(size*size))<.6,'a tilted mean would lean the whole sea');}
  assert.deepEqual(waveTexels(size),waves);
});

test('water depth and signed shore distance follow the rendered shoreline',()=>{
  // A straight beach: 10 m per 25 m cell, waterline halfway between columns 2 and 3.
  const columns=8,rows=6,heights=new Float64Array(columns*rows);for(let z=0;z<rows;z++)for(let x=0;x<columns;x++)heights[z*columns+x]=(x-2.5)*10;
  const terrain=new Heightfield(columns,rows,25,heights,0),field=bakeWaterDepth(terrain);
  for(let z=0;z<rows;z++)for(let x=0;x<columns;x++){assert.equal(field.depth[z*columns+x],-(x-2.5)*10);assert.ok(Math.abs(field.shore[z*columns+x]!-(2.5-x)*25)<.01);}
  const packed=packDepth(field);assert.ok(Math.abs(THREE.DataUtils.fromHalfFloat(packed[0]!)-25)<.05);assert.ok(Math.abs(THREE.DataUtils.fromHalfFloat(packed[1]!)-62.5)<.1);
  const tiles=wetTiles(field,terrain,4);assert.equal(tiles.length,2);assert.ok(tiles.every(tile=>tile.minX===0&&tile.maxX===75));
});

test('regional water bakes stay finite and cover the river',()=>{
  const rhine=europeHeightfield('rhine'),field=bakeWaterDepth(rhine);assert.ok(field.shore.every(Number.isFinite));
  const tiles=wetTiles(field,rhine);assert.ok(tiles.length>30);assert.ok(Math.max(...tiles.map(tile=>tile.level))-Math.min(...tiles.map(tile=>tile.level))>5,'tiles carry the sloping river level');
});

function fakeShared(quality:GraphicsQuality):{shared:RealismShared;set:(next:GraphicsQuality)=>void;listeners:Set<(quality:GraphicsQuality)=>void>} {
  const listeners=new Set<(quality:GraphicsQuality)=>void>(),uniforms=new Proxy({} as Record<string,{value:unknown}>,{get:(target,key:string)=>target[key]??={value:null}}) as unknown as RealismUniforms;
  const shared:RealismShared={quality,atmosphere:resolveAtmosphere({} as CampaignPresentation,norwayBiome,4),uniforms,subscribe(listener){listeners.add(listener);return ()=>{listeners.delete(listener);};}};
  return {shared,listeners,set(next){shared.quality=next;for(const listener of listeners)listener(next);}};
}

test('tier low keeps the classic water state, upper tiers bake once and release everything',()=>{
  const terrain=new Heightfield(4,4,25,Float64Array.from({length:16},(_,i)=>(i%4-1.5)*8),0),{shared,set,listeners}=fakeShared(graphicsPresets.low),technique=createWaterTechnique({terrain,profile:norwayBiome} as unknown as RealismContext,shared);
  const material=createWaterMaterial(shared,norwayBiome,terrain),classic=material.fragmentShader,state=()=>[material.transparent,material.fog,material.polygonOffset,material.fragmentShader===classic];
  assert.deepEqual(state(),[false,false,false,true]);assert.equal(waterResources(shared)!.depth,null);assert.ok('time' in material.uniforms);
  set(graphicsPresets.high);assert.deepEqual(state(),[true,true,true,false]);
  const {waves,gusts,depth}=waterResources(shared)!;assert.ok(waves&&gusts&&depth);assert.equal(waves.generateMipmaps,true);
  set(graphicsPresets.medium);assert.equal(waterResources(shared)!.depth,depth);set(graphicsPresets.low);assert.deepEqual(state(),[false,false,false,true]);
  let disposed=0;for(const texture of [waves,gusts,depth])texture.addEventListener('dispose',()=>{disposed++;});
  technique.dispose();material.dispose();assert.equal(disposed,3);assert.equal(listeners.size,0);assert.equal(waterResources(shared),undefined);
});

test('a world without water never bakes or switches shaders',()=>{
  const terrain=new Heightfield(2,2,25,new Float64Array([4,5,6,7])),{shared}=fakeShared(graphicsPresets.high),technique=createWaterTechnique({terrain,profile:arizonaBiome} as unknown as RealismContext,shared),material=createWaterMaterial(shared,arizonaBiome,terrain);
  assert.equal(material.transparent,false);assert.equal(waterResources(shared)!.depth,null);technique.dispose();material.dispose();
});
