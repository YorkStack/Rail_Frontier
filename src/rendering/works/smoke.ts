/* Chimney smoke, crane steam and quay lamps: one instanced batch of camera-facing quads,
 * one draw call, at most 96 instances. A puff has no state in JavaScript: its age is
 * fract(rfWorkTime / life + seed), and height, drift, size and fade follow from the age in
 * the vertex shader. An emitter carries the work-clock window in which puffs may be born, so
 * a chimney that stops lets its last puffs drift away instead of switching them off.
 * Attributes are rewritten only when the set of emitters near the camera changes. */
import * as THREE from 'three';
import type {RealismShared} from '../realism/shared.js';
import type {WorkUniforms} from './work-motion.js';

export const SMOKE_CAP=96;
const PUFFS=8,REACH_M=1500,SMOKE_LIFE_S=11,STEAM_LIFE_S=3.2;
/** Fixed wind in metres per second: all smoke of a region leans the same way. */
export const WORK_WIND=new THREE.Vector3(2.1,0,.9);

export interface SmokeEmitter {
  readonly position:THREE.Vector3;
  readonly kind:'smoke'|'steam'|'lamp';
  /** Diameter of a young puff in metres. */
  readonly sizeM:number;
  /** Work-clock window in which puffs are born. `stopAt` is Infinity while the works runs. */
  startAt:number;stopAt:number;
}

const VERTEX=`
attribute vec3 puffOrigin;
attribute vec4 puffA;
attribute vec2 puffB;
uniform float rfWorkTime;
uniform vec3 rfWind;
uniform float rfLampGlow;
varying vec2 vPuffUv;
varying vec4 vPuff;
#include <fog_pars_vertex>
void main(){
  float life=puffA.y,kind=puffA.w,alpha=rfLampGlow,age=0.0,size=puffA.z,spin=0.0;
  vec3 centre=puffOrigin;
  if(kind<1.5){
    age=fract(rfWorkTime/life+puffA.x);
    float born=rfWorkTime-age*life,seconds=age*life,steam=step(.5,kind),hash=fract(sin(puffA.x*91.7)*43758.5);
    centre+=vec3(0.0,mix(1.45,3.2,steam)*seconds*(1.0-.4*age),0.0)+rfWind*(seconds*(.25+.75*age))+vec3(sin(puffA.x*40.0+seconds*.7),0.0,cos(puffA.x*23.0+seconds*.5))*(.22*seconds);
    size*=mix(.8,mix(2.9,2.0,steam),pow(age,.7));spin=age*1.4*(hash-.5);
    // Steam leaves in bursts; smoke is steady.
    alpha=step(puffB.x,born)*step(born,puffB.y)*smoothstep(0.0,.02,age)*pow(1.0-age,.9)*mix(.95,.8*step(.4,fract(born*.19+hash)),steam);
  }
  float angle=puffA.x*6.2832+spin,c=cos(angle),s=sin(angle);
  vec4 mvPosition=viewMatrix*vec4(centre,1.0);
  mvPosition.xy+=vec2(position.x*c-position.y*s,position.x*s+position.y*c)*size;
  vPuffUv=position.xy*2.0;vPuff=vec4(alpha,kind,age,puffA.x);
  gl_Position=projectionMatrix*mvPosition;
  #include <fog_vertex>
}`;
const FRAGMENT=`
uniform vec3 rfSmokeLight;
varying vec2 vPuffUv;
varying vec4 vPuff;
#include <fog_pars_fragment>
void main(){
  // smoothstep with its edges swapped is undefined in GLSL, so the falloff is written the long way.
  float d=length(vPuffUv),soft=1.0-smoothstep(.3,1.0,d);
  if(soft*vPuff.x<.004)discard;
  float lump=.76+.24*sin(vPuffUv.x*4.6+vPuff.w*17.0)*sin(vPuffUv.y*4.1-vPuff.w*11.0);
  float lamp=step(1.5,vPuff.y),steam=step(.5,vPuff.y)*(1.0-lamp);
  vec3 colour=mix(mix(vec3(.025,.024,.023),vec3(.2,.196,.19),vPuff.z),vec3(.9,.91,.92),steam)*rfSmokeLight;
  colour=mix(colour,vec3(1.0,.74,.4)*4.0,lamp);
  float alpha=mix(soft*lump,soft*soft,lamp)*vPuff.x;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor=1.0-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
    #else
      float fogFactor=smoothstep(fogNear,fogFar,vFogDepth);
    #endif
    colour=mix(colour,fogColor,fogFactor*(1.0-lamp));alpha*=mix(1.0,1.0-fogFactor,lamp);
  #endif
  gl_FragColor=vec4(colour,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Premultiplied: smoke covers what lies behind it, a lamp only adds light.
  gl_FragColor=vec4(gl_FragColor.rgb*alpha,alpha*(1.0-lamp));
}`;

export class WorkSmoke {
  readonly mesh:THREE.InstancedMesh<THREE.InstancedBufferGeometry,THREE.ShaderMaterial>;
  private readonly origin:THREE.InstancedBufferAttribute;
  private readonly a:THREE.InstancedBufferAttribute;
  private readonly b:THREE.InstancedBufferAttribute;
  private emitters:SmokeEmitter[]=[];
  private chosen='';
  /** Instances drawn after the last `refresh`. */
  particles=0;
  /** Times the particle buffers were rewritten. */
  writes=0;
  constructor(private readonly shared:RealismShared,uniforms:WorkUniforms){
    const geometry=new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3));geometry.setIndex([0,1,2,0,2,3]);
    this.origin=new THREE.InstancedBufferAttribute(new Float32Array(SMOKE_CAP*3),3);this.a=new THREE.InstancedBufferAttribute(new Float32Array(SMOKE_CAP*4),4);this.b=new THREE.InstancedBufferAttribute(new Float32Array(SMOKE_CAP*2),2);
    geometry.setAttribute('puffOrigin',this.origin);geometry.setAttribute('puffA',this.a);geometry.setAttribute('puffB',this.b);
    const material=new THREE.ShaderMaterial({
      name:'rf-work-smoke',vertexShader:VERTEX,fragmentShader:FRAGMENT,fog:true,transparent:true,depthWrite:false,
      blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneMinusSrcAlphaFactor,
      uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),rfWorkTime:uniforms.rfWorkTime,rfWind:{value:WORK_WIND},rfLampGlow:{value:0},rfSmokeLight:{value:new THREE.Color(1,1,1)}}
    });
    this.mesh=new THREE.InstancedMesh(geometry,material,SMOKE_CAP);this.mesh.name='works-smoke';this.mesh.count=0;this.mesh.visible=false;this.mesh.frustumCulled=false;this.mesh.matrixAutoUpdate=false;this.mesh.castShadow=false;this.mesh.receiveShadow=false;this.mesh.renderOrder=6;this.mesh.userData.noReflection=true;
  }
  setEmitters(emitters:SmokeEmitter[]):void {this.emitters=emitters;this.chosen='';}
  /** Chooses the emitters nearest the camera target. Call a few times a second, not per frame. */
  refresh(target:THREE.Vector3,cap:number,now:number):void {
    const {uniforms}=this.shared,light=this.mesh.material.uniforms.rfSmokeLight!.value as THREE.Color,glow=uniforms.rfWindowGlow.value;
    light.copy(uniforms.rfSunColor.value).multiplyScalar(.2).addScalar(.34);this.mesh.material.uniforms.rfLampGlow!.value=Math.min(1,glow*2.2);
    const limit=Math.min(cap,SMOKE_CAP),picked:{emitter:SmokeEmitter;index:number;distance:number}[]=[];
    this.emitters.forEach((emitter,index)=>{
      const distance=emitter.position.distanceTo(target);if(distance>REACH_M)return;
      // A lamp counts while lamps are lit; a chimney until its last puff has gone.
      if(emitter.kind==='lamp'?glow<=0:emitter.stopAt+(emitter.kind==='steam'?STEAM_LIFE_S:SMOKE_LIFE_S)<now)return;
      picked.push({emitter,index,distance:emitter.kind==='lamp'?distance+REACH_M:distance});
    });
    picked.sort((x,y)=>x.distance-y.distance||x.index-y.index);
    let count=0;const used:typeof picked=[];
    for(const item of picked){const need=item.emitter.kind==='lamp'?1:PUFFS;if(count+need>limit)continue;used.push(item);count+=need;}
    const key=used.map(item=>`${item.index}:${item.emitter.startAt}:${item.emitter.stopAt}`).join('|');
    this.particles=count;this.mesh.count=count;this.mesh.visible=count>0;if(key===this.chosen)return;this.chosen=key;this.writes++;
    let slot=0;
    for(const {emitter,index} of used){
      const lamp=emitter.kind==='lamp',life=emitter.kind==='steam'?STEAM_LIFE_S:SMOKE_LIFE_S,puffs=lamp?1:PUFFS;
      for(let puff=0;puff<puffs;puff++,slot++){
        // The seed spreads the puffs of one chimney evenly over its cycle and differs between chimneys.
        this.origin.setXYZ(slot,emitter.position.x,emitter.position.y,emitter.position.z);
        this.a.setXYZW(slot,(puff+((index*.6180339)%1))/puffs,life,lamp?emitter.sizeM:emitter.sizeM*(.85+.3*((puff*.37+index*.11)%1)),lamp?2:emitter.kind==='steam'?1:0);
        this.b.setXY(slot,Math.max(-1e12,Math.min(1e12,emitter.startAt)),Math.max(-1e12,Math.min(1e12,emitter.stopAt)));
      }
    }
    this.origin.needsUpdate=this.a.needsUpdate=this.b.needsUpdate=true;
  }
  dispose():void {this.mesh.geometry.dispose();this.mesh.material.dispose();this.mesh.dispose();}
}
