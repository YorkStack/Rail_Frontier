// Owner A (atmosphere, post chain, bloom, emissive). Technique 9: height haze and time of day.
// Step-0 stub: today's sun, colours and FogExp2 are left exactly as the renderer set them.
import * as THREE from 'three';
import type {CampaignPresentation} from '../../content/presentation.js';
import type {BiomeDefinition} from '../../world/profiles.js';
import type {AtmosphereSettings,RealismContext,RealismShared,RealismTechnique} from './shared.js';

const LEGACY_SUN_OFFSET=Object.freeze({x:-1200,y:2600,z:1400});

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
    hazeColor:authored?.hazeColor??profile.palette.haze,hazeBaseM:authored?.hazeBaseM??0,hazeFalloffM:authored?.hazeFalloffM??400,windowGlow:authored?.windowGlow??0
  });
}

/** Sun light offset from the camera target. Called by FjordRenderer before the pipeline exists. */
export function sunOffsetFor(presentation:CampaignPresentation,profile:Readonly<BiomeDefinition>,scale:number):THREE.Vector3 {
  const {x,y,z}=resolveAtmosphere(presentation,profile,scale).sunOffset;return new THREE.Vector3(x,y,z);
}

/** Applies sun/sky colours and owns haze state. The fullscreen haze pass itself belongs in
 * post-chain.ts, which asks this technique for its settings through `shared`. */
export function createAtmosphere(_context:RealismContext,_shared:RealismShared):RealismTechnique {
  return {dispose(){}};
}
