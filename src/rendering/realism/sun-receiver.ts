// Owner D. Shader additions to the sun light of every lit material: the baked terrain shadow,
// a soft border for the real-time shadow map, and light shining through leaves and grass.
// They share one hook because two modules wrapping each other's hook each frame never settle.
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
const TRANSLUCENT_PARS=`
uniform float rfTierTranslucency;
vec3 rfTransmission(vec3 leaf,vec3 normal,vec3 view,vec3 light,vec3 open,vec3 shadowed){
  // Only green parts transmit: trunk and foliage share one texture on most trees.
  float green=smoothstep(.0,.035,leaf.g-max(leaf.r*.92,leaf.b));
  float toward=pow(saturate(dot(view,-light)*.5+.5),6.0),behind=saturate(-dot(normal,light)*.7+.3);
  float strength=rfTierTranslucency<1.5?0.0:rfTierTranslucency<2.5?.7:1.0;
  return RF_TRANSMISSION*strength*green*leaf*vec3(1.3,1.12,.5)*RECIPROCAL_PI*mix(shadowed,open,RF_OPEN);
}
`;
/** `crown`: a closed shell that shades its own back, so part of the light ignores the shadow
 * map. `distant-crown`: the same for LOD1, weaker, because 200 triangles leave no dark gaps
 * between the leaves. `blade`: grass, lit like the ground, glows only when looking toward the sun. */
export type Translucency='crown'|'distant-crown'|'blade';
const translucencyDefines:Readonly<Record<Translucency,string>>={
  crown:'#define RF_TRANSMISSION (behind*.28+toward*1.3*behind)\n#define RF_OPEN .45\n',
  'distant-crown':'#define RF_TRANSMISSION (behind*.12+toward*.55*behind)\n#define RF_OPEN .35\n',
  blade:'#define RF_TRANSMISSION (toward*1.1)\n#define RF_OPEN 0.0\n'
};
const LIGHT_INFO='getDirectionalLightInfo( directionalLight, directLight );';
const hooks=new WeakMap<THREE.Material,{hook:THREE.Material['onBeforeCompile'];wraps:number}>();
/** `Material.clone` copies userData, so clones of a tagged material stay translucent. */
export function markTranslucent(material:THREE.Material,kind:Translucency):void {material.userData.rfTranslucent=kind;}

/** Exported for tests: rewrites one lit fragment shader. A second call changes nothing. */
export function receiveTerrainShadow(fragment:string,translucent?:Translucency):string {
  // The terrain shader reads the baked mask itself; declaring the uniforms a second time would not compile.
  if(fragment.includes(MARKER)||fragment.includes('uniform sampler2D rfTerrainShadowMask')||!/\bvViewPosition\b|<lights_physical_pars_fragment>|<lights_lambert_pars_fragment>/.test(fragment))return fragment;
  const resolved=fragment.replace('#include <lights_fragment_begin>',THREE.ShaderChunk.lights_fragment_begin);
  if(!resolved.includes(LIGHT_INFO))return fragment;
  const lit=resolved
    .replace('void main() {',`${PARS}${translucent?translucencyDefines[translucent]+TRANSLUCENT_PARS:''}\nvoid main() {`)
    .replace(LIGHT_INFO,`${LIGHT_INFO}\n\t\tdirectLight.color*=rfSunVisibility(cameraPosition-vViewPosition*mat3(viewMatrix));${translucent?'\n\t\tvec3 rfOpenSun=directLight.color;':''}`)
    .replace(/(directLight\.color \*= )(\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*?: 1\.0);/,'$1mix($2,1.0,rfShadowFade(vDirectionalShadowCoord[ i ]));');
  if(!translucent)return lit;
  const sunLoop=lit.indexOf(LIGHT_INFO),call=lit.indexOf('RE_Direct(',sunLoop);
  return `${lit.slice(0,call)}reflectedLight.directDiffuse+=rfTransmission(diffuseColor.rgb,geometryNormal,geometryViewDir,directLight.direction,rfOpenSun,directLight.color);\n\t\t${lit.slice(call)}`;
}

function patch(material:THREE.Material,uniforms:RealismUniforms,wraps:number):void {
  const translucent=material.userData.rfTranslucent as Translucency|undefined,suffix=translucent?`${KEY_SUFFIX}-${translucent}`:KEY_SUFFIX;
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey,inheritedKey=key===THREE.Material.prototype.customProgramCacheKey;
  const hook:THREE.Material['onBeforeCompile']=function(this:THREE.Material,shader,renderer){
    compile.call(material,shader,renderer);
    shader.uniforms.rfTerrainShadowMask=uniforms.rfTerrainShadowMask;shader.uniforms.rfTerrainShadowStrength=uniforms.rfTerrainShadowStrength;shader.uniforms.rfWorld=uniforms.rfWorld;shader.uniforms.rfTierTranslucency=uniforms.rfTierTranslucency;
    shader.fragmentShader=receiveTerrainShadow(shader.fragmentShader,translucent);
  };
  material.onBeforeCompile=hook;hooks.set(material,{hook,wraps});
  material.customProgramCacheKey=()=>{const previous=inheritedKey?compile.toString():key.call(material);return previous.endsWith(suffix)?previous:previous+suffix;};
  material.needsUpdate=true;
}

/** Patches lit materials that appeared since the last call. Scenery, tracks and trains are
 * rebuilt and cloned all the time and `Material.clone` drops shader hooks, so this runs each
 * frame before anything is drawn. New materials are caught before their first compile.
 * It also re-wraps a material whose hook was replaced (tunnel portals on the terrain). */
export function patchSunReceivers(scene:THREE.Scene,uniforms:RealismUniforms):void {
  const visit=(material:THREE.Material)=>{
    if(!(material as THREE.MeshStandardMaterial).isMeshStandardMaterial)return;const known=hooks.get(material);
    // The cap stops a tug of war with any other code that also re-wraps hooks every frame.
    if(known&&(known.hook===material.onBeforeCompile||known.wraps>=8))return;patch(material,uniforms,(known?.wraps??0)+1);
  };
  scene.traverseVisible(object=>{const material=(object as THREE.Mesh).material as THREE.Material|THREE.Material[]|undefined;if(!material)return;if(Array.isArray(material))material.forEach(visit);else visit(material);});
}
