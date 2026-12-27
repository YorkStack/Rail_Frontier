import {buildSettlementNavigation,SettlementNavigator,type SettlementNavigation} from './settlement-navigation.js';
import type {GameState} from '../domain/model.js';
import type {GridTerrain} from './terrain.js';
import {compileGraph} from '../rail/graph.js';
import {placedBuildingAccess,placedStationAccess,type BuildingAccess} from './building-access.js';
import {connectSettlementPaths,type PathObstacle,type PathEntrance,type SettlementPaths} from './settlement-paths.js';
import {surveyStationForecourt,type StationForecourt} from './station-forecourt.js';
import {isFarmTown,roadRegion,townStyle,villageRoadSeeds,type VillageRoad} from './village-road-seeds.js';
import {describeRoad} from './road-look.js';
import {currentYear} from '../simulation/calendar.js';
import {crossingCandidates,gapRails,type CrossingCandidate} from './level-crossings.js';

export interface AccessPlot {id:string;assetId:string;townId:string|null;x:number;z:number;rotationY:number;scale:number;footprintRadiusM:number;y?:number;
 /** Building of a town plan (rendering/town/plots.ts). Moved, rebuilt and unfinished buildings
  * join the existing streets; `late` says the same for any other plot. */
 relocated?:boolean;generation?:number;underConstruction?:boolean;late?:boolean;}
/** What the town planner may decide instead of leaving it to the road planner. */
export interface SettlementAccessOptions {
 /** Streets the plots were laid out along. A town listed here gets these instead of derived ones. */
 readonly streets?:readonly (VillageRoad&{townId:string})[];
}
const isLate=(plot:AccessPlot)=>Boolean(plot.late||plot.relocated||plot.underConstruction||plot.generation);
export interface SettlementAccess extends SettlementPaths {forecourts:StationForecourt[];navigation:SettlementNavigation;
 /** Places where a level crossing would let a street through the railway. */
 crossingCandidates:CrossingCandidate[]}
export function generateSettlementAccess(terrain:GridTerrain,state:Readonly<GameState>,plots:readonly AccessPlot[],assets:ReadonlyMap<string,BuildingAccess>,southwest=false,options:SettlementAccessOptions={}):SettlementAccess {
 const obstacles:PathObstacle[]=[],entrances:PathEntrance[]=[],stationSites:{id:string;center:{x:number;y:number;z:number};yaw:number}[]=[];
 for(const plot of plots){const asset=assets.get(plot.assetId);if(asset){const placed=placedBuildingAccess(plot,asset);obstacles.push(placed.obstacle);if(placed.entrance)entrances.push(isLate(plot)?{...placed.entrance,late:true,...(plot.underConstruction?{site:true}:{})}:placed.entrance);}else obstacles.push({id:plot.id,x:plot.x,z:plot.z,halfX:plot.footprintRadiusM,halfZ:plot.footprintRadiusM,rotationY:plot.rotationY});}
 for(const station of state.stations){const node=state.railway.nodes.find(n=>n.id===station.nodeId);if(!node||station.layout.kind==='works-siding')continue;const edge=state.railway.edges.find(e=>e.from===node.id||e.to===node.id),other=edge?state.railway.nodes.find(n=>n.id===(edge.from===node.id?edge.to:edge.from)):undefined,yaw=station.layout.kind==='single-platform'?station.layout.orientationRad:other?Math.atan2(-(other.position.x-node.position.x),-(other.position.z-node.position.z)):0;
  const placed=placedStationAccess(station.id,station.townId??'',node.position,yaw);obstacles.push(placed.obstacle);entrances.push(placed.entrance);stationSites.push({id:station.id,center:node.position,yaw});}
 const geometry=compileGraph(structuredClone(state.railway)),rails=gapRails([...geometry.values()].map(track=>track.samples.map(s=>({x:s.position.x,z:s.position.z}))),state.operations?.network.crossings??[]),region=roadRegion(state.world.biomeId,southwest),planned=new Set(options.streets?.map(r=>r.townId)),streets=[...options.streets??[],...villageRoadSeeds(state,plots.map(p=>isLate(p)?{...p,late:true}:p),southwest,currentYear(state)).filter(r=>!planned.has(r.townId!))] as (VillageRoad&{townId:string})[],styles=Object.fromEntries(state.towns.map((town,i)=>[town.id,townStyle(region,isFarmTown(region,i))])),forecourts=stationSites.map(s=>surveyStationForecourt(terrain,s.id,s.center,s.yaw,obstacles,rails)),blocked=new Set(forecourts.filter(f=>!f.valid).map(f=>f.stationId));
 const result=connectSettlementPaths(terrain,obstacles,rails,entrances.filter(e=>!blocked.has(e.id)),streets,styles);
 for(const id of blocked)result.access[id]='blocked';
 const navigation=buildSettlementNavigation(result.paths,entrances,result.hubs,result.access),navigator=new SettlementNavigator(navigation);
 // Connected means a real route to this town hub, not only a painted local segment.
 for(const entrance of entrances)if(result.access[entrance.id]==='connected'&&!navigator.routeToTown(entrance.id)){result.access[entrance.id]='blocked';navigation.entrances[entrance.id]!.nodeId=null;}
 const farms=new Set<string>(state.towns.filter((_,i)=>isFarmTown(region,i)).map(t=>t.id)),shown=new Set<string>();
 for(const path of result.paths){
  const role=path.role??(path.kind==='street'?shown.has(path.townId)?'lane':'main':path.kind==='station'?'station':'footpath'),id=path.id??`${path.townId}:${path.kind}:${path.entranceId??path.points[0]!.x.toFixed(1)}`,first=path.kind==='street'&&!shown.has(path.townId);if(first)shown.add(path.townId);
  const farm=farms.has(path.townId),islands=first?(result.islands??[]).filter(i=>i.townId===path.townId):[];
  for(const island of islands)describeRoad({path:island,id:island.id!,role:island.role!,region,farm,square:null});
  describeRoad({path,id,role,region,farm,...(islands.length?{islands}:{}),square:first?result.squares?.find(q=>q.townId===path.townId)??null:null});
 }
 // Where a wished street meets the track and no crossing exists yet: offered to the player as level crossings.
 const crossings=state.operations?crossingCandidates(state,geometry,streets):[];
 return {...result,forecourts,navigation,crossingCandidates:crossings};
}
