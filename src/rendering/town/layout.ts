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
import {growCurve} from '../../world/street-curves.js';
import {buildSettlementNavigation,SettlementNavigator} from '../../world/settlement-navigation.js';
import {placedBuildingAccess,placedStationAccess,type BuildingAccess} from '../../world/building-access.js';
import {baselineAvailable,buildingEras,classicHouses,type AssetAvailable,type BuildingEra} from './catalogue.js';
import {entryRecord,placeEntry,plotRecord,swapModel,railMask,resolveTownPlots,type PlanSlot,type RailMask,type ResolvedPlots,type ResolveState,type TownPlot} from './plots.js';
import {readTownViews,type TownSiteView,type TownView} from './town-state.js';

export interface SitePlacement {readonly id:string;readonly plot:TownPlot;readonly site:TownSiteView;readonly era:BuildingEra;readonly large:boolean;readonly connected:boolean}
export interface TownReport {
  townId:string;phase:number;plots:number;free:number;blocked:number;buildings:number;initial:number;sites:number;stalled:number;demolitions:number;
  relocated:number;unplaced:number;unconnected:number;shops:number;eras:Record<BuildingEra,number>;
}
/** The part that only changes with railway, stations or terrain. */
export interface TownBase {
  readonly key:string;readonly plots:TownPlot[];readonly access:SettlementAccess;
  /** The ground of works, quays and brooks the streets were planned around. */
  readonly workGrounds:readonly WorkGroundPlot[];
  /** Placements of earlier layouts on this base, by town. Placing is sequential, so as long
   * as a town's entries begin the same way their plots and paths are reused without a search. */
  readonly memo:Map<string,MemoEntry[]>;
}
interface Routed {obstacle:PathObstacle;entrance:PathEntrance|null;paths:SettlementPath[]}
interface MemoEntry {key:string;slot:number;/** Model asked for, and the model that stands (another one if the doorway of the first did not fit). */assetId:string;stands:string;relocated:boolean;result:Routed|null;rerouted:boolean;blocked:number[]}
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
/** Ground another module builds on, as a square of half side `footprintRadiusM` turned by `rotationY`. */
/** Ground the works module occupies, in the shape of a building plot. Nothing is levelled there. */
export interface WorkGroundPlot {readonly id:string;readonly assetId:string;readonly townId:null;readonly x:number;readonly y:number;readonly z:number;readonly rotationY:number;readonly scale:number;readonly footprintRadiusM:number}
export interface LayoutOptions {readonly views?:readonly TownView[];readonly base?:TownBase|null;/** Ground of works, quays and brooks: the road planner routes around it. */readonly workGrounds?:readonly WorkGroundPlot[];readonly available?:AssetAvailable;readonly mask?:RailMask;readonly norwayHousesPerTown?:number}

export type LayoutState=ResolveState&Pick<GameState,'operations'>;
export const townBaseKey=(state:LayoutState):string=>JSON.stringify([state.world.seed,state.railway.revision,state.railway.nodes.length,state.railway.edges.length,state.operations.terrain.revision,state.stations.map(station=>[station.id,station.nodeId,station.layout.kind==='single-platform'?station.layout.orientationRad:0])]);

const groundKey=(grounds:readonly WorkGroundPlot[])=>grounds.length?'|'+grounds.map(ground=>`${Math.round(ground.x)}:${Math.round(ground.z)}:${Math.round(ground.footprintRadiusM)}`).join(','):'';

function stationSite(state:LayoutState,station:GameState['stations'][number]):{center:{x:number;y:number;z:number};yaw:number}|null {
  const node=state.railway.nodes.find(n=>n.id===station.nodeId);if(!node||station.layout.kind==='works-siding')return null;
  const edge=state.railway.edges.find(e=>e.from===node.id||e.to===node.id),other=edge?state.railway.nodes.find(n=>n.id===(edge.from===node.id?edge.to:edge.from)):undefined;
  return {center:node.position,yaw:station.layout.kind==='single-platform'?station.layout.orientationRad:other?Math.atan2(-(other.position.x-node.position.x),-(other.position.z-node.position.z)):0};
}
const NETWORK_STEP_M=8;
const curveSeed=(text:string)=>{let h=0x811c9dc5;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),0x01000193);return h>>>0;};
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

/** Day-one buildings that stand on their own plot, and the fixtures, in their old order. */
function standingPlots(terrain:GridTerrain,resolved:ResolvedPlots):TownPlot[] {
  const fixtures=new Map(resolved.fixtures.map(item=>[item.id,item])),out:TownPlot[]=[],listed=new Set<string>();
  const stand=(townIndex:number,ordinal:number)=>{const town=resolved.towns[townIndex]!,slot=town.town.slots[ordinal];if(!slot||ordinal>=town.town.initialCount||town.blocked.has(slot.slot)||listed.has(`${townIndex}:${ordinal}`))return;listed.add(`${townIndex}:${ordinal}`);out.push(plotRecord(terrain,resolved.plan,town.town,slot,{ordinal,generation:0,year:0},resolved.seed,resolved.available));};
  for(const entry of resolved.plan.order){if('town' in entry)stand(entry.town,entry.slot);else{const fixture=fixtures.get(resolved.plan.fixtures[entry.fixture]!.id);if(fixture)out.push(fixture);}}
  resolved.towns.forEach((town,index)=>{for(let ordinal=0;ordinal<town.town.initialCount;ordinal++)stand(index,ordinal);});
  return out;
}
/** Step 1 alone: plots and paths of the day-one town under the current railway. */
export function planTownBase(terrain:GridTerrain,state:LayoutState,assets:ReadonlyMap<string,BuildingAccess>,southwest:boolean,options:LayoutOptions={}):TownBase {
  const resolved=resolveTownPlots(terrain,state,{mask:options.mask??railMask(state),available:options.available??baselineAvailable,...(options.norwayHousesPerTown===undefined?{}:{norwayHousesPerTown:options.norwayHousesPerTown})}),plots=standingPlots(terrain,resolved);
  const workGrounds=options.workGrounds??[];
  return {key:townBaseKey(state)+groundKey(workGrounds),plots,workGrounds,access:generateSettlementAccess(terrain,state as Readonly<GameState>,[...plots,...workGrounds],assets as Map<string,BuildingAccess>,southwest),memo:new Map()};
}

export function planTownLayout(terrain:GridTerrain,state:LayoutState,assets:ReadonlyMap<string,BuildingAccess>,southwest:boolean,options:LayoutOptions={}):TownLayout {
  const views=options.views??readTownViews(state),mask=options.mask??railMask(state),available=options.available??(assets.size?((id:string)=>assets.has(id)||baselineAvailable(id)):baselineAvailable);
  const shared={mask,available,...(options.norwayHousesPerTown===undefined?{}:{norwayHousesPerTown:options.norwayHousesPerTown})};
  const workGrounds=options.workGrounds??[],base=options.base&&options.base.key===townBaseKey(state)+groundKey(workGrounds)?options.base:planTownBase(terrain,state,assets,southwest,{...shared,workGrounds});
  const resolved=resolveTownPlots(terrain,state,{...shared,views}),basePlots=new Map(base.plots.map(plot=>[plot.id,plot]));
  const plots:TownPlot[]=[],sites:SitePlacement[]=[],growthPaths:SettlementPath[]=[],access:Record<string,'connected'|'blocked'|'remote'>={...base.access.access},reports:TownReport[]=[];
  // Obstacles and entrances as the road planner saw them.
  const obstacles:PathObstacle[]=[],entrances:PathEntrance[]=[];
  for(const plot of base.plots){const asset=assets.get(plot.assetId);if(asset){const placed=placedBuildingAccess(plot,asset);obstacles.push(placed.obstacle);if(placed.entrance)entrances.push(placed.entrance);}else obstacles.push({id:plot.id,x:plot.x,z:plot.z,halfX:plot.footprintRadiusM,halfZ:plot.footprintRadiusM,rotationY:plot.rotationY});}
  for(const ground of base.workGrounds)obstacles.push({id:ground.id,x:ground.x,z:ground.z,halfX:ground.footprintRadiusM,halfZ:ground.footprintRadiusM,rotationY:ground.rotationY});
  for(const station of state.stations){const site=stationSite(state,station);if(!site)continue;const placed=placedStationAccess(station.id,station.townId??'',site.center,site.yaw);obstacles.push(placed.obstacle);entrances.push(placed.entrance);}
  let baseValid:ReturnType<typeof pathValidator>|null=null;
  const rerouted=new Set<string>(),extraObstacles:PathObstacle[]=[],extraEntrances:PathEntrance[]=[];
  let grew=false;
  const crosses=(a:PathPoint,b:PathPoint)=>{for(const line of mask.lines)for(let i=1;i<line.length;i++){const c=line[i-1]!,d=line[i]!,r={x:b.x-a.x,z:b.z-a.z},q={x:d.x-c.x,z:d.z-c.z},denominator=r.x*q.z-r.z*q.x;if(Math.abs(denominator)<1e-9)continue;const t=((c.x-a.x)*q.z-(c.z-a.z)*q.x)/denominator,u=((c.x-a.x)*r.z-(c.z-a.z)*r.x)/denominator;if(t>=0&&t<=1&&u>=0&&u<=1)return true;}return false;};

  for(const town of resolved.towns){
    const {townId}=town.town,view=town.view,report:TownReport={townId,phase:view?.phase??1,plots:town.town.slots.length,free:0,blocked:town.blocked.size,buildings:0,initial:town.town.initialCount,sites:0,stalled:0,demolitions:0,relocated:0,unplaced:0,unconnected:0,shops:0,eras:Object.fromEntries(buildingEras.map(era=>[era,0])) as Record<BuildingEra,number>};
    const hub=base.access.hubs[townId]??null,network:PathPoint[]=[];
    // Where the road planner itself reached less than two thirds of the day-one doors (steep river banks), a missing
    // path does not keep a building from being built: the town would stop growing. Such buildings are reported unconnected.
    const doors=base.plots.filter(plot=>plot.townId===townId&&plot.ordinal!==undefined&&assets.has(plot.assetId)),broken=!hub||doors.filter(plot=>base.access.access[plot.id]==='connected').length<doors.length*2/3;
    const lanes:SettlementPath[]=[];
    const ensureNetwork=()=>{if(network.length||!hub)return;network.push(hub);for(const path of base.access.paths)if(path.townId===townId)sampleInto(network,path.points);for(const path of lanes)sampleInto(network,path.points);};
    // Streets and lanes of this town as segments, for the question whether a plot lies on one.
    const laid:[number,number,number,number,number][]=[];let laidBase=false;
    const lay=(path:SettlementPath)=>{for(let i=1;i<path.points.length;i++){const a=path.points[i-1]!,b=path.points[i]!;laid.push([a.x,a.z,b.x,b.z,path.width/2]);}};
    const onRoad=(slot:PlanSlot)=>{
      if(!laidBase){laidBase=true;for(const path of [...base.access.paths,...growthPaths])if(path.townId===townId)lay(path);}
      const reach=(slot.roomy?Math.max(slot.footprintRadiusM,9.6):slot.footprintRadiusM)+1.4;
      return laid.some(([ax,az,bx,bz,half])=>{const dx=bx-ax,dz=bz-az,length=dx*dx+dz*dz,t=length===0?0:Math.max(0,Math.min(1,((slot.x-ax)*dx+(slot.z-az)*dz)/length));return Math.hypot(slot.x-(ax+dx*t),slot.z-(az+dz*t))<reach+half;});
    };
    const cutCache=new Map<number,boolean>(),cut=(slot:PlanSlot)=>{if(!hub)return false;let value=cutCache.get(slot.slot);if(value===undefined){value=crosses(slot,hub);cutCache.set(slot.slot,value);}return value;};
    const validFor=(extra:readonly PathObstacle[])=>{baseValid??=pathValidator(terrain,obstacles,mask.lines as PathPoint[][]);const ground=baseValid,clear=clearOf(extra);return (a:PathPoint,b:PathPoint,width:number,ignore?:string)=>ground(a,b,width,ignore)&&clear(a,b,width,ignore);};
    /** Threshold of the model that stands on the plot, joined to `meet`. Null if a wall or water is in the way. */
    const threshold=(plot:TownPlot,meet:PathPoint):{entrance:PathEntrance;paths:SettlementPath[]}|null=>{
      const asset=assets.get(plot.assetId),entrance=asset?placedBuildingAccess(plot,asset).entrance:null;if(!entrance)return null;
      const valid=validFor(extraObstacles.filter(item=>item.id!==plot.id)),paths:SettlementPath[]=[];
      if(!valid(entrance.door,entrance.approach,2.2,plot.id))return null;
      if(pathDistance(entrance.approach,meet)>.05){if(!valid(entrance.approach,meet,2.2,plot.id))return null;paths.push({points:[entrance.approach,meet],width:2.2,kind:'door',townId,entranceId:plot.id});}
      paths.push({points:[entrance.door,entrance.approach],width:2.2,kind:'door',townId,entranceId:plot.id});return {entrance,paths};
    };
    /** Threshold for the plot's model; if that doorway does not fit, an older model stands in (`first`, then the region's 1900 houses). */
    const doorFor=(plot:TownPlot,slot:PlanSlot,meet:PathPoint,first?:TownPlot):ReturnType<typeof threshold>=>{
      const own=threshold(plot,meet);if(own)return own;
      for(const [id,like] of [...(first?[[first.assetId,first] as const]:[]),...classicHouses[resolved.plan.region].slice(0,3).map(id=>[id,undefined] as const)]){
        if(!assets.has(id)||id===plot.assetId)continue;
        const trial={...plot};swapModel(resolved.plan,slot,trial,id,like);const door=threshold(trial,meet);
        if(door){swapModel(resolved.plan,slot,plot,id,like);return door;}
      }
      return null;
    };
    /** Lane from the plot's street side to the network, then the threshold. The lane depends
     * on the plot alone, not on the model, so a replacement never changes it. Changes nothing. */
    const route=(plot:TownPlot,slot:PlanSlot):Routed|null=>{
      const half=(slot.roomy?Math.max(slot.footprintRadiusM,9.6):slot.footprintRadiusM)+(southwest?1:.3),frontage=plot.frontage??{x:0,z:1},obstacle:PathObstacle={id:plot.id,x:slot.x,z:slot.z,halfX:half,halfZ:half,rotationY:Math.atan2(frontage.x,frontage.z)};
      if(!hub)return {obstacle,entrance:null,paths:[]};
      ensureNetwork();
      const meet={x:slot.x+frontage.x*(half+3.6),z:slot.z+frontage.z*(half+3.6)},valid=validFor([...extraObstacles.filter(item=>item.id!==plot.id),obstacle]);
      // Only the network close by is a sensible goal for a house path.
      const goals=network.filter(point=>Math.hypot(point.x-meet.x,point.z-meet.z)<260);if(!goals.length)return null;
      const straight=routeSettlementPath(meet,goals,valid,2.2);if(!straight)return null;
      // A lane wanders a little, like the streets of the roads programmer; both ends stay where they are.
      const lane=growCurve(straight,2.2,2.4,curveSeed(plot.plotId??plot.id),(a,b,width)=>valid(a,b,width));
      // The plot is good if the lane is; a model whose threshold does not fit is reported as unconnected.
      const door=doorFor(plot,slot,meet);
      return {obstacle,entrance:door?.entrance??null,paths:[{points:lane,width:2.2,kind:'door',townId,entranceId:plot.id},...(door?.paths??[])]};
    };
    const commit=(plot:TownPlot,result:Routed,solid=true)=>{
      const muddy=plot.underConstruction===true;
      if(solid)extraObstacles.push(result.obstacle);if(result.entrance)extraEntrances.push(result.entrance);
      // Only the lane is something later buildings may join; thresholds belong to their model.
      for(const [index,path] of result.paths.entries()){growthPaths.push(muddy?{...path,site:true}:path);if(laidBase)lay(path);if(solid&&index===0){if(network.length)sampleInto(network,path.points);else lanes.push(path);}}
      if(result.entrance)access[plot.id]=result.paths.length?'connected':hub?'blocked':'remote';else delete access[plot.id];
      grew=true;
    };
    const memo=base.memo.get(townId)??[],next:MemoEntry[]=[];let replay=true,misses=0;
    town.entries.forEach((entry,index)=>{
      const key=`${entry.ordinal}`,known=replay?memo[index]:undefined;let plot:TownPlot|null=null;
      if(known&&known.key===key){
        // Same beginning as last time: same plot, same path.
        for(const slot of known.blocked)town.blocked.add(slot);
        if(known.slot>=0){
          const slot=town.town.slots[known.slot]!;town.taken.add(known.slot);plot=entryRecord(terrain,resolved,town,entry,slot,known.relocated);
          const basePlot=basePlots.get(plot.id),standing=!known.relocated&&basePlot!==undefined&&basePlot.slot===plot.slot,asked=plot.assetId;
          if(known.assetId===asked){if(known.stands!==asked)swapModel(resolved.plan,slot,plot,known.stands,standing&&known.stands===basePlot.assetId?basePlot:undefined);if(known.rerouted)rerouted.add(plot.id);if(known.result)commit(plot,known.result,!known.rerouted);next.push(known);}
          else if(standing&&basePlot.assetId===asked&&basePlot.rotationY===plot.rotationY)next.push({...known,assetId:asked,stands:asked,result:null,rerouted:false});
          else{
            // Another model on the same plot (a house was replaced): the lane stays, the threshold is new.
            const lane=!standing&&known.result?.paths[0]?known.result.paths[0]:null,old=standing?assets.get(basePlot.assetId):undefined,meet=lane?lane.points[0]:old?placedBuildingAccess(basePlot!,old).entrance?.approach:undefined;
            const door=meet?doorFor(plot,slot,meet,standing?basePlot:undefined):null,fresh=standing&&!door&&!meet?route(plot,slot):null;
            const result:Routed|null=standing?(door?{obstacle:{id:plot.id,x:slot.x,z:slot.z,halfX:0,halfZ:0,rotationY:0},entrance:door.entrance,paths:door.paths}:fresh?.entrance?fresh:null):known.result?{obstacle:known.result.obstacle,entrance:door?.entrance??null,paths:[...(lane?[lane]:[]),...(door?.paths??[])]}:null;
            if(standing&&result)rerouted.add(plot.id);if(result)commit(plot,result,!standing);
            next.push({...known,assetId:asked,stands:plot.assetId,result,rerouted:standing&&result!==null});
          }
        }else next.push(known);
      }else{
        replay=false;const before=new Set(town.blocked);let routed:Routed|null=null,again=false,asked='';
        // Three buildings in a row found no plot with a path: the reachable part of the town is full.
        if(misses>=3&&entry.ordinal>=town.town.initialCount){next.push({key,slot:-1,assetId:'',stands:'',relocated:false,result:null,rerouted:false,blocked:[]});report.unplaced++;return;}
        // A plot with a track between it and the town is not worth a search.
        if(entry.home&&!town.blocked.has(entry.home.slot)&&entry.ordinal>=town.town.initialCount&&cut(entry.home))town.blocked.add(entry.home.slot);
        plot=placeEntry(terrain,resolved,town,entry,(candidate,slot,relocated)=>{
          const basePlot=basePlots.get(candidate.id),standing=!relocated&&basePlot!==undefined&&basePlot.slot===candidate.slot;
          // An untouched day-one building is part of the street plan already.
          if(standing&&basePlot.assetId===candidate.assetId&&basePlot.rotationY===candidate.rotationY)return true;
          if(!standing&&onRoad(slot))return false;
          if(standing){
            // Replaced on its own plot: the street and the lane stay; the new threshold joins the old lane's end.
            const requested=candidate.assetId,old=assets.get(basePlot.assetId),meet=old?placedBuildingAccess(basePlot,old).entrance?.approach:undefined,door=meet?doorFor(candidate,slot,meet,basePlot):null;asked=requested;
            // A day-one model without a door (Arizona) had no lane; its successor gets one.
            const fresh=door||meet?null:route(candidate,slot);
            if(door)routed={obstacle:{id:candidate.id,x:slot.x,z:slot.z,halfX:0,halfZ:0,rotationY:0},entrance:door.entrance,paths:door.paths};else if(fresh?.entrance)routed=fresh;
            if(routed){again=true;rerouted.add(candidate.id);commit(candidate,routed,false);}
            return true;
          }
          asked=candidate.assetId;const result=route(candidate,slot)??(broken&&!relocated?{obstacle:{id:candidate.id,x:slot.x,z:slot.z,halfX:slot.footprintRadiusM,halfZ:slot.footprintRadiusM,rotationY:0},entrance:null,paths:[]}:null);if(!result)return false;
          routed=result;commit(candidate,result);return true;
        },cut);
        next.push({key,slot:plot?.slot??-1,assetId:asked||(plot?.assetId??''),stands:plot?.assetId??'',relocated:plot?.relocated===true,result:routed,rerouted:again,blocked:[...town.blocked].filter(slot=>!before.has(slot))});
      }
      if(!plot){report.unplaced++;misses++;return;}
      misses=0;
      if(plot.relocated)report.relocated++;
      if(entry.site)sites.push({id:`site:${townId}:${entry.ordinal}`,plot,site:entry.site,era:plot.era??'steam',large:plot.footprint==='large',connected:false});else plots.push(plot);
    });
    base.memo.set(townId,next);
    report.free=town.town.slots.filter(slot=>!town.taken.has(slot.slot)&&!town.blocked.has(slot.slot)).length;
    reports.push(report);
  }
  // A replaced building gets a new threshold and lane. The old lane stays: neighbours may have joined it.
  const present=new Set([...plots.map(plot=>plot.id),...sites.map(site=>site.plot.id)]),gone=(id:string)=>basePlots.get(id)?.ordinal!==undefined&&!present.has(id);
  let result:SettlementAccess=base.access;
  if(grew||[...basePlots.keys()].some(gone)){
    const paths=[...base.access.paths,...growthPaths],extraIds=new Set(extraEntrances.map(entrance=>entrance.id)),all=[...entrances.filter(entrance=>!extraIds.has(entrance.id)&&!gone(entrance.id)),...extraEntrances];
    for(const id of basePlots.keys())if(gone(id))delete access[id];
    const navigation=buildSettlementNavigation(paths,all,base.access.hubs,access),navigator=new SettlementNavigator(navigation);
    // Connected means a real route to the town hub, as in the road planner.
    for(const entrance of extraEntrances)if(access[entrance.id]==='connected'&&!navigator.routeToTown(entrance.id)){access[entrance.id]='blocked';navigation.entrances[entrance.id]!.nodeId=null;}
    result={paths,access,hubs:base.access.hubs,forecourts:base.access.forecourts,navigation,crossingCandidates:base.access.crossingCandidates};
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
