// Owner B (water, reflection). Technique 7: planar reflection of the water surface.
//
// A second camera, mirrored at the water plane, draws a short list of objects into a half or
// quarter resolution target. Its near plane is replaced by the water plane (Lengyel's oblique
// clipping, the method three's Reflector addon uses), so nothing below the surface shows up.
// The Rhine falls 12 m over the map, therefore the plane is fitted to the terrain's own water
// levels instead of being assumed horizontal.
import * as THREE from 'three';
import type {GridTerrain} from '../../world/terrain.js';
import {tierAtLeast,type GraphicsTier} from '../graphics-quality.js';
import {UI_LAYER,type RealismContext,type RealismFrame,type RealismShared,type RealismTechnique} from './shared.js';
import {detailedWater,waterResources} from './water-material.js';
import {WATER_SURFACE_OFFSET_M,type WetTile} from './water-textures.js';
import {TERRAIN_REFLECTION_LAYER} from '../terrain-mesh.js';

export interface PlanarReflection extends RealismTechnique {
  /** Called every frame after all `update`s and before the main pass. Render the mirrored
   * scene into your own target and publish it through `shared.uniforms.rfReflectionMap`,
   * `rfReflectionMatrix` and `rfReflectionStrength`; set strength 0 when you skip the pass.
   * Contract with the pipeline:
   * - `renderer.info.autoReset` is false; do not call `info.reset()`. The pipeline measures
   *   the draw calls and triangles of this method (budget: 60 calls).
   * - Restore render target (null), `shadowMap.autoUpdate`, camera layers and any
   *   visibility you toggled before returning.
   * - Skip when `context.water().visible` is false or the tier is `off`/`low`. */
  render(frame:RealismFrame):void;
}

/** Only objects chosen for the current frame are on this layer. The main camera never sees it. */
const REFLECTION_LAYER=TERRAIN_REFLECTION_LAYER;
export interface ReflectionTier {scale:number;maxCalls:number;minPixels:number;samples:number}
/** Quarter resolution with terrain and buildings, or half resolution with everything that is
 * large enough on screen. `maxCalls` stays below the approved 60. Neither tier multisamples:
 * the waves bend every lookup, so smoothed edges in the mirror image cannot be told apart. */
export function reflectionTier(tier:GraphicsTier):ReflectionTier|null {
  return tier==='high'?{scale:.5,maxCalls:56,minPixels:5,samples:0}:tier==='medium'?{scale:.25,maxCalls:28,minPixels:10,samples:0}:null;
}
/** Camera height above the water at which the reflection starts to fade, and is gone. */
export const REFLECTION_FADE_M=[1800,3000] as const;

export const REFLECTION_OVERSCAN=.88;

export function waterPlane(terrain:GridTerrain):THREE.Plane|null {
  if(terrain.waterLevelM===null)return null;
  const level=(x:number,z:number)=>(terrain.sample(x,z).waterLevelM??0)+WATER_SURFACE_OFFSET_M,origin=level(0,0);
  return new THREE.Plane().setFromCoplanarPoints(new THREE.Vector3(0,origin,0),new THREE.Vector3(0,level(0,terrain.depthM),terrain.depthM),new THREE.Vector3(terrain.widthM,level(terrain.widthM,0),0));
}

const flipX=new THREE.Matrix4().makeScale(-1,1,1),bias=new THREE.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1),mirror=new THREE.Matrix4(),clip=new THREE.Vector4(),corner=new THREE.Vector4(),viewPlane=new THREE.Plane();
/** Points `virtual` at the mirror image of `camera` and writes the world → reflection UV matrix.
 * The extra X flip keeps the camera basis right-handed, so face culling still works. */
export function mirrorCamera(camera:THREE.PerspectiveCamera,plane:THREE.Plane,virtual:THREE.PerspectiveCamera,textureMatrix:THREE.Matrix4):void {
  const {x,y,z}=plane.normal,d=plane.constant;
  mirror.set(1-2*x*x,-2*x*y,-2*x*z,-2*x*d,-2*x*y,1-2*y*y,-2*y*z,-2*y*d,-2*x*z,-2*y*z,1-2*z*z,-2*z*d,0,0,0,1);
  virtual.matrixWorld.multiplyMatrices(mirror,camera.matrixWorld).multiply(flipX);virtual.matrixWorldInverse.copy(virtual.matrixWorld).invert();
  virtual.near=camera.near;virtual.far=camera.far;virtual.projectionMatrix.copy(camera.projectionMatrix);
  // Waves bend lookups past the screen edge; a slightly wider view has something to show there.
  virtual.projectionMatrix.elements[0]!*=REFLECTION_OVERSCAN;virtual.projectionMatrix.elements[5]!*=REFLECTION_OVERSCAN;
  textureMatrix.copy(bias).multiply(virtual.projectionMatrix).multiply(virtual.matrixWorldInverse);
  // Replace the near plane with the water plane, in view space.
  viewPlane.copy(plane).applyMatrix4(virtual.matrixWorldInverse);clip.set(viewPlane.normal.x,viewPlane.normal.y,viewPlane.normal.z,viewPlane.constant);
  const e=virtual.projectionMatrix.elements;
  corner.set((Math.sign(clip.x)+e[8]!)/e[0]!,(Math.sign(clip.y)+e[9]!)/e[5]!,-1,(1+e[10]!)/e[14]!);clip.multiplyScalar(2/clip.dot(corner));
  e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w;virtual.projectionMatrixInverse.copy(virtual.projectionMatrix).invert();
}

/** True when any open water can be on screen. */
export function waterInView(tiles:readonly WetTile[],frustum:THREE.Frustum,box=new THREE.Box3()):boolean {
  for(const tile of tiles){box.min.set(tile.minX,tile.level-2,tile.minZ);box.max.set(tile.maxX,tile.level+2,tile.maxZ);if(frustum.intersectsBox(box))return true;}
  return false;
}

/** Water closer than the first distance counts in full, beyond the second not at all: by then the haze has taken it. */
export const REFLECTION_WATER_RANGE_M=[6000,9000] as const;
/** Share of the screen that open water in line of sight must be able to cover before the pass runs, and the share from which the
 * reflection has full strength. Kept very small on purpose: far water without its mirror image turns pale, which shows even in a
 * sliver of fjord at the end of a valley. The pass is saved where the water lies behind a ridge. */
export const REFLECTION_MIN_COVERAGE=[.0004,.0012] as const;
const LINE_OF_SIGHT_STEPS=14,sightTargets=[[.5,.5],[.25,.25],[.75,.25],[.25,.75],[.75,.75]] as const;

/** Estimates how much of the screen open water in line of sight can cover, as a share of the screen (0…1, capped at the full-strength share).
 * A tile counts with its ground area foreshortened by the viewing angle; a tile behind a ridge does not count. `ground` returns the terrain
 * elevation; trees and buildings are ignored, so the estimate errs towards "visible". Stops as soon as the result can no longer change. */
export function reflectedWaterCoverage(tiles:readonly WetTile[],frustum:THREE.Frustum,eye:{x:number;y:number;z:number},focalPx:number,screenPx:number,ground:(x:number,z:number)=>number,box=new THREE.Box3()):number {
  const candidates:{tile:WetTile;px:number}[]=[];let possible=0;
  for(const tile of tiles){
    const height=eye.y-tile.level;if(height<=.1)continue;
    box.min.set(tile.minX,tile.level-2,tile.minZ);box.max.set(tile.maxX,tile.level+2,tile.maxZ);if(!frustum.intersectsBox(box))continue;
    const dx=Math.max(tile.minX-eye.x,0,eye.x-tile.maxX),dz=Math.max(tile.minZ-eye.z,0,eye.z-tile.maxZ),flat=Math.hypot(dx,dz),distance=Math.max(Math.hypot(flat,height),1);
    const weight=1-THREE.MathUtils.smoothstep(flat,REFLECTION_WATER_RANGE_M[0],REFLECTION_WATER_RANGE_M[1]);if(weight<=0)continue;
    const px=Math.min(screenPx,(tile.maxX-tile.minX)*(tile.maxZ-tile.minZ)*(height/distance)/(distance*distance)*focalPx*focalPx)*weight;
    candidates.push({tile,px});possible+=px;
  }
  const needed=REFLECTION_MIN_COVERAGE[0]*screenPx,full=REFLECTION_MIN_COVERAGE[1]*screenPx;if(possible<needed)return 0;
  candidates.sort((a,b)=>b.px-a.px);let seen=0;
  for(const {tile,px} of candidates){
    if(seen>=full||seen+possible<needed)break;possible-=px;
    for(const [u,v] of sightTargets){
      const x=tile.minX+(tile.maxX-tile.minX)*u,z=tile.minZ+(tile.maxZ-tile.minZ)*v;let clear=true;
      // The last tenth of the ray runs along the tile itself, whose box may hold a bit of shore.
      for(let step=1;step<LINE_OF_SIGHT_STEPS&&clear;step++){const t=step/LINE_OF_SIGHT_STEPS*.9;if(ground(eye.x+(x-eye.x)*t,eye.z+(z-eye.z)*t)>eye.y+(tile.level-eye.y)*t+1)clear=false;}
      if(clear){seen+=px;break;}
    }
  }
  return seen<needed?0:Math.min(seen,full)/screenPx;
}

interface Candidate {object:THREE.Object3D;calls:number;pixels:number}

export function createPlanarReflection(context:RealismContext,shared:RealismShared):PlanarReflection {
  const plane=waterPlane(context.terrain),virtual=new THREE.PerspectiveCamera(),frustum=new THREE.Frustum(),matrix=new THREE.Matrix4(),box=new THREE.Box3(),sphere=new THREE.Sphere(),clearColor=new THREE.Color(),tagged=new Set<THREE.Object3D>(),candidates:Candidate[]=[];
  virtual.matrixAutoUpdate=false;virtual.matrixWorldAutoUpdate=false;virtual.layers.set(REFLECTION_LAYER);
  let target:THREE.WebGLRenderTarget|null=null,width=1,height=1,active=false,reason='tier',planned=0;
  const {uniforms}=shared;

  const release=()=>{const lookup=waterResources(shared)?.reflectionDepth;if(lookup)lookup.value=null;target?.depthTexture?.dispose();target?.dispose();target=null;uniforms.rfReflectionMap.value=null;uniforms.rfReflectionStrength.value=0;};
  const untag=()=>{for(const object of tagged)object.layers.disable(REFLECTION_LAYER);tagged.clear();};
  const skip=(why:string)=>{active=false;reason=why;planned=0;uniforms.rfReflectionStrength.value=0;};

  /** Largest objects first until the call budget is used up. */
  const select=(settings:ReflectionTier)=>{
    const {scene,camera}=context,water=context.water(),landscape=context.landscape(),pixelScale=height*settings.scale/Math.tan(THREE.MathUtils.degToRad(camera.fov*.5)),eye=virtual.matrixWorld.elements;
    candidates.length=0;frustum.setFromProjectionMatrix(matrix.multiplyMatrices(virtual.projectionMatrix,virtual.matrixWorldInverse));
    const visit=(object:THREE.Object3D)=>{
      if(!object.visible||object.userData.noReflection===true)return;
      // The terrain is mirrored by its coarse stand-in, which lives on the reflection layer for good: one call, a quarter of the triangles.
      if(object.userData.terrainReflectionProxy===true){planned++;return;}
      if((object as THREE.Light).isLight){object.layers.enable(REFLECTION_LAYER);tagged.add(object);}
      else if(object!==water&&(object as THREE.Mesh).isMesh&&object.layers.isEnabled(0)&&!object.layers.isEnabled(UI_LAYER)&&object!==landscape){
        const mesh=object as THREE.Mesh,materials=Array.isArray(mesh.material)?mesh.material:[mesh.material],instanced=(mesh as THREE.InstancedMesh).isInstancedMesh?mesh as THREE.InstancedMesh:null;
        // Flat decals and glass cost calls and cannot be told apart in moving water.
        const wanted=((instanced===null||instanced.count>0)&&materials.some(material=>!material.transparent||(material as THREE.ShaderMaterial).isShaderMaterial));
        if(wanted){
          if(instanced){if(instanced.boundingSphere===null)instanced.computeBoundingSphere();sphere.copy(instanced.boundingSphere!);}else{if(mesh.geometry.boundingSphere===null)mesh.geometry.computeBoundingSphere();sphere.copy(mesh.geometry.boundingSphere!);}
          sphere.applyMatrix4(mesh.matrixWorld);
          if(!mesh.frustumCulled||frustum.intersectsSphere(sphere)){
            // An instance batch counts with the size of one instance next to the camera, not the whole forest.
            const distance=Math.max(1,Math.hypot(sphere.center.x-eye[12]!,sphere.center.y-eye[13]!,sphere.center.z-eye[14]!)-sphere.radius);
            const radius=instanced?instanceRadius(instanced):sphere.radius,pixels=radius/distance*pixelScale;
            if(pixels>=settings.minPixels)candidates.push({object,calls:Math.max(1,mesh.geometry.groups.length>1&&Array.isArray(mesh.material)?mesh.geometry.groups.length:1),pixels});
          }
        }
      }
      for(const child of object.children)visit(child);
    };
    planned=0;visit(scene);candidates.sort((a,b)=>b.pixels-a.pixels);
    for(const candidate of candidates){if(planned+candidate.calls>settings.maxCalls)continue;planned+=candidate.calls;candidate.object.layers.enable(REFLECTION_LAYER);tagged.add(candidate.object);}
  };

  return {
    resize(nextWidth,nextHeight,pixelRatio){width=Math.max(1,nextWidth*pixelRatio);height=Math.max(1,nextHeight*pixelRatio);},
    qualityChanged(quality){if(!tierAtLeast(quality.reflection,'medium')||!detailedWater(quality)){release();skip('tier');}},
    render(){
      const settings=reflectionTier(shared.quality.reflection);
      if(!settings||!plane||!detailedWater(shared.quality)){skip('tier');return;}
      if(!context.water().visible){skip('hidden');return;}
      // Lit materials bind a depth-compare sampler. Before the first main pass there is no shadow
      // map to put there and every draw would raise GL_INVALID_OPERATION.
      if(context.sun.castShadow&&context.renderer.shadowMap.enabled&&context.sun.shadow.map===null){skip('no-shadow-map-yet');return;}
      const {renderer,scene,camera}=context;camera.updateMatrixWorld();
      const above=plane.distanceToPoint(camera.position),fade=1-THREE.MathUtils.smoothstep(above,REFLECTION_FADE_M[0],REFLECTION_FADE_M[1]);
      if(above<=.1){skip('below-surface');return;}
      if(fade<=0){skip('altitude');return;}
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      const tiles=waterResources(shared)?.tiles??[];if(!waterInView(tiles,frustum,box)){skip('no-water-in-view');return;}
      // A pass costs about as much as a tenth to a quarter of the frame; do not run it for water behind a ridge or for a far sliver.
      const terrain=context.terrain,coverage=reflectedWaterCoverage(tiles,frustum,camera.position,height/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))),width*height,(x,z)=>terrain.sample(Math.min(terrain.widthM,Math.max(0,x)),Math.min(terrain.depthM,Math.max(0,z))).elevationM,box);
      if(coverage<=0){skip('water-hidden-or-small');return;}
      const presence=THREE.MathUtils.smoothstep(coverage,REFLECTION_MIN_COVERAGE[0],REFLECTION_MIN_COVERAGE[1]);

      const targetWidth=Math.max(1,Math.round(width*settings.scale)),targetHeight=Math.max(1,Math.round(height*settings.scale));
      if(target&&target.samples!==settings.samples)release();
      if(!target){target=new THREE.WebGLRenderTarget(targetWidth,targetHeight,{type:THREE.HalfFloatType,samples:settings.samples,depthBuffer:true,generateMipmaps:false});target.texture.name='water-reflection';target.depthTexture=new THREE.DepthTexture(targetWidth,targetHeight);target.depthTexture.name='water-reflection-depth';}
      else if(target.width!==targetWidth||target.height!==targetHeight)target.setSize(targetWidth,targetHeight);
      scene.updateMatrixWorld();mirrorCamera(camera,plane,virtual,uniforms.rfReflectionMatrix.value);select(settings);
      const water=waterResources(shared)!;water.reflectionInverse.value.multiplyMatrices(virtual.projectionMatrix,virtual.matrixWorldInverse).invert();water.reflectionDepth.value=null;

      const background=scene.background,sceneAutoUpdate=scene.matrixWorldAutoUpdate,shadowAutoUpdate=renderer.shadowMap.autoUpdate,previousTarget=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();renderer.getClearColor(clearColor);
      // The sky stays empty (alpha 0); the water shader fills it with its own sky model.
      scene.background=null;scene.matrixWorldAutoUpdate=false;renderer.shadowMap.autoUpdate=false;uniforms.rfReflectionMap.value=null;
      try {
        renderer.setRenderTarget(target);unbindFromSamplers(renderer,target);renderer.setClearColor(0x000000,0);renderer.state.buffers.depth.setMask(true);if(!renderer.autoClear)renderer.clear();renderer.render(scene,virtual);
      } finally {
        renderer.setClearColor(clearColor,alpha);renderer.setRenderTarget(previousTarget);renderer.shadowMap.autoUpdate=shadowAutoUpdate;scene.matrixWorldAutoUpdate=sceneAutoUpdate;scene.background=background;untag();
      }
      uniforms.rfReflectionMap.value=target.texture;water.reflectionDepth.value=target.depthTexture;uniforms.rfReflectionStrength.value=fade*presence;active=true;reason='rendered';
    },
    diagnostics:()=>({active,reason,width:target?.width??0,height:target?.height??0,plannedCalls:planned,renderTargets:target?1:0}),
    dispose(){untag();release();active=false;reason='disposed';}
  };
}

/** The water of the last frame left this target's colour and depth textures bound to texture units. A program of the mirrored scene
 * whose sampler points at such a unit and is not rebound for the draw (seen with the terrain noise sampler in the frames after a
 * change of graphics quality) then reads the texture it draws into: GL_INVALID_OPERATION, "Feedback loop formed between Framebuffer
 * and active Texture", once per draw call. Take the two textures off every unit first, through the renderer's own state cache. */
function unbindFromSamplers(renderer:THREE.WebGLRenderer,target:THREE.WebGLRenderTarget):void {
  const gl=renderer.getContext(),state=renderer.state,properties=renderer.properties,own=[target.texture,target.depthTexture].map(texture=>texture?(properties.get(texture) as {__webglTexture?:WebGLTexture}).__webglTexture:undefined).filter((texture):texture is WebGLTexture=>texture!==undefined);
  if(own.length===0)return;const active=gl.getParameter(gl.ACTIVE_TEXTURE) as number;
  for(let unit=0;unit<renderer.capabilities.maxTextures;unit++){state.activeTexture(gl.TEXTURE0+unit);if(own.includes(gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture))state.bindTexture(gl.TEXTURE_2D,null as unknown as WebGLTexture,gl.TEXTURE0+unit);}
  state.activeTexture(active);
}

const instanceScale=new THREE.Matrix4();
/** World radius of one instance, from the first matrix of the batch. */
function instanceRadius(mesh:THREE.InstancedMesh):number {
  if(mesh.geometry.boundingSphere===null)mesh.geometry.computeBoundingSphere();mesh.getMatrixAt(0,instanceScale);return mesh.geometry.boundingSphere!.radius*instanceScale.getMaxScaleOnAxis();
}
