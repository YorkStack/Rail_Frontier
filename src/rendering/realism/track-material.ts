// Owner C. Technique 2, track part: the materials of the permanent way.
//
// Every edge of a scene shares one set of materials. The flat set is the image from before
// the realism work (tier low, Node tests, tools). The detailed set shades one merged mesh
// per edge (ballast and both rails) plus instanced sleepers; see ../track-mesh.ts for the
// geometry and attributes.
//
// Distance: `rtPx`, the metres one pixel covers at a vertex, drives everything. Sleepers and
// rails fold away before they turn into sparkle, and the ballast never gets narrower than
// RIBBON_MIN_PIXELS on screen, with a dark edge, so the network stays readable at regional zoom.
import * as THREE from 'three';
import {tierAtLeast} from '../graphics-quality.js';
import {terrainDetailUniforms} from './terrain-detail.js';
import type {RealismShared} from './shared.js';

export interface TrackMaterials {rail:THREE.Material;ballast:THREE.Material;sleeper:THREE.Material;bridge:THREE.Material}
export interface DetailedTrackMaterials {way:THREE.Material;sleeper:THREE.Material;bridge:THREE.Material}

/** Half width of the ballast bed at its toe, metres. */
export const BALLAST_HALF_WIDTH=2.65;
const RIBBON_MIN_PIXELS='3.6';

interface TrackMaterialSet {flat?:TrackMaterials;detailed?:DetailedTrackMaterials}
const sets=new WeakMap<RealismShared,TrackMaterialSet>();

export const detailedTrack=(shared?:RealismShared):shared is RealismShared=>shared!==undefined&&tierAtLeast(shared.quality.terrainDetail,'medium');

const flatMaterials=():TrackMaterials=>({
  rail:new THREE.MeshStandardMaterial({color:'#647474',roughness:.5,metalness:.65}),
  ballast:new THREE.MeshStandardMaterial({color:'#827c6e',roughness:1}),
  sleeper:new THREE.MeshStandardMaterial({color:'#4e5145'}),
  bridge:new THREE.MeshStandardMaterial({color:'#3e534f',roughness:.8,metalness:.2})
});

/** FjordRenderer disposes all materials below the track group on every rebuild. Shared
 * materials ignore that call and are released once, in disposeTrackMaterials. */
function keep<T extends object>(materials:T):T {
  for(const material of Object.values(materials) as THREE.Material[])material.dispose=()=>{};
  return materials;
}

function setFor(shared:RealismShared):TrackMaterialSet {let set=sets.get(shared);if(!set){set={};sets.set(shared,set);}return set;}

/** Flat materials. Without `shared` each call returns fresh ones that the caller disposes. */
export function createTrackMaterials(shared?:RealismShared):TrackMaterials {
  if(!shared)return flatMaterials();
  return setFor(shared).flat??=keep(flatMaterials());
}

const VERTEX_PARS=`
attribute vec4 rtSide;
attribute vec2 rtBed;
uniform float rtPixelAngle;
varying vec2 vRtBed;
varying vec3 vRtWorld;
varying float vRtRail;
varying float vRtPx;
`;

// rtSide: xy = unit vector to the right (world XZ), z = distance from the own centre line, w = 1 on rails.
const WAY_BEGIN=`
vec3 transformed=position;
float rtDepth=max(1.0,-(viewMatrix*vec4(position,1.0)).z),rtPx=rtDepth*rtPixelAngle,rtPull=0.0;
vRtRail=rtSide.w;vRtPx=rtPx;vRtBed=rtBed;
if(rtSide.w>.5){
  // Rails keep about one pixel, then sink into the bed once they would merge.
  float grow=clamp(rtPx*1.1/.13,1.0,3.2);transformed.xz+=rtSide.xy*rtSide.z*(grow-1.0);
  transformed.y-=step(.42,rtPx)*2.0;
} else {
  float grow=max(1.0,${RIBBON_MIN_PIXELS}*rtPx*.5/${BALLAST_HALF_WIDTH.toFixed(2)});
  transformed.xz+=rtSide.xy*rtSide.z*(grow-1.0);transformed.y+=min(3.0,(grow-1.0)*.7);
  // A widened ribbon would cut into side slopes; move it toward the eye along the view ray.
  // The first metre keeps the line visible on bridge decks, which reach up to the railhead.
  rtPull=(1.3*smoothstep(.12,.40,rtPx)+min(13.0,(grow-1.0)*4.0))/rtDepth;
}
vRtWorld=transformed;
`;

const FRAGMENT_PARS=`
uniform sampler2D rtNoise;
uniform sampler2D rtRelief;
varying vec2 vRtBed;
varying vec3 vRtWorld;
varying float vRtRail;
varying float vRtPx;
`;

const WAY_COLOR=`
vec4 rtStone=texture2D(rtRelief,vRtWorld.xz/.55);
vec4 rtLarge=texture2D(rtNoise,vRtWorld.xz/23.0+.31),rtSmall=texture2D(rtNoise,vRtWorld.xz/3.1+.77);
float rtAcross=abs(vRtBed.x),rtRoughness=1.0,rtMetalness=0.0;vec3 rtBump=vec3(0.0);
if(vRtRail>.5){
  // vRtBed.x runs over the profile: 0 in the middle of the head, 1 at its edge, 2 at the foot.
  float head=1.0-smoothstep(.96,1.04,rtAcross),worn=1.0-smoothstep(.70,1.0,rtAcross);
  vec3 rust=mix(vec3(.070,.040,.024),vec3(.135,.072,.038),rtSmall.x);
  diffuseColor.rgb=mix(rust,mix(vec3(.20,.20,.20),vec3(.86,.88,.90),worn),head);
  rtRoughness=mix(.82,mix(.46,.24,worn),head);rtMetalness=head*.5;
} else {
  float gauge=1.0-smoothstep(1.15,1.55,rtAcross),toe=smoothstep(1.75,2.6,rtAcross+(rtSmall.x-.5)*.8);
  vec3 stone=mix(vec3(.215,.205,.190),vec3(.360,.345,.320),rtLarge.x*.6+rtStone.z*.4);
  stone*=(.50+.95*rtStone.z)*mix(1.0,rtStone.w,.5);
  // Brake dust and oil between the rails, grass creeping in from the toe.
  stone=mix(stone,vec3(.120,.082,.055)*(.6+.9*rtStone.z),gauge*(.34+.26*rtLarge.y));
  stone=mix(stone,vec3(.115,.120,.052)*(.5+rtSmall.y),toe*smoothstep(.38,.66,rtLarge.y*.5+rtSmall.y*.5)*.75);
  // Past the range of single sleepers the bed carries their average tone.
  float folded=smoothstep(.12,.42,vRtPx);
  stone=mix(stone,stone*vec3(.60,.57,.53),folded*(1.0-smoothstep(1.2,1.4,rtAcross)));
  float far=smoothstep(.5,2.2,vRtPx);
  vec3 ribbon=mix(vec3(.62,.555,.455),vec3(.045,.043,.036),smoothstep(1.55,1.95,rtAcross));
  diffuseColor.rgb=mix(stone,ribbon,far);
  rtBump=vec3(rtStone.x-.5,0.0,rtStone.y-.5)*1.9*(1.0-far);
}
`;

const WAY_NORMAL=`
#include <normal_fragment_maps>
normal=normalize(normal-(viewMatrix*vec4(rtBump,0.0)).xyz);
`;

const SLEEPER_BEGIN=`
vec3 transformed=position;
vec3 rtOrigin=instanceMatrix[3].xyz;
float rtDepth=max(1.0,-(viewMatrix*vec4(rtOrigin,1.0)).z);vRtPx=rtDepth*rtPixelAngle;
vec3 rtRandom=fract(sin(vec3(dot(rtOrigin.xz,vec2(12.99,78.23)),dot(rtOrigin.xz,vec2(39.35,11.14)),dot(rtOrigin.xz,vec2(73.16,52.24))))*vec3(437.58,221.31,983.27));
// Hand-laid: a few centimetres of offset, about one degree of skew, slightly uneven length.
transformed.x=transformed.x*(1.0+(rtRandom.z-.5)*.05)+(rtRandom.x-.5)*.07;transformed.z+=(rtRandom.y-.5)*.05+transformed.x*(rtRandom.z-.5)*.035;
transformed*=step(vRtPx,.46);
vRtLocal=position;vRtRandom=rtRandom;
`;

const SLEEPER_COLOR=`
vec4 rtGrain=texture2D(rtNoise,vec2(vRtLocal.x*.11+vRtRandom.x*7.0,vRtLocal.z*1.9+vRtRandom.y*5.0)),rtLarge=texture2D(rtNoise,vRtLocal.xz*.21+vRtRandom.zx*3.0);
vec3 rtWood=mix(vec3(.075,.055,.040),vec3(.215,.180,.145),clamp(vRtRandom.x*.65+rtGrain.x*.5-.1,0.0,1.0));
rtWood*=(.62+.76*rtGrain.y)*mix(1.0,.62,smoothstep(.62,.80,rtLarge.x));
// Rust from the rail seats and a dark end grain.
rtWood=mix(rtWood,vec3(.105,.055,.030),.55*(1.0-smoothstep(.10,.24,abs(abs(vRtLocal.x)-.7175))));
rtWood*=mix(1.0,.6,smoothstep(1.26,1.30,abs(vRtLocal.x)));
diffuseColor.rgb=rtWood;
`;

function detailedMaterials(shared:RealismShared):DetailedTrackMaterials {
  const uniforms=terrainDetailUniforms(shared);
  const way=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1,metalness:0});way.name='track-permanent-way';
  way.customProgramCacheKey=()=>'rail-frontier-track-way-v1';
  way.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('void main() {',`${VERTEX_PARS}\nvoid main() {`).replace('#include <begin_vertex>',WAY_BEGIN)
      .replace('#include <project_vertex>','#include <project_vertex>\nmvPosition.xyz*=1.0-rtPull;gl_Position=projectionMatrix*mvPosition;');
    shader.fragmentShader=shader.fragmentShader.replace('void main() {',`${FRAGMENT_PARS}\nvoid main() {`).replace('#include <map_fragment>',WAY_COLOR)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=rtRoughness;').replace('#include <metalnessmap_fragment>','float metalnessFactor=rtMetalness;')
      .replace('#include <normal_fragment_maps>',WAY_NORMAL);
  };
  const sleeper=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.92,metalness:0});sleeper.name='track-sleeper';
  sleeper.customProgramCacheKey=()=>'rail-frontier-track-sleeper-v1';
  sleeper.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);const varyings='varying vec3 vRtLocal;\nvarying vec3 vRtRandom;\nvarying float vRtPx;\n';
    shader.vertexShader=shader.vertexShader.replace('void main() {',`uniform float rtPixelAngle;\n${varyings}\nvoid main() {`).replace('#include <begin_vertex>',SLEEPER_BEGIN);
    shader.fragmentShader=shader.fragmentShader.replace('void main() {',`uniform sampler2D rtNoise;\n${varyings}\nvoid main() {`).replace('#include <map_fragment>',SLEEPER_COLOR);
  };
  return {way,sleeper,bridge:createTrackMaterials(shared).bridge};
}

export function createDetailedTrackMaterials(shared:RealismShared):DetailedTrackMaterials {return setFor(shared).detailed??=keep(detailedMaterials(shared));}

/** Called once when the scene's realism pipeline is disposed. */
export function disposeTrackMaterials(shared:RealismShared):void {
  const set=sets.get(shared);if(!set)return;sets.delete(shared);
  for(const material of new Set<THREE.Material>([...Object.values(set.flat??{}),...Object.values(set.detailed??{})]))THREE.Material.prototype.dispose.call(material);
}
