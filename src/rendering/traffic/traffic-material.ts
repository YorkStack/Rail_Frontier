/* One draw per street vehicle model and level of detail.
 *
 * The artist delivers three meshes per model: body (textured), windows and lamp lenses. Here
 * they become one geometry and one material, so a model costs one draw call instead of three:
 * the vertex attribute `rfPart` says which part a vertex belongs to and carries its colour.
 *
 * The baked motion attributes of the works (`_rf_pivot`, `_rf_axis`, `_rf_anim`, `_rf_slew`)
 * are driven by the distance a vehicle has travelled, not by a clock (all rates are 0):
 *   wheels (kind 1)  angle = distance / radius, radius in `_rf_anim.z`
 *   legs   (kind 2)  angle = `_rf_anim.z` * sin(2π · distance / stride)
 *   slew             both halves of the articulated tram turn about the joint by ±half the bend
 *
 * PER INSTANCE
 *   rfTrafficA     x distance travelled, metres · y bend, radians · z fade 0..1 · w stride, metres (0 = no legs)
 *   rfTrafficTint  paint, as a factor on the body colour of the texture; applied where `_rf_tint` is 1
 *
 * A fading vehicle is drawn through a dither pattern, so it needs no transparency pass. */
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const KEY='rf-traffic-v1';
export interface TrafficUniforms {
  /** 1 = wheels and legs move, 0 = drawn as modelled (tier low, reduced motion). */
  readonly rfTrafficMotion:{value:number};
  /** x: emissive strength of windows, y: of lamp lenses. */
  readonly rfTrafficGlow:{value:THREE.Vector2};
}
export const createTrafficUniforms=():TrafficUniforms=>({rfTrafficMotion:{value:1},rfTrafficGlow:{value:new THREE.Vector2(0,0)}});

const MOTION=['_rf_pivot','_rf_axis','_rf_anim','_rf_slew','_rf_tint'] as const;
export interface TrafficModelGeometry {geometry:THREE.BufferGeometry;material:THREE.MeshStandardMaterial;triangles:number}
/** Merges the meshes of one loaded model level. Returns null when the level has no body mesh. */
export function mergeTrafficLevel(level:THREE.Object3D):TrafficModelGeometry|null {
  const parts:THREE.BufferGeometry[]=[];let body:THREE.MeshStandardMaterial|null=null;
  level.updateMatrixWorld(true);
  level.traverse(object=>{
    if(!(object instanceof THREE.Mesh)||Array.isArray(object.material))return;
    const material=object.material as THREE.MeshStandardMaterial,name=material.name,part=/lamp/i.test(name)?2:/glass/i.test(name)?1:0,geometry=(object.geometry as THREE.BufferGeometry).clone();
    geometry.applyMatrix4(object.matrixWorld);if(part===0&&!body)body=material;
    const count=geometry.getAttribute('position').count,colour=new Float32Array(count*4);
    for(let i=0;i<count;i++){colour[i*4]=material.color.r;colour[i*4+1]=material.color.g;colour[i*4+2]=material.color.b;colour[i*4+3]=part;}
    geometry.setAttribute('rfPart',new THREE.BufferAttribute(colour,4));
    // Every part needs the same attributes to be merged; a model without baked motion stands still.
    for(const key of MOTION)if(!geometry.getAttribute(key)){const size=key==='_rf_tint'?1:key==='_rf_anim'||key==='_rf_slew'?4:3;geometry.setAttribute(key,new THREE.BufferAttribute(new Float32Array(count*size),size));}
    if(!geometry.getAttribute('uv'))geometry.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(count*2),2));
    for(const key of Object.keys(geometry.attributes))if(!['position','normal','uv','rfPart',...MOTION].includes(key))geometry.deleteAttribute(key);
    parts.push(geometry);
  });
  if(!body||!parts.length){parts.forEach(part=>part.dispose());return null;}
  const geometry=mergeGeometries(parts,false);parts.forEach(part=>part.dispose());if(!geometry)return null;
  geometry.computeBoundingSphere();
  return {geometry,material:body,triangles:(geometry.index?.count??geometry.getAttribute('position').count)/3};
}

const VERTEX_PARS=`
attribute vec3 _rf_pivot;
attribute vec3 _rf_axis;
attribute vec4 _rf_anim;
attribute vec4 _rf_slew;
attribute float _rf_tint;
attribute vec4 rfPart;
#ifdef USE_INSTANCING
attribute vec4 rfTrafficA;
attribute vec3 rfTrafficTint;
#else
const vec4 rfTrafficA=vec4(0.0,0.0,1.0,0.0);
const vec3 rfTrafficTint=vec3(1.0);
#endif
uniform float rfTrafficMotion;
varying vec4 vRfPart;
varying vec3 vRfTint;
varying float vRfFade;
vec3 rfTrafficTurn(vec3 v,vec3 axis,float angle){float c=cos(angle),s=sin(angle);return v*c+cross(axis,v)*s+axis*dot(axis,v)*(1.0-c);}
void rfTrafficApply(inout vec3 p,inout vec3 n){
  float kind=_rf_anim.x,travelled=rfTrafficA.x*rfTrafficMotion;
  if(kind>.5&&kind<1.5){float a=travelled/max(_rf_anim.z,.05);p=_rf_pivot+rfTrafficTurn(p-_rf_pivot,_rf_axis,a);n=rfTrafficTurn(n,_rf_axis,a);}
  else if(kind>1.5&&kind<2.5&&rfTrafficA.w>0.0){float a=_rf_anim.z*sin(6.2831853*travelled/rfTrafficA.w);p=_rf_pivot+rfTrafficTurn(p-_rf_pivot,_rf_axis,a);n=rfTrafficTurn(n,_rf_axis,a);}
  // The two halves of an articulated tram turn about the joint, after their own motion.
  if(_rf_slew.w!=0.0){float a=_rf_slew.w*rfTrafficA.y;vec3 centre=vec3(_rf_slew.x,p.y,_rf_slew.y);p=centre+rfTrafficTurn(p-centre,vec3(0.0,1.0,0.0),a);n=rfTrafficTurn(n,vec3(0.0,1.0,0.0),a);}
}
`;
/** Exported for tests. A second call changes nothing. */
export function patchTrafficVertex(vertex:string):string {
  if(vertex.includes('rfTrafficApply'))return vertex;
  return vertex.replace('void main() {',`${VERTEX_PARS}\nvoid main() {\n\tvRfPart=rfPart;vRfTint=mix(vec3(1.0),rfTrafficTint,_rf_tint);vRfFade=rfTrafficA.z;`)
    .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n\tvec3 rfPosition=vec3(position);rfTrafficApply(rfPosition,objectNormal);')
    .replace('#include <begin_vertex>','#include <begin_vertex>\n\ttransformed=rfPosition;');
}
/** Exported for tests. */
export function patchTrafficFragment(fragment:string):string {
  if(fragment.includes('vRfPart'))return fragment;
  return fragment.replace('void main() {',`varying vec4 vRfPart;\nvarying vec3 vRfTint;\nvarying float vRfFade;\nuniform vec2 rfTrafficGlow;\nvoid main() {
\tif(vRfFade<.995){float rfDither=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(rfDither>vRfFade)discard;}`)
    .replace('#include <map_fragment>','#include <map_fragment>\n\tdiffuseColor.rgb*=vRfTint;if(vRfPart.a>.5)diffuseColor.rgb=vRfPart.rgb;')
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n\tif(vRfPart.a>.5)roughnessFactor=.28;')
    .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n\tif(vRfPart.a>1.5)totalEmissiveRadiance+=vec3(1.0,.87,.58)*rfTrafficGlow.y;else if(vRfPart.a>.5)totalEmissiveRadiance+=vec3(1.0,.48,.13)*(rfTrafficGlow.x*.16);');
}

/** The one material of a model: the body material with its texture, plus motion, paint, parts and fading. */
export function createTrafficMaterial(body:THREE.MeshStandardMaterial,uniforms:TrafficUniforms):THREE.MeshStandardMaterial {
  const material=body.clone();material.name=`${body.name}:traffic`;material.emissive.set('#000000');material.emissiveIntensity=1;
  material.onBeforeCompile=shader=>{
    shader.uniforms.rfTrafficMotion=uniforms.rfTrafficMotion;shader.uniforms.rfTrafficGlow=uniforms.rfTrafficGlow;
    shader.vertexShader=patchTrafficVertex(shader.vertexShader);shader.fragmentShader=patchTrafficFragment(shader.fragmentShader);
  };
  material.customProgramCacheKey=()=>KEY;
  return material;
}
/** Shadow pass with the same motion and bend. Shared by every batch of one renderer. */
export function createTrafficDepthMaterial(uniforms:TrafficUniforms):THREE.MeshDepthMaterial {
  const material=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});material.name='rf-traffic-depth';
  material.onBeforeCompile=shader=>{
    shader.uniforms.rfTrafficMotion=uniforms.rfTrafficMotion;
    shader.vertexShader=shader.vertexShader.replace('void main() {',`${VERTEX_PARS}\nvoid main() {\n\tvRfPart=rfPart;vRfTint=vec3(1.0);vRfFade=rfTrafficA.z;`).replace('#include <begin_vertex>','#include <begin_vertex>\n\tvec3 rfNormal=vec3(0.0,1.0,0.0);rfTrafficApply(transformed,rfNormal);');
    shader.fragmentShader=shader.fragmentShader.replace('void main() {','varying float vRfFade;\nvoid main() {\n\tif(vRfFade<.5)discard;');
  };
  material.customProgramCacheKey=()=>`${KEY}-depth`;return material;
}
/** Paint of an instance: the alternative colour over the colour of the texture, both linear. */
export function paintFactor(colours:readonly string[],index:number,target=new THREE.Color()):THREE.Color {
  const base=new THREE.Color(colours[0]??'#ffffff'),wanted=new THREE.Color(colours[index]??colours[0]??'#ffffff');
  return target.setRGB(wanted.r/Math.max(base.r,1e-3),wanted.g/Math.max(base.g,1e-3),wanted.b/Math.max(base.b,1e-3));
}
