/* Realism pipeline: the single object FjordRenderer talks to for every realism technique.
 *
 * OWNERSHIP (edit only your own files; nobody edits this file or fjord-renderer.ts)
 *   A  atmosphere + post + bloom + emissive   atmosphere.ts, post-chain.ts, emissive.ts,
 *                                             ../../content/registry.ts (atmosphere values)
 *   B  water + reflection                     water-material.ts, planar-reflection.ts
 *   C  terrain detail + track materials       terrain-detail.ts, track-material.ts,
 *                                             ../terrain-material.ts, ../terrain-textures.ts,
 *                                             ../terrain-mesh.ts, ../track-mesh.ts
 *   D  shadows + ground cover + foliage       sun-shadows.ts, ground-cover.ts, foliage-material.ts,
 *                                             ../scenery-placement.ts, tools/blender/*,
 *                                             tools/validate-assets.ts, assets/runtime/packs/*
 *
 * HOW TO ADD YOUR TECHNIQUE
 *   1. Your module already exports its final entry points and the pipeline already calls
 *      them. Replace the stub bodies; keep the exported signatures.
 *   2. Return a RealismTechnique (shared.ts). Implement only the callbacks you need:
 *      sceneReady, update(frame), resize, worldChanged(state, paths), qualityChanged,
 *      diagnostics, dispose. Order per frame: every update → reflection.render → main pass
 *      (post chain when `active`, otherwise a direct render) → UI layer.
 *   3. Read your tier from `shared.quality.<technique>` on every use. Tier `low` must
 *      reproduce the pre-realism image; `off` exists for groundCover, reflection and bloom.
 *   4. Use the uniform objects in `shared.uniforms` by reference for anything two modules
 *      share (time, sun, haze, reflection, terrain shadow mask, tiers). Need a new shared
 *      value? Add it to your own module and export it; do not grow shared.ts casually.
 *   5. Every onBeforeCompile hook needs a customProgramCacheKey suffix and must chain the
 *      previous hook (see setTerrainPortalOpenings). Tier values go into uniforms, not keys.
 *   6. Dispose everything you create: render targets, DataTextures, textures that live only
 *      in ShaderMaterial uniforms, meshes you added to the scene. Never leave state on the
 *      shared WebGLRenderer after a call returns; two pipelines exist during a session switch.
 *   7. Console warnings fail the browser specs. Check with `?gfx=low|medium|high` and read
 *      `window.__railProbe.graphics()` for call and triangle subtotals.
 */
import * as THREE from 'three';
import type {GameState} from '../../domain/model.js';
import {createRoads} from './road-technique.js';
import type {SettlementAccess} from '../../world/settlement-access.js';
import {tierLevel,type GraphicsQuality} from '../graphics-quality.js';
import {UI_LAYER,type RealismContext,type RealismFrame,type RealismShared,type RealismTechnique,type RealismUniforms} from './shared.js';
import {createAtmosphere,resolveAtmosphere} from './atmosphere.js';
import {createPostChain,type PostChain} from './post-chain.js';
import {createEmissive,applyEmissive,prepareEmissiveMeshes} from './emissive.js';
import {createFoliage,prepareFoliageMaterial,type RealismAsset} from './foliage-material.js';
import {createSunShadows} from './sun-shadows.js';
import {createGroundCover} from './ground-cover.js';
import {createPlanarReflection,type PlanarReflection} from './planar-reflection.js';
import {createWaterTechnique} from './water-material.js';
import {createTerrainDetail} from './terrain-detail.js';
import {timed} from '../../application/startup-timing.js';

export {UI_LAYER} from './shared.js';
export type {RealismShared} from './shared.js';

export interface RealismDiagnostics {
  quality:GraphicsQuality;
  /** Draw calls of the last frame. `main` (the view itself) is held to 300, `reflection` to 60, `post` to 20. `shadowAndMain` = `main` + `shadow`. */
  calls:{shadowAndMain:number;main:number;shadow:number;reflection:number;post:number;ui:number;total:number};
  /** `main` excludes the shadow-map pass, which is reported as `shadow`. */
  triangles:{main:number;shadow:number;reflection:number;total:number};
  composerActive:boolean;
  shadowMapSize:number;shadowRadiusM:number;
  /** GPU time of the last measured frame, or null when EXT_disjoint_timer_query_webgl2 is unavailable. */
  gpuMs:number|null;
  /** The most recent GPU timer results (up to 64 frames), oldest first. One reading says little; take the median. */
  gpuSamplesMs:number[];
  techniques:Record<string,Readonly<Record<string,number|boolean|string|null>>>;
}

/** Puts route previews, markers and overlays on the layer drawn after fog and bloom.
 * Call it on the finished group, just before adding it to the scene. */
export function markUiLayer<T extends THREE.Object3D>(object:T):T {object.traverse(child=>child.layers.set(UI_LAYER));return object;}

const TIME_ELAPSED_EXT=0x88BF,GPU_DISJOINT_EXT=0x8FBB;

/** `wall`: water, clouds and other visual animation run on wall-clock time, also while the
 * simulation is paused (the whole guided building phase). `simulation`: visual time equals
 * simulation time, which makes paused frames reproducible for tests (`?visual-clock=sim`). */
export type VisualClockMode='wall'|'simulation';
let visualClockMode:VisualClockMode='wall';
export function setVisualClockMode(mode:VisualClockMode):void {visualClockMode=mode;}
export function getVisualClockMode():VisualClockMode {return visualClockMode;}
const reducedMotion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;

export class RealismPipeline {
  readonly shared:RealismShared;
  private readonly listeners=new Set<(quality:GraphicsQuality)=>void>();
  private readonly techniques:[string,RealismTechnique][];
  private readonly post:PostChain;
  private readonly reflection:PlanarReflection;
  private readonly counts={shadowAndMain:0,shadow:0,reflection:0,post:0,ui:0,total:0,mainTriangles:0,shadowTriangles:0,reflectionTriangles:0,triangles:0};
  /** Draws issued inside the shadow-map pass since the frame began; the renderer's own counters do not separate them. */
  private readonly shadowPass={calls:0,triangles:0};
  private restoreShadowRender:(()=>void)|null=null;
  private lastWallMs=0;
  private visualTimeS=0;
  private deltaS=0;
  private ready=false;
  private disposed=false;
  private gpuMs:number|null=null;
  private readonly gpuSamples:number[]=[];
  private gpuQuery:WebGLQuery|null=null;
  private gpuQueryPending=false;
  private gpuQueryActive=false;
  private readonly timerExtension:unknown;

  constructor(private readonly context:RealismContext,quality:GraphicsQuality) {
    const {terrain,profile,content}=context,scale=Math.max(terrain.widthM,terrain.depthM)/4000,atmosphere=resolveAtmosphere(content.presentation,profile,scale);
    const uniforms:RealismUniforms={
      rfTime:{value:0},rfWorkTime:{value:0},rfSunDirection:{value:new THREE.Vector3(0,1,0)},rfSunColor:{value:new THREE.Color(1,1,1)},
      rfHazeColor:{value:new THREE.Color(atmosphere.hazeColor)},rfHazeBaseM:{value:atmosphere.hazeBaseM},rfHazeFalloffM:{value:atmosphere.hazeFalloffM},rfHazeDensity:{value:0},rfSkyZenith:{value:new THREE.Color(atmosphere.skyColor)},rfSkyHorizon:{value:new THREE.Color(atmosphere.hazeColor)},
      rfWindowGlow:{value:atmosphere.windowGlow},
      rfReflectionMap:{value:null},rfReflectionMatrix:{value:new THREE.Matrix4()},rfReflectionStrength:{value:0},
      rfTerrainShadowMask:{value:null},rfTerrainShadowStrength:{value:0},
      rfWorld:{value:new THREE.Vector4(terrain.widthM,terrain.depthM,terrain.waterLevelM??-1e6,terrain.cellM)},
      rfTierTerrain:{value:0},rfTierWater:{value:0},rfTierTranslucency:{value:0}
    };
    const listeners=this.listeners;
    this.shared={quality,atmosphere,uniforms,subscribe(listener){listeners.add(listener);return ()=>{listeners.delete(listener);};}};
    this.applyTiers();this.syncSun();
    context.camera.layers.enable(UI_LAYER);
    const shadowMap=context.renderer.shadowMap,renderShadows=shadowMap.render,info=context.renderer.info,shadowPass=this.shadowPass;
    shadowMap.render=function(...args:Parameters<typeof renderShadows>){const calls=info.render.calls,triangles=info.render.triangles;renderShadows.apply(this,args);shadowPass.calls+=info.render.calls-calls;shadowPass.triangles+=info.render.triangles-triangles;};
    this.restoreShadowRender=()=>{shadowMap.render=renderShadows;};
    this.post=createPostChain(context,this.shared);this.reflection=createPlanarReflection(context,this.shared);
    const create=(name:string,make:(context:RealismContext,shared:RealismShared)=>RealismTechnique):[string,RealismTechnique]=>[name,timed(`pipeline: ${name}`,()=>make(context,this.shared))];
    // Order matters for update(): atmosphere may move the sun, shadows then fit to it.
    this.techniques=[
      create('atmosphere',createAtmosphere),create('shadows',createSunShadows),create('terrainDetail',createTerrainDetail),create('water',createWaterTechnique),
      create('foliage',createFoliage),create('emissive',createEmissive),create('groundCover',createGroundCover),create('roads',createRoads),['reflection',this.reflection],['post',this.post]
    ];
    this.timerExtension=context.renderer.capabilities.isWebGL2===false?null:context.renderer.getContext().getExtension('EXT_disjoint_timer_query_webgl2');
  }

  /** H4: once per loaded GLB level, before FjordRenderer merges meshes by material. */
  prepareAsset(group:THREE.Object3D,id:string,kind:RealismAsset['kind'],lod:number):void {
    const asset:RealismAsset={id,kind,lod};prepareEmissiveMeshes(group,asset,this.shared);
    const materials=new Set<THREE.Material>();group.traverse(object=>{if(object instanceof THREE.Mesh)for(const material of Array.isArray(object.material)?object.material:[object.material])materials.add(material);});
    for(const material of materials){prepareFoliageMaterial(material,asset,this.shared);applyEmissive(material,asset,this.shared);}
  }

  /** H3b: terrain, water and tracks exist. */
  sceneReady():void {this.ready=true;for(const [name,technique] of this.techniques)if(technique.sceneReady)timed(`ready: ${name}`,()=>technique.sceneReady!());}

  /** H6: railway, roads or terrain changed. Ignored until sceneReady(); FjordRenderer sends one
   * worldChanged right after sceneReady so every technique starts with current data. */
  worldChanged(state:Readonly<GameState>,paths:SettlementAccess):void {if(this.disposed||!this.ready)return;for(const [name,technique] of this.techniques)if(technique.worldChanged)timed(`world changed: ${name}`,()=>technique.worldChanged!(state,paths));}

  setQuality(quality:GraphicsQuality):void {
    if(this.disposed)return;this.shared.quality=quality;this.applyTiers();
    for(const [,technique] of this.techniques)technique.qualityChanged?.(quality);
    for(const listener of [...this.listeners])listener(quality);
  }

  /** H8 */
  resize(width:number,height:number,pixelRatio:number):void {if(this.disposed)return;for(const [,technique] of this.techniques)technique.resize?.(width,height,pixelRatio);}

  /** Call once per frame before `render()`. Returns the visual animation time in seconds,
   * which FjordRenderer also writes into the water and waterfall `time` uniforms.
   * Wall-clock by default so that water keeps moving while the simulation is paused; it
   * stands still for players who ask for reduced motion. A hidden tab produces no frames,
   * and the step is clamped to 0.25 s, so time does not jump after a pause. */
  advanceClock(simulationTimeS:number):number {
    const now=performance.now();this.deltaS=this.lastWallMs===0?0:Math.min(.25,Math.max(0,(now-this.lastWallMs)/1000));this.lastWallMs=now;
    if(visualClockMode==='simulation')this.visualTimeS=simulationTimeS;else if(!reducedMotion?.matches)this.visualTimeS+=this.deltaS;
    this.shared.uniforms.rfTime.value=this.visualTimeS;return this.visualTimeS;
  }

  /** H7: replaces the single `renderer.render(scene,camera)` call. */
  render():void {
    if(this.disposed)return;
    const {renderer,scene,camera}=this.context,info=renderer.info;
    const frame:RealismFrame={timeS:this.visualTimeS,deltaS:this.deltaS,target:this.context.controlsTarget()};
    for(const [,technique] of this.techniques)technique.update?.(frame);
    this.syncSun();
    // WebGLRenderer resets its counters on every render() call. With several passes per
    // frame that would report only the last one, so count across the whole frame here.
    const autoReset=info.autoReset;info.autoReset=false;info.reset();
    const counts=this.counts,shadowPass=this.shadowPass;let calls=0,triangles=0;shadowPass.calls=shadowPass.triangles=0;
    const lap=():[number,number]=>{const result:[number,number]=[info.render.calls-calls,info.render.triangles-triangles];calls=info.render.calls;triangles=info.render.triangles;return result;};
    this.beginGpuTimer();
    try {
      this.reflection.render(frame);[counts.reflection,counts.reflectionTriangles]=lap();
      // Shadow maps drawn for the reflection belong to the reflection; from here on they belong to the view.
      shadowPass.calls=shadowPass.triangles=0;
      if(this.post.active){
        camera.layers.disable(UI_LAYER);
        try {this.post.render(frame);} finally {camera.layers.enable(UI_LAYER);}
        const [postCalls,postTriangles]=lap();
        // Fullscreen passes cannot be told apart from scene draws by the renderer counters,
        // so the post chain reports how many it issued (one triangle each).
        const reported=this.post.diagnostics?.().fullscreenCalls;counts.post=Math.min(postCalls,typeof reported==='number'?reported:0);counts.shadowAndMain=postCalls-counts.post;counts.shadow=shadowPass.calls;counts.shadowTriangles=shadowPass.triangles;counts.mainTriangles=postTriangles-counts.post-shadowPass.triangles;
        this.renderUiLayer();[counts.ui]=lap();
      } else {
        renderer.render(scene,camera);[counts.shadowAndMain,counts.mainTriangles]=lap();counts.shadow=shadowPass.calls;counts.shadowTriangles=shadowPass.triangles;counts.mainTriangles-=shadowPass.triangles;counts.post=0;counts.ui=0;
      }
    } finally {
      this.endGpuTimer();
      counts.total=info.render.calls;counts.triangles=info.render.triangles;info.autoReset=autoReset;
    }
  }

  diagnostics():RealismDiagnostics {
    const counts=this.counts,shadow=this.context.sun.shadow,techniques:RealismDiagnostics['techniques']={};
    if(!this.disposed)for(const [name,technique] of this.techniques){const values=technique.diagnostics?.();if(values)techniques[name]=values;}
    return {
      quality:this.shared.quality,
      calls:{shadowAndMain:counts.shadowAndMain,main:counts.shadowAndMain-counts.shadow,shadow:counts.shadow,reflection:counts.reflection,post:counts.post,ui:counts.ui,total:counts.total},
      triangles:{main:counts.mainTriangles,shadow:counts.shadowTriangles,reflection:counts.reflectionTriangles,total:counts.triangles},
      composerActive:!this.disposed&&this.post.active,
      shadowMapSize:shadow.mapSize.x,shadowRadiusM:shadow.camera.right,
      gpuMs:this.gpuMs,gpuSamplesMs:[...this.gpuSamples],techniques
    };
  }

  /** H10: before FjordRenderer disposes the scene. */
  dispose():void {
    if(this.disposed)return;this.disposed=true;
    for(const [,technique] of [...this.techniques].reverse())technique.dispose();
    this.listeners.clear();this.restoreShadowRender?.();this.restoreShadowRender=null;
    const {renderer}=this.context,uniforms=this.shared.uniforms;uniforms.rfReflectionMap.value=null;uniforms.rfTerrainShadowMask.value=null;
    if(this.gpuQuery){const gl=renderer.getContext() as WebGL2RenderingContext;if(!gl.isContextLost())gl.deleteQuery(this.gpuQuery);this.gpuQuery=null;}
    renderer.setRenderTarget(null);
  }

  private applyTiers():void {
    const {quality,uniforms}=this.shared;uniforms.rfTierTerrain.value=tierLevel(quality.terrainDetail);uniforms.rfTierWater.value=tierLevel(quality.water);uniforms.rfTierTranslucency.value=tierLevel(quality.translucency);
  }

  private syncSun():void {
    const {sun}=this.context,uniforms=this.shared.uniforms;
    uniforms.rfSunDirection.value.copy(sun.position).sub(sun.target.position);if(uniforms.rfSunDirection.value.lengthSq()>0)uniforms.rfSunDirection.value.normalize();else uniforms.rfSunDirection.value.set(0,1,0);
    uniforms.rfSunColor.value.copy(sun.color).multiplyScalar(sun.intensity);
  }

  /** Draws UI_LAYER objects over the finished frame without clearing colour. */
  private renderUiLayer():void {
    const {renderer,scene,camera}=this.context,background=scene.background,autoClear=renderer.autoClear,shadowUpdate=renderer.shadowMap.autoUpdate,mask=camera.layers.mask;
    // Lights are filtered by camera layers too; keep lit previews lit.
    for(const child of scene.children)if((child as THREE.Light).isLight)child.layers.enable(UI_LAYER);
    scene.background=null;renderer.autoClear=false;renderer.shadowMap.autoUpdate=false;camera.layers.set(UI_LAYER);
    try {renderer.setRenderTarget(null);renderer.clearDepth();renderer.render(scene,camera);}
    finally {camera.layers.mask=mask;renderer.shadowMap.autoUpdate=shadowUpdate;renderer.autoClear=autoClear;scene.background=background;}
  }

  private beginGpuTimer():void {
    if(!this.timerExtension)return;const gl=this.context.renderer.getContext() as WebGL2RenderingContext;
    if(this.gpuQuery&&this.gpuQueryPending){
      if(!gl.getQueryParameter(this.gpuQuery,gl.QUERY_RESULT_AVAILABLE))return;
      if(!gl.getParameter(GPU_DISJOINT_EXT)){this.gpuMs=Number(gl.getQueryParameter(this.gpuQuery,gl.QUERY_RESULT))/1e6;this.gpuSamples.push(this.gpuMs);if(this.gpuSamples.length>64)this.gpuSamples.shift();}
      this.gpuQueryPending=false;
    }
    this.gpuQuery??=gl.createQuery();if(!this.gpuQuery)return;
    gl.beginQuery(TIME_ELAPSED_EXT,this.gpuQuery);this.gpuQueryActive=true;
  }
  private endGpuTimer():void {
    if(!this.gpuQueryActive)return;this.gpuQueryActive=false;
    const gl=this.context.renderer.getContext() as WebGL2RenderingContext;gl.endQuery(TIME_ELAPSED_EXT);this.gpuQueryPending=true;
  }
}
