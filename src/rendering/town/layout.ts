/** Town layout: which building stands on which plot, where the sites are, and the paths.
 *
 * Two steps, so that a growing town never recalculates its street network (design 4.1):
 *   1. Base. The day-one buildings that still stand on their own plot, the fixtures and the
 *      stations go through the road planner (`generateSettlementAccess`) exactly as before.
 *      The result depends on railway, stations and terrain only and is cached by the caller.
 *   2. Growth. Every other building and every site (moved by a track, newly built, replaced)
 *      is added one at a time in a fixed order. Each gets a checked path from its door to
 *      the network that exists at that moment. A plot without such a path is not used: the
 *      building goes to the nearest spare plot that has one. Earlier paths never change.
 */
import type {GameState} from '../../domain/model.js';
import type {GridTerrain} from '../../world/terrain.js';
import {generateSettlementAccess,type SettlementAccess} from '../../world/settlement-access.js';
import {pathDistance,pathValidator,routeSettlementPath,type PathEntrance,type PathObstacle,type PathPoint,type SettlementPath} from '../../world/settlement-paths.js';
import {buildSettlementNavigation,SettlementNavigator} from '../../world/settlement-navigation.js';
import {placedBuildingAccess,placedStationAccess,type BuildingAccess} from '../../world/building-access.js';
import {baselineAvailable,buildingEras,type AssetAvailable,type BuildingEra} from './catalogue.js';
import {listPlots,plotRecord,railMask,resolveTownPlots,spareSlots,type BuildingRef,type PendingPlacement,type PlanSlot,type RailMask,type ResolveState,type TownPlot} from './plots.js';
import {readTownViews,type TownSiteView,type TownView} from './town-state.js';

export interface SitePlacement {readonly id:string;readonly plot:TownPlot;readonly site:TownSiteView;readonly era:BuildingEra;readonly large:boolean;readonly connected:boolean}
export interface TownReport {
  townId:string;phase:number;plots:number;free:number;blocked:number;buildings:number;initial:number;sites:number;stalled:number;demolitions:number;
  relocated:number;unplaced:number;unconnected:number;shops:number;eras:Record<BuildingEra,number>;
}
/** The part that only changes with railway, stations or terrain. */
export interface TownBase {readonly key:string;readonly plots:TownPlot[];readonly access:SettlementAccess}
export interface TownLayout {
  /** Finished buildings and fixtures: what is drawn, and `group.userData.roadPlots`. */
  readonly plots:TownPlot[];
  /** `plots` plus one record per site (assetId of the building being built, `underConstruction`). */
  readonly accessPlots:TownPlot[];
  readonly sites:SitePlacement[];
  readonly access:SettlementAccess;
  /** Paths added in step 2, also contained in `access.paths`. */
  readonly growthPaths:SettlementPath[];
  readonly towns:TownReport[];
  readonly base:TownBase;
}
export interface LayoutOptions {readonly views?:readonly TownView[];readonly base?:TownBase|null;readonly available?:AssetAvailable;readonly mask?:RailMask;readonly norwayHousesPerTown?:number}

export type LayoutState=ResolveState&Pick<GameState,'operations'>;
export const townBaseKey=(state:LayoutState):string=>JSON.stringify([state.world.seed,state.railway.revision,state.railway.nodes.length,state.railway.edges.length,state.operations.terrain.revision,state.stations.map(station=>[station.id,station.nodeId,station.layout.kind==='single-platform'?station.layout.orientationRad:0])]);

function stationSite(state:LayoutState,station:GameState['stations'][number]):{center:{x:number;y:number;z:number};yaw:number}|null {
  const node=state.railway.nodes.find(n=>n.id===station.nodeId);if(!node)return null;
  const edge=state.railway.edges.find(e=>e.from===node.id||e.to===node.id),other=edge?state.railway.nodes.find(n=>n.id===(edge.from===node.id?edge.to:edge.from)):undefined;
  return {center:node.position,yaw:station.layout.kind==='single-platform'?station.layout.orientationRad:other?Math.atan2(-(other.position.x-node.position.x),-(other.position.z-node.position.z)):0};
}
const NETWORK_STEP_M=8;
const sampleInto=(network:PathPoint[],points:readonly PathPoint[])=>{for(let i=1;i<points.length;i++){const a=points[i-1]!,b=points[i]!,n=Math.ceil(pathDistance(a,b)/NETWORK_STEP_M);for(let j=1;j<=n;j++)network.push({x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n});}if(points[0])network.push(points[0]);};
/** The road planner's own footprint test, for the few buildings added after it ran. */
function clearOf(extra:readonly PathObstacle[]){
  const point=(p:PathPoint,radius:number,ignore?:string)=>{for(const b of extra){if(b.id===ignore)continue;const dx=p.x-b.x,dz=p.z-b.z,c=Math.cos(b.rotationY),s=Math.sin(b.rotationY);if(Math.abs(c*dx-s*dz)<b.halfX+radius&&Math.abs(s*dx+c*dz)<b.halfZ+radius)return false;}return true;};
  return (a:PathPoint,b:PathPoint,width:number,ignore?:string)=>{
    const length=pathDistance(a,b),count=Math.max(1,Math.ceil(length/1.5)),dx=(b.x-a.x)/(length||1),dz=(b.z-a.z)/(length||1);
    for(let i=0;i<=count;i++){const p={x:a.x+(b.x-a.x)*i/count,z:a.z+(b.z-a.z)*i/count};if(!point(p,width*.5+.3,ignore))return false;for(const side of [-1,1])if(!point({x:p.x-dz*width*.5*side,z:p.z+dx*width*.5*side},0,ignore))return false;}
    return true;
  };
}

/** Step 1 alone: plots and paths of the day-one town under the current railway. */
export function planTownBase(terrain:GridTerrain,state:LayoutState,assets:ReadonlyMap<string,BuildingAccess>,southwest:boolean,options:LayoutOptions={}):TownBase {
  const resolved=resolveTownPlots(terrain,state,{mask:options.mask??railMask(state),available:options.available??baselineAvailable,...(options.norwayHousesPerTown===undefined?{}:{norwayHousesPerTown:options.norwayHousesPerTown})}),plots=listPlots(resolved);
  return {key:townBaseKey(state),plots,access:generateSettlementAccess(terrain,state as Readonly<GameState>,plots,assets as Map<string,BuildingAccess>,southwest)};
}

export function planTownLayout(terrain:GridTerrain,state:LayoutState,assets:ReadonlyMap<string,BuildingAccess>,southwest:boolean,options:LayoutOptions={}):TownLayout {
  const views=options.views??readTownViews(state),mask=options.mask??railMask(state),available=options.available??(assets.size?((id:string)=>assets.has(id)||baselineAvailable(id)):baselineAvailable);
  const shared={mask,available,...(options.norwayHousesPerTown===undefined?{}:{norwayHousesPerTown:options.norwayHousesPerTown})};
  const base=options.base&&options.base.key===townBaseKey(state)?options.base:planTownBase(terrain,state,assets,southwest,shared);
  const resolved=resolveTownPlots(terrain,state,{...shared,views}),{plan}=resolved,basePlots=new Map(base.plots.map(plot=>[plot.id,plot])),seed=state.world.seed;
  const plots:TownPlot[]=[],sites:SitePlacement[]=[],growthPaths:SettlementPath[]=[],access:Record<string,'connected'|'blocked'|'remote'>={...base.access.access},reports:TownReport[]=[];
  // Obstacles and entrances as the road planner saw them.
  const obstacles:PathObstacle[]=[],entrances:PathEntrance[]=[];
  for(const plot of base.plots){const asset=assets.get(plot.assetId);if(asset){const placed=placedBuildingAccess(plot,asset);obstacles.push(placed.obstacle);if(placed.entrance)entrances.push(placed.entrance);}else obstacles.push({id:plot.id,x:plot.x,z:plot.z,halfX:plot.footprintRadiusM,halfZ:plot.footprintRadiusM,rotationY:plot.rotationY});}
  for(const station of state.stations){const site=stationSite(state,station);if(!site)continue;const placed=placedStationAccess(station.id,station.townId??'',site.center,site.yaw);obstacles.push(placed.obstacle);entrances.push(placed.entrance);}
  let baseValid:ReturnType<typeof pathValidator>|null=null;
  const rerouted=new Set<string>(),extraObstacles:PathObstacle[]=[],extraEntrances:PathEntrance[]=[];
  let grew=false;

  for(const town of resolved.towns){
    const {townId}=town.town,view=town.view,report:TownReport={townId,phase:view?.phase??1,plots:town.town.slots.length,free:0,blocked:town.blocked.size,buildings:0,initial:town.town.initialCount,sites:0,stalled:0,demolitions:0,relocated:0,unplaced:0,unconnected:0,shops:0,eras:Object.fromEntries(buildingEras.map(era=>[era,0])) as Record<BuildingEra,number>};
    const hub=base.access.hubs[townId]??null,network:PathPoint[]=[];
    const ensureNetwork=()=>{if(network.length||!hub)return;network.push(hub);for(const path of base.access.paths)if(path.townId===townId&&!(path.kind==='door'&&rerouted.has(path.entranceId??'')))sampleInto(network,path.points);for(const path of growthPaths)if(path.townId===townId)sampleInto(network,path.points);};
    const onRoad=(slot:PlanSlot)=>{ensureNetwork();const reach=slot.footprintRadiusM+NETWORK_STEP_M/2+1.7;return network.some(point=>Math.hypot(point.x-slot.x,point.z-slot.z)<reach);};
    type Routed={obstacle:PathObstacle;entrance:PathEntrance|null;paths:SettlementPath[]};
    /** Checked door stub and route to the network, or null when there is none. Changes nothing. */
    const route=(plot:TownPlot):Routed|null=>{
      const asset=assets.get(plot.assetId);
      if(!asset)return {obstacle:{id:plot.id,x:plot.x,z:plot.z,halfX:plot.footprintRadiusM,halfZ:plot.footprintRadiusM,rotationY:plot.rotationY},entrance:null,paths:[]};
      const placed=placedBuildingAccess(plot,asset),entrance=placed.entrance;if(!entrance||!hub)return {obstacle:placed.obstacle,entrance,paths:[]};
      ensureNetwork();baseValid??=pathValidator(terrain,obstacles,mask.lines as PathPoint[][]);
      const extra=clearOf([...extraObstacles,placed.obstacle]),ground=baseValid,valid=(a:PathPoint,b:PathPoint,width:number,ignore?:string)=>ground(a,b,width,ignore)&&extra(a,b,width,ignore);
      if(!valid(entrance.door,entrance.approach,2.2,plot.id))return null;
      // Only the network close by is a sensible goal for a house path.
      const goals=network.filter(point=>Math.hypot(point.x-entrance.approach.x,point.z-entrance.approach.z)<260);if(!goals.length)return null;
      const found=routeSettlementPath(entrance.approach,goals,valid,2.2);if(!found)return null;
      return {obstacle:placed.obstacle,entrance,paths:[{points:found,width:2.2,kind:'door',townId,entranceId:plot.id},{points:[entrance.door,entrance.approach],width:2.2,kind:'door',townId,entranceId:plot.id}]};
    };
    const commit=(plot:TownPlot,result:Routed)=>{
      extraObstacles.push(result.obstacle);if(result.entrance)extraEntrances.push(result.entrance);
      for(const path of result.paths){growthPaths.push(path);if(network.length)sampleInto(network,path.points);}
      if(result.entrance)access[plot.id]=result.paths.length?'connected':hub?'blocked':'remote';
      grew=true;
    };
    const finish=(plot:TownPlot,site:TownSiteView|null)=>{
      if(site)sites.push({id:`site:${townId}:${site.ordinal}`,plot,site,era:plot.era??'steam',large:plot.footprint==='large',connected:false});
      else plots.push(plot);
    };
    /** Moves a building or site to the nearest spare plot that has a path. */
    const relocate=(item:PendingPlacement):void=>{
      const building:BuildingRef={ordinal:item.ordinal,generation:item.generation,year:item.year};
      for(const slot of spareSlots(town,item)){
        if(onRoad(slot))continue;
        const plot=plotRecord(terrain,plan,town.town,slot,building,seed,available,{relocated:true,...(item.site?{underConstruction:true}:{})}),result=route(plot);if(!result)continue;
        town.taken.add(slot.slot);commit(plot,result);finish(plot,item.site);report.relocated++;return;
      }
      report.unplaced++;
    };
    // Fixed order: by ordinal, a site after the building it replaces.
    const steps:{order:number;run:()=>void}[]=[];
    for(const building of town.settled){
      const basePlot=basePlots.get(building.plot.id);
      if(basePlot&&basePlot.assetId===building.plot.assetId&&basePlot.slot===building.plot.slot){plots.push(building.plot);continue;}
      steps.push({order:building.ordinal,run:()=>{
        const result=route(building.plot);
        if(basePlot&&basePlot.slot===building.plot.slot){
          // Replaced on its own plot: the streets stay; only the door path follows the new door.
          if(result?.paths.length){rerouted.add(building.plot.id);commit(building.plot,result);}
          plots.push(building.plot);return;
        }
        if(result){commit(building.plot,result);plots.push(building.plot);return;}
        town.blocked.add(building.home.slot);relocate({...building,origin:building.home,site:null});
      }});
    }
    for(const {site,plot,home} of town.sites)steps.push({order:site.ordinal+.5,run:()=>{
      const result=route(plot),basePlot=basePlots.get(plot.id);
      if(basePlot&&basePlot.slot===plot.slot){if(result?.paths.length){rerouted.add(plot.id);commit(plot,result);}finish(plot,site);return;}
      if(result){commit(plot,result);finish(plot,site);return;}
      town.blocked.add(home.slot);relocate({ordinal:site.ordinal,generation:plot.generation??0,year:site.year,origin:home,site});
    }});
    for(const item of town.pending)steps.push({order:item.ordinal+(item.site?.5:0),run:()=>relocate(item)});
    steps.sort((a,b)=>a.order-b.order);for(const step of steps)step.run();
    report.free=town.town.slots.filter(slot=>!town.taken.has(slot.slot)&&!town.blocked.has(slot.slot)).length;
    reports.push(report);
  }
  // A rerouted door leaves its old path behind; a building that left the base (site, relocation) too.
  const present=new Set([...plots.map(plot=>plot.id),...sites.map(site=>site.plot.id)]),dropped=(id:string|undefined)=>id!==undefined&&basePlots.has(id)&&basePlots.get(id)!.ordinal!==undefined&&(rerouted.has(id)||!present.has(id));
  let result:SettlementAccess=base.access;
  if(grew||base.access.paths.some(path=>path.kind==='door'&&dropped(path.entranceId))){
    const kept=base.access.paths.filter(path=>!(path.kind==='door'&&dropped(path.entranceId))),paths=[...kept,...growthPaths],extraIds=new Set(extraEntrances.map(entrance=>entrance.id)),all=[...entrances.filter(entrance=>!extraIds.has(entrance.id)&&!dropped(entrance.id)),...extraEntrances];
    for(const id of basePlots.keys())if(dropped(id)&&!extraIds.has(id))delete access[id];
    const navigation=buildSettlementNavigation(paths,all,base.access.hubs,access),navigator=new SettlementNavigator(navigation);
    // Connected means a real route to the town hub, as in the road planner.
    for(const entrance of extraEntrances)if(access[entrance.id]==='connected'&&!navigator.routeToTown(entrance.id)){access[entrance.id]='blocked';navigation.entrances[entrance.id]!.nodeId=null;}
    result={paths,access,hubs:base.access.hubs,forecourts:base.access.forecourts,navigation};
  }
  const fixtureIds=new Set(resolved.fixtures.map(item=>item.id)),standing=new Map(plots.map(plot=>[plot.id,plot]));
  const ordered=[...base.plots.filter(plot=>fixtureIds.has(plot.id)||standing.has(plot.id)).map(plot=>standing.get(plot.id)??plot),...plots.filter(plot=>!basePlots.has(plot.id))];
  const placedSites=sites.map(site=>({...site,connected:result.access[site.plot.id]==='connected'}));
  for(const report of reports){
    const mine=ordered.filter(plot=>plot.townId===report.townId&&plot.ordinal!==undefined),townSites=placedSites.filter(site=>site.plot.townId===report.townId);
    report.buildings=mine.length;report.sites=townSites.length;report.stalled=townSites.filter(site=>site.site.waiting).length;report.demolitions=townSites.filter(site=>site.site.step==='demolition').length;report.shops=mine.filter(plot=>plot.role==='shop').length;
    for(const plot of mine)report.eras[plot.era??'steam']++;
    report.unconnected=[...mine,...townSites.map(site=>site.plot)].filter(plot=>assets.has(plot.assetId)&&result.access[plot.id]!=='connected').length;
  }
  return {plots:ordered,accessPlots:[...ordered,...placedSites.map(site=>site.plot)],sites:placedSites,access:result,growthPaths,towns:reports,base};
}
