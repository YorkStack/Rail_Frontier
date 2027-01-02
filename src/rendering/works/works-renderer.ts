/* Draws the production sites: works buildings with baked motion on natural ground, their stock
 * piles, cranes, people, moored ships, smoke, and the brook of a water mill.
 *
 * COST. One instanced draw per model and level of detail, one decal for the worn ground of all
 * sites, one mesh for the brooks, one batch for all smoke. Per frame this file advances the work clock and compares three numbers;
 * industry state is read twice a second and instance attributes are written only for a site
 * whose state changed (see `writes` in the diagnostics). Level of detail is re-evaluated when
 * the camera has moved 8 m.
 *
 * Both levels of a model share one `WorkInstances`, and an instance keeps its slot in both:
 * the level that is not shown holds a zero matrix there. A state change is one write.
 */
import * as THREE from 'three';
import {WORKS_RAILWAY,planWorksRailway,rakeTravel,type WorksRailwayPlan,type WorksRailwayRun} from './works-railway.js';
import {buildRakeGeometry,buildWorksTrack} from './works-railway-mesh.js';
import {sidingStation} from '../../rail/station-layout.js';
import type {GameState,Industry} from '../../domain/model.js';
import type {GridTerrain} from '../../world/terrain.js';
import type {SettlementAccess} from '../../world/settlement-access.js';
import {industryDefinition} from '../../content/industries.js';
import {currentYear} from '../../simulation/calendar.js';
import {tierLevel} from '../graphics-quality.js';
import {getVisualClockMode} from '../realism/realism-pipeline.js';
import type {RealismShared} from '../realism/shared.js';
import {cargoTint,worksSiteFor,worksVariant,type WorksFill,type WorksRegion} from './works-catalogue.js';
import {coveredByWorks,isLegacyIndustryPlot,planWorks,type WorksAnchors,type WorksApproach,type WorksGround,type WorksInstance,type WorksPlan} from './works-placement.js';
import type {Brook} from './brook.js';
import {buildWorksGround} from './works-ground.js';
import {workFill,workSignature,workStatus,type ForcedWork,type WorkStatus} from './works-state.js';
import {WorkBatch,WorkInstances,createWorkDepthMaterial,workUniforms,type WorkUniforms} from './work-motion.js';
import {WorkSmoke,type SmokeEmitter} from './smoke.js';

export interface WorksDiagnostics {
  /** Works railways: rakes, sites with track, matrix writes so far, and sites left out for want of level ground. */
  railway:{runs:number;tracks:number;writes:number;skipped:string[]};
  /** Industries drawn by the catalogue, and all placed models including props and scenery. */
  sites:number;instances:number;
  /** Instances with baked motion that are shown and running right now. */
  animated:number;
  active:number;stalled:number;
  particles:number;
  /** Main-pass draws this module can cause in the current view, before frustum culling. */
  calls:number;
  /** Triangles of the batches shown, before frustum culling. */
  triangles:number;
  /** Attribute writes since the scene was built: starts, stops, pile layers, particle sets. */
  writes:number;
  motion:boolean;workTimeS:number;
  /** Milliseconds the last plan and the last build of the meshes took. */
  planMs:number;buildMs:number;
  skipped:string[];
  models:string[];
}
export interface WorksSiteReport {id:string;definitionId:string;models:string[];running:boolean;reason:string;forced:ForcedWork;fill:number;localTimeS:number;position:{x:number;y:number;z:number}}
export interface WorksProbe {force(industryId:string,mode:ForcedWork):boolean;/** The rakes of the works railways. */rakes():WorksRakeReport[];sites():WorksSiteReport[];diagnostics():WorksDiagnostics;/** Aims the camera at a point from an offset in metres. */look(target:{x:number;y:number;z:number},offset:{x:number;y:number;z:number}):void;/** Placed models, for evidence shots. */instances():{model:string;siteId:string;x:number;y:number;z:number}[];/** How every building was seated, and the brooks. */grounds():WorksGround[];brooks():Brook[];approaches():WorksApproach[];/** Hides or shows everything this module draws, to measure what it costs. */show(visible:boolean):void}

/** A building plot as the settlement placement emits it. */
export interface LegacyPlot {id:string;assetId:string;x:number;z:number;townId:string|null;composition?:string;footprintRadiusM:number;scale:number}
interface ModelInfo {anchors:WorksAnchors;/** Empties that lie on a floor or platform of the model. */supported:Set<string>;emitters:{at:readonly [number,number,number];kind:SmokeEmitter['kind']}[]}
interface Slot {readonly instance:WorksInstance;readonly index:number;readonly batches:ModelBatches;readonly matrix:THREE.Matrix4;readonly position:THREE.Vector3;/** World bounds of this instance with room for its moving parts. */readonly bounds:THREE.Sphere;lod:0|1|-1}
interface ModelBatches {readonly model:string;readonly near:WorkBatch;readonly far:WorkBatch;readonly instances:WorkInstances;readonly slots:Slot[];readonly triangles:[number,number]}
/** The rake of one works railway: one rigid mesh per level of detail, placed by the site's work clock. */
interface Rake {readonly run:WorksRailwayRun;readonly near:THREE.Mesh;readonly far:THREE.Mesh;readonly site:Site|undefined;readonly centre:THREE.Vector3;distanceM:number;lod:0|1|-1;triangles:[number,number]}
/** What the works railway of a site is doing, for the probe and the tests. */
export interface WorksRakeReport {siteId:string;definitionId:string;models:string[];lengthM:number;travelM:number;cycleS:number;distanceM:number;moving:boolean;x:number;y:number;z:number;a:{x:number;y:number;z:number};b:{x:number;y:number;z:number}}
interface Site {readonly id:string;readonly industryId:string|null;readonly slots:Slot[];readonly emitters:SmokeEmitter[];readonly fills:WorksFill[];signature:string;status:WorkStatus|null;variant:string}

const RAKE_RANGE_M=700,RAKE_NEAR_M=260;
const BROOK_RANGE_M=900,NEAR_M=300,HYSTERESIS=1.15,PROP_RANGE_M=450,FIGURE_RANGE_M=220,FIGURE_NEAR_M=70,STATE_INTERVAL_S=.5,SMOKE_INTERVAL_S=.5;
const ZERO=new THREE.Matrix4().makeScale(0,0,0);
const reducedMotion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
const debug=import.meta.env?.DEV===true||import.meta.env?.MODE==='test';

/** Industry level 1 to 3. The simulation has no levels yet; a later schema stores them here. */
/** Levels are not simulated yet. A sawmill with a private siding is drawn as the large steam mill (level 2): the
 * design gives a sawmill its siding from that level, and the water mill has no room for a loading track. */
export const industryLevel=(state:Readonly<GameState>,industry:Readonly<Industry>):number=>Math.max((state.operations as unknown as {industryState?:Record<string,{level?:number}>}).industryState?.[industry.id]?.level??1,industry.definitionId==='sawmill'&&sidingStation(state,industry.id)?2:1);
const pinnedSeats=(state:Readonly<GameState>)=>new Map(state.stations.flatMap(station=>station.layout.kind==='works-siding'?[[station.layout.industryId as string,station.layout.seat] as const]:[]));

export interface WorksContext {
  readonly scene:THREE.Scene;readonly camera:THREE.PerspectiveCamera;readonly terrain:GridTerrain;readonly shared:RealismShared;
  readonly region:WorksRegion|null;
  /** Merged levels of every loaded asset, as FjordRenderer keeps them. */
  readonly assetLevels:ReadonlyMap<string,readonly THREE.Object3D[]>;
  readonly controlsTarget:()=>THREE.Vector3;
  /** Colours of open ground and of bare soil, for the worn ground at the works. */
  readonly groundColor:string;readonly soilColor:string;
}

export class WorksRenderer {
  readonly group=new THREE.Group();
  readonly uniforms:WorkUniforms;
  private readonly depthMaterial:THREE.MeshDepthMaterial;
  private readonly smoke:WorkSmoke;
  /** Smoke that belongs to no works: a lineside fire. Kept across rebuilds. */
  private extraEmitters:SmokeEmitter[]=[];
  setExtraEmitters(emitters:SmokeEmitter[]):void {this.extraEmitters=emitters;this.smoke.setEmitters([...this.sites.flatMap(site=>site.emitters),...emitters]);this.lastSmokeS=-Infinity;}
  get workTime():number {return this.workTimeS;}
  private readonly info=new Map<string,ModelInfo>();
  private readonly forced=new Map<string,ForcedWork>();
  private plan:WorksPlan={instances:[],grounds:[],footprints:[],brooks:[],approaches:[],drawn:[],skipped:[]};
  private batches:ModelBatches[]=[];
  private sites:Site[]=[];
  private ground:THREE.Mesh|null=null;private brook:THREE.Mesh|null=null;
  private railway:WorksRailwayPlan={runs:[],tracks:[],crossings:[],skipped:[]};private rakes:Rake[]=[];private railTracks:THREE.Mesh[]=[];private railWrites=0;
  private state:Readonly<GameState>|null=null;
  private workTimeS=0;private lastSimS=Number.NaN;private lastVisualS=Number.NaN;
  private lastStateS=-Infinity;private lastSmokeS=-Infinity;private wallS=0;
  private readonly lastCamera=new THREE.Vector3(Infinity,0,0);
  private planMs=0;private buildMs=0;
  private stale=false;private disposed=false;private probed=false;private probe:WorksProbe|null=null;
  private readonly unsubscribe:()=>void;

  constructor(private readonly context:WorksContext){
    this.uniforms=workUniforms(context.shared);this.depthMaterial=createWorkDepthMaterial(this.uniforms);this.smoke=new WorkSmoke(context.shared,this.uniforms);
    this.group.name='works';this.group.add(this.smoke.mesh);context.scene.add(this.group);
    this.applyQuality();this.unsubscribe=context.shared.subscribe(()=>this.applyQuality());
  }

  /** Once per loaded GLB level, before FjordRenderer merges and drops the node tree: the empties are read here. */
  registerAsset(id:string,lod:number,root:THREE.Object3D):void {
    if(lod!==0)return;let works=false;root.traverse(object=>{if(object instanceof THREE.Mesh&&(object.material as THREE.Material).name?.startsWith('RF_Works_'))works=true;});if(!works)return;
    const anchors:Record<string,readonly [number,number,number]>={},emitters:ModelInfo['emitters']=[],point=new THREE.Vector3();
    root.traverse(object=>{
      if(object instanceof THREE.Mesh||object.children.length>0||!object.name)return;object.getWorldPosition(point);const at=[point.x,point.y,point.z] as const;anchors[object.name]=at;
      // The empties sit on their stacks, pipes and vents since the art audit; nothing is snapped any more.
      if(object.name.startsWith('smoke_origin'))emitters.push({at,kind:'smoke'});else if(object.name.startsWith('steam_origin'))emitters.push({at,kind:'steam'});else if(/^lamp(_\d+)?$/.test(object.name)&&id.includes('quay'))emitters.push({at,kind:'lamp'});
    });
    this.info.set(id,{anchors,supported:supportedAnchors(root,anchors),emitters});
  }

  /** Plans the sites for a state. FjordRenderer calls this before it places the settlement
   * buildings, so the older industry stand-ins can be left out and the ground of the works kept free. */
  prepare(state:Readonly<GameState>,plots:readonly LegacyPlot[]):WorksPlan {
    this.state=state;const started=performance.now();
    // Stand-in buildings of the older placement are no obstacle: they go when the site is drawn.
    const obstacles=plots.filter(plot=>!isLegacyIndustryPlot(plot,state)).map(plot=>({x:plot.x,z:plot.z,radiusM:plot.footprintRadiusM*plot.scale}));
    this.plan=planWorks({terrain:this.context.terrain,state,region:this.context.region,year:currentYear(state),level:industry=>industryLevel(state,industry),anchors:model=>this.context.assetLevels.has(model)?this.info.get(model)?.anchors:undefined,supported:(model,anchor)=>this.info.get(model)?.supported.has(anchor)??false,obstacles,benches:state.operations.terrain.operations.filter(operation=>operation.kind==='works-bench'),pinned:pinnedSeats(state)});
    this.groundList=null;this.planMs=performance.now()-started;return this.plan;
  }
  /** The industry whose building stands at a point of the map, for picking; null on open ground. */
  siteAt(x:number,z:number):string|null {
    for(const ground of this.plan.grounds){const dx=x-ground.x,dz=z-ground.z,lx=dx*Math.cos(ground.yaw)-dz*Math.sin(ground.yaw),lz=dx*Math.sin(ground.yaw)+dz*Math.cos(ground.yaw);if(Math.abs(lx)<=ground.halfX+2&&Math.abs(lz)<=ground.halfZ+2&&!ground.siteId.startsWith('mooring:'))return ground.siteId;}
    return null;
  }
  /** True on the ground of a works building, a quay or a brook: FjordRenderer plants no tree there. */
  covers(x:number,z:number,marginM:number):boolean {return coveredByWorks(this.plan,x,z,marginM);}
  /** True for a building of the older placement that this module replaces. */
  replaces(plot:LegacyPlot):boolean {return this.state!==null&&isLegacyIndustryPlot(plot,this.state,this.plan.drawn);}
  /** Ground the works, quays and brooks occupy, in the shape the settlement code expects of a building plot. */
  groundPlots():{id:string;assetId:string;townId:null;composition:'industry';x:number;y:number;z:number;rotationY:number;scale:number;footprintRadiusM:number}[] {
    return this.groundList??=this.plan.footprints.map((item,index)=>({id:`works-ground:${index}`,assetId:'works-ground',townId:null,composition:'industry' as const,x:item.x,y:item.y,z:item.z,rotationY:item.yaw,scale:1,footprintRadiusM:item.radiusM}));
  }
  private groundList:ReturnType<WorksRenderer['groundPlots']>|null=null;

  /** Builds the meshes of the last plan. `paths` keeps props on open ground off the village roads. */
  build(state:Readonly<GameState>,paths:Readonly<Pick<SettlementAccess,'paths'>>):void {
    if(this.disposed)return;const started=performance.now();
    // What every instance was doing, so a rebuild (new track, new era) does not restart the wheels.
    const kept=new Map<string,number[]>(),ordinal=new Map<string,number>(),keyOf=(slot:Slot)=>{const base=`${slot.instance.siteId}|${slot.instance.model}`,n=ordinal.get(base)??0;ordinal.set(base,n+1);return `${base}|${n}`;};
    for(const batches of this.batches)for(const slot of batches.slots){const {a,b}=batches.instances;kept.set(keyOf(slot),[a.getX(slot.index),a.getY(slot.index),a.getZ(slot.index),b.getX(slot.index),b.getY(slot.index),b.getZ(slot.index)]);}
    ordinal.clear();this.release();this.state=state;this.stale=false;
    const onRoad=(x:number,z:number)=>paths.paths.some(path=>path.points.some((point,index)=>{if(index===0)return false;const a=path.points[index-1]!,dx=point.x-a.x,dz=point.z-a.z,length=dx*dx+dz*dz,t=length===0?0:Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/length));return Math.hypot(x-a.x-dx*t,z-a.z-dz*t)<path.width/2+2;}));
    const placed=this.plan.instances.filter(item=>this.context.assetLevels.has(item.model)&&!(item.loose&&onRoad(item.x,item.z)));
    const byModel=new Map<string,WorksInstance[]>();for(const item of placed){const list=byModel.get(item.model);if(list)list.push(item);else byModel.set(item.model,[item]);}
    const sites=new Map<string,Site>(),dummy=new THREE.Object3D(),year=currentYear(state);
    const siteOf=(id:string):Site=>{
      let site=sites.get(id);if(site)return site;
      const industry=state.industries.find(item=>item.id===id),spec=industry?worksSiteFor(industry.definitionId,this.context.region,year):undefined;
      site={id,industryId:industry?.id??null,slots:[],emitters:[],fills:[],signature:'',status:null,variant:industry&&spec?spec.groups.map(group=>worksVariant(group.main,year,industryLevel(state,industry)).model).join('|'):''};sites.set(id,site);return site;
    };
    for(const [model,items] of byModel){
      const levels=this.context.assetLevels.get(model)!,meshes=[0,1].map(lod=>{let found:THREE.Mesh|null=null;levels[lod]?.traverse(object=>{if(object instanceof THREE.Mesh)found??=object;});return found as THREE.Mesh|null;});
      if(!meshes[0]||!meshes[1])continue;
      const instances=new WorkInstances(items.length,this.uniforms),main=items.some(item=>item.role==='main');
      const near=new WorkBatch(meshes[0].geometry,meshes[0].material as THREE.Material,items.length,this.uniforms,{instances,depthMaterial:this.depthMaterial,castShadow:true});
      const far=new WorkBatch(meshes[1].geometry,meshes[1].material as THREE.Material,items.length,this.uniforms,{instances,depthMaterial:this.depthMaterial,castShadow:main});
      const batches:ModelBatches={model,near,far,instances,slots:[],triangles:[triangleCount(near.mesh.geometry),triangleCount(far.mesh.geometry)]};
      const reflect=items.some(item=>item.waterside),tinted=items.some(item=>item.tint!==null);
      near.mesh.geometry.computeBoundingSphere();
      items.forEach((item,index)=>{
        dummy.position.set(item.x,item.y,item.z);dummy.rotation.set(0,item.yaw,0);dummy.scale.setScalar(1);dummy.updateMatrix();
        const bounds=near.mesh.geometry.boundingSphere!.clone().applyMatrix4(dummy.matrix);bounds.radius+=6;
        const slot:Slot={instance:item,index,batches,matrix:dummy.matrix.clone(),position:dummy.position.clone(),bounds,lod:-1};batches.slots.push(slot);
        near.mesh.setMatrixAt(index,ZERO);far.mesh.setMatrixAt(index,ZERO);
        if(tinted){const colour=new THREE.Color(item.tint?cargoTint(item.tint):'#ffffff');near.mesh.setColorAt(index,colour);far.mesh.setColorAt(index,colour);}
        // Equal models start out of step.
        instances.init(index,{running:true,fill:1,state:0,phaseS:((index*7.31+item.x*.013+item.z*.007)%1+1)%1*40});
        const site=siteOf(item.siteId);site.slots.push(slot);if(!site.fills.includes(item.fill))site.fills.push(item.fill);
        for(const emitter of this.info.get(model)?.emitters??[])site.emitters.push({position:new THREE.Vector3(...emitter.at).applyMatrix4(slot.matrix),kind:emitter.kind,sizeM:emitter.kind==='steam'?1.5:emitter.kind==='lamp'?1.5:Math.min(5,1.7+emitter.at[1]*.09),startAt:item.scenery||emitter.kind==='lamp'?-1e6:Infinity,stopAt:item.scenery||emitter.kind==='lamp'?Infinity:-Infinity});
      });
      for(const [lod,batch] of [near,far].entries()){
        const mesh=batch.mesh;mesh.name=`works:${model}:lod${lod}`;mesh.boundingSphere=new THREE.Sphere();mesh.visible=false;mesh.matrixAutoUpdate=false;mesh.userData.noReflection=!reflect;mesh.userData.worksModel=model;
        if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;this.group.add(mesh);
      }
      this.batches.push(batches);
    }
    this.sites=[...sites.values()];
    const meshes=buildWorksGround(this.plan.grounds,this.plan.brooks,this.context.terrain,{ground:this.context.groundColor,soil:this.context.soilColor},this.context.shared,this.uniforms,this.plan.approaches);
    this.ground=meshes.decal;this.brook=meshes.water;if(this.ground)this.group.add(this.ground);if(this.brook)this.group.add(this.brook);
    this.buildRailway(state);
    this.smoke.setEmitters([...this.sites.flatMap(site=>site.emitters),...this.extraEmitters]);
    this.syncState(true);
    if(kept.size){
      for(const batches of this.batches)for(const slot of batches.slots){const was=kept.get(keyOf(slot));if(!was)continue;const {a,b}=batches.instances;a.setXYZ(slot.index,was[0]!,was[1]!,was[2]!);b.setXYZ(slot.index,was[3]!,was[4]!,was[5]!);a.needsUpdate=b.needsUpdate=true;}
      // A site that started or stopped meanwhile ramps from where it was.
      for(const site of this.sites)site.signature='';this.syncState(false);
    }
    this.lastCamera.set(Infinity,0,0);this.updateLod();this.moveRakes(true);this.lastSmokeS=-Infinity;this.buildMs=performance.now()-started;
  }

  /** The works railways of the plan: track per site, and one rigid rake per site in two levels of detail. */
  private buildRailway(state:Readonly<GameState>):void {
    const terrain=this.context.terrain,levels=this.context.assetLevels,meshAt=(model:string,lod:number):THREE.Mesh|null=>{let found:THREE.Mesh|null=null;levels.get(model)?.[lod]?.traverse(object=>{if(object instanceof THREE.Mesh)found??=object;});return found;};
    this.railway=planWorksRailway({grounds:this.plan.grounds,state,ground:(x,z)=>terrain.sample(Math.max(0,Math.min(terrain.widthM,x)),Math.max(0,Math.min(terrain.depthM,z))).elevationM,year:currentYear(state),
      level:id=>{const industry=state.industries.find(item=>item.id===id);return industry?industryLevel(state,industry):1;},has:model=>meshAt(model,0)!==null&&meshAt(model,1)!==null});
    for(const siteId of new Set(this.railway.tracks.map(track=>track.siteId))){
      const mesh=buildWorksTrack(this.railway.tracks.filter(track=>track.siteId===siteId),this.railway.crossings.filter(crossing=>crossing.siteId===siteId));if(!mesh)continue;
      mesh.userData.noReflection=true;this.railTracks.push(mesh);this.group.add(mesh);
    }
    for(const run of this.railway.runs){
      const near=buildRakeGeometry(run,model=>meshAt(model,0)),far=buildRakeGeometry(run,model=>meshAt(model,1));if(!near||!far){near?.geometry.dispose();far?.geometry.dispose();continue;}
      const meshes=[near,far].map((item,lod)=>{const mesh=new THREE.Mesh(item.geometry,item.material);mesh.name=`works-railway-rake:${run.siteId}:lod${lod}`;mesh.castShadow=lod===0;mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;mesh.visible=false;mesh.userData.noReflection=true;mesh.rotation.y=Math.atan2(run.a.x-run.b.x,run.a.z-run.b.z);this.group.add(mesh);return mesh;}) as [THREE.Mesh,THREE.Mesh];
      this.rakes.push({run,near:meshes[0],far:meshes[1],site:this.sites.find(site=>site.industryId===run.siteId),centre:new THREE.Vector3((run.a.x+run.b.x)/2,(run.a.y+run.b.y)/2,(run.a.z+run.b.z)/2),distanceM:Number.NaN,lod:-1,triangles:[triangleCount(near.geometry),triangleCount(far.geometry)]});
    }
  }
  /** The work clock of a site: it stands while the works stands, so the rake stands with it. */
  private siteTime(site:Site|undefined):number {const main=site?.slots.find(slot=>slot.instance.role==='main')??site?.slots[0];return main?main.batches.instances.localTime(main.index):0;}
  /** One matrix per works whose rake is in sight and has moved. On the low tier the rake stands where it is. */
  private moveRakes(force:boolean):void {
    const moving=this.uniforms.rfWorkMotion.value>0,camera=this.context.camera.position;
    for(const rake of this.rakes){
      const away=rake.centre.distanceTo(camera),lod:0|1|-1=away>RAKE_RANGE_M*(rake.lod>=0?HYSTERESIS:1)?-1:away<RAKE_NEAR_M*(rake.lod===0?HYSTERESIS:1)?0:1;
      if(lod!==rake.lod){rake.lod=lod;rake.near.visible=lod===0;rake.far.visible=lod===1;force=true;}
      if(lod<0||!force&&!moving)continue;
      const travel=rakeTravel(rake.run,this.siteTime(rake.site)).distanceM;if(!force&&Math.abs(travel-rake.distanceM)<.002)continue;
      rake.distanceM=travel;const run=rake.run,along=(WORKS_RAILWAY.endM+travel)/run.lengthM,mesh=lod===0?rake.near:rake.far;
      mesh.position.set(run.a.x+(run.b.x-run.a.x)*along,run.a.y+(run.b.y-run.a.y)*along,run.a.z+(run.b.z-run.a.z)*along);mesh.updateMatrix();this.railWrites++;
    }
  }
  /** Where every rake stands and whether it moves. */
  rakeReports():WorksRakeReport[] {
    const still=this.uniforms.rfWorkMotion.value<=0;
    return this.rakes.map(rake=>{const clock=rakeTravel(rake.run,this.siteTime(rake.site)),travel=still&&!Number.isNaN(rake.distanceM)?{...clock,distanceM:rake.distanceM,moving:false}:clock,run=rake.run,along=(WORKS_RAILWAY.endM+travel.distanceM)/run.lengthM,industry=this.state?.industries.find(item=>item.id===run.siteId);
      return {siteId:run.siteId,definitionId:run.definitionId,models:run.rake.map(item=>item.model),lengthM:run.lengthM,travelM:run.travelM,cycleS:run.cycleS,distanceM:travel.distanceM,moving:travel.moving&&Boolean(rake.site?.status?.running)&&Boolean(industry),x:run.a.x+(run.b.x-run.a.x)*along,y:run.a.y+(run.b.y-run.a.y)*along,z:run.a.z+(run.b.z-run.a.z)*along,a:{...run.a},b:{...run.b}};});
  }

  /** Call once per frame after the realism clock advanced and before the scene is drawn. */
  update(previous:Readonly<GameState>,current:Readonly<GameState>,alpha:number):void {
    if(this.disposed)return;
    this.state=current;this.advanceClock((previous.tick+(current.tick-previous.tick)*alpha)*.05);
    if(debug&&!this.probed)this.attachProbe();
    if(this.wallS-this.lastStateS>=STATE_INTERVAL_S){this.lastStateS=this.wallS;this.syncState(false);}
    if(this.lastCamera.distanceToSquared(this.context.camera.position)>64)this.updateLod();
    if(this.rakes.length)this.moveRakes(false);
    if(this.wallS-this.lastSmokeS>=SMOKE_INTERVAL_S){this.lastSmokeS=this.wallS;this.smoke.refresh(this.context.controlsTarget(),this.smokeCap(),this.workTimeS);}
  }
  /** True when the year or an industry level asks for other models; FjordRenderer then rebuilds the scenery. */
  get needsRebuild():boolean {return this.stale;}

  /** The work clock follows the simulation, at most at twice real time, and rests while the game is paused. */
  private advanceClock(simS:number):void {
    const visualS=this.context.shared.uniforms.rfTime.value,stepS=Number.isNaN(this.lastVisualS)?0:Math.min(.25,Math.max(0,visualS-this.lastVisualS));
    let simStepS=Number.isNaN(this.lastSimS)?0:simS-this.lastSimS;if(!(simStepS>0)||simStepS>60)simStepS=0;
    this.lastVisualS=visualS;this.lastSimS=simS;
    // In the reproducible test clock every simulated second counts; otherwise real time caps the step.
    this.workTimeS+=getVisualClockMode()==='simulation'?simStepS:Math.min(simStepS,stepS*2);
    this.wallS=performance.now()/1000;this.uniforms.rfWorkTime.value=this.workTimeS;
  }
  private applyQuality():void {
    // Tier low is static; a stored quality from before the `works` tier existed follows its preset.
    this.uniforms.rfWorkMotion.value=tierLevel(this.context.shared.quality.works)>=2&&!reducedMotion?.matches?1:0;
    this.lastSmokeS=this.lastStateS=-Infinity;
  }
  private smokeCap():number {const tier=this.uniforms.rfWorkMotion.value>0?tierLevel(this.context.shared.quality.works):0;return tier>=3?96:tier===2?48:0;}

  private syncState(force:boolean):void {
    const state=this.state;if(!state)return;const year=currentYear(state);let emittersChanged=false;
    this.uniforms.rfWorkGlow.value=tierLevel(this.context.shared.quality.bloom)>=2?1.5+4.5*this.context.shared.uniforms.rfWindowGlow.value:1;
    for(const site of this.sites){
      const industry=site.industryId?state.industries.find(item=>item.id===site.industryId):undefined;
      if(!industry){if(force)for(const slot of site.slots)slot.batches.instances.setFill(slot.index,1);continue;}
      const spec=worksSiteFor(industry.definitionId,this.context.region,year),variant=spec?spec.groups.map(group=>worksVariant(group.main,year,industryLevel(state,industry)).model).join('|'):'';
      if(variant!==site.variant)this.stale=true;
      const status=workStatus(industry,industryDefinition(industry.definitionId),this.forced.get(industry.id)??null),signature=workSignature(industry,status,site.fills);site.status=status;
      if(!force&&signature===site.signature)continue;site.signature=signature;
      for(const slot of site.slots){
        const values=slot.batches.instances,fill=workFill(industry,status,slot.instance.fill);
        // Doors and other state-driven parts stand open while the works runs.
        // A fresh scene shows the state as it is; later changes ramp.
        if(force)values.init(slot.index,{running:status.running,fill,state:status.running?1:0,phaseS:values.a.getX(slot.index)});
        else{values.setRunning(slot.index,status.running);values.setFill(slot.index,fill);values.setState(slot.index,status.running?1:0);}
      }
      for(const emitter of site.emitters){
        if(emitter.kind==='lamp'||!force&&status.running===(emitter.stopAt===Infinity))continue;
        // Stopping keeps the start, so puffs already in the air drift on.
        if(status.running){emitter.startAt=force?-1e6:this.workTimeS;emitter.stopAt=Infinity;}else emitter.stopAt=force?-Infinity:this.workTimeS;
        emittersChanged=true;
      }
    }
    if(emittersChanged)this.lastSmokeS=-Infinity;
  }

  private updateLod():void {
    const camera=this.context.camera.position;this.lastCamera.copy(camera);
    // Brook, launder, trestle and plinths are small things: beyond 900 m they are not drawn.
    if(this.brook){this.brook.geometry.boundingSphere??this.brook.geometry.computeBoundingSphere();const sphere=this.brook.geometry.boundingSphere!;this.brook.visible=sphere.center.distanceTo(camera)<sphere.radius+BROOK_RANGE_M;}
    for(const batches of this.batches){
      let near=false,far=false,changed=false;
      for(const slot of batches.slots){
        const distance=slot.position.distanceTo(camera),role=slot.instance.role,range=role==='main'?Infinity:role==='figure'?FIGURE_RANGE_M:PROP_RANGE_M,nearM=role==='figure'?FIGURE_NEAR_M:NEAR_M;
        const shown=distance<range*(slot.lod>=0?HYSTERESIS:1),lod:0|1|-1=!shown?-1:distance<nearM*(slot.lod===0?HYSTERESIS:1)?0:1;
        if(lod!==slot.lod){slot.lod=lod;batches.near.mesh.setMatrixAt(slot.index,lod===0?slot.matrix:ZERO);batches.far.mesh.setMatrixAt(slot.index,lod===1?slot.matrix:ZERO);changed=true;}
        if(lod===0)near=true;else if(lod===1)far=true;
      }
      batches.near.mesh.visible=near;batches.far.mesh.visible=far;if(!changed)continue;
      batches.near.mesh.instanceMatrix.needsUpdate=true;batches.far.mesh.instanceMatrix.needsUpdate=true;
      // Each level is culled by the instances it shows, so a quay 12 km away costs no draw here.
      for(const [lod,mesh] of [batches.near.mesh,batches.far.mesh].entries()){const sphere=mesh.boundingSphere!;sphere.radius=-1;for(const slot of batches.slots)if(slot.lod===lod){if(sphere.radius<0)sphere.copy(slot.bounds);else sphere.union(slot.bounds);}}
    }
  }

  diagnostics():WorksDiagnostics {
    let animated=0,calls=(this.ground?1:0)+(this.brook?.visible?1:0)+(this.smoke.mesh.visible?1:0),triangles=(this.ground?triangleCount(this.ground.geometry):0)+(this.brook?.visible?triangleCount(this.brook.geometry):0),writes=this.smoke.writes;
    for(const batches of this.batches){
      writes+=batches.instances.writes;
      for(const [lod,batch] of [batches.near,batches.far].entries())if(batch.mesh.visible){calls++;triangles+=batches.triangles[lod as 0|1]*batch.mesh.count;}
      if(batches.near.animated&&this.uniforms.rfWorkMotion.value>0)for(const slot of batches.slots)if(slot.lod>=0&&batches.instances.isRunning(slot.index))animated++;
    }
    for(const mesh of this.railTracks){calls++;triangles+=triangleCount(mesh.geometry);}
    for(const rake of this.rakes)if(rake.lod>=0){calls++;triangles+=rake.triangles[rake.lod===0?0:1];}
    const works=this.sites.filter(site=>site.industryId!==null);
    return {railway:{runs:this.rakes.length,tracks:this.railTracks.length,writes:this.railWrites,skipped:[...this.railway.skipped]},sites:works.length,instances:this.batches.reduce((sum,item)=>sum+item.slots.length,0),animated,active:works.filter(site=>site.status?.running).length,stalled:works.filter(site=>site.status&&!site.status.running).length,particles:this.smoke.particles,calls,triangles,writes,motion:this.uniforms.rfWorkMotion.value>0,workTimeS:this.workTimeS,planMs:Math.round(this.planMs),buildMs:Math.round(this.buildMs),skipped:[...this.plan.skipped],models:this.batches.map(item=>item.model).sort()};
  }
  /** Holds an industry running or stalled whatever its store says; null returns it to the simulation. */
  force(industryId:string,mode:ForcedWork):boolean {
    if(!this.sites.some(site=>site.industryId===industryId))return false;if(mode)this.forced.set(industryId,mode);else this.forced.delete(industryId);this.syncState(false);return true;
  }
  siteReports():WorksSiteReport[] {
    const state=this.state;if(!state)return [];
    return this.sites.filter(site=>site.industryId!==null).map(site=>{
      const industry=state.industries.find(item=>item.id===site.industryId)!,main=site.slots.find(slot=>slot.instance.role==='main')??site.slots[0]!,status=site.status??workStatus(industry,industryDefinition(industry.definitionId));
      return {id:industry.id,definitionId:industry.definitionId,models:[...new Set(site.slots.map(slot=>slot.instance.model))],running:status.running,reason:status.reason,forced:this.forced.get(industry.id)??null,fill:workFill(industry,status,'total'),localTimeS:main.batches.instances.localTime(main.index),position:{x:main.position.x,y:main.position.y,z:main.position.z}};
    });
  }
  private attachProbe():void {
    const probe=(globalThis as {__railProbe?:{works?:WorksProbe}}).__railProbe;if(!probe)return;this.probed=true;
    this.probe={force:(id,mode)=>this.force(id,mode),sites:()=>this.siteReports(),diagnostics:()=>this.diagnostics(),look:(target,offset)=>{this.context.controlsTarget().set(target.x,target.y,target.z);this.context.camera.position.set(target.x+offset.x,target.y+offset.y,target.z+offset.z);},show:visible=>{this.group.visible=visible;},grounds:()=>[...this.plan.grounds],rakes:()=>this.rakeReports(),brooks:()=>[...this.plan.brooks],approaches:()=>[...this.plan.approaches],instances:()=>this.batches.flatMap(item=>item.slots.map(slot=>({model:item.model,siteId:slot.instance.siteId,x:slot.position.x,y:slot.position.y,z:slot.position.z})))};probe.works=this.probe;
  }

  private release():void {
    for(const batches of this.batches){this.group.remove(batches.near.mesh,batches.far.mesh);batches.near.dispose();batches.far.dispose();}
    this.batches=[];this.sites=[];
    for(const mesh of this.railTracks){this.group.remove(mesh);mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();}
    // A rake's geometry is its own; its material belongs to the pack.
    for(const rake of this.rakes)for(const mesh of [rake.near,rake.far]){this.group.remove(mesh);mesh.geometry.dispose();}
    this.railTracks=[];this.rakes=[];
    for(const mesh of [this.ground,this.brook])if(mesh){this.group.remove(mesh);mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();}
    this.ground=this.brook=null;
    this.smoke.setEmitters([]);this.smoke.refresh(this.context.controlsTarget(),0,this.workTimeS);
  }
  dispose():void {
    if(this.disposed)return;this.release();this.disposed=true;this.unsubscribe();this.smoke.dispose();this.depthMaterial.dispose();this.context.scene.remove(this.group);
    const probe=(globalThis as {__railProbe?:{works?:WorksProbe}}).__railProbe;if(probe&&probe.works===this.probe)delete probe.works;
  }
}

const triangleCount=(geometry:THREE.BufferGeometry):number=>(geometry.index?.count??geometry.getAttribute('position').count)/3;

/** The empties of a model that lie on one of its floors, decks or platforms: an upward face passes
 * under the empty within a hand of its height. A man placed there stands on the building; at every
 * other empty he stands on the natural ground, which on a slope lies below the floor. */
function supportedAnchors(root:THREE.Object3D,anchors:WorksAnchors):Set<string> {
  const names=Object.keys(anchors).filter(name=>/^(worker|crane)_\d+$/.test(name)),found=new Set<string>();if(!names.length)return found;
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
  root.traverse(object=>{
    if(!(object instanceof THREE.Mesh)||found.size===names.length)return;const positions=object.geometry.getAttribute('position'),index=object.geometry.getIndex(),count=index?index.count:positions.count;
    for(let at=0;at<count;at+=3){
      a.fromBufferAttribute(positions,index?index.getX(at):at).applyMatrix4(object.matrixWorld);b.fromBufferAttribute(positions,index?index.getX(at+1):at+1).applyMatrix4(object.matrixWorld);c.fromBufferAttribute(positions,index?index.getX(at+2):at+2).applyMatrix4(object.matrixWorld);
      const area=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);if(Math.abs(area)<1e-6)continue;
      for(const name of names){
        if(found.has(name))continue;const [x,y,z]=anchors[name]!,u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/area,v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/area,w=1-u-v;
        if(u<0||v<0||w<0)continue;const height=u*a.y+v*b.y+w*c.y;if(height<=y+.12&&height>=y-.3)found.add(name);
      }
    }
  });
  return found;
}
