// Owner A. Technique 10: lit windows and lamps.
// Glass materials (name contains "glass", for example RF_Glass, RF_Station_Glass,
// RF_REG_tyne_glass) glow warm in proportion to `rfWindowGlow`, which atmosphere.ts sets
// from the presentation's time of day: off at noon, subtle at golden hour. Meshes named
// *Lamp* / *Headlamp* / *Headlight* get their own material and stay lit whenever the
// technique is on. Tier low leaves every material exactly as loaded.
import * as THREE from 'three';
import {tierAtLeast} from '../graphics-quality.js';
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';
import type {RealismAsset} from './foliage-material.js';

const LAMP_MESH=/lamp|headlight/i,GLASS_MATERIAL=/glass/i,LAMP_MATERIAL_SUFFIX=':rf-lamp';
const WINDOW_COLOR='#ffb765',LAMP_COLOR='#fff0c8';
interface Lit {material:THREE.MeshStandardMaterial;role:'window'|'lamp';vehicle:boolean}
const registries=new WeakMap<RealismShared,Map<THREE.Material,Lit>>();
const registry=(shared:RealismShared)=>{let value=registries.get(shared);if(!value){value=new Map();registries.set(shared,value);}return value;};

/** Runs once per loaded GLB level, before meshes are merged by material. Lamp meshes share
 * paint materials with the body, so each gets a cloned material that the merge keeps apart. */
export function prepareEmissiveMeshes(group:THREE.Object3D,_asset:RealismAsset,_shared:RealismShared):void {
  const clones=new Map<THREE.Material,THREE.Material>();
  group.traverse(object=>{
    if(!(object instanceof THREE.Mesh)||!LAMP_MESH.test(object.name)||Array.isArray(object.material))return;
    const source=object.material as THREE.Material;if(source.name.endsWith(LAMP_MATERIAL_SUFFIX))return;
    let clone=clones.get(source);if(!clone){clone=source.clone();clone.name=source.name+LAMP_MATERIAL_SUFFIX;clones.set(source,clone);}
    object.material=clone;
  });
}

/** Buildings: about two thirds of the houses have lit windows, chosen by a hash of the
 * building origin so the pattern is stable. Vehicles are always lit (their origin moves). */
function addWindowVariation(material:THREE.MeshStandardMaterial):void {
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey;
  material.customProgramCacheKey=()=>`${key.call(material)}-rf-window-v1`;
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.vertexShader=shader.vertexShader.replace('void main() {','varying float vRfWindowLit;\nvoid main() {').replace('#include <project_vertex>',`#include <project_vertex>
#ifdef USE_INSTANCING
  vec3 rfOrigin=(modelMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;
#else
  vec3 rfOrigin=modelMatrix[3].xyz;
#endif
  vRfWindowLit=step(.34,fract(sin(dot(floor(rfOrigin.xz*.5),vec2(12.9898,78.233)))*43758.5453));`);
    shader.fragmentShader=shader.fragmentShader.replace('void main() {','varying float vRfWindowLit;\nvoid main() {').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=vRfWindowLit;');
  };
  material.needsUpdate=true;
}

/** Runs once per distinct material of a loaded GLB level, after prepareEmissiveMeshes.
 * Idempotent: a material already registered is left alone. */
export function applyEmissive(material:THREE.Material,asset:RealismAsset,shared:RealismShared):void {
  if(!(material instanceof THREE.MeshStandardMaterial))return;const known=registry(shared);if(known.has(material))return;
  const lamp=material.name.endsWith(LAMP_MATERIAL_SUFFIX),glass=!lamp&&GLASS_MATERIAL.test(material.name);if(!lamp&&!glass)return;
  const vehicle=asset.kind==='vehicle';known.set(material,{material,role:lamp?'lamp':'window',vehicle});
  material.emissive.set(lamp?LAMP_COLOR:WINDOW_COLOR);material.emissiveIntensity=0;
  if(glass&&!vehicle)addWindowVariation(material);
  applyIntensity(shared);
}

function applyIntensity(shared:RealismShared):void {
  const on=tierAtLeast(shared.quality.bloom,'medium'),glow=shared.uniforms.rfWindowGlow.value;
  for(const {material,role} of registry(shared).values())material.emissiveIntensity=!on?0:role==='lamp'?(glow>0?2.5+5*glow:0):3.4*glow;
}

export function createEmissive(_context:RealismContext,shared:RealismShared):RealismTechnique {
  let lastGlow=Number.NaN,lastOn:boolean|null=null;
  return {
    // rfWindowGlow follows the atmosphere tier; re-apply whenever it or the bloom tier changes.
    update(){const glow=shared.uniforms.rfWindowGlow.value,on=tierAtLeast(shared.quality.bloom,'medium');if(glow!==lastGlow||on!==lastOn){lastGlow=glow;lastOn=on;applyIntensity(shared);}},
    qualityChanged(){lastGlow=Number.NaN;},
    diagnostics:()=>{let windows=0,lamps=0;for(const item of registry(shared).values())if(item.role==='lamp')lamps++;else windows++;return {windowMaterials:windows,lampMaterials:lamps,glow:shared.uniforms.rfWindowGlow.value};},
    dispose(){registries.delete(shared);}
  };
}
