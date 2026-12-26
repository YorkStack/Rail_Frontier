/** One material for every street and path of all towns. The mesh carries distances to the road
 * edge; everything visible — worn edges, ruts, kerbs, pavements, lines — is drawn from them. */
import * as THREE from 'three';
import {ROAD_TILE_M,roadTextures} from './roads-textures.js';

const VERTEX=`
attribute vec4 rdField;
attribute vec4 rdRoad;
attribute vec4 rdSurface;
attribute vec4 rdFoot;
attribute vec4 rdTrim;
varying vec4 vRdField;
varying vec4 vRdRoad;
varying vec4 vRdSurface;
varying vec4 vRdFoot;
varying vec4 vRdTrim;
varying vec4 vRdWorld;
`;
const FRAGMENT=`
varying vec4 vRdField;
varying vec4 vRdRoad;
varying vec4 vRdSurface;
varying vec4 vRdFoot;
varying vec4 vRdTrim;
varying vec4 vRdWorld;
uniform sampler2DArray rdColour;
uniform sampler2DArray rdRelief;
uniform sampler2D rdNoise;
uniform vec3 rdSoil;
vec2 rdDx,rdDy;
struct RdGround {vec3 colour;float height;vec2 slope;float rough;};
void rdAdd(inout RdGround g,inout float total,float layer,float weight,vec2 p){
  if(weight<.01)return;
  vec4 a=textureGrad(rdColour,vec3(p,layer),rdDx,rdDy),b=textureGrad(rdRelief,vec3(p,layer),rdDx,rdDy);
  // The higher grain wins where two surfaces meet, so gravel lies in the joints of the setts.
  float w=weight*weight*(.25+a.a);
  g.colour+=a.rgb*w;g.height+=a.a*w;g.slope+=(b.xy*2.0-1.0)*w;g.rough+=b.z*w;total+=w;
}
RdGround rdMix(float earth,float gravel,float setts,float asphalt,float slabs,float brick,vec2 p){
  RdGround g=RdGround(vec3(0.0),0.0,vec2(0.0),0.0);float total=1e-4;
  rdAdd(g,total,0.0,earth,p);rdAdd(g,total,1.0,gravel,p);rdAdd(g,total,2.0,setts,p);rdAdd(g,total,3.0,asphalt,p);rdAdd(g,total,4.0,slabs,p);rdAdd(g,total,5.0,brick,p);
  g.colour/=total;g.height/=total;g.slope/=total;g.rough/=total;return g;
}
// Shares that sum to one. At the rim of a triangle a varying is extrapolated and may turn negative;
// divided by a sum near zero it would become a pixel bright enough to bloom.
vec4 rdShares(vec4 v){v=max(v,vec4(0.0));float sum=dot(v,vec4(1.0));return sum>1e-3?v/sum:vec4(1.0,0.0,0.0,0.0);}
// A band of half width w around 0, softened to the size of a pixel.
float rdLine(float d,float w,float px){return (1.0-smoothstep(w-px*.5,w+px*.6,abs(d)))*min(1.0,w*2.4/max(px,.001));}
`;
const COLOUR=`
vec2 rdP=vRdWorld.xz;float rdPx=vRdWorld.w;
rdDx=dFdx(rdP)/${ROAD_TILE_M.toFixed(1)};rdDy=dFdy(rdP)/${ROAD_TILE_M.toFixed(1)};
vec4 rdN1=texture2D(rdNoise,rdP/23.0),rdN2=texture2D(rdNoise,rdP/6.1+.37),rdN3=texture2D(rdNoise,rdP/1.7+.71);
float rdEdge=vRdField.x,rdPathEdge=vRdField.y,rdC=vRdField.z,rdS=vRdField.w,rdHalf=vRdRoad.x,rdOpen=smoothstep(1.2,3.2,vRdRoad.y),rdOuter=vRdRoad.z,rdPave=vRdRoad.w;
float rdMark=clamp(vRdTrim.x,0.0,2.0),rdRuts=clamp(vRdTrim.y,0.0,1.0),rdBrick=clamp(vRdTrim.z,0.0,1.0),rdAge=clamp(vRdTrim.w,0.0,2.0),rdDry=step(1.2,rdSoil.r);
vec4 rdW=rdShares(vRdSurface);
float rdLoose=rdW.x+rdW.y,rdFar=smoothstep(.05,.28,rdPx),rdKerbed=smoothstep(.35,.7,rdPave);
vec2 rdUv=rdP/${ROAD_TILE_M.toFixed(1)};

// Edges wander: loose roads by half a metre, paved ones crumble, kerbs hold the line.
float rdRagged=mix(.34,1.0,rdLoose)*(1.0-rdKerbed);
float rdRim=rdEdge+rdRagged*((rdN2.x-.5)*1.05+(rdN3.y-.5)*.62+(rdN3.w-.5)*.3)+.12*rdRagged;
float rdSoft=mix(.05,.24,rdLoose)*(1.0-.6*rdKerbed)+rdPx*.7;
float rdRoadMask=1.0-smoothstep(-rdSoft,rdSoft,rdRim);

RdGround rdRoadG=rdMix(rdW.x,rdW.y,rdW.z,rdW.w,0.0,0.0,rdUv);
vec3 rdCol=rdRoadG.colour;float rdRough=rdRoadG.rough;vec2 rdSlope=rdRoadG.slope*mix(1.0,.55,rdW.w);
rdCol=mix(rdCol,rdCol*rdSoil,rdW.x+rdW.y*.45);
rdCol*=.80+.40*rdN1.x;rdCol*=.90+.20*rdN2.z;
// Wheels run in two tracks; on wide earth streets they spread out into many.
float rdSway=(rdN1.y-.5)*.7,rdLane=abs(abs(rdC+rdSway)-.74);
vec4 rdStreak=texture2D(rdNoise,vec2(rdC*.21,rdS*.011)+.13);
float rdWide=smoothstep(2.4,3.6,rdHalf),rdTrack=mix(1.0-smoothstep(.10,.34,rdLane),smoothstep(.52,.70,rdStreak.x),rdWide)*rdRuts*rdOpen*step(rdEdge,.2);
float rdDamp=smoothstep(.50,.68,rdN2.y*.6+rdN1.z*.4);
rdCol*=1.0-rdTrack*(.26+.20*rdN3.x);
rdCol=mix(rdCol,vec3(dot(rdCol,vec3(.33)))*vec3(.92,.96,1.02),rdTrack*.3);
float rdPuddle=rdTrack*rdDamp*smoothstep(.45,.75,rdN3.z)*rdW.x*(1.0-rdDry);
rdCol=mix(rdCol,vec3(.040,.040,.038),rdPuddle*.8);rdRough=mix(rdRough,.16,rdPuddle);rdSlope*=1.0-rdPuddle;
// Grass keeps the strip between the wheels and creeps in from the side.
float rdGrass=(1.0-smoothstep(.16,.44,abs(rdC+rdSway)))*rdRuts*rdOpen*(1.0-rdWide)*smoothstep(.38,.60,rdN2.w*.6+rdN3.y*.4)*rdLoose*(1.0-rdDry);
// Setts: polished along the middle, earth and moss in the joints toward the side.
float rdMiddle=1.0-smoothstep(.25,.95,abs(rdC)/max(rdHalf,.5));
rdCol*=1.0+rdW.z*(rdMiddle*.16-.06);rdRough-=rdW.z*rdMiddle*.10;
rdCol=mix(rdCol,vec3(.075,.085,.040)*rdSoil,rdW.z*(1.0-rdRoadG.height)*smoothstep(.45,.85,rdN2.x+(1.0-rdMiddle)*.35)*.55*(1.0-rdFar));
if(rdW.w>.02){
  float first=1.0-smoothstep(.2,.8,rdAge),patched=smoothstep(.2,.8,rdAge)*(1.0-smoothstep(1.2,1.8,rdAge)),smoothAge=smoothstep(1.2,1.8,rdAge);
  vec3 tar=rdCol*mix(vec3(.62,.60,.58),vec3(1.0),smoothstep(.45,.62,rdN2.x));tar=mix(tar,vec3(.115,.105,.090),(1.0-smoothstep(.16,.5,abs(abs(rdC)-.8)))*.35);
  vec3 old=rdCol*(1.06+.16*rdN1.w);
  // Repairs: rectangles laid across the street, each with its own shade and a dark seam.
  vec2 cell=vec2(floor(rdS/4.7),floor(rdC/1.55)),rnd=fract(sin(vec2(dot(cell,vec2(12.9,78.2)),dot(cell,vec2(39.3,11.1))))*vec2(437.5,221.3));
  vec2 inCell=vec2(fract(rdS/4.7)-.5,fract(rdC/1.55)-.5),size=vec2(.2+.24*rnd.y,.36+.12*rnd.x);vec2 over=abs(inCell)-size;float gap=max(over.x*4.7,over.y*1.55)+(rdN3.x-.5)*.08;
  float hasPatch=step(.76,rnd.x)*rdOpen*(1.0-rdFar*.6),patchArea=1.0-smoothstep(-.02,.04,gap);
  old=mix(old,vec3(.047,.047,.049)*(.8+.5*rnd.y)*(.85+.3*rdN3.x),hasPatch*patchArea*.85);old*=1.0-hasPatch*.45*(1.0-smoothstep(.02,.06,abs(gap)));
  float crack=1.0-smoothstep(.0,.028+rdPx*.3,abs(rdN2.x-.5));old*=1.0-.42*crack*(1.0-rdFar)*smoothstep(.4,.6,rdN1.y);
  vec3 even=rdCol*.80;even=mix(even,vec3(dot(even,vec3(.33))),.5);even*=1.0-.12*(1.0-smoothstep(.2,.55,abs(abs(rdC)-.85*max(1.0,rdHalf*.5))));
  rdCol=mix(rdCol,tar*first+old*patched+even*smoothAge,rdW.w);
  if(rdMark>.05&&rdHalf>1.7){
    float paint=.45+.55*smoothstep(.30,.55,rdN3.x+rdN2.z*.35),two=smoothstep(1.2,1.8,rdMark),one=min(1.0,rdMark)*rdOpen;
    paint=mix(paint*.72,mix(paint,1.0,.6),two);
    float cycle=two*smoothstep(2.25,2.6,rdHalf),shift=cycle*.62,dash=smoothstep(.0,.05,fract(rdS/7.5))*(1.0-smoothstep(.42,.47,fract(rdS/7.5)));
    // Centre line, moved over where a cycle lane takes one side.
    float line=rdLine(rdC+shift,.065,rdPx)*dash;
    line=max(line,two*rdLine(rdC+rdHalf-.22,.045,rdPx));
    float lane=cycle*smoothstep(rdHalf-1.42,rdHalf-1.36,rdC)*(1.0-smoothstep(rdHalf-.16,rdHalf-.10,rdC));
    rdCol=mix(rdCol,vec3(.215,.062,.045)*(.8+.4*rdN2.x),lane*.82*rdOpen);
    line=max(line,cycle*rdLine(rdC-rdHalf+1.42,.06,rdPx));
    float bay=two*smoothstep(3.6,4.0,rdHalf);
    line=max(line,bay*max(rdLine((fract(rdS/5.6)-.5)*5.6,.05,rdPx)*step(rdC,-rdHalf+2.1),rdLine(rdC+rdHalf-2.1,.05,rdPx)));
    rdCol=mix(rdCol,vec3(.62,.61,.57),line*one*paint*(1.0-smoothstep(.0,.12,rdEdge)));
  }
}
// Dirt from the verge lies on every surface without a kerb.
float rdCreep=smoothstep(-.95,.05,rdRim+(rdN2.y-.5)*.8)*(1.0-rdKerbed)*(1.0-rdW.x);
rdCol=mix(rdCol,vec3(.112,.086,.055)*rdSoil*(.7+.6*rdN3.x),rdCreep*.72);
float rdAlpha=rdRoadMask*(1.0-rdGrass*.82);

// Pavement between kerb and garden.
float rdPaveMask=rdKerbed*(1.0-smoothstep(-.03-rdPx*.5,.05+rdPx*.5,rdOuter+(rdN3.x-.5)*.16))*smoothstep(-.02,.02+rdPx*.4,rdEdge);
if(rdPaveMask>.01){
  RdGround g=rdMix(0.0,0.0,0.0,0.0,1.0-rdBrick,rdBrick,rdUv);
  vec3 stone=g.colour*(.82+.30*rdN1.x);
  float kerb=1.0-smoothstep(.15,.17+rdPx*.6,rdEdge),joint=1.0-smoothstep(.012,.03+rdPx*.5,abs(fract(rdS*.95)-.5)*1.05);
  stone=mix(stone,vec3(.335,.325,.300)*(.82+.36*rdN3.y)*(1.0-joint*.45*(1.0-rdFar)),kerb);
  // Tactile strip behind the kerb of a modern street.
  stone=mix(stone,vec3(.46,.44,.38)*(.9+.1*rdN3.x),rdBrick*(1.0-smoothstep(.10,.12+rdPx,abs(rdEdge-.36)))*.75);
  stone=mix(stone,vec3(.085,.085,.045),smoothstep(-.28,.02,rdOuter+(rdN2.x-.5)*.3)*.55);
  rdCol=mix(rdCol,stone,rdPaveMask);rdRough=mix(rdRough,g.rough,rdPaveMask);rdSlope=mix(rdSlope,g.slope*(1.0-kerb),rdPaveMask);rdAlpha=max(rdAlpha,rdPaveMask);
}
// The gutter: a dark line where the kerb casts its shade and water stands.
rdCol*=1.0-rdKerbed*.45*(1.0-smoothstep(.05,.22+rdPx*.5,abs(rdEdge+.07)))*step(rdEdge,.03);

// Paths for walkers lie under the streets they lead to.
float rdPathMix=0.0;
if(rdPathEdge<.9){
  vec4 f=rdShares(vRdFoot);float loose=f.x+f.y;
  RdGround g=rdMix(f.x,f.y,0.0,0.0,f.z,f.w,rdUv*1.07+.21);
  float rim=rdPathEdge+((rdN2.x-.5)*.55+(rdN3.y-.5)*.50)*mix(.22,1.0,loose);
  float mask=1.0-smoothstep(-mix(.03,.26,loose)-rdPx*.5,mix(.03,.22,loose)+rdPx*.7,rim);
  vec3 way=g.colour*mix(vec3(1.0),rdSoil,f.x+f.y*.45)*(.82+.34*rdN1.x);
  way*=1.0-(1.0-smoothstep(.0,.35,-rdPathEdge))*.0;way=mix(way,way*.80,f.x*(1.0-smoothstep(-.6,-.1,rdPathEdge)));
  // Steeper ground gets log or stone steps.
  float steep=smoothstep(.985,.965,normalize(vRdNormal).y)*(1.0-smoothstep(.08,.2,rdPx)),tread=fract(rdS/.85);
  way*=1.0-steep*.55*(1.0-smoothstep(.0,.13,tread));way=mix(way,vec3(.23,.20,.155),steep*smoothstep(.13,.15,tread)*(1.0-smoothstep(.27,.30,tread))*.8);
  mask*=mix(1.0,.55+.45*smoothstep(.25,.55,rdN2.z*.5+rdN3.x*.5),f.x*.75);
  float total=rdAlpha+mask*(1.0-rdAlpha);rdPathMix=mask*(1.0-rdAlpha)/max(total,.001);
  rdCol=mix(rdCol,way,rdPathMix);rdRough=mix(rdRough,g.rough,rdPathMix);rdSlope=mix(rdSlope,g.slope,rdPathMix);rdAlpha=total;
}
// No discard: lighting takes derivatives after this, which are garbage next to a dropped pixel.
diffuseColor=vec4(max(rdCol,vec3(0.0)),clamp(rdAlpha,0.0,1.0));
`;
/** Soil colour of the region. Red above 1.2 marks dry country without puddles or grass. */
const soils={green:new THREE.Color().setRGB(.94,.96,1.0,THREE.NoColorSpace),desert:new THREE.Color().setRGB(1.56,1.12,.86,THREE.NoColorSpace)};
const cached=new Map<string,THREE.MeshStandardMaterial>();
/** Shared between rebuilds; `dispose` is a no-op because the renderer disposes the town group often. */
export function roadSurfaceMaterial(southwest:boolean):THREE.MeshStandardMaterial {
 const key=southwest?'desert':'green',known=cached.get(key);if(known)return known;
 const {colour,relief,noise}=roadTextures(),material=new THREE.MeshStandardMaterial({roughness:1,metalness:0,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
 material.name='town-roads-'+key;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{rdColour:{value:colour},rdRelief:{value:relief},rdNoise:{value:noise},rdSoil:{value:soils[key]}});
  shader.vertexShader=shader.vertexShader.replace('void main() {',`${VERTEX}varying vec3 vRdNormal;\nvoid main() {\nvRdField=rdField;vRdRoad=rdRoad;vRdSurface=rdSurface;vRdFoot=rdFoot;vRdTrim=rdTrim;vRdNormal=normal;`)
   // Flat ribbons far away sink into the coarse terrain triangles; move them toward the eye along the view ray.
   .replace('#include <project_vertex>','#include <project_vertex>\nfloat rdDepth=max(1.0,-mvPosition.z),rdPxV=rdDepth*2.0/(projectionMatrix[1][1]*900.0);vRdWorld=vec4((modelMatrix*vec4(transformed,1.0)).xyz,rdPxV);\nfloat rdPull=(.04+1.5*smoothstep(.10,.45,rdPxV)+min(12.0,max(0.0,rdPxV-.45)*9.0))/rdDepth;mvPosition.xyz*=1.0-min(rdPull,.02);gl_Position=projectionMatrix*mvPosition;');
  shader.fragmentShader=shader.fragmentShader.replace('void main() {',`${FRAGMENT}varying vec3 vRdNormal;\nvoid main() {`).replace('#include <map_fragment>',COLOUR)
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(rdRough,.12,1.0);')
   .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize(normal-(viewMatrix*vec4(rdSlope.x,0.0,rdSlope.y,0.0)).xyz*1.15*(1.0-smoothstep(.02,.12,rdPx)));');
 };
 material.customProgramCacheKey=()=>'rail-frontier-town-roads-v3';material.dispose=()=>{};
 cached.set(key,material);return material;
}
/** Frees programs and textures of a scene that closes. The next scene uploads them again. */
export function disposeRoadSurfaces():void {
 for(const material of cached.values())THREE.Material.prototype.dispose.call(material);cached.clear();
 const {colour,relief,noise}=roadTextures();colour.dispose();relief.dispose();noise.dispose();
}
