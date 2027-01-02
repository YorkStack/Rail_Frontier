/* What wear and events put on the map: tinted spans, one small sign per site, the engine shed of a railway works, the
 * reach of a works and the condition overlay. Everything is rebuilt only when its short signature changes (an event
 * begins or ends, a day passes, track is built), never per frame.
 *
 * Budget for all active events together: at most 6 draw calls and 20,000 triangles. Spent as: one ribbon mesh for every
 * tinted span and the thin condition lines (1 call), one merged vertex-coloured mesh for every procedural sign (1 call),
 * the fallen trees as instances of a vegetation model (1 call per material of that model, 2 at most). Smoke goes into the
 * works' existing particle batch and costs no call of its own. `stats()` reports what is drawn. */
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {WORKS} from '../../content/wear.js';
import type {GameState,Id,Vec3} from '../../domain/model.js';
import type {TrackGeometry} from '../../rail/geometry.js';
import {isActive,spanState} from '../../simulation/modifiers.js';
import {bandOf,dayOf,trackDistances,wearRuns} from '../../simulation/wear.js';
import type {GridTerrain} from '../../world/terrain.js';
import {UI_LAYER,type RealismShared} from '../realism/shared.js';
import type {SmokeEmitter} from '../works/smoke.js';

export const EVENT_BUDGET=Object.freeze({calls:6,triangles:20_000});
export const WORKS_ASSET_ID='shared-engine-shed-1900';
const TREE_ASSETS=['norway-spruce','norway-pine','rhine-beech','rhine-oak','tyne-beech','tyne-oak'];
const TINT={closed:[.86,.2,.16],out:[.86,.2,.16],provisional:[.27,.52,.9],slowed:[.95,.68,.2]} as const;
const BAND={good:[.45,.68,.42],worn:[.93,.82,.3],poor:[.95,.55,.16],bad:[.86,.2,.16]} as const;
const REACH=[.32,.6,.95] as const;

export interface EventLayerContext {
  scene:THREE.Scene;terrain:GridTerrain;shared:RealismShared;assetLevels:ReadonlyMap<string,THREE.Object3D[]>;
  tracks():ReadonlyMap<Id<'edge'>,TrackGeometry>;
  trainPosition(id:string):Vec3|null;
  /** Extra emitters for the works' smoke batch; an empty list removes them. */
  smoke(emitters:SmokeEmitter[]):void;
  workTime():number;
}
interface Frame {p:THREE.Vector3;t:THREE.Vector3;n:THREE.Vector3}
type Rgb=readonly [number,number,number];

class Parts {
  readonly list:THREE.BufferGeometry[]=[];
  add(geometry:THREE.BufferGeometry,matrix:THREE.Matrix4,colour:Rgb,alpha=1,glow=0):void {
    const flat=geometry.index?geometry.toNonIndexed():geometry.clone();if(flat!==geometry)geometry.dispose();flat.applyMatrix4(matrix);flat.deleteAttribute('uv');
    const count=flat.getAttribute('position').count,colours=new Float32Array(count*4),glows=new Float32Array(count);
    for(let index=0;index<count;index++){colours.set([colour[0],colour[1],colour[2],alpha],index*4);glows[index]=glow;}
    flat.setAttribute('color',new THREE.BufferAttribute(colours,4));flat.setAttribute('rfGlow',new THREE.BufferAttribute(glows,1));this.list.push(flat);
  }
  merged():THREE.BufferGeometry|null {if(this.list.length===0)return null;const geometry=mergeGeometries(this.list,false);for(const part of this.list)part.dispose();this.list.length=0;return geometry;}
}
const place=(frame:Frame,along:number,side:number,up:number,yaw=0,scale:readonly [number,number,number]=[1,1,1])=>{
  const position=frame.p.clone().addScaledVector(frame.t,along).addScaledVector(frame.n,side);position.y+=up;
  return new THREE.Matrix4().compose(position,new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.atan2(frame.t.x,frame.t.z)+yaw),new THREE.Vector3(...scale));
};
const triangles=(object:THREE.Mesh)=>{const geometry=object.geometry,count=(geometry.index?.count??geometry.getAttribute('position').count)/3;return object instanceof THREE.InstancedMesh?count*object.count:count;};

export class EventLayer {
  private readonly group=new THREE.Group();
  private readonly overlay=new THREE.Group();
  private readonly sheds=new Map<string,THREE.LOD>();
  private signature='';private overlaySignature='';
  private reachStation:string|null=null;private conditionOverlay=false;
  private signMaterial:THREE.MeshLambertMaterial|null=null;
  private ribbonMaterial:THREE.MeshBasicMaterial|null=null;
  private emitters:SmokeEmitter[]=[];
  private counts={calls:0,triangles:0,signs:0,tinted:0,sheds:0};
  constructor(private readonly context:EventLayerContext){this.group.name='events';this.overlay.name='events-overlay';context.scene.add(this.group,this.overlay);}

  setReach(stationId:string|null):void {if(this.reachStation!==stationId){this.reachStation=stationId;this.overlaySignature='';}}
  setConditionOverlay(on:boolean):void {if(this.conditionOverlay!==on){this.conditionOverlay=on;this.overlaySignature='';}}
  stats():{calls:number;triangles:number;signs:number;tinted:number;sheds:number} {return {...this.counts};}

  private frameAt(edgeId:string,share=.5):Frame|null {
    const track=this.context.tracks().get(edgeId as Id<'edge'>);if(!track||track.samples.length<2)return null;
    const index=Math.max(1,Math.min(track.samples.length-1,Math.round((track.samples.length-1)*share))),a=track.samples[index-1]!.position,b=track.samples[index]!.position;
    const t=new THREE.Vector3(b.x-a.x,0,b.z-a.z).normalize();return {p:new THREE.Vector3(b.x,b.y,b.z),t,n:new THREE.Vector3(-t.z,0,t.x)};
  }
  /** A flat band along an edge: `width` metres wide, lifted over the rails, with every other stretch left out when hatched. */
  private ribbon(out:{positions:number[];colours:number[]},edgeId:string,colour:Rgb,alpha:number,width:number,lift:number,hatched:boolean,from=0,to=1):void {
    const track=this.context.tracks().get(edgeId as Id<'edge'>);if(!track||track.samples.length<2)return;
    const step=Math.max(6,track.lengthM/160),points:{x:number;y:number;z:number;d:number}[]=[];let last=-Infinity;
    for(const sample of track.samples){const share=sample.distanceM/Math.max(1,track.lengthM);if(share<from||share>to)continue;if(sample.distanceM-last>=step||sample===track.samples.at(-1)){points.push({...sample.position,d:sample.distanceM});last=sample.distanceM;}}
    for(let index=0;index+1<points.length;index++){
      if(hatched&&index%2===1)continue;
      const a=points[index]!,b=points[index+1]!,dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz)||1,nx=-dz/length*width/2,nz=dx/length*width/2;
      out.positions.push(a.x-nx,a.y+lift,a.z-nz,a.x+nx,a.y+lift,a.z+nz,b.x+nx,b.y+lift,b.z+nz,a.x-nx,a.y+lift,a.z-nz,b.x+nx,b.y+lift,b.z+nz,b.x-nx,b.y+lift,b.z-nz);
      for(let vertex=0;vertex<6;vertex++)out.colours.push(colour[0],colour[1],colour[2],alpha);
    }
  }
  private ribbonMesh(data:{positions:number[];colours:number[]},order:number):THREE.Mesh|null {
    if(data.positions.length===0)return null;
    this.ribbonMaterial??=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,depthTest:false,side:THREE.DoubleSide,toneMapped:false});
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(data.colours,4));
    const mesh=new THREE.Mesh(geometry,this.ribbonMaterial);mesh.renderOrder=order;mesh.frustumCulled=false;mesh.layers.set(UI_LAYER);return mesh;
  }
  private material():THREE.MeshLambertMaterial {
    if(this.signMaterial)return this.signMaterial;
    const material=new THREE.MeshLambertMaterial({vertexColors:true,transparent:true,side:THREE.DoubleSide}),time=this.context.shared.uniforms.rfTime;
    // Flames: vertices marked 2 glow and sway with the shared clock; vertices marked 1 only glow.
    material.onBeforeCompile=shader=>{shader.uniforms.rfTime=time;
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float rfGlow;varying float vRfGlow;uniform float rfTime;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRfGlow=rfGlow;if(rfGlow>1.5){transformed.y+=.55*sin(rfTime*7.0+position.x*1.7+position.z*2.3);transformed.x+=.25*sin(rfTime*5.0+position.z);}');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vRfGlow;').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*min(vRfGlow,1.0)*1.6;');};
    material.customProgramCacheKey=()=>'rf-event-signs';this.signMaterial=material;return material;
  }

  private clear():void {
    for(const child of [...this.group.children]){this.group.remove(child);if(child instanceof THREE.InstancedMesh)child.dispose();else if(child instanceof THREE.Mesh)child.geometry.dispose();}
  }
  private clearOverlay():void {for(const child of [...this.overlay.children]){this.overlay.remove(child);if(child instanceof THREE.Mesh||child instanceof THREE.Line){child.geometry.dispose();if(child instanceof THREE.Line)(child.material as THREE.Material).dispose();}}}

  /** Call every frame with the current state; cheap unless something changed. */
  sync(state:Readonly<GameState>):void {
    const {events,wear}=state.operations,day=dayOf(state),active=events.difficulty!=='off'||events.records.length>0||events.modifiers.length>0;
    const failed=state.trains.filter(train=>state.operations.trainServices[train.id]?.status==='failed').map(train=>train.id).join(',');
    const worksKey=Object.keys(wear.works).sort().join(',');
    const signature=[active,day,events.revision,events.records.map(record=>`${record.id}${record.state}${record.needsDecision?1:0}${record.siteIds.length}`).join(','),state.railway.revision,this.context.tracks().size,failed,worksKey,this.context.assetLevels.size].join('|');
    if(signature!==this.signature){this.signature=signature;this.rebuild(state as GameState,active,day);}
    const overlaySignature=[this.reachStation,this.conditionOverlay,day,state.railway.revision,worksKey,events.revision,this.context.tracks().size].join('|');
    if(overlaySignature!==this.overlaySignature){this.overlaySignature=overlaySignature;this.rebuildOverlay(state as GameState);}
  }

  private rebuild(state:GameState,active:boolean,day:number):void {
    this.clear();this.syncSheds(state);
    const emitters:SmokeEmitter[]=[];this.counts={calls:0,triangles:0,signs:0,tinted:0,sheds:this.sheds.size};
    if(active) {
      const {events,wear}=state.operations,ribbons={positions:[] as number[],colours:[] as number[]},parts=new Parts(),trees:Frame[]=[],running=wearRuns(state);
      for(const edge of state.railway.edges) {
        const span=spanState(events,edge.id,day);
        if(span.kind!=='open'){this.ribbon(ribbons,edge.id,TINT[span.kind],.62,6.5,.42,true);this.counts.tinted++;}
        // Outside the overlay only orange and red show, as a thin line under the rails.
        else if(running){const record=wear.edges[edge.id],band=record?bandOf(Math.min(record.condition,...record.structures)):'good';if(band==='poor'||band==='bad')this.ribbon(ribbons,edge.id,BAND[band],.85,1.3,.3,false);}
      }
      let signs=0;const sign=()=>signs++<6;
      for(const record of events.records) {
        if(record.state!=='active'||record.kind!=='negative')continue;
        if(record.siteKind==='train'){const at=this.context.trainPosition(record.siteIds[0]!);if(at&&sign())this.flag(parts,at);continue;}
        for(const edgeId of record.siteIds){const frame=this.frameAt(edgeId);if(!frame||!sign())continue;
          if(record.type==='tree')trees.push(frame);
          else if(record.type==='snowdrift')this.snow(parts,frame);
          else if(record.type==='flood'){const water={positions:[] as number[],colours:[] as number[]};this.ribbon(water,edgeId,[.13,.27,.36],.74,22,.45,false,.15,.85);this.water(parts,water);}
          else if(record.type==='grassfire')this.fire(parts,frame,emitters);
          else if(record.type==='brokenrail')this.gang(parts,frame);}
      }
      // A train that sits in a drift or met a tree stands with a flag too; a renewal shows its gang.
      for(const train of state.trains)if(state.operations.trainServices[train.id]?.status==='failed'&&!events.records.some(record=>record.siteKind==='train'&&record.siteIds[0]===train.id)){const at=this.context.trainPosition(train.id);if(at&&sign())this.flag(parts,at);}
      const renewed=new Set<string>();let gangs=0;
      for(const modifier of events.modifiers)if(modifier.eventId===null&&isActive(modifier,day)&&(modifier.kind==='edge-closed'||modifier.kind==='edge-speed')&&gangs<2&&!renewed.has(modifier.edgeId)){renewed.add(modifier.edgeId);if(modifier.kind==='edge-closed'){const frame=this.frameAt(modifier.edgeId);if(frame&&sign()){this.gang(parts,frame);gangs++;}}}
      const ribbon=this.ribbonMesh(ribbons,7);if(ribbon)this.group.add(ribbon);
      const merged=parts.merged();if(merged){const mesh=new THREE.Mesh(merged,this.material());mesh.castShadow=false;mesh.receiveShadow=false;mesh.renderOrder=3;this.group.add(mesh);}
      this.fallen(trees,parts);
      const late=parts.merged();if(late){const mesh=new THREE.Mesh(late,this.material());mesh.castShadow=false;this.group.add(mesh);}
      this.counts.signs=Math.min(signs,6);
    }
    for(const child of this.group.children)if(child instanceof THREE.Mesh){this.counts.calls++;this.counts.triangles+=triangles(child);}
    if(emitters.length>0||this.emitters.length>0){this.emitters=emitters;this.context.smoke(emitters);}
  }

  private flag(parts:Parts,at:Vec3):void {
    const frame:Frame={p:new THREE.Vector3(at.x,at.y,at.z),t:new THREE.Vector3(0,0,1),n:new THREE.Vector3(1,0,0)};
    parts.add(new THREE.CylinderGeometry(.12,.12,7,6),place(frame,0,4.2,3.5),[.82,.8,.74]);
    parts.add(new THREE.BoxGeometry(2.6,1.6,.08),place(frame,0,5.5,6.1),[.9,.12,.1],1,1);
    parts.add(new THREE.BoxGeometry(1.2,.3,1.2),place(frame,0,4.2,.15),[.25,.24,.22]);
  }
  private snow(parts:Parts,frame:Frame):void {
    for(const [along,side,radius,height] of [[-9,.6,6.5,2.4],[0,-.8,7.5,3],[9,.4,6,2.2],[4,3.2,4.5,1.6],[-5,-3,4.5,1.5]] as const)
      parts.add(new THREE.SphereGeometry(1,10,5,0,Math.PI*2,0,Math.PI/2),place(frame,along,side,.1,0,[radius,height,radius*.8]),[.93,.95,.98]);
  }
  private water(parts:Parts,data:{positions:number[];colours:number[]}):void {
    if(data.positions.length===0)return;const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));geometry.computeVertexNormals();
    const normal=geometry.getAttribute('normal');for(let index=0;index<normal.count;index++)normal.setXYZ(index,0,1,0);
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(data.colours,4));geometry.setAttribute('rfGlow',new THREE.BufferAttribute(new Float32Array(normal.count),1));parts.list.push(geometry);
  }
  private fire(parts:Parts,frame:Frame,emitters:SmokeEmitter[]):void {
    const ground=(along:number,side:number)=>{const x=frame.p.x+frame.t.x*along+frame.n.x*side,z=frame.p.z+frame.t.z*along+frame.n.z*side;return this.context.terrain.sample(x,z).elevationM-frame.p.y;};
    for(let index=0;index<5;index++){const along=-20+index*10,side=9,up=ground(along,side);parts.add(new THREE.CylinderGeometry(6.5,6.5,.12,10),place(frame,along,side,up+.12,0,[1,1,.75]),[.09,.08,.07],.9);}
    for(let index=0;index<9;index++){const along=-22+index*5.4+(index%2)*1.5,side=7+(index*37%7),up=ground(along,side),height=2.2+(index*53%5)*.45;
      parts.add(new THREE.ConeGeometry(.95,height,6),place(frame,along,side,up+height/2),[1,.5,.1],.95,2);parts.add(new THREE.ConeGeometry(.5,height*.6,5),place(frame,along+.3,side,up+height*.3),[1,.85,.3],.95,2);}
    const now=this.context.workTime();
    for(const along of [-14,0,14]){const side=9,up=ground(along,side);emitters.push({position:frame.p.clone().addScaledVector(frame.t,along).addScaledVector(frame.n,side).setY(frame.p.y+up+2.5),kind:'smoke',sizeM:5.5,startAt:now-20,stopAt:Infinity});}
  }
  private gang(parts:Parts,frame:Frame):void {
    // A platelayers' trolley on the rails, three men beside it, and a red disc on a post before the spot.
    parts.add(new THREE.BoxGeometry(1.7,.35,2.8),place(frame,0,0,.75),[.42,.3,.18]);parts.add(new THREE.BoxGeometry(1.5,.5,1.2),place(frame,.4,0,1.15),[.3,.3,.32]);
    for(const [along,side,colour] of [[-2.6,2.3,[.2,.28,.45]],[1.8,2.6,[.45,.3,.2]],[3.6,-2.4,[.25,.25,.27]]] as const){
      parts.add(new THREE.BoxGeometry(.55,1.15,.4),place(frame,along,side,.95),colour);parts.add(new THREE.SphereGeometry(.24,6,4),place(frame,along,side,1.75),[.85,.68,.55]);}
    for(const along of [-26,26]){parts.add(new THREE.CylinderGeometry(.09,.09,3.4,5),place(frame,along,2.6,1.7),[.85,.85,.82]);parts.add(new THREE.CylinderGeometry(.75,.75,.08,12),place(frame,along,2.6,3.5,0,[1,1,1]).multiply(new THREE.Matrix4().makeRotationX(Math.PI/2)),[.9,.12,.1],1,1);}
  }
  /** Fallen trees: a vegetation model of the pack laid across the rails, all of them in one instanced batch per material. */
  private fallen(frames:readonly Frame[],parts:Parts):void {
    if(frames.length===0)return;
    const id=TREE_ASSETS.find(item=>this.context.assetLevels.has(item)),level=id?this.context.assetLevels.get(id)![0]:undefined,meshes:THREE.Mesh[]=[];level?.traverse(object=>{if(object instanceof THREE.Mesh)meshes.push(object);});
    const matrices=frames.map(frame=>{const height=new THREE.Box3().setFromObject(level??new THREE.Object3D()).max.y||14,scale=Math.min(1.6,19/Math.max(8,height));
      // The foot stands on the verge, the crown lies over both rails.
      const base=frame.p.clone().addScaledVector(frame.n,-7);base.y+=.9;return new THREE.Matrix4().compose(base,new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),frame.n.clone().setY(.12).normalize()),new THREE.Vector3(scale,scale,scale));});
    if(meshes.length>0&&meshes.length<=2){for(const source of meshes){const mesh=new THREE.InstancedMesh(source.geometry,source.material,matrices.length);matrices.forEach((matrix,index)=>mesh.setMatrixAt(index,matrix));mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=false;mesh.frustumCulled=false;mesh.userData.sharedAsset=true;this.group.add(mesh);}return;}
    for(const frame of frames){parts.add(new THREE.CylinderGeometry(.35,.55,15,7),place(frame,0,0,1.1).multiply(new THREE.Matrix4().makeRotationZ(Math.PI/2*.96)),[.36,.27,.18]);for(const side of [1.5,4.5,7])parts.add(new THREE.ConeGeometry(2.6-side*.18,5,7),place(frame,0,side,1.5).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI/2)),[.2,.36,.2]);}
  }

  /** The engine shed of each railway works, beside its station on the side away from the station building. */
  private syncSheds(state:GameState):void {
    const levels=this.context.assetLevels.get(WORKS_ASSET_ID),wanted=new Set(levels?Object.keys(state.operations.wear.works):[]);
    for(const [id,model] of this.sheds)if(!wanted.has(id)){this.context.scene.remove(model);this.sheds.delete(id);}
    for(const id of wanted){
      const station=state.stations.find(item=>item.id===id);if(!station||station.layout.kind!=='single-platform'||this.sheds.has(id))continue;
      const lod=new THREE.LOD();levels!.forEach((level,index)=>lod.addLevel(level.clone(),index===0?0:320,.1));
      const spot=shedPlace(station.layout,this.context.terrain);lod.position.set(spot.x,spot.y,spot.z);lod.rotation.y=spot.yaw;lod.userData.selection={kind:'station',id};lod.name='railway-works';
      this.context.scene.add(lod);this.sheds.set(id,lod);
    }
  }
  shedPosition(stationId:string):Vec3|null {const model=this.sheds.get(stationId);return model?{x:model.position.x,y:model.position.y,z:model.position.z}:null;}

  private rebuildOverlay(state:GameState):void {
    this.clearOverlay();if(!this.reachStation&&!this.conditionOverlay)return;
    const {wear}=state.operations,reach=(stationId:string)=>{const station=state.stations.find(item=>item.id===stationId);if(!station)return new Set<string>();const distances=trackDistances(state,station.nodeId,WORKS.reachM);return new Set(state.railway.edges.filter(edge=>Math.min(distances.get(edge.from)??Infinity,distances.get(edge.to)??Infinity)<=WORKS.reachM).map(edge=>edge.id as string));};
    const under={positions:[] as number[],colours:[] as number[]},over={positions:[] as number[],colours:[] as number[]};
    const reached=new Set<string>();for(const id of this.conditionOverlay?Object.keys(wear.works):this.reachStation&&wear.works[this.reachStation as Id<'station'>]?[this.reachStation]:[])for(const edge of reach(id))reached.add(edge);
    for(const edge of state.railway.edges){
      if(reached.has(edge.id))this.ribbon(under,edge.id,REACH,.7,this.conditionOverlay?11:7,.5,false);
      if(this.conditionOverlay){const record=wear.edges[edge.id],band=record?bandOf(Math.min(record.condition,...record.structures)):'good';this.ribbon(over,edge.id,BAND[band],.95,4.5,.6,false);}
    }
    for(const [data,order] of [[under,8],[over,9]] as const){const mesh=this.ribbonMesh(data,order);if(mesh)this.overlay.add(mesh);}
    // From far away a ribbon is thinner than a pixel: the same colours as lines, which keep their width.
    if(this.conditionOverlay){const positions:number[]=[],colours:number[]=[];for(const edge of state.railway.edges){const track=this.context.tracks().get(edge.id);if(!track)continue;const record=wear.edges[edge.id],colour=BAND[record?bandOf(Math.min(record.condition,...record.structures)):'good'],step=Math.max(1,Math.floor(track.samples.length/40));
        for(let index=0;index<track.samples.length-1;index+=step){const a=track.samples[index]!.position,b=track.samples[Math.min(track.samples.length-1,index+step)]!.position;positions.push(a.x,a.y+1.2,a.z,b.x,b.y+1.2,b.z);colours.push(...colour,...colour);}}
      if(positions.length){const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));const lines=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({vertexColors:true,depthTest:false,toneMapped:false}));lines.renderOrder=9;lines.layers.set(UI_LAYER);lines.frustumCulled=false;this.overlay.add(lines);}}
    // A ring round each shed whose reach is shown.
    for(const id of this.conditionOverlay?Object.keys(wear.works):this.reachStation?[this.reachStation]:[]){const at=this.sheds.get(id)?.position;if(!at)continue;
      const points=Array.from({length:49},(_,index)=>new THREE.Vector3(at.x+Math.cos(index/48*Math.PI*2)*34,at.y+1.5,at.z+Math.sin(index/48*Math.PI*2)*34)),ring=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:new THREE.Color(...REACH),depthTest:false,transparent:true,opacity:.95}));ring.renderOrder=9;ring.layers.set(UI_LAYER);this.overlay.add(ring);}
  }

  dispose():void {
    this.clear();this.clearOverlay();for(const model of this.sheds.values())this.context.scene.remove(model);this.sheds.clear();
    this.signMaterial?.dispose();this.ribbonMaterial?.dispose();this.signMaterial=null;this.ribbonMaterial=null;if(this.emitters.length)this.context.smoke([]);this.emitters=[];
    this.context.scene.remove(this.group,this.overlay);this.signature=this.overlaySignature='';
  }
}

/** Where the shed stands: on the side of the track away from the station building, beyond the platform end, its track
 * stub pointing back at the station. Pure, so the interface can ask for the same place. */
export function shedPlace(layout:{orientationRad:number;pad:{center:Vec3;lengthM:number}},terrain:Pick<GridTerrain,'sample'>):{x:number;y:number;z:number;yaw:number} {
  const yaw=layout.orientationRad,along={x:Math.sin(yaw),z:Math.cos(yaw)},side={x:Math.cos(yaw),z:-Math.sin(yaw)},forward=layout.pad.lengthM/2+40,lateral=-13;
  const x=layout.pad.center.x+along.x*forward+side.x*lateral,z=layout.pad.center.z+along.z*forward+side.z*lateral,ground=terrain.sample(x,z).elevationM;
  return {x,z,y:Math.abs(ground-layout.pad.center.y)<1.6?layout.pad.center.y:ground,yaw};
}
