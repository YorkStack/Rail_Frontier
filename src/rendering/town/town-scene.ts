/** Towns in the scene: houses with two detail levels, construction sites and the growth
 * of both. FjordRenderer owns the group and the roads; this class fills and updates them.
 *
 * Costs: houses are instanced per model and detail level; a model nobody stands near costs
 * no draw call for its detailed level. Per frame only `updateLod` runs, and it returns at
 * once while the camera rests. Everything else runs when the town state changes, which the
 * renderer checks once per game day (`changed`).
 */
import * as THREE from 'three';
import type {GameState} from '../../domain/model.js';
import type {GridTerrain} from '../../world/terrain.js';
import type {BuildingAccess} from '../../world/building-access.js';
import {elapsedDays} from '../../simulation/calendar.js';
import type {GraphicsQuality} from '../graphics-quality.js';
import {referencedAssetIds,siteStageAssets} from './catalogue.js';
import {planTownLayout,type TownBase,type TownLayout,type WorkGroundPlot} from './layout.js';
import {townRegion,type TownPlot} from './plots.js';
import {composeSite,siteStageOf} from './site-composition.js';
import {ConstructionSites,SiteLibrary,type SiteTown} from './sites.js';
import {TownFastForward,townSignature,type FastForwardOptions} from './town-state.js';

export interface TownSceneHost {
  readonly terrain:GridTerrain;readonly scene:THREE.Scene;readonly camera:THREE.PerspectiveCamera;readonly southwest:boolean;
  /** Shared visual time, seconds. */
  readonly time:{value:number};
  /** An instanced copy of a loaded model level with room for `capacity` instances, or null if the model is not loaded. */
  instanced(id:string,lod:number,capacity:number):THREE.Group|null;
  hasAsset(id:string):boolean;
  doors():ReadonlyMap<string,BuildingAccess>;
  /** Height of a loaded model in metres. */
  assetHeight(id:string):number;
  /** True for a fixture another module draws in its place (an industry shed where the works module has a model). */
  skip?(plot:TownPlot):boolean;
  /** Ground other modules occupy (works buildings, quays, brooks): no street crosses it, and grass and shadow stand-ins take it as built on. */
  workGrounds?():readonly WorkGroundPlot[];
}
interface Batch {levels:[THREE.Group,THREE.Group|null];capacity:number}
interface HouseRecord {assetId:string;x:number;y:number;z:number;matrix:THREE.Matrix4;detail:0|1}
/** A house shows its detailed model within NEAR_M and keeps it until FAR_M, so it does not flicker at the border. */
const NEAR_M=300,FAR_M=380;

export class TownScene {
  readonly sites:ConstructionSites;
  readonly fastForward=new TownFastForward();
  layout:TownLayout|null=null;
  private base:TownBase|null=null;
  private batches=new Map<string,Batch>();
  private houses:HouseRecord[]=[];
  private group:THREE.Group|null=null;
  private signature='';private day=-1;private forwardKey='';
  private finishedIds=new Set<string>();private siteIds=new Map<string,TownPlot>();
  private readonly lastCamera=new THREE.Vector3(Infinity,0,0);
  private lod={detailed:0,simplified:0};
  private first=true;
  private readonly region:ReturnType<typeof townRegion>;
  constructor(private readonly host:TownSceneHost,state:Pick<GameState,'world'>){
    this.region=townRegion(state);this.sites=new ConstructionSites(host.terrain,host.time,this.region);host.scene.add(this.sites.group);
  }
  get library():SiteLibrary {return this.sites.library;}

  /** The state the towns are drawn from: the game state, or ahead of it while the probe fast-forwards. */
  effective(state:Readonly<GameState>):Readonly<GameState> {return this.fastForward.options.days>0?this.fastForward.apply(state):state;}
  setFastForward(options:Partial<FastForwardOptions>):void {this.fastForward.set(options);this.day=-1;}
  /** True when buildings or sites differ from what is drawn. Compares at most once per game day. */
  changed(state:Readonly<GameState>):boolean {
    const day=elapsedDays(state),forward=`${this.fastForward.options.days}:${this.fastForward.options.supply}`;if(day===this.day&&forward===this.forwardKey)return false;
    this.day=day;this.forwardKey=forward;return townSignature(this.effective(state))!==this.signature;
  }
  /** Plots, sites and paths for the state. The street network is reused while railway, stations and terrain are unchanged. */
  plan(state:Readonly<GameState>):TownLayout {
    const effective=this.effective(state),layout=planTownLayout(this.host.terrain,effective,this.host.doors(),this.host.southwest,{base:this.base,workGrounds:this.host.workGrounds?.()??[]});
    this.base=layout.base;this.layout=layout;this.signature=townSignature(effective);this.day=elapsedDays(state);this.forwardKey=`${this.fastForward.options.days}:${this.fastForward.options.supply}`;return layout;
  }
  /** The renderer disposed the group that held the house batches. */
  reset():void {this.batches.clear();this.houses=[];this.group=null;this.first=true;}
  /** Houses that would stand within `clearanceM` of a new piece of track from `a` to `b`: those make way when it is built. */
  housesNearLine(a:{x:number;z:number},b:{x:number;z:number},clearanceM:number):number {
    const dx=b.x-a.x,dz=b.z-a.z,length2=dx*dx+dz*dz||1;
    return this.houses.filter(house=>{const t=Math.max(0,Math.min(1,((house.x-a.x)*dx+(house.z-a.z)*dz)/length2));return Math.hypot(house.x-a.x-dx*t,house.z-a.z-dz*t)<clearanceM;}).length;
  }

  /** Fills `group` with the houses of `layout` and rebuilds the sites. Batches move over from the previous group. */
  populate(group:THREE.Group,layout:TownLayout,quality:GraphicsQuality):void {
    const dummy=new THREE.Object3D(),counts=new Map<string,number>();this.houses=[];
    for(const plot of layout.plots){
      if(!this.host.hasAsset(plot.assetId)||this.host.skip?.(plot))continue;
      dummy.position.set(plot.x,plot.y,plot.z);dummy.rotation.set(0,plot.rotationY,0);dummy.scale.setScalar(plot.scale);dummy.updateMatrix();
      this.houses.push({assetId:plot.assetId,x:plot.x,y:plot.y,z:plot.z,matrix:dummy.matrix.clone(),detail:1});counts.set(plot.assetId,(counts.get(plot.assetId)??0)+1);
    }
    for(const [id,count] of counts){
      let batch=this.batches.get(id);
      if(!batch||batch.capacity<count){
        if(batch)for(const level of batch.levels)if(level){level.removeFromParent();disposeLevel(level);}
        // Room for a few more, so a growing town does not rebuild its batches for every house.
        const capacity=count+8,near=this.host.instanced(id,0,capacity);if(!near)continue;
        const far=this.host.instanced(id,1,capacity);near.name=`${id}:lod0`;if(far)far.name=`${id}:lod1`;
        batch={levels:[near,far],capacity};this.batches.set(id,batch);
      }
      for(const level of batch.levels)if(level&&level.parent!==group)group.add(level);
    }
    for(const [id,batch] of this.batches)if(!counts.has(id)){for(const level of batch.levels)if(level){level.removeFromParent();disposeLevel(level);}this.batches.delete(id);}
    this.group=group;
    // Shadow stand-ins and ground cover read this list. A site appears under its stage model, so its shadow is the shadow of what stands there.
    group.userData.roadPlots=[...layout.plots.filter(plot=>!this.host.skip?.(plot)),...(this.host.workGrounds?.()??[]),...layout.sites.map(site=>({...site.plot,assetId:siteStageAssets(siteStageOf(site.site.step),site.large,site.era).find(id=>this.host.hasAsset(id))??'site'}))];
    this.updateLod(true);this.rebuildSites(layout,quality);
  }
  private rebuildSites(layout:TownLayout,quality:GraphicsQuality):void {
    this.sites.setQuality(quality);
    const blocked=this.roadTest(layout),towns:SiteTown[]=[],region=this.region;
    for(const report of layout.towns){
      const mine=layout.sites.filter(site=>site.plot.townId===report.townId);if(!mine.length)continue;
      const centre=new THREE.Vector3();for(const site of mine)centre.add(new THREE.Vector3(site.plot.x,site.plot.y,site.plot.z));centre.divideScalar(mine.length);
      towns.push({townId:report.townId,centre,compositions:mine.map(site=>composeSite(site,region,(x,z,radius)=>blocked(x,z,radius,site.plot.id)))});
    }
    // A building that was a site at the last look and stands finished now gets its topping-out.
    const finished=new Set(layout.plots.filter(plot=>plot.ordinal!==undefined).map(plot=>`${plot.id}:${plot.generation}`)),toppings=[];
    for(const plot of layout.plots){const was=this.siteIds.get(plot.id);if(was&&was.generation===plot.generation&&!this.finishedIds.has(`${plot.id}:${plot.generation}`))toppings.push({x:plot.x,y:plot.y+this.host.assetHeight(plot.assetId)*plot.scale-.3,z:plot.z,townId:plot.townId??''});}
    const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.sites.sync(towns,toppings,this.host.time.value,!this.first&&!reduced);
    this.first=false;this.finishedIds=finished;this.siteIds=new Map(layout.sites.map(site=>[site.plot.id,site.plot]));
  }
  /** True where a site prop would stand on a path, a neighbour's plot or a track. */
  private roadTest(layout:TownLayout):(x:number,z:number,radius:number,own:string)=>boolean {
    const CELL=24,segments=new Map<string,[number,number,number,number,number][]>();
    for(const path of layout.access.paths)for(let i=1;i<path.points.length;i++){const a=path.points[i-1]!,b=path.points[i]!;for(let cx=Math.floor((Math.min(a.x,b.x)-6)/CELL);cx<=Math.floor((Math.max(a.x,b.x)+6)/CELL);cx++)for(let cz=Math.floor((Math.min(a.z,b.z)-6)/CELL);cz<=Math.floor((Math.max(a.z,b.z)+6)/CELL);cz++){const key=cx+':'+cz,list=segments.get(key);if(list)list.push([a.x,a.z,b.x,b.z,path.width/2]);else segments.set(key,[[a.x,a.z,b.x,b.z,path.width/2]]);}}
    const plots=layout.accessPlots;
    return (x,z,radius,own)=>{
      for(const [ax,az,bx,bz,half] of segments.get(Math.floor(x/CELL)+':'+Math.floor(z/CELL))??[]){const dx=bx-ax,dz=bz-az,length=dx*dx+dz*dz,t=length===0?0:Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/length));if(Math.hypot(x-(ax+dx*t),z-(az+dz*t))<half+radius+.2)return true;}
      for(const plot of plots)if(plot.id!==own&&Math.hypot(x-plot.x,z-plot.z)<plot.footprintRadiusM*.8+radius)return true;
      return false;
    };
  }

  /** Detailed houses near the camera, simple ones beyond, with a margin against flicker. */
  updateLod(force=false):void {
    const camera=this.host.camera;this.sites.update(camera,this.group?.visible??false);
    if(!this.group||(!force&&this.lastCamera.distanceToSquared(camera.position)<100))return;this.lastCamera.copy(camera.position);
    const lists=new Map<string,[THREE.Matrix4[],THREE.Matrix4[]]>();let detailed=0,simplified=0;
    for(const house of this.houses){
      const distance=Math.hypot(house.x-camera.position.x,house.y-camera.position.y,house.z-camera.position.z);
      if(house.detail===1&&distance<NEAR_M)house.detail=0;else if(house.detail===0&&distance>FAR_M)house.detail=1;
      const batch=this.batches.get(house.assetId);if(!batch)continue;const level=batch.levels[1]?house.detail:0;if(level===0)detailed++;else simplified++;
      let list=lists.get(house.assetId);if(!list){list=[[],[]];lists.set(house.assetId,list);}list[level].push(house.matrix);
    }
    for(const [id,batch] of this.batches)batch.levels.forEach((level,index)=>{
      if(!level)return;const matrices=lists.get(id)?.[index]??[];
      // An InstancedMesh with count 0 still costs a draw call, so an empty level is hidden.
      level.visible=matrices.length>0;
      level.traverse(object=>{if(!(object instanceof THREE.InstancedMesh))return;object.count=matrices.length;for(let i=0;i<matrices.length;i++)object.setMatrixAt(i,matrices[i]!);object.instanceMatrix.needsUpdate=true;if(matrices.length)object.computeBoundingSphere();});
    });
    this.lod={detailed,simplified};
  }
  setQuality(quality:GraphicsQuality):void {if(this.sites.setQuality(quality)&&this.layout)this.rebuildSites(this.layout,quality);}

  /** For `window.__railProbe.towns()`. */
  report():Record<string,unknown> {
    const layout=this.layout,region=this.region,wanted=referencedAssetIds(region);
    return {provider:this.fastForward.options.days>0?'fast-forward':'state',fastForwardDays:this.fastForward.options.days,supply:this.fastForward.options.supply,
      towns:layout?.towns??[],buildings:layout?.plots.filter(plot=>plot.ordinal!==undefined).length??0,sites:layout?.sites.map(site=>({id:site.id,plotId:site.plot.plotId,step:site.site.step,waiting:site.site.waiting,era:site.era,replaces:site.site.replaces,connected:site.connected,x:site.plot.x,y:site.plot.y,z:site.plot.z}))??[],
      growthPaths:layout?.growthPaths.length??0,houseLod:this.lod,siteMeshes:this.sites.diagnostics(),assets:{loaded:wanted.filter(id=>this.host.hasAsset(id)).length,missing:wanted.filter(id=>!this.host.hasAsset(id))}};
  }
  dispose():void {this.sites.dispose();this.reset();}
}
function disposeLevel(level:THREE.Object3D):void {level.traverse(object=>{if(object instanceof THREE.Mesh){object.geometry.dispose();for(const material of Array.isArray(object.material)?object.material:[object.material])material.dispose();}});}
