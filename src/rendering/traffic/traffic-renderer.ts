/* Street traffic as scenery: carriages, carts, cars, buses, lorries and the tram of a large town.
 *
 * COST. Only the town nearest to the camera has traffic, and only while the camera is within
 * ACTIVE_RANGE_M of it. Its plan (world/traffic-plan.ts) is made when the town becomes active
 * and again when the game day brings a new year, a new phase or new streets; never per frame.
 * Per frame the simulation (world/traffic-sim.ts) moves at most 20 vehicles and a tram, and
 * this file writes one matrix and seven floats for every vehicle in sight. Wheels, legs, paint
 * and the bend of the articulated tram are done in the vertex shader (traffic-material.ts).
 * One instanced draw per model and level of detail, one mesh for rails and wire.
 *
 * CLOCK. The work clock (`rfWorkTime`): game time, at most twice real time, still while the
 * game is paused. Traffic therefore stands when the trains stand.
 *
 * TIERS (`quality.traffic`). off: nothing · low: a few parked vehicles · medium: half the
 * vehicles · high: all. Reduced motion counts as low. */
import * as THREE from 'three';
import type {GameState} from '../../domain/model.js';
import type {TrackGeometry} from '../../rail/geometry.js';
import type {GridTerrain} from '../../world/terrain.js';
import type {PathPoint,SettlementPath} from '../../world/settlement-paths.js';
import {vehicleDefinition} from '../../content/vehicles.js';
import {elapsedDays} from '../../simulation/calendar.js';
import {motionPosition} from '../../simulation/motion.js';
import {tierLevel} from '../graphics-quality.js';
import {applyEmissive} from '../realism/emissive.js';
import {UI_LAYER,type RealismShared} from '../realism/shared.js';
import {TRAM_FIXTURES,trafficAssetIds,trafficModels,type TrafficModel} from '../../world/traffic-catalogue.js';
import {townTrafficInput,trafficKey,trafficRails,type TrafficWorld} from '../../world/traffic-input.js';
import {planTownTraffic,TRAFFIC_GLOBAL_CAP,type TownTrafficPlan,type TrafficFixture} from '../../world/traffic-plan.js';
import {TrafficSim,type TrafficCounts} from '../../world/traffic-sim.js';
import {createTrafficDepthMaterial,createTrafficMaterial,createTrafficUniforms,mergeTrafficLevel,paintFactor,type TrafficUniforms} from './traffic-material.js';

/** A town has traffic while the camera is this close to its centre. */
const ACTIVE_RANGE_M=1500,NEAR_M=95,NEAR_LIMIT=14,FIXTURE_NEAR_M=140,FIXTURE_RANGE_M=900,SIGN_RANGE_M=420,TOWN_CHECK_S=.5,CROSSING_CHECK_S=.1,RAIL_GAUGE_M=1.435;
const reducedMotion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
const debug=import.meta.env?.DEV===true||import.meta.env?.MODE==='test';

export interface TrafficDiagnostics {
  /** Town with traffic right now, or null. */
  town:string|null;year:number;density:number;
  /** Moving vehicles of the plan, and what is drawn of them. */
  vehicles:number;active:number;moving:number;waitingAtCrossings:number;waitingAtJunctions:number;waitingInTraffic:number;
  parked:number;trams:number;tramLines:number;tramRefused:string|null;poles:number;stops:number;
  byModel:Record<string,number>;models:string[];
  /** Level crossings a train is near, and how far the nearest end of a train is from a crossing on the routes (metres; -1 without one). */
  closedCrossings:string[];nearestTrainM:number;
  /** Main-pass draws and triangles this module causes in the current view, before frustum culling. */
  calls:number;triangles:number;
  planMs:number;plans:number;workTimeS:number;leftHand:boolean;
}
export interface TrafficProbe {
  diagnostics():TrafficDiagnostics;
  /** Overrides the year of the traffic (not of the game); null returns to the game year. */
  setYear(year:number|null):TrafficDiagnostics;
  /** Plans the town in view as if it had this phase (1 hamlet .. 4 town); null returns to the game. */
  setPhase(phase:1|2|3|4|null):TrafficDiagnostics;
  /** Vehicles in sight: model, place, speed and what they wait for. */
  vehicles():{id:string;model:string;x:number;y:number;z:number;heading:number;speed:number;waiting:string|null;odoM:number;tram:boolean}[];
  parked():TrafficFixture[];
  tram():{lengthM:number;electric:boolean;poles:number;stops:number;tracks:{x:number;y:number;z:number}[][]}|null;
  routes():{id:string;kind:string;points:{x:number;y:number;z:number}[];crossings:string[]}[];
  /** Draws the routes as coloured lines, for a picture from above. */
  showRoutes(visible:boolean):void;
  show(visible:boolean):void;
  /** Holds a level crossing closed (true), open (false) or leaves it to the trains (null). */
  forceCrossing(key:string,closed:boolean|null):void;
}

export interface TrafficContext {
  readonly scene:THREE.Scene;readonly camera:THREE.PerspectiveCamera;readonly terrain:GridTerrain;readonly shared:RealismShared;
  readonly assetLevels:ReadonlyMap<string,readonly THREE.Object3D[]>;
  readonly controlsTarget:()=>THREE.Vector3;
  readonly southwest:boolean;
  /** Track geometry as drawn, for the position of the trains. */
  readonly tracks:()=>ReadonlyMap<string,TrackGeometry>;
}
interface Batch {readonly model:string;readonly meshes:[THREE.InstancedMesh,THREE.InstancedMesh];readonly a:[THREE.InstancedBufferAttribute,THREE.InstancedBufferAttribute];readonly tint:[THREE.InstancedBufferAttribute,THREE.InstancedBufferAttribute];readonly triangles:[number,number];readonly capacity:number;readonly count:[number,number];readonly info:TrafficModel|undefined;
  /** Extent of the instances written this frame, per level: min x y z, max x y z. */
  readonly box:[Float64Array,Float64Array];readonly radiusM:number}
interface Fixture {readonly item:TrafficFixture;readonly matrix:THREE.Matrix4;readonly rangeM:number;readonly nearM:number;readonly tint:THREE.Color}

export class TrafficRenderer {
  readonly group=new THREE.Group();
  private readonly uniforms:TrafficUniforms=createTrafficUniforms();
  private readonly depthMaterial:THREE.MeshDepthMaterial;
  private readonly lit:{window:THREE.MeshStandardMaterial;lamp:THREE.MeshStandardMaterial};
  private readonly batches=new Map<string,Batch|null>();
  private readonly tints=new Map<string,THREE.Color>();
  private world:{state:Readonly<GameState>;paths:readonly SettlementPath[];hubs:Readonly<Record<string,PathPoint>>;obstacles:{x:number;z:number;radiusM:number}[];rails:PathPoint[][]|null;revision:number;phases:Record<string,1|2|3|4>}|null=null;
  private plan:TownTrafficPlan|null=null;private sim:TrafficSim|null=null;private planKey='';
  private fixtures:Fixture[]=[];private rails:THREE.Mesh|null=null;private routeLines:THREE.LineSegments|null=null;
  private townId:string|null=null;private yearOverride:number|null=null;private phaseOverride:1|2|3|4|null=null;
  private lastTownCheckS=-Infinity;private lastCrossingCheckS=-Infinity;private lastDay=-1;private wallS=0;
  private lastSimS=0;private lastWorkS=0;private trainPace=1;private nearestTrainM=-1;
  private readonly closed=new Set<string>();private readonly forced=new Map<string,boolean>();private readonly trainGaps=new Map<string,number>();
  private planMs=0;private plans=0;private disposed=false;private probed=false;private probe:TrafficProbe|null=null;private showRoutesWanted=false;
  private readonly unsubscribe:()=>void;
  private readonly dummy=new THREE.Object3D();private readonly euler=new THREE.Euler(0,0,0,'YXZ');
  private lastCounts:TrafficCounts|null=null;private drawn={calls:0,triangles:0,parked:0};

  constructor(private readonly context:TrafficContext){
    this.group.name='traffic';context.scene.add(this.group);this.depthMaterial=createTrafficDepthMaterial(this.uniforms);
    // Two stand-in materials registered with the emissive technique: windows and lamps of the
    // vehicles glow exactly as much as those of houses and trains do at this time of day.
    this.lit={window:new THREE.MeshStandardMaterial({name:'RF_Glass'}),lamp:new THREE.MeshStandardMaterial({name:'RF_Lamp_Head:rf-lamp'})};
    for(const material of Object.values(this.lit))applyEmissive(material,{id:'street-traffic',kind:'vehicle',lod:0},context.shared);
    this.unsubscribe=context.shared.subscribe(()=>{this.planKey='';this.lastTownCheckS=-Infinity;});
  }

  /** Streets, buildings or railway changed. Cheap: the plan is made when a town is looked at.
   * `state` is the state the towns are drawn from (ahead of the game while a probe fast-forwards them). */
  setWorld(state:Readonly<GameState>,access:{readonly paths:readonly SettlementPath[];readonly hubs:Readonly<Record<string,PathPoint>>},plots:readonly {x:number;z:number;footprintRadiusM:number;scale:number}[]):void {
    if(this.disposed)return;
    this.world={state,paths:access.paths,hubs:access.hubs,obstacles:plots.map(plot=>({x:plot.x,z:plot.z,radiusM:plot.footprintRadiusM*plot.scale})),rails:null,revision:(this.world?.revision??0)+1,phases:Object.fromEntries(state.towns.flatMap(town=>{const phase=state.operations.townDevelopment?.[town.id]?.phase;return phase?[[town.id,phase]]:[];}))};
    this.planKey='';this.lastTownCheckS=-Infinity;
  }

  private density():number {const tier=tierLevel(this.context.shared.quality.traffic);return tier<=0?-1:tier===1||reducedMotion?.matches?0:tier===2?.5:1;}
  private trafficWorld(state:Readonly<GameState>,density:number,townId:string):TrafficWorld {
    const world=this.world!;world.rails??=trafficRails(state);
    return {state,paths:world.paths,hubs:world.hubs,obstacles:world.obstacles,southwest:this.context.southwest,density,rails:world.rails,phases:this.phaseOverride?{...world.phases,[townId]:this.phaseOverride}:world.phases,groundAt:(x,z)=>this.context.terrain.sample(Math.max(0,Math.min(this.context.terrain.widthM,x)),Math.max(0,Math.min(this.context.terrain.depthM,z))).elevationM,...(this.yearOverride===null?{}:{year:this.yearOverride})};
  }

  /** Call once per frame, after the work clock has advanced and before the scene is drawn. */
  update(_previous:Readonly<GameState>,current:Readonly<GameState>,_alpha:number):void {
    if(this.disposed||!this.world)return;
    this.world.state=current;this.wallS=performance.now()/1000;const timeS=this.context.shared.uniforms.rfWorkTime.value;
    if(debug&&!this.probed)this.attachProbe();
    if(this.wallS-this.lastTownCheckS>=TOWN_CHECK_S||elapsedDays(current)!==this.lastDay){this.lastTownCheckS=this.wallS;this.lastDay=elapsedDays(current);this.chooseTown(current,timeS);}
    if(!this.sim||!this.plan){this.drawn={calls:this.rails?.visible?1:0,triangles:0,parked:0};return;}
    if(this.wallS-this.lastCrossingCheckS>=CROSSING_CHECK_S){
      // At 4x and 8x the trains run faster than the street traffic, which keeps to twice real time: the warning distance grows with that ratio.
      const simS=current.tick*.05,simStep=simS-this.lastSimS,workStep=timeS-this.lastWorkS;if(workStep>.02&&simStep>0)this.trainPace=Math.max(1,Math.min(8,simStep/workStep));this.lastSimS=simS;this.lastWorkS=timeS;
      this.lastCrossingCheckS=this.wallS;this.watchCrossings(current);
    }
    this.sim.step(timeS,this.closed);
    this.write();
  }

  /** The town nearest to the camera gets the traffic; its plan is renewed when its key changes. */
  private chooseTown(state:Readonly<GameState>,timeS:number):void {
    const density=this.density(),target=this.context.controlsTarget(),camera=this.context.camera.position;let best:string|null=null,gap=Infinity;
    if(density>=0)for(const town of state.towns){const hub=this.world!.hubs[town.id]??town.position,d=Math.hypot(hub.x-target.x,hub.z-target.z);if(d<gap&&Math.hypot(hub.x-camera.x,hub.z-camera.z)<ACTIVE_RANGE_M+camera.y*.5){gap=d;best=town.id;}}
    if(!best){if(this.townId)this.clear();this.townId=null;this.planKey='';return;}
    const world=this.trafficWorld(state,density,best),key=`${trafficKey(world,best)}|${this.world!.revision}|${state.railway.revision}|${density>0?1:0}`;
    if(key===this.planKey&&best===this.townId)return;
    const input=townTrafficInput(world,best);if(!input){this.clear();this.townId=null;return;}
    const started=performance.now(),plan=planTownTraffic(density===0?{...input,tram:false}:input),memory=best===this.townId?this.sim?.memory():undefined;
    this.planMs=performance.now()-started;this.plans++;this.clear();
    this.townId=best;this.planKey=key;this.plan=plan;this.sim=new TrafficSim(plan);this.sim.reset(timeS,memory);
    this.uniforms.rfTrafficMotion.value=density>0?1:0;
    this.build(plan,state);
  }

  private batch(model:string):Batch|null {
    if(this.batches.has(model))return this.batches.get(model)!;
    const levels=this.context.assetLevels.get(model),parts=levels?[mergeTrafficLevel(levels[0]!),mergeTrafficLevel(levels[1]??levels[0]!)]:null;
    if(!parts||!parts[0]||!parts[1]){parts?.forEach(part=>part?.geometry.dispose());this.batches.set(model,null);return null;}
    const fixture=model===TRAM_FIXTURES.stop||TRAM_FIXTURES.poles.some(pole=>pole.id===model),capacity=fixture?64:28,info=trafficModels.find(item=>item.id===model);
    const make=(part:NonNullable<typeof parts[number]>,lod:number)=>{
      const a=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4),tint=new THREE.InstancedBufferAttribute(new Float32Array(capacity*3).fill(1),3);a.setUsage(THREE.DynamicDrawUsage);
      part.geometry.setAttribute('rfTrafficA',a);part.geometry.setAttribute('rfTrafficTint',tint);
      const mesh=new THREE.InstancedMesh(part.geometry,createTrafficMaterial(part.material,this.uniforms),capacity);mesh.name=`traffic:${model}:lod${lod}`;mesh.count=0;mesh.visible=false;mesh.castShadow=lod===0;mesh.receiveShadow=true;mesh.boundingSphere=new THREE.Sphere();
      mesh.customDepthMaterial=this.depthMaterial;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.userData.noReflection=true;this.group.add(mesh);return {mesh,a,tint,triangles:part.triangles};
    };
    const near=make(parts[0],0),far=make(parts[1],1),batch:Batch={model,meshes:[near.mesh,far.mesh],a:[near.a,far.a],tint:[near.tint,far.tint],triangles:[near.triangles,far.triangles],capacity,count:[0,0],info,box:[new Float64Array(6),new Float64Array(6)],radiusM:parts[0].geometry.boundingSphere!.radius+2};
    this.batches.set(model,batch);return batch;
  }
  private tintOf(model:string,index:number):THREE.Color {
    const key=`${model}:${index}`;let tint=this.tints.get(key);
    if(!tint){const info=trafficModels.find(item=>item.id===model);tint=info?paintFactor(info.colours,index):new THREE.Color(1,1,1);this.tints.set(key,tint);}
    return tint;
  }

  /** Everything of a plan that does not move: parked vehicles, masts, stop signs, rails and wire. */
  private build(plan:TownTrafficPlan,_state:Readonly<GameState>):void {
    const place=(item:TrafficFixture,rangeM:number,nearM:number):void=>{
      if(!this.batch(item.model))return;this.dummy.position.set(item.x,item.y,item.z);this.dummy.rotation.set(0,item.heading,0);this.dummy.scale.setScalar(1);this.dummy.updateMatrix();
      this.fixtures.push({item,matrix:this.dummy.matrix.clone(),rangeM,nearM,tint:this.tintOf(item.model,item.colour)});
    };
    for(const item of plan.parked)place(item,ACTIVE_RANGE_M,NEAR_M);
    if(plan.tram){for(const item of plan.tram.poles)place(item,FIXTURE_RANGE_M,FIXTURE_NEAR_M);for(const item of plan.tram.stops)place(item,SIGN_RANGE_M,FIXTURE_NEAR_M);this.rails=this.buildRails(plan);this.group.add(this.rails);}
    for(const trip of plan.trips)this.batch(trip.model);
    if(this.showRoutesWanted)this.drawRoutes();
  }
  /** Two steel rails for every track, flush with the street, and the contact wire above. One mesh. */
  private buildRails(plan:TownTrafficPlan):THREE.Mesh {
    const positions:number[]=[],colours:number[]=[],normals:number[]=[],indices:number[]=[],steel=new THREE.Color('#5d5f60'),bright=new THREE.Color('#9a9c9b'),copper=new THREE.Color('#3a2a20');
    const strip=(points:{x:number;y:number;z:number}[],sideM:number,halfM:number,liftM:number,colour:THREE.Color,upright:boolean):void=>{
      const base=positions.length/3;
      for(let i=0;i<points.length;i++){
        const p=points[i]!,a=points[Math.max(0,i-1)]!,b=points[Math.min(points.length-1,i+1)]!,l=Math.hypot(b.x-a.x,b.z-a.z)||1,rx=-(b.z-a.z)/l,rz=(b.x-a.x)/l,cx=p.x+rx*sideM,cz=p.z+rz*sideM,y=p.y+liftM;
        if(upright){positions.push(cx,y-halfM,cz,cx,y+halfM,cz);normals.push(rx,0,rz,rx,0,rz);}else{positions.push(cx-rx*halfM,y,cz-rz*halfM,cx+rx*halfM,y,cz+rz*halfM);normals.push(0,1,0,0,1,0);}
        colours.push(colour.r,colour.g,colour.b,colour.r,colour.g,colour.b);
        if(i>0){const k=base+i*2;indices.push(k-2,k,k-1,k-1,k,k+1);}
      }
    };
    for(const track of plan.tram!.tracks){
      const points=track.filter((_,i)=>i%2===0||i===track.length-1);
      for(const side of [-1,1]){strip(points,side*RAIL_GAUGE_M/2,.065,.022,steel,false);strip(points,side*(RAIL_GAUGE_M/2-.025),.02,.027,bright,false);}
      if(plan.tram!.electric){strip(points,0,.03,TRAM_FIXTURES.wireHeightM,copper,true);strip(points,0,.03,TRAM_FIXTURES.wireHeightM,copper,false);}
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));geometry.setIndex(indices);geometry.computeBoundingSphere();
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.35,side:THREE.DoubleSide}));mesh.name='traffic:tram-rails';mesh.receiveShadow=true;mesh.userData.noReflection=true;
    mesh.userData.triangles=indices.length/3;return mesh;
  }

  /** Level crossings on the routes close while a train comes near; a train that has passed opens them. */
  private watchCrossings(state:Readonly<GameState>):void {
    const keys=new Set(this.plan!.routes.flatMap(route=>route.crossings.map(item=>item.key)));this.closed.clear();this.nearestTrainM=-1;if(!keys.size&&!this.forced.size)return;
    const tracks=this.context.tracks() as Parameters<typeof motionPosition>[1];
    for(const crossing of state.operations.network.crossings){
      if(!keys.has(crossing.key))continue;let closed=false;
      for(const train of state.trains){
        let x:number,z:number;try{const p=motionPosition(train.motion,tracks);x=p.x;z=p.z;}catch{continue;}
        const d=Math.hypot(x-crossing.position.x,z-crossing.position.z),id=`${crossing.key}|${train.id}`,before=this.trainGaps.get(id)??d;this.trainGaps.set(id,d);
        const gapM=()=>Math.max(0,d-halfM);
        const halfM=train.vehicleIds.reduce((sum,vehicle)=>sum+(vehicleDefinition(vehicle)?.lengthM??12)+.6,vehicleDefinition(train.locomotiveId)?.lengthM??15.2)/2;
        // Coming: far enough ahead for the slowest cart to clear the rails. Gone, or standing at a platform nearby: only while it is at the crossing.
        const coming=d<before-1e-4&&train.speedMps>.3;if(this.nearestTrainM<0||gapM()<this.nearestTrainM)this.nearestTrainM=gapM();
        if(d<(coming?Math.max(70,45+train.speedMps*18*this.trainPace)+halfM:halfM+(train.speedMps>.3?12:22)))closed=true;
      }
      if(closed)this.closed.add(crossing.key);
    }
    for(const [key,value] of this.forced){if(value)this.closed.add(key);else this.closed.delete(key);}
  }

  /** Writes the instances of this frame: moving vehicles, then what stands. */
  private write():void {
    const camera=this.context.camera.position,sim=this.sim!;for(const batch of this.batches.values())if(batch)batch.count[0]=batch.count[1]=0;
    const put=(batch:Batch,lod:0|1,matrix:THREE.Matrix4,odoM:number,bend:number,fade:number,strideM:number,tint:THREE.Color):void=>{
      const index=batch.count[lod];if(index>=batch.capacity)return;batch.count[lod]=index+1;
      const box=batch.box[lod],e=matrix.elements;if(index===0){box[0]=box[3]=e[12]!;box[1]=box[4]=e[13]!;box[2]=box[5]=e[14]!;}else for(let k=0;k<3;k++){const value=e[12+k]!;if(value<box[k]!)box[k]=value;if(value>box[k+3]!)box[k+3]=value;}
      batch.meshes[lod].setMatrixAt(index,matrix);batch.a[lod].setXYZW(index,odoM,bend,fade,strideM);batch.tint[lod].setXYZ(index,tint.r,tint.g,tint.b);
    };
    let near=0,total=0;
    for(const v of sim.vehicles){
      if(!v.visible||v.fade<=.01||total>=TRAFFIC_GLOBAL_CAP)continue;const batch=this.batch(v.model.id);if(!batch)continue;
      const d=Math.hypot(v.x-camera.x,v.y-camera.y,v.z-camera.z),lod:0|1=d<NEAR_M&&near<NEAR_LIMIT?0:1;if(lod===0)near++;total++;
      this.euler.set(v.pitch,v.heading,0);this.dummy.position.set(v.x,v.y,v.z);this.dummy.quaternion.setFromEuler(this.euler);this.dummy.scale.setScalar(1);this.dummy.updateMatrix();
      put(batch,lod,this.dummy.matrix,v.odoM,v.bend,v.fade,v.model.strideM,this.tintOf(v.model.id,v.trip.colour));
    }
    let parked=0;
    for(const fixture of this.fixtures){
      const d=Math.hypot(fixture.item.x-camera.x,fixture.item.y-camera.y,fixture.item.z-camera.z);if(d>fixture.rangeM+camera.y)continue;const batch=this.batch(fixture.item.model);if(!batch)continue;
      const vehicle=batch.info!==undefined;if(vehicle){if(total>=TRAFFIC_GLOBAL_CAP)continue;total++;parked++;}
      put(batch,d<fixture.nearM&&(!vehicle||near++<NEAR_LIMIT)?0:1,fixture.matrix,0,0,1,0,fixture.tint);
    }
    let calls=0,triangles=0;
    for(const batch of this.batches.values()){
      if(!batch)continue;
      for(const lod of [0,1] as const){
        const mesh=batch.meshes[lod],count=batch.count[lod];mesh.count=count;mesh.visible=count>0;if(!count)continue;
        mesh.instanceMatrix.needsUpdate=true;batch.a[lod].needsUpdate=true;batch.tint[lod].needsUpdate=true;calls++;triangles+=count*batch.triangles[lod];
        // Culled as one: a town behind the camera costs no draw.
        const box=batch.box[lod];mesh.boundingSphere!.center.set((box[0]!+box[3]!)/2,(box[1]!+box[4]!)/2,(box[2]!+box[5]!)/2);mesh.boundingSphere!.radius=Math.hypot(box[3]!-box[0]!,box[4]!-box[1]!,box[5]!-box[2]!)/2+batch.radiusM;
      }
    }
    if(this.rails){this.rails.visible=Math.hypot(this.rails.geometry.boundingSphere!.center.x-camera.x,this.rails.geometry.boundingSphere!.center.z-camera.z)<FIXTURE_RANGE_M+this.rails.geometry.boundingSphere!.radius+camera.y;if(this.rails.visible){calls++;triangles+=this.rails.userData.triangles as number;}}
    // The lamps follow the emissive technique: dark by day, lit at dusk where bloom is on.
    this.uniforms.rfTrafficGlow.value.set(this.lit.window.emissiveIntensity,this.lit.lamp.emissiveIntensity);
    this.drawn={calls,triangles,parked};this.lastCounts=sim.counts();
  }

  private clear():void {
    for(const batch of this.batches.values())if(batch)for(const mesh of batch.meshes){mesh.count=0;mesh.visible=false;}
    this.fixtures=[];this.plan=null;this.sim=null;this.closed.clear();this.trainGaps.clear();this.lastCounts=null;
    if(this.rails){this.group.remove(this.rails);this.rails.geometry.dispose();(this.rails.material as THREE.Material).dispose();this.rails=null;}
    if(this.routeLines){this.group.remove(this.routeLines);this.routeLines.geometry.dispose();(this.routeLines.material as THREE.Material).dispose();this.routeLines=null;}
  }
  private drawRoutes():void {
    if(this.routeLines){this.group.remove(this.routeLines);this.routeLines.geometry.dispose();(this.routeLines.material as THREE.Material).dispose();this.routeLines=null;}
    if(!this.plan||!this.showRoutesWanted)return;
    const positions:number[]=[],colours:number[]=[],palette:Record<string,THREE.Color>={through:new THREE.Color('#ffd23a'),station:new THREE.Color('#4fc3ff'),delivery:new THREE.Color('#ff7a4f'),tram:new THREE.Color('#ff4fd8')};
    for(const route of this.plan.routes){const gaps=new Set(route.gaps.map(gap=>gap.index)),colour=palette[route.kind]!;for(let i=1;i<route.x.length;i++){if(gaps.has(i-1))continue;positions.push(route.x[i-1]!,route.y[i-1]!+.6,route.z[i-1]!,route.x[i]!,route.y[i]!+.6,route.z[i]!);colours.push(colour.r,colour.g,colour.b,colour.r,colour.g,colour.b);}}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
    this.routeLines=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({vertexColors:true,depthTest:false,transparent:true}));this.routeLines.name='traffic:routes';this.routeLines.layers.set(UI_LAYER);this.routeLines.renderOrder=20;this.group.add(this.routeLines);
  }

  diagnostics():TrafficDiagnostics {
    const counts=this.lastCounts,plan=this.plan;
    return {town:this.townId,year:plan?.year??0,density:Math.max(0,this.density()),vehicles:plan?.trips.length??0,active:counts?.active??0,moving:counts?.moving??0,waitingAtCrossings:counts?.waitingAtCrossings??0,waitingAtJunctions:counts?.waitingAtJunctions??0,waitingInTraffic:counts?.waitingInTraffic??0,
      parked:this.drawn.parked,trams:counts?.trams??0,tramLines:plan?.tram?1:0,tramRefused:plan?.tramRefused??null,poles:plan?.tram?.poles.length??0,stops:plan?.tram?.stops.length??0,byModel:{...(counts?.byModel??{})},models:[...(plan?.models??[])],
      closedCrossings:[...this.closed],nearestTrainM:Math.round(this.nearestTrainM*10)/10,calls:this.drawn.calls,triangles:this.drawn.triangles,planMs:Math.round(this.planMs*10)/10,plans:this.plans,workTimeS:this.context.shared.uniforms.rfWorkTime.value,leftHand:plan?.leftHand??false};
  }
  private attachProbe():void {
    const probe=(globalThis as {__railProbe?:{traffic?:TrafficProbe}}).__railProbe;if(!probe)return;this.probed=true;
    const replan=()=>{this.planKey='';this.lastTownCheckS=-Infinity;if(this.world){this.chooseTown(this.world.state,this.context.shared.uniforms.rfWorkTime.value);if(this.sim)this.write();}return this.diagnostics();};
    this.probe={diagnostics:()=>this.diagnostics(),setYear:year=>{this.yearOverride=year;return replan();},setPhase:phase=>{this.phaseOverride=phase;return replan();},
      vehicles:()=>(this.sim?.vehicles??[]).filter(v=>v.visible).map(v=>({id:v.trip.id,model:v.model.id,x:v.x,y:v.y,z:v.z,heading:v.heading,speed:v.speed,waiting:v.waiting,odoM:v.odoM,tram:v.trip.tram})),
      parked:()=>[...(this.plan?.parked??[])],tram:()=>this.plan?.tram?{lengthM:this.plan.tram.lengthM,electric:this.plan.tram.electric,poles:this.plan.tram.poles.length,stops:this.plan.tram.stops.length,tracks:this.plan.tram.tracks}:null,
      routes:()=>(this.plan?.routes??[]).map(route=>({id:route.id,kind:route.kind,points:route.x.map((x,i)=>({x,y:route.y[i]!,z:route.z[i]!})),crossings:route.crossings.map(item=>item.key)})),
      showRoutes:visible=>{this.showRoutesWanted=visible;this.drawRoutes();},show:visible=>{this.group.visible=visible;},
      forceCrossing:(key,closed)=>{if(closed===null)this.forced.delete(key);else this.forced.set(key,closed);this.lastCrossingCheckS=-Infinity;}};
    probe.traffic=this.probe;
  }

  dispose():void {
    if(this.disposed)return;this.clear();this.disposed=true;this.unsubscribe();
    for(const batch of this.batches.values())if(batch)for(const mesh of batch.meshes){this.group.remove(mesh);mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();mesh.dispose();}
    this.batches.clear();this.depthMaterial.dispose();this.lit.window.dispose();this.lit.lamp.dispose();this.context.scene.remove(this.group);this.world=null;
    const probe=(globalThis as {__railProbe?:{traffic?:TrafficProbe}}).__railProbe;if(probe&&probe.traffic===this.probe)delete probe.traffic;
  }
}
/** Models the traffic draws; FjordRenderer has them in every pack. */
export const trafficAssets=trafficAssetIds;
