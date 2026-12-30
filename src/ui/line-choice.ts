import {assignmentFor,trainStation,type AssignmentBlock} from '../application/routes.js';
import {industryDefinition} from '../content/industries.js';
import {vehicleDefinition} from '../content/vehicles.js';
import type {CargoKind,GameState,Id,Route,Train} from '../domain/model.js';
import {RailNetwork} from '../rail/graph.js';
import {sidingIndustryId} from '../rail/station-layout.js';
import {industryCoverage} from '../simulation/coverage.js';

/** Snapshots share their railway until something is built, so its network is compiled once per change. */
const networks=new WeakMap<object,RailNetwork>();
const networkOf=(state:Readonly<GameState>)=>{let network=networks.get(state.railway);if(!network){network=new RailNetwork(state.railway);networks.set(state.railway,network);}return network;};

export const sameStops=(a:readonly string[],b:readonly string[])=>a.length===b.length&&a.every(id=>b.includes(id));
/** True when the line passes a works that makes what the train can carry. Passenger trains need no such line. */
function carriesFreight(state:Readonly<GameState>,train:Train,route:Route):boolean {
  const kinds=new Set(train.vehicleIds.flatMap(id=>Object.entries(vehicleDefinition(id)?.capacity??{}).filter(([kind,units])=>kind!=='passengers'&&kind!=='mail'&&(units??0)>0).map(([kind])=>kind as CargoKind)));
  if(kinds.size===0)return true;
  const coverage=industryCoverage(state),sidings=new Map(state.stations.map(station=>[sidingIndustryId(station),station.id]));
  return state.industries.some(industry=>{const at=[coverage.get(industry.id),sidings.get(industry.id)];return at.some(id=>id!==undefined&&route.stops.includes(id))&&(Object.keys(industryDefinition(industry.definitionId)?.outputs??{}) as CargoKind[]).some(kind=>kinds.has(kind));});
}

/**
 * The existing line to propose for a train without one: it can start there now. A line with the stops the
 * player has in mind comes first, then one that has freight for the train, then one that nobody serves yet.
 */
export function lineForTrain(state:Readonly<GameState>,train:Train,draft:readonly Id<'station'>[]=[]):Id<'route'>|null {
  if(train.routeId!==null)return null;
  const rank=(route:Route)=>(sameStops(route.stops,draft)?0:4)+(carriesFreight(state,train,route)?0:2)+(state.trains.some(other=>other.routeId===route.id)?1:0);
  return state.routes.filter(route=>assignmentFor(state,train,route,networkOf(state)).blocked===null).map(route=>({route,rank:rank(route)})).sort((a,b)=>a.rank-b.rank||a.route.id.localeCompare(b.route.id,undefined,{numeric:true}))[0]?.route.id??null;
}

export type AssignHint={key:`office.assign.${'no-train'|'no-line'|'same-line'|AssignmentBlock}`;/** Station the sentence is about: where the train stands, or the stop that does not work. */stationId:Id<'station'>|null};
/** Why "Assign service" cannot be pressed, or null when it can. */
export function assignHint(state:Readonly<GameState>,trainId:string|null,routeId:string|null):AssignHint|null {
  const train=state.trains.find(item=>item.id===trainId),route=state.routes.find(item=>item.id===routeId);
  if(!train)return {key:'office.assign.no-train',stationId:null};if(!route)return {key:'office.assign.no-line',stationId:null};
  if(train.routeId===route.id)return {key:'office.assign.same-line',stationId:null};
  const assignment=assignmentFor(state,train,route,networkOf(state));if(assignment.blocked===null)return null;
  return {key:`office.assign.${assignment.blocked}`,stationId:assignment.blocked==='not-at-stop'?trainStation(state,train):assignment.stationId};
}
