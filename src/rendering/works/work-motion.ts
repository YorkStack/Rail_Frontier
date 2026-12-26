/* Baked motion of works, cranes, boats, signals and switch stands: the one implementation.
 *
 * The artist bakes each moving part into four vertex attributes (ASSET_PIPELINE.md, "Baked
 * motion"): `_rf_pivot`, `_rf_axis`, `_rf_anim` (kind, rate, amplitude, phase) and `_rf_slew`.
 * This module turns them into movement inside the vertex shader. Nothing here runs per frame
 * in JavaScript: a model moves because the shared work clock `rfWorkTime` advances.
 *
 * PER INSTANCE (two instanced vec4 attributes, written only when something changes)
 *   rfWorkA  x base     local time of the instance at the moment of its last start or stop
 *            y switchAt work clock at that moment
 *            z running  1 while the works produces, 0 while it is stalled
 *            w fill     0..1, a `reveal` part shows while fill >= its threshold
 *   rfWorkB  x from     state before the last change  (state-driven parts have rate 0:
 *            y to       state after it                 signal arm, switch stand, doors, lamps)
 *            z changeAt work clock at that change
 *            w glow     scale of `flicker` emissive, 1 by default
 *
 * THE FREEZE TRICK. Every instance has its own local time, and all sines and spins use it.
 * While running it advances with the work clock; when the works stalls, the local time
 * coasts to a halt over WORK_RAMP_S seconds and stays there; on restart it speeds up again
 * from exactly that value. So a wheel slows down, stands, and picks up where it stood:
 *
 *   d = clamp((rfWorkTime - switchAt) / RAMP, 0, 1)
 *   starting: local = base + RAMP * d²/2 + max(rfWorkTime - switchAt - RAMP, 0)
 *   stopping: local = base + RAMP * (d - d²/2)
 *
 * `workLocalTime` below is the same formula in TypeScript. A start or stop evaluates it once,
 * stores the result as the new `base` and the current clock as `switchAt`.
 *
 * TIERS. `rfWorkMotion` is 0 on graphics tier low and for reduced motion: local time is 0,
 * so every part stands in its drawn pose. Fill and state still apply, because they carry
 * information; a state change is then instant.
 *
 * USE (network programmer: signals, switch stands · town planner: site cranes, mixers)
 *   const batch=new WorkBatch(geometry,material,capacity,workUniforms(shared));
 *   scene.add(batch.mesh);
 *   batch.place(index,matrix,{running:true});      // once per instance
 *   batch.setState(index,1);                        // semaphore arm to "clear", lamp to green
 *   batch.setRunning(index,false);                  // crane stops smoothly
 * `geometry` and `material` come from the merged asset level (one mesh, one material).
 */
import * as THREE from 'three';
import type {RealismShared} from '../realism/shared.js';

/** Seconds a works takes to coast to a halt or to run up. */
export const WORK_RAMP_S=4;
/** Seconds a state-driven part (signal arm, door) takes to move. */
export const WORK_STATE_S=1.4;
const KEY='rf-work-motion-v1';

export interface WorkUniforms {
  readonly rfWorkTime:{value:number};
  /** 1 = parts move, 0 = static pose (tier low, reduced motion). */
  readonly rfWorkMotion:{value:number};
  /** Emissive gain of `flicker` parts; follows dusk and the bloom tier. */
  readonly rfWorkGlow:{value:number};
}
const uniformSets=new WeakMap<RealismShared,WorkUniforms>();
/** The uniform set of one renderer. Two renderers exist during a session switch, so nothing is global. */
export function workUniforms(shared:RealismShared):WorkUniforms {
  let set=uniformSets.get(shared);
  if(!set){set={rfWorkTime:shared.uniforms.rfWorkTime,rfWorkMotion:{value:1},rfWorkGlow:{value:1}};uniformSets.set(shared,set);}
  return set;
}

/** Local time and speed (0..1) of an instance; mirrors `rfWorkLocal` in the shader. */
export function workLocalTime(base:number,switchAt:number,running:boolean,now:number):{time:number;speed:number} {
  const dt=Math.max(now-switchAt,0),d=Math.min(dt/WORK_RAMP_S,1);
  return running?{time:base+WORK_RAMP_S*d*d*.5+Math.max(dt-WORK_RAMP_S,0),speed:d}:{time:base+WORK_RAMP_S*(d-d*d*.5),speed:1-d};
}

export const WORK_VERTEX_PARS=`
attribute vec3 _rf_pivot;
attribute vec3 _rf_axis;
attribute vec4 _rf_anim;
attribute vec4 _rf_slew;
#ifdef USE_INSTANCING
attribute vec4 rfWorkA;
attribute vec4 rfWorkB;
#else
const vec4 rfWorkA=vec4(0.0,-1000.0,1.0,1.0);
const vec4 rfWorkB=vec4(0.0,0.0,-1000.0,1.0);
#endif
uniform float rfWorkTime;
uniform float rfWorkMotion;
#ifdef RF_WORK_LIT
varying float vRfWorkGlow;
#endif
const float RF_WORK_RAMP=${WORK_RAMP_S.toFixed(1)};
const float RF_WORK_STATE=${WORK_STATE_S.toFixed(1)};
// x = local time of this instance, y = its speed 0..1, z = state 0..1 of state-driven parts.
vec3 rfWorkLocal(){
  if(rfWorkMotion<.5)return vec3(0.0,rfWorkA.z,rfWorkB.y);
  float dt=max(rfWorkTime-rfWorkA.y,0.0),d=min(dt/RF_WORK_RAMP,1.0);
  float state=mix(rfWorkB.x,rfWorkB.y,smoothstep(0.0,1.0,(rfWorkTime-rfWorkB.z)/RF_WORK_STATE));
  if(rfWorkA.z>.5)return vec3(rfWorkA.x+RF_WORK_RAMP*d*d*.5+max(dt-RF_WORK_RAMP,0.0),d,state);
  return vec3(rfWorkA.x+RF_WORK_RAMP*(d-d*d*.5),1.0-d,state);
}
vec3 rfWorkTurn(vec3 v,vec3 axis,float angle){float c=cos(angle),s=sin(angle);return v*c+cross(axis,v)*s+axis*dot(axis,v)*(1.0-c);}
float rfWorkFlicker(float x){return clamp(.5+.27*sin(x)+.17*sin(x*2.63+1.7)+.12*sin(x*5.17+.6),0.0,1.0);}
void rfWorkApply(inout vec3 p,inout vec3 n,vec3 local){
  float kind=_rf_anim.x,rate=_rf_anim.y,amplitude=_rf_anim.z,phase=_rf_anim.w,t=local.x;
  // A rate of 0 means "driven by state": the sine is replaced by the instance state.
  float wave=rate==0.0?local.z:sin(rate*t+phase);
#ifdef RF_WORK_LIT
  vRfWorkGlow=0.0;
#endif
  if(kind>.5){
    if(kind<1.5){float a=rate*t+phase;p=_rf_pivot+rfWorkTurn(p-_rf_pivot,_rf_axis,a);n=rfWorkTurn(n,_rf_axis,a);}
    else if(kind<2.5){float a=amplitude*wave;p=_rf_pivot+rfWorkTurn(p-_rf_pivot,_rf_axis,a);n=rfWorkTurn(n,_rf_axis,a);}
    else if(kind<3.5){p+=_rf_axis*(amplitude*wave);}
    else if(kind<4.5){p.y+=amplitude*sin(rate*t+phase);float a=.12*amplitude*sin(.73*rate*t+phase);p=_rf_pivot+rfWorkTurn(p-_rf_pivot,_rf_axis,a);n=rfWorkTurn(n,_rf_axis,a);}
    else if(kind<5.5){}
    else if(kind<6.5){
#ifdef RF_WORK_LIT
      // Lamps (rate 0): phase 0 is lit at state 0 (red), phase 1 at state 1 (green). Fires burn low while the works stands.
      float lamp=smoothstep(.35,.65,phase<.5?1.0-local.z:local.z)*2.0,fire=((1.0-amplitude)+amplitude*rfWorkFlicker(rate*t+phase))*mix(.3,1.0,local.y);
      vRfWorkGlow=(rate==0.0?lamp:fire)*rfWorkB.w;
#endif
    }
    else if(kind<7.5){if(rfWorkA.w<amplitude)p=_rf_pivot;}
  }
  // The outer turn about the vertical comes last, for the vertex and its normal.
  if(_rf_slew.w!=0.0&&(kind>.5||_rf_slew.z!=0.0)){
    float a=_rf_slew.w*(_rf_slew.z==0.0?local.z:sin(_rf_slew.z*t));vec3 centre=vec3(_rf_slew.x,p.y,_rf_slew.y);
    p=centre+rfWorkTurn(p-centre,vec3(0.0,1.0,0.0),a);n=rfWorkTurn(n,vec3(0.0,1.0,0.0),a);
  }
}
`;

/** Exported for tests: adds the motion to a lit (`lit`) or depth vertex shader. A second call changes nothing. */
export function patchWorkVertex(vertex:string,lit:boolean):string {
  if(vertex.includes('rfWorkApply'))return vertex;
  let result=vertex.replace('void main() {',`${lit?'#define RF_WORK_LIT\n':''}${WORK_VERTEX_PARS}\nvoid main() {\n\tvec3 rfLocal=rfWorkLocal();`)
    .replace('#include <uv_vertex>','#include <uv_vertex>\n#ifdef USE_MAP\n\tif(_rf_anim.x>4.5&&_rf_anim.x<5.5)vMapUv.x-=fract(_rf_anim.y*rfLocal.x);\n#endif');
  if(lit)result=result.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n\tvec3 rfPosition=vec3(position);rfWorkApply(rfPosition,objectNormal,rfLocal);').replace('#include <begin_vertex>','#include <begin_vertex>\n\ttransformed=rfPosition;');
  else result=result.replace('#include <begin_vertex>','#include <begin_vertex>\n\tvec3 rfNormal=vec3(0.0,1.0,0.0);rfWorkApply(transformed,rfNormal,rfLocal);');
  return result;
}
/** Exported for tests: `flicker` parts add their own colour as light. */
export function patchWorkFragment(fragment:string):string {
  if(fragment.includes('vRfWorkGlow'))return fragment;
  return fragment.replace('void main() {','varying float vRfWorkGlow;\nuniform float rfWorkGlow;\nvoid main() {').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n\ttotalEmissiveRadiance+=diffuseColor.rgb*(vRfWorkGlow*rfWorkGlow);');
}

/** True when a geometry carries the baked motion. Static models keep their plain material. */
export const hasWorkMotion=(geometry:THREE.BufferGeometry):boolean=>geometry.getAttribute('_rf_anim')!==undefined&&geometry.getAttribute('_rf_pivot')!==undefined&&geometry.getAttribute('_rf_axis')!==undefined&&geometry.getAttribute('_rf_slew')!==undefined;

/** `Material.clone` copies userData but drops shader hooks, so the mark must not live there. */
const patched=new WeakSet<THREE.Material>();
/** Patches a lit material in place. Chains the hook that is already there and keeps its cache
 * key, so the sun-receiver and emissive hooks wrap around it as they do for any material. */
export function applyWorkMotion<T extends THREE.Material>(material:T,uniforms:WorkUniforms):T {
  if(patched.has(material))return material;patched.add(material);
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey,inherited=key===THREE.Material.prototype.customProgramCacheKey;
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer);
    shader.uniforms.rfWorkTime=uniforms.rfWorkTime;shader.uniforms.rfWorkMotion=uniforms.rfWorkMotion;shader.uniforms.rfWorkGlow=uniforms.rfWorkGlow;
    shader.vertexShader=patchWorkVertex(shader.vertexShader,true);shader.fragmentShader=patchWorkFragment(shader.fragmentShader);
  };
  material.customProgramCacheKey=()=>`${inherited?'':key.call(material)}${KEY}-lit`;
  material.needsUpdate=true;return material;
}

/** Shadow-pass material with the same motion, so a turning wheel casts a turning shadow and a
 * hidden pile casts none. One per renderer is enough; every animated batch shares it. */
export function createWorkDepthMaterial(uniforms:WorkUniforms):THREE.MeshDepthMaterial {
  const material=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});material.name='rf-work-depth';
  material.onBeforeCompile=shader=>{shader.uniforms.rfWorkTime=uniforms.rfWorkTime;shader.uniforms.rfWorkMotion=uniforms.rfWorkMotion;shader.vertexShader=patchWorkVertex(shader.vertexShader,false);};
  material.customProgramCacheKey=()=>`${KEY}-depth`;return material;
}

export interface WorkInstanceInit {running?:boolean;fill?:number;state?:number;glow?:number;/** Seconds added to the local time so that equal models do not move in step. */phaseS?:number}

/** Per-instance values of one animated model. Two batches of the same model (near and far
 * level) may share one `WorkInstances`, so a state change is written and uploaded once. */
export class WorkInstances {
  readonly a:THREE.InstancedBufferAttribute;
  readonly b:THREE.InstancedBufferAttribute;
  /** Number of start, stop, fill and state changes written since creation. */
  writes=0;
  constructor(readonly capacity:number,private readonly uniforms:WorkUniforms){
    this.a=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);this.b=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
    for(let index=0;index<capacity;index++)this.init(index,{});
  }
  private get now():number {return this.uniforms.rfWorkTime.value;}
  init(index:number,{running=true,fill=1,state=0,glow=1,phaseS=0}:WorkInstanceInit):void {
    // The switch lies one ramp back, so the instance starts at full speed or at rest.
    this.a.setXYZW(index,phaseS,this.now-WORK_RAMP_S,running?1:0,fill);this.b.setXYZW(index,state,state,this.now-WORK_STATE_S,glow);this.a.needsUpdate=this.b.needsUpdate=true;
  }
  isRunning(index:number):boolean {return this.a.getZ(index)>.5;}
  /** Starts or stops an instance. Its parts keep their position and change speed smoothly. */
  setRunning(index:number,running:boolean):void {
    if(this.isRunning(index)===running)return;
    const {time}=workLocalTime(this.a.getX(index),this.a.getY(index),!running,this.now);
    this.a.setX(index,time);this.a.setY(index,this.now);this.a.setZ(index,running?1:0);this.a.needsUpdate=true;this.writes++;
  }
  /** Current local time of an instance, for tests and diagnostics. */
  localTime(index:number):number {return workLocalTime(this.a.getX(index),this.a.getY(index),this.isRunning(index),this.now).time;}
  setFill(index:number,fill:number):void {if(this.a.getW(index)===fill)return;this.a.setW(index,fill);this.a.needsUpdate=true;this.writes++;}
  /** Moves state-driven parts (rate 0) to `state` within WORK_STATE_S seconds. */
  setState(index:number,state:number):void {
    if(this.b.getY(index)===state)return;
    const progress=Math.min(Math.max((this.now-this.b.getZ(index))/WORK_STATE_S,0),1),eased=progress*progress*(3-2*progress),current=this.b.getX(index)+(this.b.getY(index)-this.b.getX(index))*eased;
    this.b.setX(index,current);this.b.setY(index,state);this.b.setZ(index,this.now);this.b.needsUpdate=true;this.writes++;
  }
  setGlow(index:number,glow:number):void {if(this.b.getW(index)===glow)return;this.b.setW(index,glow);this.b.needsUpdate=true;this.writes++;}
}

/** One instanced draw of one model with baked motion. Geometry and material are copied, the
 * texture is shared. A model without motion attributes becomes a plain instanced batch. */
export class WorkBatch {
  readonly mesh:THREE.InstancedMesh;
  readonly instances:WorkInstances;
  readonly animated:boolean;
  constructor(geometry:THREE.BufferGeometry,material:THREE.Material,capacity:number,uniforms:WorkUniforms,options:{instances?:WorkInstances;depthMaterial?:THREE.Material;castShadow?:boolean}={}){
    const own=geometry.clone();this.animated=hasWorkMotion(own);this.instances=options.instances??new WorkInstances(capacity,uniforms);
    if(this.instances.capacity<capacity)throw new Error('Shared work instances are smaller than the batch');
    const drawn=material.clone();
    if(this.animated){own.setAttribute('rfWorkA',this.instances.a);own.setAttribute('rfWorkB',this.instances.b);applyWorkMotion(drawn,uniforms);}
    this.mesh=new THREE.InstancedMesh(own,drawn,capacity);this.mesh.castShadow=options.castShadow??true;this.mesh.receiveShadow=true;
    if(this.animated&&options.depthMaterial)this.mesh.customDepthMaterial=options.depthMaterial;
  }
  place(index:number,matrix:THREE.Matrix4,init?:WorkInstanceInit):void {this.mesh.setMatrixAt(index,matrix);this.mesh.instanceMatrix.needsUpdate=true;if(init)this.instances.init(index,init);}
  setRunning(index:number,running:boolean):void {this.instances.setRunning(index,running);}
  setFill(index:number,fill:number):void {this.instances.setFill(index,fill);}
  setState(index:number,state:number):void {this.instances.setState(index,state);}
  /** Frees geometry and material; the shared depth material and the texture stay. */
  dispose():void {this.mesh.geometry.dispose();(this.mesh.material as THREE.Material).dispose();this.mesh.dispose();}
}
