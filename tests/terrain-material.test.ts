import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {terrainMesh} from '../src/rendering/terrain-mesh.js';
import {Heightfield} from '../src/world/terrain.js';
import {arizonaBiome,norwayBiome} from '../src/world/biome.js';
import {createTerrainMaterial} from '../src/rendering/terrain-material.js';
import {graphicsPresets,type GraphicsQuality} from '../src/rendering/graphics-quality.js';
import type {RealismShared} from '../src/rendering/realism/shared.js';
import {terrainLook} from '../src/rendering/realism/terrain-look.js';
import {detailNoiseData} from '../src/rendering/realism/terrain-detail.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {europeCampaigns} from '../src/content/europe.js';

test('terrain material supplies natural world-space PBR families, mipmaps and tangents',()=>{
  const terrain=new Heightfield(3,3,25,new Float64Array([0,6,18,5,20,55,12,45,95]),0,{forest:new Float32Array(9).fill(.5),rock:new Float32Array(9).fill(.25),urban:new Float32Array(9)}),mesh=terrainMesh(terrain,norwayBiome),material=mesh.material;
  assert.equal(material.name,'norway-terrain-pbr-v2');assert.equal(material.map?.colorSpace,THREE.SRGBColorSpace);assert.equal(material.normalMap?.colorSpace,THREE.NoColorSpace);assert.equal(material.roughnessMap?.colorSpace,THREE.NoColorSpace);assert.equal((material.map?.image as {width:number}).width,512);assert.equal(material.map?.minFilter,THREE.LinearMipmapLinearFilter);assert.equal(material.map?.generateMipmaps,true);assert.equal(material.map?.anisotropy,8);assert.deepEqual(material.userData.terrainAtlas.families,['meadow','forest-floor','gravel-soil','rock']);assert.equal(material.userData.terrainAtlas.triplanarRock,true);assert.ok(mesh.geometry.getAttribute('uv'));assert.ok(mesh.geometry.getAttribute('tangent'));assert.equal(mesh.geometry.getAttribute('terrainMask').count,9);assert.equal(mesh.geometry.getAttribute('color').count,9);
  mesh.geometry.dispose();material.map?.dispose();material.normalMap?.dispose();material.roughnessMap?.dispose();material.dispose();
});

test('Arizona terrain selects dust, talus, compacted soil and sandstone families',()=>{
  const terrain=new Heightfield(2,2,25,new Float64Array([40,55,70,110]),0,{forest:new Float32Array([0,.1,.2,.3]),rock:new Float32Array([0,.25,.6,1]),urban:new Float32Array([1,.4,0,0])}),mesh=terrainMesh(terrain,arizonaBiome),material=mesh.material;
  assert.equal(material.name,'arizona-terrain-pbr-v2');
  assert.deepEqual(material.userData.terrainAtlas.families,['dust','talus','compacted-soil','sandstone']);
  assert.deepEqual(Array.from(mesh.geometry.getAttribute('terrainMask').array,value=>Number(value.toFixed(2))),[0,0,1,.1,.25,.4,.2,.6,0,.3,1,0]);
  mesh.geometry.dispose();material.map?.dispose();material.normalMap?.dispose();material.roughnessMap?.dispose();material.dispose();
});

test('the detailed terrain program follows the quality tier and leaves tier low on the classic program',()=>{
  const listeners=new Set<(quality:GraphicsQuality)=>void>(),uniform=<T>(value:T)=>({value});
  const shared={quality:graphicsPresets.low,subscribe(listener:(quality:GraphicsQuality)=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},uniforms:{rfTierTerrain:uniform(1),rfWorld:uniform(new THREE.Vector4()),rfSunDirection:uniform(new THREE.Vector3(0,1,0)),rfTerrainShadowMask:uniform(null),rfTerrainShadowStrength:uniform(0)}} as unknown as RealismShared;
  const setTier=(quality:GraphicsQuality)=>{shared.quality=quality;for(const listener of listeners)listener(quality);};
  const compile=(material:THREE.MeshStandardMaterial)=>{const shader={uniforms:{} as Record<string,unknown>,vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms,null as unknown as THREE.WebGLRenderer);return shader;};
  const classic=createTerrainMaterial(norwayBiome),material=createTerrainMaterial(norwayBiome,shared);
  assert.equal(material.customProgramCacheKey(),classic.customProgramCacheKey());assert.equal(compile(material).fragmentShader,compile(classic).fragmentShader);
  const version=material.version;setTier(graphicsPresets.medium);
  assert.equal(material.customProgramCacheKey(),'rail-frontier-terrain-v3-fjord');assert.equal(material.version,version+1,'low to medium recompiles once');
  const detailed=compile(material);assert.ok(detailed.fragmentShader.includes('rtRockLayer'));assert.ok(!detailed.fragmentShader.includes('#include <color_fragment>'));assert.ok('rtNoise' in detailed.uniforms&&'rfTerrainShadowMask' in detailed.uniforms);assert.ok(!detailed.vertexShader.includes('rtNoise'),'no displacement');
  setTier(graphicsPresets.high);assert.equal(material.version,version+1,'medium and high share one program');
  material.dispose();assert.equal(listeners.size,0,'disposed terrain stops listening');classic.dispose();
});

test('snow lies in Norway only and detail textures are deterministic',()=>{
  assert.ok(terrainLook(norwayBiome).altitude[2]<norwayBiome.terrain.peakM);
  for(const biome of [arizonaBiome,europeCampaigns.rhine,europeCampaigns.tyne].map(item=>'terrain' in item?item:campaignContentRegistry.resolve({campaignId:item.id,campaignVersion:item.version,world:item.world}).presentation.biome))assert.ok(terrainLook(biome).altitude[2]>1e5,biome.id);
  const noise=detailNoiseData();assert.deepEqual(noise,detailNoiseData());let sum=0;for(let i=0;i<noise.length;i+=4)sum+=noise[i]!;assert.ok(Math.abs(sum/(noise.length/4)-127.5)<4,'noise keeps a neutral mean so layers can fade out');
});
