/* Draws the production sites: works buildings with baked motion, their yards, stock piles,
 * cranes, people, moored ships and smoke.
 *
 * COST. One instanced draw per model and level of detail, one merged mesh for all yards, one
 * batch for all smoke. Per frame this file advances the work clock and compares three numbers;
 * industry state is read twice a second and instance attributes are written only for a site
 * whose state changed (see `writes` in the diagnostics). Level of detail is re-evaluated when
 * the camera has moved 8 m.
 *
 * Both levels of a model share one `WorkInstances`, and an instance keeps its slot in both:
 * the level that is not shown holds a zero matrix there. A state change is one write.
 */
import * as THREE from 'three';
import type {GameState,Industry} from '../../domain/model.js';
import type {GridTerrain} from '../../world/terrain.js';
import type {SettlementAccess} from '../../world/settlement-access.js';
import {industryDefinition} from '../../content/industries.js';
import {currentYear} from '../../simulation/calendar.js';
import {tierLevel} from '../graphics-quality.js';
import {getVisualClockMode} from '../realism/realism-pipeline.js';
import type {RealismShared} from '../realism/shared.js';
import {cargoTint,worksSiteFor,worksVariant,type WorksFill,type WorksRegion} from './works-catalogue.js';
import {coveredByWorks,isLegacyIndustryPlot,planWorks,type WorksAnchors,type WorksInstance,type WorksPlan,type WorksYard} from './works-placement.js';
import {workFill,workSignature,workStatus,type ForcedWork,type WorkStatus} from './works-state.js';
import {WorkBatch,WorkInstances,createWorkDepthMaterial,workUniforms,type WorkUniforms} from './work-motion.js';
import {WorkSmoke,type SmokeEmitter} from './smoke.js';

export interface WorksDiagnostics {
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
export interface WorksProbe {force(industryId:string,mode:ForcedWork):boolean;sites():WorksSiteReport[];diagnostics():WorksDiagnostics;/** Aims the camera at a point from an offset in metres. */look(target:{x:number;y:number;z:number},offset:{x:number;y:number;z:number}):void;/** Placed models, for evidence shots. */instances():{model:string;siteId:string;x:number;y:number;z:number}[];/** Hides or shows everything this module draws, to measure what it costs. */show(visible:boolean):void}

/** A building plot as the settlement placement emits it. */
export interface LegacyPlot {id:string;assetId:string;x:number;z:number;townId:string|null;composition?:string;footprintRadiusM:number;scale:number}
interface ModelInfo {anchors:WorksAnchors;emitters:{at:readonly [number,number,number];kind:SmokeEmitter['kind']}[]}
interface Slot {readonly instance:WorksInstance;readonly index:number;readonly batches:ModelBatches;readonly matrix:THREE.Matrix4;readonly position:THREE.Vector3;/** World bounds of this instance with room for its moving parts. */readonly bounds:THREE.Sphere;lod:0|1|-1}
interface ModelBatches {readonly model:string;readonly near:WorkBatch;readonly far:WorkBatch;readonly instances:WorkInstances;readonly slots:Slot[];readonly triangles:[number,number]}
interface Site {readonly id:string;readonly industryId:string|null;readonly slots:Slot[];readonly emitters:SmokeEmitter[];readonly fills:WorksFill[];signature:string;status:WorkStatus|null;variant:string}

const NEAR_M=300,HYSTERESIS=1.15,PROP_RANGE_M=450,FIGURE_RANGE_M=220,FIGURE_NEAR_M=70,STATE_INTERVAL_S=.5,SMOKE_INTERVAL_S=.5;
const ZERO=new THREE.Matrix4().makeScale(0,0,0);
const reducedMotion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
const debug=import.meta.env?.DEV===true||import.meta.env?.MODE==='test';

/** Industry level 1 to 3. The simulation has no levels yet; a later schema stores them here. */
export const industryLevel=(state:Readonly<GameState>,industry:Readonly<Industry>):number=>(state.operations as unknown as {industryState?:Record<string,{level?:number}>}).industryState?.[industry.id]?.level??1;

export interface WorksContext {
  readonly scene:THREE.Scene;readonly camera:THREE.PerspectiveCamera;readonly terrain:GridTerrain;readonly shared:RealismShared;
  readonly region:WorksRegion|null;
  /** Merged levels of every loaded asset, as FjordRenderer keeps them. */
  readonly assetLevels:ReadonlyMap<string,readonly THREE.Object3D[]>;
  readonly controlsTarget:()=>THREE.Vector3;
  /** Colours of open ground and of bare soil, for the yards. */
  readonly groundColor:string;readonly soilColor:string;
}

export class WorksRenderer {
  readonly group=new THREE.Group();
  readonly uniforms:WorkUniforms;
  private readonly depthMaterial:THREE.MeshDepthMaterial;
  private readonly smoke:WorkSmoke;
  private readonly info=new Map<string,ModelInfo>();
  private readonly forced=new Map<string,ForcedWork>();
  private plan:WorksPlan={instances:[],yards:[],footprints:[],drawn:[],skipped:[]};
  private batches:ModelBatches[]=[];
  private sites:Site[]=[];
  private yards:THREE.Mesh|null=null;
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
      if(object.name.startsWith('smoke_origin'))emitters.push({at:chimneyTop(root,point),kind:'smoke'});else if(object.name.startsWith('steam_origin'))emitters.push({at,kind:'steam'});else if(/^lamp(_\d+)?$/.test(object.name)&&id.includes('quay'))emitters.push({at,kind:'lamp'});
    });
    this.info.set(id,{anchors,emitters});
  }

  /** Plans the sites for a state. FjordRenderer calls this before it places the settlement
   * buildings, so the older industry stand-ins can be left out and the yards kept free. */
  prepare(state:Readonly<GameState>,plots:readonly LegacyPlot[]):WorksPlan {
    this.state=state;const started=performance.now();
    // Stand-in buildings of the older placement are no obstacle: they go when the site is drawn.
    const obstacles=plots.filter(plot=>!isLegacyIndustryPlot(plot,state)).map(plot=>({x:plot.x,z:plot.z,radiusM:plot.footprintRadiusM*plot.scale}));
    this.plan=planWorks({terrain:this.context.terrain,state,region:this.context.region,year:currentYear(state),level:industry=>industryLevel(state,industry),anchors:model=>this.context.assetLevels.has(model)?this.info.get(model)?.anchors:undefined,obstacles});
    this.yardList=null;this.planMs=performance.now()-started;return this.plan;
  }
  /** True where a yard or quay lies: FjordRenderer plants no tree there. */
  covers(x:number,z:number,marginM:number):boolean {return coveredByWorks(this.plan,x,z,marginM);}
  /** True for a building of the older placement that this module replaces. */
  replaces(plot:LegacyPlot):boolean {return this.state!==null&&isLegacyIndustryPlot(plot,this.state,this.plan.drawn);}
  /** Ground the yards and quays occupy, in the shape the settlement code expects of a building plot. */
  yardPlots():{id:string;assetId:string;townId:null;composition:'industry';x:number;y:number;z:number;rotationY:number;scale:number;footprintRadiusM:number}[] {
    if(this.yardList)return this.yardList;return this.yardList=this.computeYardPlots();
  }
  private yardList:ReturnType<WorksRenderer['computeYardPlots']>|null=null;
  private computeYardPlots():{id:string;assetId:string;townId:null;composition:'industry';x:number;y:number;z:number;rotationY:number;scale:number;footprintRadiusM:number}[] {
    return this.plan.footprints.map((item,index)=>({id:`works-yard:${index}`,assetId:'works-yard',townId:null,composition:'industry' as const,x:item.x,y:item.y,z:item.z,rotationY:item.yaw,scale:1,footprintRadiusM:item.radiusM}));
  }

  /** Builds the meshes of the last plan. `paths` keeps props on open ground off the village roads. */
  build(state:Readonly<GameState>,paths:Readonly<Pick<SettlementAccess,'paths'>>):void {
    if(this.disposed)return;const started=performance.now();
    // What every instance was doing, so a rebuild (new track, new era) does not restart the wheels.
    const kept=new Map<string,number[]>(),ordinal=new Map<string,number>(),keyOf=(slot:Slot)=>{const base=`${slot.instance.siteId}|${slot.instance.model}`,n=ordinal.get(base)??0;ordinal.set(base,n+1);return `${base}|${n}`;};
    for(const batches of this.batches)for(const slot of batches.slots){const {a,b}=batches.instances;kept.set(keyOf(slot),[a.getX(slot.index),a.getY(slot.index),a.getZ(slot.index),b.getX(slot.index),b.getY(slot.index),b.getZ(slot.index)]);}
    ordinal.clear();this.release();this.state=state;this.stale=false;
    const onRoad=(x:number,z:number)=>paths.paths.some(path=>path.points.some((point,index)=>{if(index===0)return false;const a=path.points[index-1]!,dx=point.x-a.x,dz=point.z-a.z,length=dx*dx+dz*dz,t=length===0?0:Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/length));return Math.hypot(x-a.x-dx*t,z-a.z-dz*t)<path.width/2+2;}));
    const placed=this.plan.instances.filter(item=>this.context.assetLevels.has(item.model)&&!(item.onTerrain&&onRoad(item.x,item.z)));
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
    this.sites=[...sites.values()];this.yards=this.buildYards(this.plan.yards);if(this.yards)this.group.add(this.yards);
    this.smoke.setEmitters(this.sites.flatMap(site=>site.emitters));
    this.syncState(true);
    if(kept.size){
      for(const batches of this.batches)for(const slot of batches.slots){const was=kept.get(keyOf(slot));if(!was)continue;const {a,b}=batches.instances;a.setXYZ(slot.index,was[0]!,was[1]!,was[2]!);b.setXYZ(slot.index,was[3]!,was[4]!,was[5]!);a.needsUpdate=b.needsUpdate=true;}
      // A site that started or stopped meanwhile ramps from where it was.
      for(const site of this.sites)site.signature='';this.syncState(false);
    }
    this.lastCamera.set(Infinity,0,0);this.updateLod();this.lastSmokeS=-Infinity;this.buildMs=performance.now()-started;
  }

  /** Call once per frame after the realism clock advanced and before the scene is drawn. */
  update(previous:Readonly<GameState>,current:Readonly<GameState>,alpha:number):void {
    if(this.disposed)return;
    this.state=current;this.advanceClock((previous.tick+(current.tick-previous.tick)*alpha)*.05);
    if(debug&&!this.probed)this.attachProbe();
    if(this.wallS-this.lastStateS>=STATE_INTERVAL_S){this.lastStateS=this.wallS;this.syncState(false);}
    if(this.lastCamera.distanceToSquared(this.context.camera.position)>64)this.updateLod();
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

  /** One mesh for every yard: trodden ground a hand above the highest ground under it, a grassy
   * rim, and a bank down to the terrain. The outline is rounded and a little uneven, so it
   * reads as worn ground and not as a slab. */
  private buildYards(yards:readonly WorksYard[]):THREE.Mesh|null {
    if(!yards.length)return null;
    const {terrain}=this.context,positions:number[]=[],colours:number[]=[],index:number[]=[];
    const grass=new THREE.Color(this.context.groundColor).lerp(new THREE.Color('#7b7440'),.35),worn=new THREE.Color(this.context.soilColor).lerp(new THREE.Color('#7d776b'),.4),rim=worn.clone().lerp(grass,.6);
    const clampX=(x:number)=>Math.max(0,Math.min(terrain.widthM,x)),clampZ=(z:number)=>Math.max(0,Math.min(terrain.depthM,z)),hash=(a:number,b:number)=>((Math.sin(a*12.9898+b*78.233)*43758.5453)%1+1)%1;
    const push=(x:number,y:number,z:number,colour:THREE.Color)=>{positions.push(x,y,z);colours.push(colour.r,colour.g,colour.b);return positions.length/3-1;};
    for(const yard of yards){
      const cos=Math.cos(yard.yaw),sin=Math.sin(yard.yaw),world=(lx:number,lz:number):[number,number]=>[yard.x+lx*cos+lz*sin,yard.z-lx*sin+lz*cos];
      // A rounded rectangle walked once, a point every 4 m or so, each nudged in or out by up to 0.8 m.
      const radius=Math.min(6,yard.halfX*.35,yard.halfZ*.35),outline:{lx:number;lz:number;nx:number;nz:number}[]=[];
      const side=(ax:number,az:number,bx:number,bz:number,nx:number,nz:number)=>{const steps=Math.max(1,Math.round(Math.hypot(bx-ax,bz-az)/4));for(let i=0;i<steps;i++)outline.push({lx:ax+(bx-ax)*i/steps,lz:az+(bz-az)*i/steps,nx,nz});};
      const arc=(cx:number,cz:number,from:number)=>{for(let i=0;i<4;i++){const angle=from+i/4*Math.PI/2;outline.push({lx:cx+Math.cos(angle)*radius,lz:cz+Math.sin(angle)*radius,nx:Math.cos(angle),nz:Math.sin(angle)});}};
      const hx=yard.halfX,hz=yard.halfZ;
      side(-hx+radius,-hz,hx-radius,-hz,0,-1);arc(hx-radius,-hz+radius,-Math.PI/2);side(hx,-hz+radius,hx,hz-radius,1,0);arc(hx-radius,hz-radius,0);
      side(hx-radius,hz,-hx+radius,hz,0,1);arc(-hx+radius,hz-radius,Math.PI/2);side(-hx,hz-radius,-hx,-hz+radius,-1,0);arc(-hx+radius,-hz+radius,Math.PI);
      const centre=push(yard.x,yard.y,yard.z,worn);
      const rings=outline.map((point,at)=>{
        const nudge=(hash(yard.x+at*1.7,yard.z-at*.9)-.5)*1.6,ex=point.lx+point.nx*nudge,ez=point.lz+point.nz*nudge;
        let reach=1,ground=yard.y;
        for(let pass=0;pass<3;pass++){const [x,z]=world(ex+point.nx*reach,ez+point.nz*reach);ground=terrain.sample(clampX(x),clampZ(z)).elevationM;reach=1+Math.max(0,yard.y-ground)*1.7;}
        const [ix,iz]=world(ex-point.nx*3,ez-point.nz*3),[tx,tz]=world(ex,ez),[bx,bz]=world(ex+point.nx*reach,ez+point.nz*reach);
        return {inner:push(ix,yard.y,iz,worn),edge:push(tx,yard.y,tz,rim),foot:push(clampX(bx),Math.min(yard.y,ground)-.35,clampZ(bz),grass)};
      });
      for(let i=0;i<rings.length;i++){
        const a=rings[i]!,b=rings[(i+1)%rings.length]!;
        index.push(centre,b.inner,a.inner,a.inner,b.inner,a.edge,b.inner,b.edge,a.edge,a.edge,b.edge,a.foot,b.edge,b.foot,a.foot);
      }
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));geometry.setIndex(index);geometry.computeVertexNormals();
    const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,metalness:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});material.name='works-yard';
    // Grain without a texture: two octaves of value noise over the world position.
    material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('void main() {','varying vec2 vRfYard;\nvoid main() {').replace('#include <begin_vertex>','#include <begin_vertex>\n\tvRfYard=(modelMatrix*vec4(transformed,1.0)).xz;');
      shader.fragmentShader=shader.fragmentShader.replace('void main() {',`varying vec2 vRfYard;
float rfYardHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float rfYardNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(rfYardHash(i),rfYardHash(i+vec2(1.0,0.0)),f.x),mix(rfYardHash(i+vec2(0.0,1.0)),rfYardHash(i+vec2(1.0,1.0)),f.x),f.y);}
void main() {`).replace('#include <color_fragment>','#include <color_fragment>\n\tdiffuseColor.rgb*=.7+.34*rfYardNoise(vRfYard*.22)+.24*rfYardNoise(vRfYard*1.9)+.1*rfYardNoise(vRfYard*7.0);');
    };
    material.customProgramCacheKey=()=>'rf-works-yard-v1';
    const mesh=new THREE.Mesh(geometry,material);mesh.name='works-yards';mesh.receiveShadow=true;mesh.castShadow=false;mesh.matrixAutoUpdate=false;mesh.userData.noReflection=true;return mesh;
  }

  diagnostics():WorksDiagnostics {
    let animated=0,calls=(this.yards?1:0)+(this.smoke.mesh.visible?1:0),triangles=this.yards?triangleCount(this.yards.geometry):0,writes=this.smoke.writes;
    for(const batches of this.batches){
      writes+=batches.instances.writes;
      for(const [lod,batch] of [batches.near,batches.far].entries())if(batch.mesh.visible){calls++;triangles+=batches.triangles[lod as 0|1]*batch.mesh.count;}
      if(batches.near.animated&&this.uniforms.rfWorkMotion.value>0)for(const slot of batches.slots)if(slot.lod>=0&&batches.instances.isRunning(slot.index))animated++;
    }
    const works=this.sites.filter(site=>site.industryId!==null);
    return {sites:works.length,instances:this.batches.reduce((sum,item)=>sum+item.slots.length,0),animated,active:works.filter(site=>site.status?.running).length,stalled:works.filter(site=>site.status&&!site.status.running).length,particles:this.smoke.particles,calls,triangles,writes,motion:this.uniforms.rfWorkMotion.value>0,workTimeS:this.workTimeS,planMs:Math.round(this.planMs),buildMs:Math.round(this.buildMs),skipped:[...this.plan.skipped],models:this.batches.map(item=>item.model).sort()};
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
    this.probe={force:(id,mode)=>this.force(id,mode),sites:()=>this.siteReports(),diagnostics:()=>this.diagnostics(),look:(target,offset)=>{this.context.controlsTarget().set(target.x,target.y,target.z);this.context.camera.position.set(target.x+offset.x,target.y+offset.y,target.z+offset.z);},show:visible=>{this.group.visible=visible;},instances:()=>this.batches.flatMap(item=>item.slots.map(slot=>({model:item.model,siteId:slot.instance.siteId,x:slot.position.x,y:slot.position.y,z:slot.position.z})))};probe.works=this.probe;
  }

  private release():void {
    for(const batches of this.batches){this.group.remove(batches.near.mesh,batches.far.mesh);batches.near.dispose();batches.far.dispose();}
    this.batches=[];this.sites=[];
    if(this.yards){this.group.remove(this.yards);this.yards.geometry.dispose();(this.yards.material as THREE.Material).dispose();this.yards=null;}
    this.smoke.setEmitters([]);this.smoke.refresh(this.context.controlsTarget(),0,this.workTimeS);
  }
  dispose():void {
    if(this.disposed)return;this.release();this.disposed=true;this.unsubscribe();this.smoke.dispose();this.depthMaterial.dispose();this.context.scene.remove(this.group);
    const probe=(globalThis as {__railProbe?:{works?:WorksProbe}}).__railProbe;if(probe&&probe.works===this.probe)delete probe.works;
  }
}

const triangleCount=(geometry:THREE.BufferGeometry):number=>(geometry.index?.count??geometry.getAttribute('position').count)/3;

/** Where the smoke of a `smoke_origin` leaves the model. Two delivered models carry the empty
 * metres beside their chimney, hanging in the air; there the nearest high point of the mesh is
 * taken instead: the highest vertex within 12 m that is no more than 3 m lower. */
function chimneyTop(root:THREE.Object3D,origin:THREE.Vector3):readonly [number,number,number] {
  let below=-Infinity,found=false;const vertex=new THREE.Vector3(),best=new THREE.Vector3(0,-Infinity,0);
  root.traverse(object=>{
    if(!(object instanceof THREE.Mesh))return;const positions=object.geometry.getAttribute('position');
    for(let index=0;index<positions.count;index++){
      vertex.fromBufferAttribute(positions,index).applyMatrix4(object.matrixWorld);const flat=Math.hypot(vertex.x-origin.x,vertex.z-origin.z);
      if(flat<1.5)below=Math.max(below,vertex.y);
      if(flat<12&&vertex.y>=origin.y-3&&vertex.y>best.y){best.copy(vertex);found=true;}
    }
  });
  return origin.y-below<=2||!found?[origin.x,origin.y,origin.z]:[best.x,best.y+.3,best.z];
}
