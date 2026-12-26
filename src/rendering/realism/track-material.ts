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

/** Half width of the visible ribbon at regional zoom before it is widened, metres. */
const BALLAST_HALF_WIDTH=2.65;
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
attribute vec3 rtBed;
uniform float rtPixelAngle;
varying vec3 vRtBed;
varying vec3 vRtWorld;
varying float vRtRail;
varying float vRtPx;
`;

// rtSide: xy = unit vector to the right (world XZ), z = distance from the own centre line,
// w = 1 on rails, 0 on a bed on open ground, -1 on a bed on a bridge or in a tunnel.
const WAY_BEGIN=`
vec3 transformed=position;
float rtDepth=max(1.0,-(viewMatrix*vec4(position,1.0)).z),rtPx=rtDepth*rtPixelAngle,rtPull=0.0;
vRtRail=rtSide.w;vRtPx=rtPx;vRtBed=rtBed;
if(rtSide.w>.5){
  // Rails keep about one pixel, then sink into the bed once they would merge.
  float grow=clamp(rtPx*1.1/.104,1.0,4.0);transformed.xz+=rtSide.xy*rtSide.z*(grow-1.0);
  transformed.y-=step(.42,rtPx)*2.0;
} else {
  float grow=max(1.0,${RIBBON_MIN_PIXELS}*rtPx*.5/${BALLAST_HALF_WIDTH.toFixed(2)});
  transformed.xz+=rtSide.xy*rtSide.z*(grow-1.0);transformed.y+=min(3.0,(grow-1.0)*.7);
  // A widened ribbon would cut into side slopes; move it toward the eye along the view ray.
  // The first metre keeps the line visible on bridge decks, which reach up to the railhead.
  // The strip with stray stones lies on the grass; .06 m settles which of the two is in front.
  rtPull=(.06*step(2.0,abs(rtBed.x))+1.3*smoothstep(.12,.40,rtPx)+min(13.0,(grow-1.0)*4.0))/rtDepth;
}
vRtWorld=transformed;
`;

const STONE_PARS=`
uniform sampler2D rtNoise;
uniform sampler2D rtStones;
uniform vec3 rfSunDirection;
// xy: slope in world XZ, z: height, w: random number of the stone.
vec4 rtStoneLayer(vec2 p,vec2 turn,float sizeM,vec2 offset){
  mat2 m=mat2(turn.x,-turn.y,turn.y,turn.x);vec4 s=texture2D(rtStones,m*p/sizeM+offset);return vec4((s.xy*2.0-1.0)*m,s.zw);
}
// Two piles of different stone size pushed through each other: whichever is higher shows.
vec4 rtStonePile(vec2 p,float bias,out float lit){
  vec4 a=rtStoneLayer(p,vec2(.906,.423),2.10,vec2(.17,.43)),b=rtStoneLayer(p,vec2(-.326,.946),3.05,vec2(.61,.09));
  // The same piles a hand's breadth toward the sun: anything higher there throws its shadow here.
  vec2 toSun=rfSunDirection.xz/max(.35,rfSunDirection.y)*.030;
  float ha=rtStoneLayer(p+toSun,vec2(.906,.423),2.10,vec2(.17,.43)).z,hb=rtStoneLayer(p+toSun,vec2(-.326,.946),3.05,vec2(.61,.09)).z+bias;
  b.z+=bias;vec4 top=b.z>a.z?b:a;lit=1.0-smoothstep(.05,.34,max(ha,hb)-top.z);top.z=clamp(top.z,0.0,1.0);return top;
}
// Broken grey rock with brown and rusty pieces, and a few nearly white ones.
vec3 rtStoneColor(float id,vec4 tone){
  float pick=fract(id*7.31+.13),shade=.62+.76*fract(id*23.7);
  vec3 stone=pick<.50?vec3(.178,.176,.170):pick<.74?vec3(.225,.205,.176):pick<.90?vec3(.165,.120,.084):vec3(.345,.330,.300);
  return stone*shade*(.78+.44*tone.x);
}
`;

const FRAGMENT_PARS=`
varying vec3 vRtBed;
varying vec3 vRtWorld;
varying float vRtRail;
varying float vRtPx;
uniform vec3 rtTurf[3];
${STONE_PARS}
// The meadow of the terrain shader without its woods and fields, same noise at the same places.
vec3 rtTurfColor(vec2 p,vec2 dx,vec2 dy,out vec2 slope){
  mat2 mb=mat2(.454,-.891,.891,.454)/1270.0,mc=mat2(-.588,-.809,.809,-.588)/233.0,md=mat2(.978,.208,-.208,.978)/59.0,me=mat2(.743,-.669,.669,.743)/5.3;
  vec4 a=texture2D(rtNoise,mat2(.883,-.469,.469,.883)/6100.0*p+vec2(.13,.57)),b=textureGrad(rtNoise,mb*p+vec2(.71,.29),mb*dx,mb*dy),c=textureGrad(rtNoise,mc*p+vec2(.43,.83),mc*dx,mc*dy),d=textureGrad(rtNoise,md*p+vec2(.19,.37),md*dx,md*dy),e=textureGrad(rtNoise,me*p+vec2(.61,.07),me*dx,me*dy);
  vec3 turf=mix(rtTurf[0],rtTurf[1],smoothstep(.42,.72,b.x*.45+c.x*.35+a.y*.2)*.55);turf=mix(turf,rtTurf[2],smoothstep(.44,.70,b.y*.5+c.y*.3+d.x*.2)*.7);
  slope=(e.zw*2.0-1.0)*.4;return turf*(.76+.48*d.x)*(.82+.36*e.x)*(.86+.28*c.x)*(1.0+(e.z-e.w)*1.1);
}
`;

const WAY_COLOR=`
vec2 rtDx=dFdx(vRtWorld.xz),rtDy=dFdy(vRtWorld.xz);
vec4 rtLarge=texture2D(rtNoise,vRtWorld.xz/27.0+.31),rtPatch=texture2D(rtNoise,vRtWorld.xz/6.7+.12),rtSmall=texture2D(rtNoise,vRtWorld.xz/2.3+.77),rtGrit=texture2D(rtNoise,vRtWorld.xz/.47+.5);
float rtLit;vec4 rtStone=rtStonePile(vRtWorld.xz,(rtSmall.y-.5)*.5,rtLit);
float rtAcross=abs(vRtBed.x),rtRoughness=1.0,rtMetalness=0.0;vec3 rtBump=vec3(0.0);
if(vRtRail>.5){
  // vRtBed.x runs over the profile: 0 in the middle of the head, 1 at its edge, 2 at the foot.
  float head=1.0-smoothstep(.96,1.04,rtAcross),worn=1.0-smoothstep(.70,1.0,rtAcross);
  vec3 rust=mix(vec3(.070,.040,.024),vec3(.135,.072,.038),rtSmall.x);
  diffuseColor.rgb=mix(rust,mix(vec3(.20,.20,.20),vec3(.86,.88,.90),worn),head);
  rtRoughness=mix(.82,mix(.46,.24,worn),head);rtMetalness=head*.5;
} else {
  float natural=clamp(1.0+vRtRail,0.0,1.0),far=smoothstep(.5,2.2,vRtPx),blur=smoothstep(.022,.075,vRtPx);
  // The edge of the bed: stones become fewer over most of a metre, and where that begins
  // wanders. Whole stones are kept or dropped by their number. Once the numbers average out
  // in the mipmaps, grit noise takes over.
  float edge=2.10+(rtPatch.y-.5)*1.15+(rtSmall.x-.5)*.75;
  float density=mix(1.0,max(1.0-smoothstep(edge-.42,edge+.46,rtAcross),.13*(1.0-smoothstep(edge+.3,3.75,rtAcross))),natural);
  float choice=mix(rtStone.w,rtGrit.y,blur);
  density=mix(density,1.0-step(2.6,rtAcross),far);
  bool bare=choice>density+.004||(density<.6&&far<.5&&rtStone.z<.20*(1.0-blur));
  // Below the stones of an embankment lies turf, which frays out where it meets the meadow.
  if(bare&&(vRtBed.z<.02+rtGrit.y*.7||vRtPx>1.4))discard;
  vec3 tone=vec3(rtLarge.x,rtLarge.y,rtPatch.x);
  vec3 stone=rtStoneColor(rtStone.w,vec4(tone,1.0));
  // Single colours fade into their average, but stains and patches stay.
  stone=mix(stone,vec3(.192,.176,.152)*(.74+.52*rtPatch.x),smoothstep(.05,.16,vRtPx));
  // Rust next to the rails, then oil and brake dust as a dark lane between them.
  float seat=1.0-smoothstep(.06,.38,abs(rtAcross-.72)),lane=1.0-smoothstep(.10,.62,rtAcross+(rtPatch.y-.5)*.35);
  stone=mix(stone,stone*vec3(.95,.60,.40)+vec3(.018,.006,.001),seat*(.45+.45*rtSmall.y));
  stone*=1.0-lane*(.36+.34*rtPatch.x);
  // Earth has washed into the joints, more of it toward the toe.
  float toe=smoothstep(1.75,2.5,rtAcross+(rtSmall.y-.5)*.7)*natural;
  vec3 earth=mix(vec3(.052,.042,.031),vec3(.060,.066,.026),toe*.8);
  float gap=1.0-smoothstep(.10,.42+toe*.25,rtStone.z);
  stone=mix(stone,earth,gap*(1.0-blur*.7));
  // Moss: damp patches on the shoulders, now and then between the rails, always from the joints up.
  float moss=smoothstep(.47,.66,rtLarge.y*.40+rtPatch.y*.60+toe*.08)*(.30+.70*smoothstep(1.35,1.9,rtAcross))*natural*(1.0-far);
  float mossy=moss*smoothstep(.95,.25,rtStone.z-(rtGrit.x-.5)*.5);
  stone=mix(stone,mix(vec3(.070,.088,.024),vec3(.125,.140,.040),rtGrit.x),mossy*.85);
  stone*=mix(mix(.42,1.0,rtLit),.86,blur);
  // Contact shade beside each sleeper (laid every .7 m from the start of the edge) and rail.
  float toSleeper=abs(fract(vRtBed.y/.7+.5)-.5)*.7,near=1.0-smoothstep(.12,.42,vRtPx);
  stone*=1.0-near*.42*(1.0-smoothstep(.125,.215,toSleeper))*(1.0-smoothstep(1.28,1.40,rtAcross));
  stone*=1.0-near*.40*(1.0-smoothstep(.07,.17,abs(rtAcross-.7175)));
  // Past the range of single sleepers the bed carries their average tone.
  float folded=smoothstep(.12,.42,vRtPx);
  stone=mix(stone,stone*vec3(.72,.66,.60),folded*(1.0-smoothstep(1.2,1.4,rtAcross)));
  vec3 ribbon=mix(vec3(.62,.555,.455),vec3(.045,.043,.036),smoothstep(1.55,1.95,rtAcross));
  diffuseColor.rgb=mix(stone,ribbon,far);
  if(bare){vec2 slope;diffuseColor.rgb=rtTurfColor(vRtWorld.xz,rtDx,rtDy,slope);rtBump=vec3(slope.x,0.0,slope.y);}
  else rtBump=vec3(rtStone.x,0.0,rtStone.y)*1.75*(1.0-mossy*.6)*(1.0-gap*.5)*(1.0-far);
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
vRtLocal=position;vRtRandom=rtRandom;vRtWorldXz=(instanceMatrix*vec4(transformed,1.0)).xz;
`;

const SLEEPER_COLOR=`
vec4 rtGrain=texture2D(rtNoise,vec2(vRtLocal.x*.11+vRtRandom.x*7.0,vRtLocal.z*1.9+vRtRandom.y*5.0)),rtLarge=texture2D(rtNoise,vRtLocal.xz*.21+vRtRandom.zx*3.0);
vec3 rtWood=mix(vec3(.075,.055,.040),vec3(.215,.180,.145),clamp(vRtRandom.x*.65+rtGrain.x*.5-.1,0.0,1.0));
rtWood*=(.62+.76*rtGrain.y)*mix(1.0,.62,smoothstep(.62,.80,rtLarge.x));
// Rust from the rail seats and a dark end grain.
rtWood=mix(rtWood,vec3(.105,.055,.030),.55*(1.0-smoothstep(.10,.24,abs(abs(vRtLocal.x)-.7175))));
rtWood*=mix(1.0,.6,smoothstep(1.26,1.30,abs(vRtLocal.x)));
// Stones lie on the sleepers, many on the ends and few in the middle, and moss sits in the grain.
float rtLit;vec4 rtPile=rtStonePile(vRtWorldXz,0.0,rtLit),rtDamp=texture2D(rtNoise,vRtWorldXz/6.7+.12),rtSpot=texture2D(rtNoise,vRtWorldXz/.9);
float rtEnd=smoothstep(.92,1.28,abs(vRtLocal.x)),rtLying=step(rtPile.w,mix(.05,.42,rtEnd)*(.4+1.2*rtSpot.x))*step(.34,rtPile.z)*step(.05,vRtLocal.y)*(1.0-smoothstep(.03,.07,vRtPx));
rtWood=mix(rtWood,vec3(.075,.092,.030)*(.6+.8*rtSpot.y),smoothstep(.52,.72,rtDamp.y*.7+rtSpot.x*.3)*(.25+.55*rtEnd));
diffuseColor.rgb=mix(rtWood,rtStoneColor(rtPile.w,vec4(.5))*mix(.5,1.0,rtLit),rtLying);
vec3 rtBump=vec3(rtPile.x,0.0,rtPile.y)*1.75*rtLying;
`;

function detailedMaterials(shared:RealismShared):DetailedTrackMaterials {
  const uniforms=terrainDetailUniforms(shared);
  const way=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:1,metalness:0});way.name='track-permanent-way';
  way.customProgramCacheKey=()=>'rail-frontier-track-way-v2';
  way.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms,{rfSunDirection:shared.uniforms.rfSunDirection});
    shader.vertexShader=shader.vertexShader.replace('void main() {',`${VERTEX_PARS}\nvoid main() {`).replace('#include <begin_vertex>',WAY_BEGIN)
      .replace('#include <project_vertex>','#include <project_vertex>\nmvPosition.xyz*=1.0-rtPull;gl_Position=projectionMatrix*mvPosition;');
    shader.fragmentShader=shader.fragmentShader.replace('void main() {',`${FRAGMENT_PARS}\nvoid main() {`).replace('#include <map_fragment>',WAY_COLOR)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=rtRoughness;').replace('#include <metalnessmap_fragment>','float metalnessFactor=rtMetalness;')
      .replace('#include <normal_fragment_maps>',WAY_NORMAL);
  };
  const sleeper=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.92,metalness:0});sleeper.name='track-sleeper';
  sleeper.customProgramCacheKey=()=>'rail-frontier-track-sleeper-v2';
  sleeper.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms,{rfSunDirection:shared.uniforms.rfSunDirection});const varyings='varying vec3 vRtLocal;\nvarying vec3 vRtRandom;\nvarying float vRtPx;\nvarying vec2 vRtWorldXz;\n';
    shader.vertexShader=shader.vertexShader.replace('void main() {',`uniform float rtPixelAngle;\n${varyings}\nvoid main() {`).replace('#include <begin_vertex>',SLEEPER_BEGIN);
    shader.fragmentShader=shader.fragmentShader.replace('void main() {',`${varyings}\n${STONE_PARS}\nvoid main() {`).replace('#include <map_fragment>',SLEEPER_COLOR).replace('#include <normal_fragment_maps>',WAY_NORMAL);
  };
  return {way,sleeper,bridge:createTrackMaterials(shared).bridge};
}

export function createDetailedTrackMaterials(shared:RealismShared):DetailedTrackMaterials {return setFor(shared).detailed??=keep(detailedMaterials(shared));}

/** Called once when the scene's realism pipeline is disposed. */
export function disposeTrackMaterials(shared:RealismShared):void {
  const set=sets.get(shared);if(!set)return;sets.delete(shared);
  for(const material of new Set<THREE.Material>([...Object.values(set.flat??{}),...Object.values(set.detailed??{})]))THREE.Material.prototype.dispose.call(material);
}
