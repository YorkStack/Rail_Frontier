import * as THREE from 'three';
import type {BiomeDefinition} from '../world/profiles.js';
import {createTerrainAtlases,TERRAIN_ATLAS_SIZE} from './terrain-textures.js';
import type {RealismShared} from './realism/shared.js';
import {tierAtLeast} from './graphics-quality.js';
import {terrainDetailUniforms} from './realism/terrain-detail.js';
import {TERRAIN_DETAIL_PARS,TERRAIN_SHADOW_MASK_FRAGMENT,terrainDetailSurface} from './realism/terrain-detail-shader.js';
import {terrainLookUniforms} from './realism/terrain-look.js';

const GLSL_HELPERS=`
varying vec3 vTerrainWorld;
varying vec3 vTerrainNormalWorld;
varying vec3 vTerrainMask;
vec2 terrainMirror(vec2 uv){return 1.0-abs(mod(uv,2.0)-1.0);}
float terrainHash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float terrainMacro(vec2 p){
  vec2 cell=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  float a=terrainHash(cell),b=terrainHash(cell+vec2(1,0)),c=terrainHash(cell+vec2(0,1)),d=terrainHash(cell+vec2(1));
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
vec2 terrainAtlasUv(float family,vec2 uv){
  vec2 cell=vec2(mod(family,2.0),floor(family/2.0));
  return cell*.5+vec2(.003)+terrainMirror(uv)*.494;
}
// World-position derivatives, taken once before any branch (set at the top of the surface code).
// Every atlas fetch passes them on through textureGrad, so mip selection stays right inside
// branches and a layer is only paid for where it has weight.
vec3 terrainDx,terrainDy;
#define TERRAIN_FOOTPRINT .33
// The four families share one atlas, so its smallest mip levels mix them. A footprint is therefore
// never allowed to grow beyond a third of a tile: far ground keeps the mean colour of its own family.
vec2 terrainFootprint(vec2 d){return d*min(1.0,TERRAIN_FOOTPRINT/max(length(d),1e-6))*.494;}
vec4 terrainSample(sampler2D atlas,float family,vec2 uv,vec2 dx,vec2 dy){
  vec4 primary=textureGrad(atlas,terrainAtlasUv(family,uv),terrainFootprint(dx),terrainFootprint(dy));
  mat2 turn=mat2(.8,-.6,.6,.8);
  vec2 turned=turn*(uv*1.37)+vec2(17.3,41.7)+family*7.1;
  vec4 secondary=textureGrad(atlas,terrainAtlasUv(family,turned),terrainFootprint(turn*dx*1.37),terrainFootprint(turn*dy*1.37));
  float breakup=.28+.44*terrainMacro(uv*.083+family*2.9);
  return mix(primary,secondary,breakup);
}
`;

const MAP_FRAGMENT=`
vec3 terrainN=normalize(vTerrainNormalWorld);
terrainDx=dFdx(vTerrainWorld);terrainDy=dFdy(vTerrainWorld);
float terrainRockMask=smoothstep(.24,.72,vTerrainMask.y);
float terrainSteep=max(smoothstep(.1,.4,1.0-abs(terrainN.y)),terrainRockMask*.88);
float terrainLarge=terrainMacro(vTerrainWorld.xz/430.0);
float terrainPatch=terrainMacro(vTerrainWorld.xz/47.0+19.0);
#ifdef TERRAIN_DESERT
  float terrainSecondary=smoothstep(.24,.72,vTerrainMask.y)*(1.0-terrainSteep)*(.62+.38*terrainPatch);
  float terrainSoil=smoothstep(.08,.5,vTerrainMask.z)*(.78+.22*terrainLarge);
#else
  float terrainSecondary=smoothstep(.16,.68,vTerrainMask.x)*(.76+.24*terrainPatch);
  float terrainSoil=max(smoothstep(.1,.58,vTerrainMask.z),smoothstep(.48,.88,vTerrainMask.y)*(1.0-terrainSteep)*.42);
#endif
// Each layer is fetched only where it shows: flat ground skips the three rock projections,
// a rock face skips the ground layers. The thresholds are below one grey level.
vec4 terrainSurfaceColor=vec4(0.0);
if(terrainSteep<.998){
  vec4 terrainTop;
  if(terrainSecondary<.002)terrainTop=terrainSample(map,0.0,vTerrainWorld.xz/9.0,terrainDx.xz/9.0,terrainDy.xz/9.0);
  else if(terrainSecondary>.998)terrainTop=terrainSample(map,1.0,vTerrainWorld.xz/13.0,terrainDx.xz/13.0,terrainDy.xz/13.0);
  else terrainTop=mix(terrainSample(map,0.0,vTerrainWorld.xz/9.0,terrainDx.xz/9.0,terrainDy.xz/9.0),terrainSample(map,1.0,vTerrainWorld.xz/13.0,terrainDx.xz/13.0,terrainDy.xz/13.0),terrainSecondary);
  if(terrainSoil>.004)terrainTop=mix(terrainTop,terrainSample(map,2.0,vTerrainWorld.xz/7.0,terrainDx.xz/7.0,terrainDy.xz/7.0),terrainSoil*.48);
  terrainSurfaceColor=terrainTop;
}
if(terrainSteep>.002){
  vec3 terrainWeights=pow(abs(terrainN),vec3(5.0));
  terrainWeights=max(terrainWeights/max(dot(terrainWeights,vec3(1.0)),.0001)-.004,0.0);
  terrainWeights/=max(dot(terrainWeights,vec3(1.0)),.0001);
  vec4 terrainRock=vec4(0.0);
  if(terrainWeights.x>0.0)terrainRock+=terrainSample(map,3.0,vTerrainWorld.zy/18.0,terrainDx.zy/18.0,terrainDy.zy/18.0)*terrainWeights.x;
  if(terrainWeights.y>0.0)terrainRock+=terrainSample(map,3.0,vTerrainWorld.xz/18.0,terrainDx.xz/18.0,terrainDy.xz/18.0)*terrainWeights.y;
  if(terrainWeights.z>0.0)terrainRock+=terrainSample(map,3.0,vTerrainWorld.xy/18.0,terrainDx.xy/18.0,terrainDy.xy/18.0)*terrainWeights.z;
  terrainSurfaceColor=mix(terrainSurfaceColor,terrainRock,terrainSteep);
}
diffuseColor*=terrainSurfaceColor;
`;

// The roughness atlas varies by at most ±0.06 around one value per surface family
// (terrain-textures.ts), which no highlight on ground this rough shows. The classic program
// therefore blends the four family values with the same weights as the colour and fetches
// nothing: it used to spend twelve more texture reads per pixel here.
const ROUGHNESS_FRAGMENT=`
float roughnessFactor=roughness*mix(mix(mix(.88,.96,terrainSecondary),.9,terrainSoil*.48),.82,terrainSteep);
`;

const NORMAL_FRAGMENT=`
#ifdef USE_NORMALMAP_TANGENTSPACE
  float terrainNormalFamily=terrainSteep>.5?3.0:0.0;
  float terrainNormalScale=terrainSteep>.5?18.0:9.0;
  vec3 mapN=terrainSample(normalMap,terrainNormalFamily,vTerrainWorld.xz/terrainNormalScale,terrainDx.xz/terrainNormalScale,terrainDy.xz/terrainNormalScale).xyz*2.0-1.0;
  mapN.xy*=normalScale;
  normal=normalize(tbn*mapN);
#endif
`;

/** `realism` carries the graphics quality and shared uniforms (sun, haze, terrain shadow
 * mask, tiers). It is undefined in Node tests and tools, which keep the classic material.
 *
 * Tier low compiles the classic GFX-R03 surface above: the same layers and weights as before
 * the realism work, fetched only where they have weight (see MAP_FRAGMENT).
 * Medium and high share one second program (medium/high differ by the uniform
 * rfTierTerrain); only a switch between low and the other two recompiles. */
export function createTerrainMaterial(profile:BiomeDefinition,realism?:RealismShared):THREE.MeshStandardMaterial {
  const atlases=createTerrainAtlases(profile),desert=profile.id==='southwest';
  const material=new THREE.MeshStandardMaterial({
    vertexColors:true,roughness:.93,metalness:0,
    map:atlases.color,normalMap:atlases.normal,roughnessMap:atlases.roughness,
    normalScale:new THREE.Vector2(.14,.14)
  });
  material.name=`${desert?'arizona':'norway'}-terrain-pbr-v2`;
  material.userData.terrainAtlas={size:TERRAIN_ATLAS_SIZE,families:atlases.families,worldSpace:true,triplanarRock:true};
  const detailed=()=>realism!==undefined&&tierAtLeast(realism.quality.terrainDetail,'medium');
  material.customProgramCacheKey=()=>`rail-frontier-terrain-${detailed()?'v3':'v2'}-${profile.id}`;
  const look=realism?{...terrainDetailUniforms(realism),...terrainLookUniforms(profile)}:null;
  material.onBeforeCompile=shader=>{
    const detail=detailed();
    shader.vertexShader=shader.vertexShader
      .replace('void main() {','attribute vec3 terrainMask;\nvarying vec3 vTerrainWorld;\nvarying vec3 vTerrainNormalWorld;\nvarying vec3 vTerrainMask;\nvoid main() {')
      .replace('#include <project_vertex>','#include <project_vertex>\nvTerrainWorld=(modelMatrix*vec4(transformed,1.0)).xyz;\nvTerrainNormalWorld=normalize((modelMatrix*vec4(objectNormal,0.0)).xyz);\nvTerrainMask=terrainMask;');
    shader.fragmentShader=shader.fragmentShader
      .replace('void main() {',`${desert?'#define TERRAIN_DESERT\n':''}${GLSL_HELPERS}${detail?TERRAIN_DETAIL_PARS:''}\nvoid main() {`)
      .replace('#include <map_fragment>',detail?terrainDetailSurface(desert):MAP_FRAGMENT)
      .replace('#include <roughnessmap_fragment>',detail?'float roughnessFactor=rtRoughness;':ROUGHNESS_FRAGMENT)
      .replace('#include <normal_fragment_maps>',detail?'normal=normalize((viewMatrix*vec4(rtNormalWorld,0.0)).xyz);':NORMAL_FRAGMENT);
    if(!detail||!realism)return;
    const {rfTierTerrain,rfWorld,rfSunDirection,rfTerrainShadowMask,rfTerrainShadowStrength}=realism.uniforms;
    Object.assign(shader.uniforms,{rfTierTerrain,rfWorld,rfSunDirection,rfTerrainShadowMask,rfTerrainShadowStrength},look);
    // The detailed surface has its own albedo; the vertex colours belong to the classic one.
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','')
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>\n${TERRAIN_SHADOW_MASK_FRAGMENT}`);
  };
  if(realism){
    let compiled=detailed();const unsubscribe=realism.subscribe(()=>{if(detailed()!==compiled){compiled=detailed();material.needsUpdate=true;}});
    material.addEventListener('dispose',unsubscribe);
  }
  return material;
}

const portalHooks=new WeakMap<THREE.Material,{compile:THREE.Material['onBeforeCompile'];key:THREE.Material['customProgramCacheKey']}>();
/** A heightfield supplies the roof elevation, but cannot represent a tunnel mouth.
 * Cut only the air inside each saved portal; the surveyed roof and terrain stay unchanged. */
export function setTerrainPortalOpenings(material:THREE.Material,portals:readonly {position:{x:number;y:number;z:number};rotationY:number}[]):void {
  let original=portalHooks.get(material);if(!original){original={compile:material.onBeforeCompile,key:material.customProgramCacheKey};portalHooks.set(material,original);}
  const {compile,key}=original,count=portals.length,values=portals.map(p=>new THREE.Vector4(p.position.x,p.position.y,p.position.z,p.rotationY));
  material.customProgramCacheKey=()=>`${key.call(material)}-portal-openings-${count}`;
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);if(!count)return;
    shader.uniforms.rfPortals={value:values};
    shader.fragmentShader=shader.fragmentShader.replace('void main() {',`uniform vec4 rfPortals[${count}];\nvoid main() {\nfor(int i=0;i<${count};i++){\nvec3 delta=vTerrainWorld-rfPortals[i].xyz;\nfloat c=cos(rfPortals[i].w),s=sin(rfPortals[i].w);\nfloat across=c*delta.x-s*delta.z;\nfloat along=s*delta.x+c*delta.z;\nif(abs(across)<2.4 && delta.y>-.5 && delta.y<6.0 && along>-4.0 && along<6.0)discard;\n}`);
  };
  material.needsUpdate=true;
}
