// Owner D. Lets every lit material receive the baked terrain shadow and fades the edge of
// the real-time shadow map.
import * as THREE from 'three';
import type {RealismUniforms} from './shared.js';

const MARKER='rfSunVisibility',KEY_SUFFIX='-rfsun1';
const PARS=`
uniform sampler2D rfTerrainShadowMask;
uniform float rfTerrainShadowStrength;
uniform vec4 rfWorld;
float rfSunVisibility(vec3 world){
  vec2 grid=world.xz/rfWorld.w,size=rfWorld.xy/rfWorld.w+1.0;
  return mix(1.0,texture2D(rfTerrainShadowMask,(grid+.5)/size).r,rfTerrainShadowStrength);
}
float rfShadowFade(vec4 coord){vec2 edge=abs(coord.xy/coord.w-.5);return smoothstep(.43,.495,max(edge.x,edge.y))*step(.0001,rfTerrainShadowStrength);}
`;
const LIGHT_INFO='getDirectionalLightInfo( directionalLight, directLight );';
const hooks=new WeakMap<THREE.Material,THREE.Material['onBeforeCompile']>();

/** Exported for tests: rewrites one lit fragment shader. A second call changes nothing. */
export function receiveTerrainShadow(fragment:string):string {
  if(fragment.includes(MARKER)||!/\bvViewPosition\b|<lights_physical_pars_fragment>|<lights_lambert_pars_fragment>/.test(fragment))return fragment;
  const resolved=fragment.replace('#include <lights_fragment_begin>',THREE.ShaderChunk.lights_fragment_begin);
  if(!resolved.includes(LIGHT_INFO))return fragment;
  return resolved
    .replace('void main() {',`${PARS}\nvoid main() {`)
    .replace(LIGHT_INFO,`${LIGHT_INFO}\n\t\tdirectLight.color*=rfSunVisibility(cameraPosition-vViewPosition*mat3(viewMatrix));`)
    .replace(/(directLight\.color \*= )(\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*?: 1\.0);/,'$1mix($2,1.0,rfShadowFade(vDirectionalShadowCoord[ i ]));');
}

function patch(material:THREE.Material,uniforms:RealismUniforms):void {
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey,inheritedKey=key===THREE.Material.prototype.customProgramCacheKey;
  const hook:THREE.Material['onBeforeCompile']=function(this:THREE.Material,shader,renderer){
    compile.call(material,shader,renderer);
    shader.uniforms.rfTerrainShadowMask=uniforms.rfTerrainShadowMask;shader.uniforms.rfTerrainShadowStrength=uniforms.rfTerrainShadowStrength;shader.uniforms.rfWorld=uniforms.rfWorld;
    shader.fragmentShader=receiveTerrainShadow(shader.fragmentShader);
  };
  material.onBeforeCompile=hook;hooks.set(material,hook);
  material.customProgramCacheKey=()=>{const previous=inheritedKey?compile.toString():key.call(material);return previous.endsWith(KEY_SUFFIX)?previous:previous+KEY_SUFFIX;};
  material.needsUpdate=true;
}

/** Patches lit materials that appeared since the last call. Scenery, tracks and trains are
 * rebuilt and cloned all the time and `Material.clone` drops shader hooks, so this runs each
 * frame before anything is drawn. New materials are caught before their first compile.
 * It also re-wraps a material whose hook was replaced (tunnel portals on the terrain). */
export function patchSunReceivers(scene:THREE.Scene,uniforms:RealismUniforms):void {
  const visit=(material:THREE.Material)=>{if((material as THREE.MeshStandardMaterial).isMeshStandardMaterial&&hooks.get(material)!==material.onBeforeCompile)patch(material,uniforms);};
  scene.traverseVisible(object=>{const material=(object as THREE.Mesh).material as THREE.Material|THREE.Material[]|undefined;if(!material)return;if(Array.isArray(material))material.forEach(visit);else visit(material);});
}
