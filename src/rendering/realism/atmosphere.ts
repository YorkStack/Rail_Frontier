// Owner A (atmosphere, post chain, bloom, emissive). Technique 9: sky, time of day and haze.
// Tier low keeps the classic midday sun, flat background and FogExp2 untouched.
// Tier medium adds the authored time of day, a gradient sky with sun disc and height haze
// (the haze itself is drawn by post-chain.ts from the uniforms set here). Tier high adds
// drifting clouds and warm in-scatter toward the sun.
import * as THREE from 'three';
import type {CampaignPresentation} from '../../content/presentation.js';
import type {BiomeDefinition} from '../../world/profiles.js';
import {tierAtLeast} from '../graphics-quality.js';
import type {AtmosphereSettings,RealismContext,RealismFrame,RealismShared,RealismTechnique} from './shared.js';

const LEGACY_SUN_OFFSET=Object.freeze({x:-1200,y:2600,z:1400});
const CLASSIC_FILL_INTENSITY=2.1;

/** Resolves the optional `presentation.atmosphere` block. Without one the result equals the
 * values the renderer used before the realism work. `scale` is terrain size / 4000 m. */
export function resolveAtmosphere(presentation:CampaignPresentation,profile:Readonly<BiomeDefinition>,scale:number):AtmosphereSettings {
  const authored=presentation.atmosphere,length=Math.hypot(LEGACY_SUN_OFFSET.x,LEGACY_SUN_OFFSET.y,LEGACY_SUN_OFFSET.z)*scale;
  let sunOffset={x:LEGACY_SUN_OFFSET.x*scale,y:LEGACY_SUN_OFFSET.y*scale,z:LEGACY_SUN_OFFSET.z*scale};
  if(authored){const azimuth=authored.sunAzimuthDeg*Math.PI/180,elevation=authored.sunElevationDeg*Math.PI/180,flat=Math.cos(elevation)*length;
    // Azimuth is the compass bearing of the sun: 0 = north (−Z), 90 = east (+X).
    sunOffset={x:Math.sin(azimuth)*flat,y:Math.sin(elevation)*length,z:-Math.cos(azimuth)*flat};}
  return Object.freeze({
    timeOfDay:authored?.timeOfDay??'day',sunOffset:Object.freeze(sunOffset),
    sunColor:authored?.sunColor??profile.lighting.sunColor,sunIntensity:authored?.sunIntensity??profile.lighting.sunIntensity,
    skyColor:authored?.skyColor??profile.lighting.skyColor,groundColor:authored?.groundColor??profile.lighting.groundColor,
    hazeColor:authored?.hazeColor??profile.palette.haze,hazeBaseM:authored?.hazeBaseM??0,hazeFalloffM:authored?.hazeFalloffM??400,windowGlow:authored?.windowGlow??0,
    zenithColor:authored?.zenithColor??profile.lighting.skyColor,distantGroundColor:authored?.distantGroundColor??null,horizonColor:authored?.horizonColor??authored?.hazeColor??profile.palette.haze,
    hazeDensity:authored?.hazeDensity??0,distanceFogScale:authored?.distanceFogScale??1,fillIntensity:authored?.fillIntensity??CLASSIC_FILL_INTENSITY,cloudCover:authored?.cloudCover??0
  });
}

/** Classic sun light offset from the camera target, used by FjordRenderer at construction.
 * The authored time of day is applied per frame by the atmosphere technique, so that tier
 * low and a missing atmosphere block both keep the previous image. */
export function sunOffsetFor(_presentation:CampaignPresentation,_profile:Readonly<BiomeDefinition>,scale:number):THREE.Vector3 {
  return new THREE.Vector3(LEGACY_SUN_OFFSET.x,LEGACY_SUN_OFFSET.y,LEGACY_SUN_OFFSET.z).multiplyScalar(scale);
}

const SKY_VERTEX=`varying vec3 vDirection;
void main(){vDirection=position;vec4 p=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.0);gl_Position=p.xyww;}`;
const SKY_FRAGMENT=`uniform vec3 zenith;uniform vec3 horizon;uniform vec3 below;uniform vec3 rfSunDirection;uniform vec3 rfSunColor;uniform float rfTime;uniform float cloudCover;uniform float detail;
varying vec3 vDirection;
float skyHash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float skyNoise(vec2 p){vec2 c=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(skyHash(c),skyHash(c+vec2(1,0)),f.x),mix(skyHash(c+vec2(0,1)),skyHash(c+vec2(1)),f.x),f.y);}
float skyFbm(vec2 p){float v=0.0,a=.5;for(int i=0;i<5;i++){v+=a*skyNoise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return v;}
void main(){
  vec3 dir=normalize(vDirection);float up=max(dir.y,0.0),sunAmount=max(dot(dir,rfSunDirection),0.0);
  // Gradient: pale warm band at the horizon, deeper blue overhead.
  vec3 color=mix(horizon,zenith,1.0-pow(1.0-up,9.0));
  vec3 sunTint=rfSunColor/max(max(rfSunColor.r,rfSunColor.g),max(rfSunColor.b,.001));
  // Wide warm glow near the sun, strongest close to the horizon.
  color+=sunTint*(pow(sunAmount,6.0)*.22+pow(sunAmount,48.0)*.5)*(1.0-.55*up);
  if(detail>.5&&cloudCover>0.0&&dir.y>.004){
    vec2 plane=dir.xz/(dir.y+.07)*.55+vec2(rfTime*.0035,rfTime*.0012);
    float shape=skyFbm(plane),wisps=skyFbm(plane*2.7+shape*1.4-rfTime*.002);
    float cover=smoothstep(1.0-cloudCover,1.0-cloudCover+.34,shape*.72+wisps*.28)*smoothstep(.004,.06,dir.y);
    vec3 lit=mix(vec3(.80,.82,.86)*(horizon*.55+zenith*.6),vec3(1.0)+sunTint*1.1*pow(sunAmount,3.0),.42+.5*wisps);
    color=mix(color,lit,cover*.82);
  }
  // Sun disc, bright enough to bloom.
  color+=sunTint*smoothstep(.99965,.99985,sunAmount)*14.0;
  // At the horizon fade into the fog colour so the far terrain edge has no seam.
  color=mix(horizon,color,smoothstep(-.02,.03,dir.y));
  // Looking down past the map edge: distant land and sea under haze, not a white void.
  color=mix(color,below,smoothstep(-.01,-.3,dir.y));
  gl_FragColor=vec4(color,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Applies sun, fill and fog for the chosen tier, owns the sky dome and publishes haze
 * parameters to `shared.uniforms`. The fullscreen haze pass lives in post-chain.ts. */
export function createAtmosphere(context:RealismContext,shared:RealismShared):RealismTechnique {
  const {scene,sun,camera,terrain,profile,content}=context,classicNear=camera.near,scale=Math.max(terrain.widthM,terrain.depthM)/4000,authored=shared.atmosphere,uniforms=shared.uniforms;
  const {atmosphere:authoredBlock,...plainPresentation}=content.presentation,classic=resolveAtmosphere(plainPresentation,profile,scale),hasAuthored=authoredBlock!==undefined;
  const fill=scene.children.find((child):child is THREE.HemisphereLight=>(child as THREE.HemisphereLight).isHemisphereLight===true)??null;
  const fog=scene.fog instanceof THREE.FogExp2?scene.fog:null,classicFogDensity=fog?.density??0,classicBackground=scene.background;
  const offset=new THREE.Vector3(),horizon=new THREE.Color();
  const skyUniforms={zenith:{value:new THREE.Color(authored.zenithColor)},horizon:{value:new THREE.Color(authored.horizonColor)},below:{value:authored.distantGroundColor?new THREE.Color(authored.distantGroundColor):new THREE.Color(authored.hazeColor).lerp(new THREE.Color(authored.zenithColor),.4).multiplyScalar(.62)},rfSunDirection:uniforms.rfSunDirection,rfSunColor:uniforms.rfSunColor,rfTime:uniforms.rfTime,cloudCover:{value:authored.cloudCover},detail:{value:0}};
  const sky=new THREE.Mesh(new THREE.IcosahedronGeometry(1,3),new THREE.ShaderMaterial({uniforms:skyUniforms,vertexShader:SKY_VERTEX,fragmentShader:SKY_FRAGMENT,side:THREE.BackSide,depthWrite:false,depthTest:true,fog:false}));
  sky.name='realism-sky-dome';sky.userData.noReflection=true;sky.frustumCulled=false;sky.renderOrder=1000;sky.matrixAutoUpdate=false;sky.visible=false;scene.add(sky);
  let active:AtmosphereSettings=classic,enabled=false;
  const apply=()=>{
    const tier=shared.quality.atmosphere;enabled=hasAuthored&&tierAtLeast(tier,'medium');active=enabled?authored:classic;
    sun.color.set(active.sunColor);sun.intensity=active.sunIntensity;
    if(fill){fill.color.set(active.skyColor);fill.groundColor.set(active.groundColor);fill.intensity=active.fillIntensity;}
    horizon.set(enabled?active.horizonColor:classic.hazeColor);
    if(fog){fog.color.copy(horizon);fog.density=classicFogDensity*active.distanceFogScale;}
    // The background colour stays as the clear colour behind the dome.
    scene.background=enabled?horizon.clone():classicBackground;
    // Near plane 2 m instead of 0.5 m above tier low: the camera never comes closer than 8 m
    // to terrain or 18 m to its target, and depth precision at regional distance improves
    // fourfold (less sea-bed flicker, steadier haze). Tier low keeps the classic value.
    camera.near=enabled?Math.max(classicNear,2):classicNear;camera.updateProjectionMatrix();
    sky.visible=enabled;skyUniforms.detail.value=tierAtLeast(tier,'high')?1:0;
    uniforms.rfHazeColor.value.set(active.hazeColor);uniforms.rfHazeBaseM.value=active.hazeBaseM;uniforms.rfHazeFalloffM.value=active.hazeFalloffM;
    uniforms.rfHazeDensity.value=enabled?active.hazeDensity:0;
    uniforms.rfSkyZenith.value.set(enabled?active.zenithColor:classic.skyColor);uniforms.rfSkyHorizon.value.copy(horizon);
    uniforms.rfWindowGlow.value=enabled?active.windowGlow:0;
  };
  apply();
  return {
    qualityChanged:apply,
    update(frame:RealismFrame){
      // FjordRenderer has just placed the sun with the classic offset; move it to the active one.
      offset.set(active.sunOffset.x,active.sunOffset.y,active.sunOffset.z);sun.target.position.copy(frame.target);sun.position.copy(frame.target).add(offset);
    },
    diagnostics:()=>({timeOfDay:active.timeOfDay,sky:enabled,hazeDensity:uniforms.rfHazeDensity.value}),
    dispose(){scene.remove(sky);sky.geometry.dispose();sky.material.dispose();scene.background=classicBackground;camera.near=classicNear;camera.updateProjectionMatrix();}
  };
}
