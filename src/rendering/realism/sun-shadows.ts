// Owner D. Technique 5: fitted, texel-snapped sun shadow and baked terrain shadow mask.
import * as THREE from 'three';
import type {GridTerrain} from '../../world/terrain.js';
import {tierLevel} from '../graphics-quality.js';
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';
import {EarthworkCaster,StandInCasters,type ShadowFit} from './shadow-casters.js';
import {patchSunReceivers} from './sun-receiver.js';
import {bakeTerrainShadowMask} from './terrain-shadow-mask.js';

const MIN_HALF_M=45,MAX_HALF_M=2600,SIZE_STEP=2**(1/3),EARTHWORK_HALF_M=700;
/** Width of the soft edge on the ground, metres. Converted to texels every frame. */
const PENUMBRA_M=.22;

/** Rounds a needed half width up to a geometric ladder. The current rung is kept while it is
 * less than two rungs too large, so slow zooming does not flip between two texel sizes. */
export function shadowHalfWidth(neededM:number,currentM:number):number {
  const clamped=Math.max(MIN_HALF_M,Math.min(MAX_HALF_M,neededM));
  if(currentM>=clamped&&currentM<clamped*SIZE_STEP*SIZE_STEP)return currentM;
  return Math.min(MAX_HALF_M,MIN_HALF_M*SIZE_STEP**Math.ceil(Math.log(clamped/MIN_HALF_M)/Math.log(SIZE_STEP)-1e-9));
}

/** Moves a point onto the texel grid of the shadow map. The grid is anchored at the world
 * origin, so an unchanged sun and size always hit the same texels. */
export function snapToTexels(point:THREE.Vector3,right:THREE.Vector3,up:THREE.Vector3,texelM:number):THREE.Vector3 {
  const x=point.dot(right),y=point.dot(up);
  return point.clone().addScaledVector(right,Math.round(x/texelM)*texelM-x).addScaledVector(up,Math.round(y/texelM)*texelM-y);
}

/** World points that the visible ground covers: screen rays marched against the heightfield. */
export function visibleGround(camera:THREE.PerspectiveCamera,target:THREE.Vector3,terrain:Pick<GridTerrain,'sample'|'widthM'|'depthM'>):THREE.Vector3[] {
  const distance=camera.position.distanceTo(target),limit=Math.min(3600,Math.max(130,distance*2.4)),points:THREE.Vector3[]=[],ray=new THREE.Vector3();
  for(const y of [-1,-.35,.3,.8])for(const x of [-1,0,1]){
    ray.set(x,y,.5).unproject(camera).sub(camera.position).normalize();
    let travelled=limit;
    for(let step=1;step<=18;step++){
      const along=limit*(step/18)**1.6,px=camera.position.x+ray.x*along,pz=camera.position.z+ray.z*along;
      const ground=px<0||pz<0||px>terrain.widthM||pz>terrain.depthM?target.y:terrain.sample(px,pz).elevationM;
      if(camera.position.y+ray.y*along<=ground){travelled=along;break;}
    }
    // Rays that miss the ground look at the horizon. Shadows end at the limit there.
    points.push(camera.position.clone().addScaledVector(ray,travelled));
  }
  return points;
}

/** `update` runs after FjordRenderer has moved `context.sun` to follow the camera target. This
 * technique keeps the direction and replaces position, target and shadow camera. */
export function createSunShadows(context:RealismContext,shared:RealismShared):RealismTechnique {
  const {sun,scene,camera,terrain,renderer}=context,{uniforms}=shared,shadow=sun.shadow;
  const classic={mapSize:shadow.mapSize.clone(),left:shadow.camera.left,right:shadow.camera.right,top:shadow.camera.top,bottom:shadow.camera.bottom,near:shadow.camera.near,far:shadow.camera.far,normalBias:shadow.normalBias,bias:shadow.bias,radius:shadow.radius};
  const standIns=new StandInCasters(scene),earthworks=new EarthworkCaster(terrain),casters=new THREE.Group();
  casters.name='shadow-only-casters';casters.visible=false;casters.userData.noReflection=true;casters.add(standIns.group,earthworks.mesh);
  const updateMatrices=shadow.updateMatrices;
  let active=false,halfM=0,maskTexture:THREE.DataTexture|null=null,maskSource:THREE.BufferGeometry|null=null,maskMs=0;
  const maskSun=new THREE.Vector3(),direction=new THREE.Vector3(),right=new THREE.Vector3(),up=new THREE.Vector3(),basis=new THREE.Matrix4(),origin=new THREE.Vector3(),worldUp=new THREE.Vector3(0,1,0);

  const setMapSize=(size:number)=>{
    const limited=Math.min(size,renderer.capabilities.maxTextureSize);if(shadow.mapSize.x===limited)return;
    shadow.mapSize.set(limited,limited);shadow.map?.dispose();shadow.map=null;
  };
  const activate=()=>{
    if(active)return;active=true;scene.add(casters);
    // WebGLRenderer collects main-pass objects first and calls this right before it walks the
    // scene for the shadow map. Showing the casters here keeps them out of every other pass;
    // `update` hides them again at the start of the next frame.
    shadow.updateMatrices=function(this:typeof shadow,...args:Parameters<typeof updateMatrices>){updateMatrices.apply(this,args);casters.visible=true;};
  };
  const deactivate=()=>{
    if(!active)return;active=false;halfM=0;shadow.updateMatrices=updateMatrices;casters.visible=false;scene.remove(casters);standIns.release();
    setMapSize(classic.mapSize.x);Object.assign(shadow.camera,{left:classic.left,right:classic.right,top:classic.top,bottom:classic.bottom,near:classic.near,far:classic.far});shadow.camera.updateProjectionMatrix();
    shadow.normalBias=classic.normalBias;shadow.bias=classic.bias;shadow.radius=classic.radius;uniforms.rfTerrainShadowStrength.value=0;
  };

  const bakeMask=()=>{
    const geometry=context.landscape().geometry;
    if(maskTexture&&geometry===maskSource&&maskSun.angleTo(direction)<.004)return;
    const started=performance.now(),{columns,rows,cellM}=terrain,position=geometry.getAttribute('position').array,water=terrain.waterLevelM??-Infinity,heights=new Float32Array(columns*rows);
    // The first columns × rows vertices of the terrain mesh are the heightfield itself.
    for(let i=0;i<heights.length;i++)heights[i]=Math.max(water,position[i*3+1]!);
    if(!maskTexture){maskTexture=new THREE.DataTexture(new Uint8Array(columns*rows),columns,rows,THREE.RedFormat);maskTexture.name='terrain-shadow-mask';maskTexture.minFilter=maskTexture.magFilter=THREE.LinearFilter;}
    bakeTerrainShadowMask({columns,rows,cellM,heights,sun:direction},maskTexture.image.data as Uint8Array<ArrayBuffer>);
    maskTexture.needsUpdate=true;maskSource=geometry;maskSun.copy(direction);uniforms.rfTerrainShadowMask.value=maskTexture;maskMs=performance.now()-started;
  };

  const fitToView=(target:THREE.Vector3):ShadowFit=>{
    basis.lookAt(direction,origin.set(0,0,0),worldUp);right.setFromMatrixColumn(basis,0);up.setFromMatrixColumn(basis,1);
    camera.updateMatrixWorld();
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(const point of visibleGround(camera,target,terrain)){const x=point.dot(right),y=point.dot(up);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
    // The receivers fade out over the last 7 % of the map; keep the visible ground inside.
    halfM=shadowHalfWidth(Math.max(maxX-minX,maxY-minY)*.5*1.1+6,halfM);
    const texelM=halfM*2/shadow.mapSize.x,center=target.clone();
    center.addScaledVector(right,(minX+maxX)/2-center.dot(right)).addScaledVector(up,(minY+maxY)/2-center.dot(up));
    return {center:snapToTexels(center,right,up,texelM),right,up,sun:direction,halfM};
  };

  return {
    update(frame){
      casters.visible=false;
      const tier=tierLevel(shared.quality.shadows);if(tier<2){deactivate();return;}
      activate();setMapSize(tier>=3?4096:2048);
      direction.copy(sun.position).sub(sun.target.position);if(direction.lengthSq()===0||direction.y<=0)return;direction.normalize();
      bakeMask();uniforms.rfTerrainShadowStrength.value=1;patchSunReceivers(scene,uniforms);
      const fit=fitToView(frame.target),texelM=halfM*2/shadow.mapSize.x,towardSunM=halfM*1.6+500,view=shadow.camera;
      sun.target.position.copy(fit.center);sun.position.copy(fit.center).addScaledVector(direction,towardSunM);sun.updateMatrixWorld();sun.target.updateMatrixWorld();
      view.left=view.bottom=-halfM;view.right=view.top=halfM;view.near=1;view.far=towardSunM+halfM*2+600;view.updateProjectionMatrix();
      shadow.radius=Math.max(1,Math.min(3.5,PENUMBRA_M/texelM));
      // The receiver moves along its normal by about the width of the filter kernel. Fitted
      // maps keep that to a few centimetres near the ground, so doors and trunks stay attached.
      shadow.normalBias=texelM*(.9+shadow.radius*.55);shadow.bias=-.00004;
      standIns.update(camera,fit);
      if(tier>=3)earthworks.update(context.landscape(),fit,EARTHWORK_HALF_M);else earthworks.mesh.visible=false;
    },
    diagnostics:()=>({active,halfWidthM:halfM,texelM:halfM*2/shadow.mapSize.x,normalBiasM:shadow.normalBias,standIns:standIns.instances,earthworksTriangles:earthworks.mesh.visible?earthworks.triangles:0,maskBakeMs:maskMs}),
    dispose(){
      deactivate();standIns.dispose();earthworks.dispose();maskTexture?.dispose();maskTexture=null;uniforms.rfTerrainShadowMask.value=null;
    }
  };
}
