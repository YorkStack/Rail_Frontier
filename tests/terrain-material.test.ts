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

test('the terrain index is cut into chunks that cover every cell once; the parent draws nothing and a coarse stand-in serves the reflection',async()=>{
  const {terrainCellRange,terrainChunkCells,terrainChunks,TERRAIN_REFLECTION_LAYER,TERRAIN_MAX_CHUNK_DRAWS,updateTerrainDraw}=await import('../src/rendering/terrain-mesh.js');
  const columns=41,rows=33,heights=new Float64Array(columns*rows).map((_,i)=>Math.sin(i*.37)*40+60),terrain=new Heightfield(columns,rows,25,heights,0),mesh=terrainMesh(terrain,norwayBiome),index=mesh.geometry.getIndex()!;
  const chunks=terrainChunks(mesh),cells=terrainChunkCells(terrain);assert.equal(cells,8);assert.equal(chunks.length,5*4);
  let next=0;for(const chunk of chunks){assert.equal(chunk.start,next,'chunks follow each other without a gap');next+=chunk.count;}assert.equal(next,index.count);assert.equal(index.count,(columns-1)*(rows-1)*6);
  // Every triangle of a chunk lies inside its box, and the chunk of a cell holds that cell.
  const position=mesh.geometry.getAttribute('position');
  for(const chunk of chunks)for(let i=chunk.start;i<chunk.start+chunk.count;i++){const v=index.getX(i),x=position.getX(v),y=position.getY(v),z=position.getZ(v);assert.ok(x>=chunk.minX&&x<=chunk.maxX&&z>=chunk.minZ&&z<=chunk.maxZ&&y>=chunk.minY-1e-3&&y<=chunk.maxY+1e-3);}
  const range=terrainCellRange(mesh,terrain,19,30),corner=30*columns+19;let found=false;for(let i=range.start;i<range.start+range.count;i+=6)if(index.getX(i)===corner)found=true;assert.ok(found);
  assert.equal(mesh.geometry.drawRange.count,0,'the parent draws nothing');
  const parts=mesh.children.filter(child=>child.userData.terrainChunk) as THREE.Mesh[],proxy=mesh.children.find(child=>child.userData.terrainReflectionProxy) as THREE.Mesh;
  assert.equal(parts.length,chunks.length);for(const part of parts){assert.equal(part.material,mesh.material);assert.equal(part.geometry.getAttribute('position'),position,'chunks share the vertex buffers');assert.equal(part.userData.noReflection,true);}
  assert.equal(proxy.geometry.getIndex()!.count,(columns-1)/2*(rows-1)/2*6);assert.equal(proxy.layers.mask,1<<TERRAIN_REFLECTION_LAYER);
  // A ray from above finds the surface through the chunks, exactly once.
  mesh.updateMatrixWorld(true);const hits=new THREE.Raycaster(new THREE.Vector3(512,5000,388),new THREE.Vector3(0,-1,0)).intersectObject(mesh);assert.equal(hits.length,1);assert.ok(Math.abs(hits[0]!.point.y-terrain.sample(512,388).elevationM)<1e-3);
  // A camera that sees the whole map hands the draw back to the parent; a close one keeps the chunks.
  const wide=new THREE.PerspectiveCamera(42,1.6,.5,50000);wide.position.set(500,6000,400);wide.lookAt(500,0,401);wide.updateMatrixWorld();assert.ok(chunks.length<=TERRAIN_MAX_CHUNK_DRAWS||updateTerrainDraw(mesh,wide)>TERRAIN_MAX_CHUNK_DRAWS);
  const close=new THREE.PerspectiveCamera(42,1.6,.5,50000);close.position.set(100,90,100);close.lookAt(100,60,60);close.updateMatrixWorld();const seen=updateTerrainDraw(mesh,close);assert.ok(seen>=1&&seen<chunks.length);assert.equal(mesh.geometry.drawRange.count,0);assert.ok(parts.every(part=>part.visible));
  for(const child of mesh.children)(child as THREE.Mesh).geometry.dispose();mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.normalMap?.dispose();mesh.material.roughnessMap?.dispose();mesh.material.dispose();
});
