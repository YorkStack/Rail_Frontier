import * as THREE from 'three';
import type {GameState} from '../../domain/model.js';
import type {GridTerrain} from '../../world/terrain.js';
import type {BiomeDefinition} from '../../world/profiles.js';
import type {CampaignContent} from '../../content/registry.js';
import type {SettlementAccess} from '../../world/settlement-access.js';
import type {GraphicsQuality} from '../graphics-quality.js';

/** Scene objects drawn after fog and bloom (route previews, markers, overlays). */
export const UI_LAYER=1;

/** Resolved time of day and haze for one campaign presentation. Never saved. */
export interface AtmosphereSettings {
  readonly timeOfDay:'day'|'golden-hour'|'dusk';
  /** Offset from the camera target to the sun light, metres, already scaled to the map. */
  readonly sunOffset:Readonly<{x:number;y:number;z:number}>;
  readonly sunColor:string;readonly sunIntensity:number;
  readonly skyColor:string;readonly groundColor:string;readonly hazeColor:string;
  readonly hazeBaseM:number;readonly hazeFalloffM:number;
  /** 0 = unlit windows, 1 = full evening glow. */
  readonly windowGlow:number;
  readonly zenithColor:string;readonly horizonColor:string;
  /** Colour below the horizon past the map edge; null derives it from haze and zenith. */
  readonly distantGroundColor:string|null;
  /** Height haze per metre at hazeBaseM; 0 disables the haze pass contribution. */
  readonly hazeDensity:number;
  readonly distanceFogScale:number;readonly fillIntensity:number;readonly cloudCover:number;
}

/** What every technique may read from the renderer. Getters are live: the terrain mesh
 * and the water mesh are replaced when the player reshapes terrain. */
export interface RealismContext {
  readonly renderer:THREE.WebGLRenderer;
  readonly scene:THREE.Scene;
  readonly camera:THREE.PerspectiveCamera;
  readonly sun:THREE.DirectionalLight;
  readonly terrain:GridTerrain;
  readonly profile:Readonly<BiomeDefinition>;
  readonly content:CampaignContent;
  readonly landscape:()=>THREE.Mesh;
  readonly water:()=>THREE.Mesh;
  readonly controlsTarget:()=>THREE.Vector3;
}

/** Uniform objects shared by reference between all realism shaders. Put the object itself
 * into `shader.uniforms` / `ShaderMaterial.uniforms`; the pipeline or the owning technique
 * updates `.value`. Never replace an entry, only its value. */
export interface RealismUniforms {
  /** Visual animation time in seconds: wall-clock by default, simulation time in test mode. Pipeline. */
  readonly rfTime:{value:number};
  /** Work clock in seconds for machinery, cranes, signals and smoke: runs with the simulation,
   * at most at twice real time, and stands still while the game is paused. Written by
   * works/works-renderer.ts each frame; read through works/work-motion.ts. */
  readonly rfWorkTime:{value:number};
  /** Unit vector from the scene toward the sun, world space. Pipeline, each frame. */
  readonly rfSunDirection:{value:THREE.Vector3};
  /** Linear sun colour multiplied by intensity. Pipeline, each frame. */
  readonly rfSunColor:{value:THREE.Color};
  /** Haze colour and height profile. Initialised from AtmosphereSettings; atmosphere.ts may animate. */
  readonly rfHazeColor:{value:THREE.Color};
  readonly rfHazeBaseM:{value:number};
  readonly rfHazeFalloffM:{value:number};
  /** Sky gradient of the active tier, linear colour: straight up and at the horizon.
   * atmosphere.ts writes; water and other reflective shaders may mirror it. */
  readonly rfSkyZenith:{value:THREE.Color};
  readonly rfSkyHorizon:{value:THREE.Color};
  /** Extra haze strength, 0 = none. atmosphere.ts. */
  readonly rfHazeDensity:{value:number};
  /** Emissive scale for windows, 0..1. emissive.ts / atmosphere.ts. */
  readonly rfWindowGlow:{value:number};
  /** Planar reflection of the water plane. planar-reflection.ts writes, water-material.ts reads. */
  readonly rfReflectionMap:{value:THREE.Texture|null};
  readonly rfReflectionMatrix:{value:THREE.Matrix4};
  /** 0 while no valid reflection exists this frame. planar-reflection.ts. */
  readonly rfReflectionStrength:{value:number};
  /** Baked terrain self-shadow, R8, one texel per heightfield vertex. sun-shadows.ts writes, terrain-material.ts reads. */
  readonly rfTerrainShadowMask:{value:THREE.Texture|null};
  /** 0 while no mask exists. sun-shadows.ts. */
  readonly rfTerrainShadowStrength:{value:number};
  /** xy = world size of the terrain in metres, z = water level (or -1e6), w = cell size. Pipeline. */
  readonly rfWorld:{value:THREE.Vector4};
  /** Tier levels 0..3 (off, low, medium, high) per technique. Pipeline, on quality change. */
  readonly rfTierTerrain:{value:number};
  readonly rfTierWater:{value:number};
  readonly rfTierTranslucency:{value:number};
}

export interface RealismShared {
  /** Current quality. Replaced as a whole on change; read it when needed, do not cache. */
  quality:GraphicsQuality;
  readonly atmosphere:AtmosphereSettings;
  readonly uniforms:RealismUniforms;
  /** Called after `quality` changed. Returns an unsubscribe function. For materials that
   * have no technique object of their own (water, terrain, track). */
  subscribe(listener:(quality:GraphicsQuality)=>void):()=>void;
}

export interface RealismFrame {
  /** Visual animation time, see RealismPipeline.advanceClock. */
  readonly timeS:number;
  /** Wall-clock seconds since the previous rendered frame, clamped to 0.25. */
  readonly deltaS:number;
  /** Orbit target of the camera, world space. */
  readonly target:THREE.Vector3;
}

/** Lifecycle every technique object implements. All methods except dispose are optional.
 * The pipeline calls them in this order each frame: update → (reflection.render) → main. */
export interface RealismTechnique {
  /** Scene is complete (terrain, water, tracks exist). Called once. */
  sceneReady?():void;
  /** Called every frame before anything is drawn. */
  update?(frame:RealismFrame):void;
  /** Canvas size in CSS pixels and the renderer pixel ratio. */
  resize?(width:number,height:number,pixelRatio:number):void;
  /** Railway, roads or terrain changed. Rebuild exclusions, masks and baked textures. */
  worldChanged?(state:Readonly<GameState>,paths:SettlementAccess):void;
  qualityChanged?(quality:GraphicsQuality):void;
  /** Numbers merged into `RealismDiagnostics.techniques[name]`. */
  diagnostics?():Readonly<Record<string,number|boolean|string|null>>;
  /** Free every GPU resource this technique created, including render targets, DataTextures
   * and textures held only in ShaderMaterial uniforms. `disposeObject` does not find those. */
  dispose():void;
}
