/** Tunnel view: trains and their tunnels stay readable underground.
 *
 * Two draw calls on UI_LAYER, both above the finished landscape and free of fog and bloom:
 *   section  every tunnel in one mesh: a dark wash, the opened bore, the dashed alignment, portal signs
 *   train    every underground vehicle in one BatchedMesh, once as outline hull and once as the model
 * The vehicle shader cuts each vehicle at the portal plane, so the real model in the open and
 * its underground image meet at the portal without a jump. Nothing is drawn while no tunnel
 * needs showing. The pure decisions live in tunnel-cover.ts. */
import * as THREE from 'three';
import type {GameState,Id,Traversal,Vec3} from '../domain/model.js';
import {sampleDistance,type TrackGeometry} from '../rail/geometry.js';
import {UI_LAYER} from './realism/shared.js';
import {collectTunnelRuns,headTunnel,portalPlane,tunnelsOnPath,vehicleCover,type TunnelRun,type TunnelViewMode} from './tunnel-cover.js';

export interface TunnelVehicle {readonly object:THREE.LOD;readonly assetId:string;readonly offsetM:number;readonly lengthM:number}
export interface TunnelTrainInput {
  readonly id:string;readonly path:readonly Traversal[];
  /** Path chainage of the consist centre and the consist length. */
  readonly centreM:number;readonly lengthM:number;
  readonly vehicles:readonly TunnelVehicle[];
  readonly pointAt:(chainageM:number)=>Vec3;
}
export interface TunnelFrame {readonly camera:THREE.PerspectiveCamera;readonly target:THREE.Vector3;readonly followedId:string|null;readonly viewportHeightPx:number;readonly viewportWidthPx:number}
export interface TunnelStatus {readonly trainId:string;readonly remainingM:number;readonly lengthM:number}
export interface TunnelViewDiagnostics {mode:TunnelViewMode;tunnels:number;shownTunnels:number;undergroundTrains:number;undergroundVehicles:number;cutVehicles:number;drawCalls:number;status:TunnelStatus|null}

const RING_M=5,HALF_WIDTH_M=2.4,FLOOR_M=-.06,WALL_TOP_M=3.4,ARCH_STEPS=8,APPROACH_M=170,AUTO_RANGE_M=5200,LENS_RANGE_M=1100;
const KIND={wash:0,bore:1,line:2,portal:3} as const;

/** `plane`: x,y = horizontal direction into the rock, z = its offset, w = where the track crosses the portal along the plane. */
interface ShownVehicle {assetId:string;lod:0|1;matrix:THREE.Matrix4;plane:THREE.Vector4}
interface ShownTrain {id:string;vehicles:ShownVehicle[];runIds:Set<string>;centre:Vec3;head:Vec3;lengthM:number;underground:number;cut:number}
interface RunRecord {run:TunnelRun;centre:THREE.Vector3;radiusM:number;intensity:number}

export class TunnelView {
  private mode:TunnelViewMode='auto';
  private runs:RunRecord[]=[];
  private geometry:ReadonlyMap<Id<'edge'>,TrackGeometry>=new Map();
  private section:THREE.Mesh<THREE.BufferGeometry,THREE.ShaderMaterial>|null=null;
  private intensity:THREE.DataTexture|null=null;
  private batch:TrainBatch|null=null;
  private trains:ShownTrain[]=[];
  private status:TunnelStatus|null=null;
  private focusId:string|null=null;private focusStrength=0;private lastMs=0;
  constructor(private readonly scene:THREE.Scene,private readonly assetLevels:ReadonlyMap<string,readonly THREE.Object3D[]>) {}

  setMode(mode:TunnelViewMode):void {this.mode=mode;}
  /** False on a railway without tunnels; the renderer then skips every per-train step. */
  get active():boolean {return this.runs.length>0;}

  /** The railway changed. Tunnels keep their fade state when they survive the change. */
  rebuild(state:Readonly<GameState>,geometry:ReadonlyMap<Id<'edge'>,TrackGeometry>):void {
    this.geometry=geometry;const previous=new Map(this.runs.map(record=>[record.run.id,record.intensity]));this.releaseSection();
    this.runs=collectTunnelRuns(state.railway.edges,id=>geometry.get(id)?.lengthM,state.operations.infrastructure).map(run=>({run,centre:new THREE.Vector3(),radiusM:0,intensity:previous.get(run.id)??0}));
    this.trains=[];this.status=null;if(!this.runs.length)return;
    const data=new Float32Array(this.runs.length*4),texture=new THREE.DataTexture(data,this.runs.length,1,THREE.RGBAFormat,THREE.FloatType);texture.needsUpdate=true;this.intensity=texture;
    this.section=new THREE.Mesh(sectionGeometry(this.runs,geometry),sectionMaterial(texture));this.section.name='tunnel-section';this.section.frustumCulled=false;this.section.renderOrder=4;this.section.visible=false;this.section.layers.set(UI_LAYER);this.section.userData.noReflection=true;this.scene.add(this.section);
  }

  beginFrame():void {this.trains=[];this.status=null;}
  /** Reports one placed train. Vehicles in the open cost a comparison and are dropped. */
  addTrain(train:TunnelTrainInput,followed:boolean):void {
    const tunnels=tunnelsOnPath(train.path,id=>this.geometry.get(id)?.lengthM,this.runs.map(record=>record.run));if(!tunnels.length)return;
    const headM=train.centreM+train.lengthM/2,ahead=headTunnel(tunnels,headM,followed?APPROACH_M:0);
    const shown:ShownTrain={id:train.id,vehicles:[],runIds:new Set(ahead?[ahead.runId]:[]),centre:train.pointAt(train.centreM),head:train.pointAt(headM),lengthM:train.lengthM,underground:0,cut:0};
    if(followed&&ahead?.inside)this.status={trainId:train.id,remainingM:ahead.remainingM,lengthM:ahead.lengthM};
    for(const vehicle of train.vehicles){
      const cover=vehicleCover(tunnels,train.centreM+vehicle.offsetM,vehicle.lengthM);if(cover.state==='open'||cover.runId===null)continue;
      shown.runIds.add(cover.runId);shown.underground++;let plane=new THREE.Vector4(0,0,1e4,1);
      if(cover.cut){if(cover.state==='portal')shown.cut++;const {atM,inward}=cover.cut,portal=train.pointAt(atM),cut=portalPlane(portal,train.pointAt(atM-.5),train.pointAt(atM+.5),inward);plane=new THREE.Vector4(cut.x,cut.z,cut.d,cut.x*portal.z-cut.z*portal.x);}
      vehicle.object.updateMatrixWorld();shown.vehicles.push({assetId:vehicle.assetId,lod:vehicle.object.getCurrentLevel()===0?0:1,matrix:vehicle.object.matrixWorld.clone(),plane});
    }
    if(shown.runIds.size)this.trains.push(shown);
  }

  /** Once per frame, after the camera has moved and before the scene is drawn. */
  update(frame:TunnelFrame,worldVisible:boolean):void {
    const section=this.section,texture=this.intensity;if(!section||!texture)return;
    const now=performance.now(),deltaS=this.lastMs===0?1:Math.min(.25,(now-this.lastMs)/1000),ease=(from:number,to:number)=>{const next=from+(to-from)*(1-Math.exp(-deltaS/.16));return Math.abs(next-to)<.01?to:next;};this.lastMs=now;
    const on=worldVisible&&this.mode!=='off',eye=frame.camera.position;
    const near=(train:ShownTrain)=>Math.hypot(train.centre.x-eye.x,train.centre.y-eye.y,train.centre.z-eye.z);
    const trains=on?this.trains.filter(train=>this.mode==='always'||train.id===frame.followedId||near(train)<AUTO_RANGE_M):[];
    const occupied=new Set(trains.flatMap(train=>[...train.runIds]));let any=false;
    const data=texture.image.data as Float32Array;
    this.runs.forEach((record,index)=>{const wanted=on&&(this.mode==='always'||occupied.has(record.run.id))?1:0;record.intensity=worldVisible?ease(record.intensity,wanted):0;data[index*4]=record.intensity;any||=record.intensity>0;});
    texture.needsUpdate=true;section.visible=any;
    this.syncBatch(trains,frame);
    if(!any)return;
    // The bore opens around one train: the followed one, otherwise the closest to the camera.
    const focus=trains.find(train=>train.id===frame.followedId)??trains.filter(train=>near(train)<LENS_RANGE_M).sort((a,b)=>near(a)-near(b))[0]??null;
    if(focus?.id!==this.focusId&&focus){this.focusId=focus.id;this.focusStrength=0;}
    this.focusStrength=ease(this.focusStrength,focus?1:0);
    const uniforms=section.material.uniforms;
    if(focus){(uniforms.focus!.value as THREE.Vector4).set(focus.centre.x,focus.centre.y,focus.centre.z,focus.lengthM/2+(focus.id===frame.followedId?130:80));(uniforms.lamp!.value as THREE.Vector3).set(focus.head.x,focus.head.y+2,focus.head.z);}
    uniforms.lens!.value=this.focusStrength;
    const pxPerM=pixelsPerMetre(frame),scale=frame.viewportHeightPx/900;
    uniforms.pxPerM!.value=pxPerM;uniforms.uiScale!.value=scale;(uniforms.viewport!.value as THREE.Vector2).set(frame.viewportWidthPx,frame.viewportHeightPx);
    uniforms.dashM!.value=12*2**Math.max(0,Math.ceil(Math.log2(13*scale*Math.max(1,eye.distanceTo(frame.target))/pxPerM/12)));
  }

  private syncBatch(trains:readonly ShownTrain[],frame:TunnelFrame):void {
    const vehicles=trains.flatMap(train=>train.vehicles);
    if(!vehicles.length){if(this.batch)this.batch.mesh.visible=false;return;}
    this.batch??=new TrainBatch(this.scene,this.assetLevels);this.batch.show(vehicles,frame);
  }

  currentStatus():TunnelStatus|null {return this.status;}
  diagnostics():TunnelViewDiagnostics {
    const shown=this.runs.filter(record=>record.intensity>0).length;
    return {mode:this.mode,tunnels:this.runs.length,shownTunnels:shown,undergroundTrains:this.trains.filter(train=>train.underground>0).length,undergroundVehicles:this.trains.reduce((sum,train)=>sum+train.underground,0),cutVehicles:this.trains.reduce((sum,train)=>sum+train.cut,0),drawCalls:Number(this.section?.visible??false)+Number(this.batch?.mesh.visible??false),status:this.status};
  }
  private releaseSection():void {if(this.section){this.scene.remove(this.section);this.section.geometry.dispose();this.section.material.dispose();this.section=null;}this.intensity?.dispose();this.intensity=null;}
  dispose():void {this.releaseSection();this.batch?.dispose();this.batch=null;this.runs=[];this.trains=[];}
}

/** Size of one metre at one metre distance. */
const pixelsPerMetre=(frame:TunnelFrame)=>frame.viewportHeightPx/(2*Math.tan(THREE.MathUtils.degToRad(frame.camera.fov/2)));

/** All underground vehicles in one multi-draw. Each vehicle holds two instances: even = outline hull, odd = model. */
class TrainBatch {
  mesh:THREE.BatchedMesh;
  private readonly material=trainMaterial();
  private readonly sources=new Map<string,THREE.BufferGeometry>();
  private ids=new Map<string,number>();
  constructor(private readonly scene:THREE.Scene,private readonly assetLevels:ReadonlyMap<string,readonly THREE.Object3D[]>) {this.mesh=this.create(32);}
  private create(capacity:number):THREE.BatchedMesh {
    let vertices=0;for(const geometry of this.sources.values())vertices+=geometry.getAttribute('position').count;
    const mesh=new THREE.BatchedMesh(capacity,Math.max(3,vertices),0,this.material);mesh.name='tunnel-trains';mesh.frustumCulled=false;mesh.perObjectFrustumCulled=false;mesh.sortObjects=false;mesh.renderOrder=6;mesh.layers.set(UI_LAYER);mesh.userData.noReflection=true;mesh.visible=false;
    this.ids=new Map([...this.sources].map(([key,geometry])=>[key,mesh.addGeometry(geometry)]));this.scene.add(mesh);return mesh;
  }
  show(vehicles:readonly ShownVehicle[],frame:TunnelFrame):void {
    const key=(vehicle:ShownVehicle)=>`${vehicle.assetId}:${vehicle.lod}`,known=this.sources.size;
    for(const vehicle of vehicles)if(!this.sources.has(key(vehicle))){const level=this.assetLevels.get(vehicle.assetId)?.[vehicle.lod];if(level)this.sources.set(key(vehicle),bakedVehicle(level));}
    const drawn=vehicles.filter(vehicle=>this.sources.has(key(vehicle))),needed=drawn.length*2;
    if(this.sources.size!==known||needed>this.mesh.maxInstanceCount){const capacity=Math.max(this.mesh.maxInstanceCount,2**Math.ceil(Math.log2(Math.max(2,needed))));this.scene.remove(this.mesh);this.mesh.dispose();this.mesh=this.create(capacity);}
    const mesh=this.mesh;
    drawn.forEach((vehicle,index)=>{for(const slot of [index*2,index*2+1]){
      const geometryId=this.ids.get(key(vehicle))!;while(mesh.instanceCount<=slot)mesh.addInstance(geometryId);
      if(mesh.getGeometryIdAt(slot)!==geometryId)mesh.setGeometryIdAt(slot,geometryId);
      if(!mesh.getVisibleAt(slot))mesh.setVisibleAt(slot,true);mesh.setMatrixAt(slot,vehicle.matrix);mesh.setColorAt(slot,vehicle.plane);
    }});
    for(let slot=needed;slot<mesh.instanceCount;slot++)if(mesh.getVisibleAt(slot))mesh.setVisibleAt(slot,false);
    const uniforms=this.material.uniforms;uniforms.pxPerM!.value=pixelsPerMetre(frame);(uniforms.viewport!.value as THREE.Vector2).set(frame.viewportWidthPx,frame.viewportHeightPx);uniforms.outlinePx!.value=2*frame.viewportHeightPx/900;mesh.visible=needed>0;
  }
  dispose():void {this.scene.remove(this.mesh);this.mesh.dispose();this.material.dispose();for(const geometry of this.sources.values())geometry.dispose();this.sources.clear();}
}

/** Position, normal and one linear colour per vertex. The livery textures are sampled once per
 * vertex, so one untextured draw call covers every vehicle type. */
function bakedVehicle(level:THREE.Object3D):THREE.BufferGeometry {
  const positions:number[]=[],normals:number[]=[],colors:number[]=[],point=new THREE.Vector3(),color=new THREE.Color();
  level.updateMatrixWorld(true);const toLevel=level.matrixWorld.clone().invert();
  level.traverse(object=>{
    if(!(object instanceof THREE.Mesh))return;const material=(Array.isArray(object.material)?object.material[0]:object.material) as THREE.MeshStandardMaterial,geometry=object.geometry as THREE.BufferGeometry,position=geometry.getAttribute('position'),normal=geometry.getAttribute('normal'),uv=geometry.getAttribute('uv'),index=geometry.getIndex();
    const matrix=toLevel.clone().multiply(object.matrixWorld),normalMatrix=new THREE.Matrix3().getNormalMatrix(matrix),lit=/^RF_(Glass|Lamp)/.test(material.name),texel=material.map&&uv?textureReader(material.map):null;
    for(let i=0;i<(index?.count??position.count);i++){
      const v=index?index.getX(i):i;point.fromBufferAttribute(position,v).applyMatrix4(matrix);positions.push(point.x,point.y,point.z);
      point.fromBufferAttribute(normal,v).applyMatrix3(normalMatrix).normalize();normals.push(point.x,point.y,point.z);
      if(lit)color.setRGB(1.5,1.02,.42);else{color.copy(material.color);if(texel)texel(uv!.getX(v),uv!.getY(v),color);}colors.push(color.r,color.g,color.b);
    }
  });
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));return geometry;
}
function textureReader(texture:THREE.Texture):((u:number,v:number,target:THREE.Color)=>void)|null {
  const size=256,canvas=document.createElement('canvas'),context=canvas.getContext('2d',{willReadFrequently:true}),image=texture.image as CanvasImageSource|null;canvas.width=canvas.height=size;if(!context||!image)return null;
  context.drawImage(image,0,0,size,size);const pixels=context.getImageData(0,0,size,size).data,wrap=(value:number)=>Math.min(size-1,Math.floor((value-Math.floor(value))*size)),texel=new THREE.Color();
  return (u,v,target)=>{const row=texture.flipY?1-v*texture.repeat.y:v*texture.repeat.y,at=(wrap(row)*size+wrap(u*texture.repeat.x))*4;target.multiply(texel.setRGB(pixels[at]!/255,pixels[at+1]!/255,pixels[at+2]!/255,THREE.SRGBColorSpace));};
}

/** Triangles in painting order: wash, opened bore, alignment, portal signs. */
function sectionGeometry(records:readonly RunRecord[],geometry:ReadonlyMap<Id<'edge'>,TrackGeometry>):THREE.BufferGeometry {
  const position:number[]=[],direction:number[]=[],info:number[]=[],shape:number[]=[],layers:number[][]=[[],[],[],[]];
  const vertex=(p:Vec3|THREE.Vector3,d:THREE.Vector3,kind:number,side:number,along:number,run:number,length:number,u:number,v:number)=>{position.push(p.x,p.y,p.z);direction.push(d.x,d.y,d.z);info.push(kind,side,along,run);shape.push(length,u,v);return position.length/3-1;};
  const up=new THREE.Vector3(0,1,0),profile:{x:number;y:number;nx:number;ny:number}[]=[{x:-HALF_WIDTH_M,y:FLOOR_M,nx:0,ny:1},{x:HALF_WIDTH_M,y:FLOOR_M,nx:0,ny:1},{x:HALF_WIDTH_M,y:FLOOR_M,nx:-1,ny:0}];
  for(let step=0;step<=ARCH_STEPS;step++){const angle=Math.PI*step/ARCH_STEPS;profile.push({x:Math.cos(angle)*HALF_WIDTH_M,y:WALL_TOP_M+Math.sin(angle)*HALF_WIDTH_M,nx:-Math.cos(angle),ny:-Math.sin(angle)});}
  profile.push({x:-HALF_WIDTH_M,y:FLOOR_M,nx:1,ny:0});
  records.forEach((record,run)=>{
    const points:{p:THREE.Vector3;along:number}[]=[];let offset=0;
    for(const section of record.run.sections){
      const track=geometry.get(section.edgeId)!,length=section.endM-section.startM,count=Math.max(1,Math.ceil(length/RING_M));
      for(let i=points.length?1:0;i<=count;i++){const s=length*i/count,p=sampleDistance(track,section.reverse?section.endM-s:section.startM+s);points.push({p:new THREE.Vector3(p.x,p.y,p.z),along:offset+s});}
      offset+=length;
    }
    const bounds=new THREE.Sphere().setFromPoints(points.map(item=>item.p));record.centre.copy(bounds.center);record.radiusM=bounds.radius;
    const length=record.run.lengthM,tangents=points.map((_,i)=>points[Math.min(points.length-1,i+1)]!.p.clone().sub(points[Math.max(0,i-1)]!.p).normalize());
    points.forEach(({p,along},i)=>{
      const tangent=tangents[i]!,right=tangent.clone().cross(up).normalize(),middle=p.clone().setY(p.y+2.4),last=i===points.length-1;
      for(const kind of [KIND.wash,KIND.line]){const a=vertex(middle,tangent,kind,-1,along,run,length,0,0);vertex(middle,tangent,kind,1,along,run,length,0,0);if(!last){const step=2+2+profile.length;layers[kind]!.push(a,a+1,a+step,a+1,a+step+1,a+step);}}
      const first=position.length/3;
      for(const item of profile){const at=p.clone().addScaledVector(right,item.x);at.y+=item.y;vertex(at,right.clone().multiplyScalar(item.nx).addScaledVector(up,item.ny),KIND.bore,0,along,run,length,item.x,item.y);}
      if(!last)for(let j=0;j<profile.length-1;j++){if(j===1)continue;const step=4+profile.length,a=first+j;layers[KIND.bore]!.push(a,a+1,a+step,a+1,a+step+1,a+step);}
    });
    for(const [open,end] of [[record.run.portalStart,0],[record.run.portalEnd,points.length-1]] as const){
      if(!open)continue;const {p,along}=points[end]!,at=p.clone().setY(p.y+3),a=position.length/3;
      for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]] as const)vertex(at,tangents[end]!,KIND.portal,0,along,run,length,u,v);layers[KIND.portal]!.push(a,a+1,a+2,a,a+2,a+3);
    }
  });
  const result=new THREE.BufferGeometry();result.setAttribute('position',new THREE.Float32BufferAttribute(position,3));result.setAttribute('direction',new THREE.Float32BufferAttribute(direction,3));result.setAttribute('info',new THREE.Float32BufferAttribute(info,4));result.setAttribute('shape',new THREE.Float32BufferAttribute(shape,3));result.setIndex(layers.flat());return result;
}

function sectionMaterial(intensity:THREE.DataTexture):THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name:'tunnel-section',transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,fog:false,toneMapped:false,
    uniforms:{intensities:{value:intensity},focus:{value:new THREE.Vector4(0,0,0,1)},lamp:{value:new THREE.Vector3()},lens:{value:0},pxPerM:{value:1000},uiScale:{value:1},viewport:{value:new THREE.Vector2(1,1)},dashM:{value:12}},
    vertexShader:/* glsl */`
      attribute vec3 direction;attribute vec4 info;attribute vec3 shape;
      uniform sampler2D intensities;uniform vec2 viewport;uniform float pxPerM,uiScale;
      varying vec3 vWorld;varying vec3 vNormal2;varying vec4 vInfo;varying vec3 vShape;varying float vIntensity;varying float vBorePx;
      void main(){
        vWorld=position;vNormal2=direction;vInfo=info;vShape=shape;
        vIntensity=texelFetch(intensities,ivec2(int(info.w+.5),0),0).r;
        vec4 clip=projectionMatrix*viewMatrix*vec4(position,1.0);
        vBorePx=4.8*pxPerM/max(clip.w,1.0);
        if(info.x<.5||(info.x>1.5&&info.x<2.5)){
          vec4 t=projectionMatrix*viewMatrix*vec4(direction,0.0);
          vec2 along=(t.xy*clip.w-clip.xy*t.w)*viewport;along/=max(length(along),1e-6);
          float halfPx=info.x<.5?max(20.0*uiScale,vBorePx*1.7):2.6*uiScale;
          clip.xy+=vec2(-along.y,along.x)*info.y*halfPx*2.0/viewport*clip.w;
        }else if(info.x>2.5){
          clip.xy+=shape.yz*13.0*uiScale*2.0/viewport*clip.w;
        }
        gl_Position=clip;
      }`,
    fragmentShader:/* glsl */`
      uniform vec4 focus;uniform vec3 lamp;uniform float lens,dashM,uiScale;
      varying vec3 vWorld;varying vec3 vNormal2;varying vec4 vInfo;varying vec3 vShape;varying float vIntensity;varying float vBorePx;
      const vec3 CREAM=vec3(.88,.74,.46),INK=vec3(.006,.018,.013);
      float line(float d,float halfWidth,float aa){return 1.0-smoothstep(halfWidth-aa,halfWidth+aa,abs(d));}
      void main(){
        if(vIntensity<.004)discard;
        float open=lens*(1.0-smoothstep(focus.w*.55,focus.w,distance(vWorld.xz,focus.xz)));
        float toEnd=min(vInfo.z,vShape.x-vInfo.z),near=smoothstep(5.0,14.0,vBorePx);
        vec3 color;float alpha;
        if(vInfo.x<.5){
          float across=1.0-abs(vInfo.y);
          color=INK;alpha=across*across*(3.0-2.0*across)*mix(.42,.72,open)*smoothstep(0.0,18.0,toEnd);
        }else if(vInfo.x<1.5){
          vec3 inward=normalize(vNormal2),view=normalize(cameraPosition-vWorld);float facing=dot(inward,view);if(facing<=0.0)discard;
          float metre=fwidth(vInfo.z)+1e-4,across=fwidth(vShape.y)+1e-4;bool floorPart=inward.y>.9;
          if(floorPart){
            color=vec3(.020,.022,.018);
            float sleeper=line(mod(vInfo.z,1.3)-.65,.2,metre)*(1.0-smoothstep(.35,.9,metre))*step(abs(vShape.y),1.3);color=mix(color,vec3(.060,.042,.024),sleeper);
            color=mix(color,vec3(.55,.52,.44),line(abs(vShape.y)-.7175,.06,across)*min(1.0,.12/across+.25));
            color=mix(color,CREAM*.75,smoothstep(2.22,2.36,abs(vShape.y)));
          }else{
            color=mix(vec3(.030,.031,.025),vec3(.058,.054,.040),smoothstep(0.0,5.5,vShape.z))*(.55+.6*facing);
            float rib=line(mod(vInfo.z,9.0)-4.5,.32,metre)*(1.0-smoothstep(2.0,5.0,metre));color+=vec3(.085,.068,.038)*rib;
            color=mix(color,CREAM*.8,(1.0-smoothstep(.0,.16,facing))*.7);
          }
          float glow=exp(-distance(vWorld,lamp)/22.0)*lens;color*=1.0+3.6*glow*vec3(1.0,.86,.6);
          alpha=mix(.3,.95,open)*near*smoothstep(0.0,5.0,toEnd);
        }else if(vInfo.x<2.5){
          float cycle=mod(vInfo.z,dashM)/dashM,aa=fwidth(vInfo.z/dashM)*1.2+1e-4,dash=smoothstep(.18-aa,.18+aa,cycle)*(1.0-smoothstep(.82-aa,.82+aa,cycle));
          color=CREAM;alpha=dash*smoothstep(1.0,.45,abs(vInfo.y))*mix(.95,.0,open*near)*mix(1.0,.55,near);
        }else{
          // Portal sign: a small tunnel mouth, dark on a cream rim.
          vec2 p=vShape.yz*13.0;float body=p.y>1.0?length(p-vec2(0.0,1.0))-9.0:max(abs(p.x)-9.0,-p.y-9.0),mouth=p.y>.5?length(p-vec2(0.0,.5))-4.6:max(abs(p.x)-4.6,-p.y-9.0),aa=.8/uiScale;
          float plate=1.0-smoothstep(-aa,aa,body),rim=1.0-smoothstep(-aa,aa,abs(body+1.0)-1.0),arch=1.0-smoothstep(-aa,aa,mouth);
          color=mix(vec3(.018,.05,.036),CREAM,max(rim,arch));alpha=plate*(1.0-smoothstep(26.0,44.0,vBorePx));
        }
        // A tunnel of a few metres is its two portals; anything more would only cover them.
        if(vInfo.x<2.5)alpha*=smoothstep(12.0,45.0,vShape.x);
        alpha*=vIntensity;if(alpha<.004)discard;
        gl_FragColor=vec4(color,alpha);
        #include <colorspace_fragment>
      }`
  });
}

/** Depth is remapped in front of the whole landscape but stays affine in w, so the vehicles still
 * hide their own far side. Works in the single pass of tier low and in the separate UI pass. */
function trainMaterial():THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name:'tunnel-trains',transparent:true,depthTest:true,depthWrite:true,side:THREE.DoubleSide,fog:false,toneMapped:false,vertexColors:true,
    uniforms:{viewport:{value:new THREE.Vector2(1,1)},outlinePx:{value:2},pxPerM:{value:1000}},
    vertexShader:/* glsl */`
      #include <batching_pars_vertex>
      uniform vec2 viewport;uniform float outlinePx,pxPerM;
      varying vec3 vWorld;varying vec3 vNormal2;varying vec3 vTint;varying float vHull;varying float vInside;varying float vFar;varying vec4 vPlane;varying float vRailY;
      void main(){
        #include <batching_vertex>
        float slot=getIndirectIndex(gl_DrawID);vec4 plane=getBatchingColor(slot);
        vec4 world=batchingMatrix*vec4(position,1.0);vWorld=world.xyz;vNormal2=normalize(mat3(batchingMatrix)*normal);vTint=color.rgb;
        vInside=plane.x*world.x+plane.y*world.z+plane.z;vHull=1.0-mod(slot,2.0);vPlane=plane;vRailY=batchingMatrix[3].y;
        vec4 clip=projectionMatrix*viewMatrix*world;float w=clip.w,depthW=w;
        // From the regional camera a vehicle is a few pixels long: it becomes a plain, bolder signal-red mark.
        vFar=1.0-smoothstep(8.0,40.0,14.0*pxPerM/w);
        if(vHull>.5){vec2 out2=(projectionMatrix*viewMatrix*vec4(vNormal2,0.0)).xy*viewport;out2/=max(length(out2),1e-6);clip.xy+=out2*outlinePx*(1.0+.9*vFar)*2.0/viewport*w;depthW=w+70.0;}
        clip.z=w*(-.2-1.6/depthW);
        gl_Position=clip;
      }`,
    fragmentShader:/* glsl */`
      varying vec3 vWorld;varying vec3 vNormal2;varying vec3 vTint;varying float vHull;varying float vInside;varying float vFar;varying vec4 vPlane;varying float vRailY;
      // A look into the open tunnel mouth shows the real train; its image starts deeper inside.
      float throughMouth(){
        float eye=vPlane.x*cameraPosition.x+vPlane.y*cameraPosition.z+vPlane.z;if(eye>=0.0)return 0.0;
        vec3 at=mix(cameraPosition,vWorld,-eye/(vInside-eye));float across=abs(vPlane.x*at.z-vPlane.y*at.x-vPlane.w),up=at.y-vRailY;
        return (1.0-smoothstep(2.3,2.8,across))*(1.0-smoothstep(5.6,6.4,up))*smoothstep(-1.4,-.8,up);
      }
      void main(){
        float alpha=smoothstep(.0,3.0,vInside)*mix(1.0,smoothstep(8.0,24.0,vInside),throughMouth());if(alpha<.01)discard;
        const vec3 CREAM=vec3(.92,.76,.45);
        vec3 color;
        if(vHull>.5)color=CREAM;
        else{
          vec3 n=normalize(vNormal2)*(gl_FrontFacing?1.0:-1.0),view=normalize(cameraPosition-vWorld);
          float light=.5+.5*dot(n,normalize(vec3(.45,.8,.35))),rim=pow(1.0-clamp(dot(n,view),0.0,1.0),3.0),grey=dot(vTint,vec3(.2126,.7152,.0722));
          vec3 warm=mix(vTint,CREAM*(grey*1.05+.03),.16)+CREAM*.018;
          // Lit panes and lamps carry a red value above one and keep their glow.
          color=vTint.r>1.0?vTint*.62:warm*(.35+1.15*light)+CREAM*rim*.22;
        }
        color=mix(color,vec3(.66,.12,.045),vFar);
        gl_FragColor=vec4(color,alpha);
        #include <colorspace_fragment>
      }`
  });
}
