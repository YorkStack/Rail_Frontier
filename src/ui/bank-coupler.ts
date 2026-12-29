import {extendTrainStatus,orderedWagons,type ExtendTrainStatus} from '../application/extend-train.js';
import type {CommandResult,GameCommand} from '../application/ports.js';
import {availableVehicles,vehicleDefinition} from '../content/vehicles.js';
import type {CargoKind,GameState,Id,Train} from '../domain/model.js';
import {currentYear} from '../simulation/calendar.js';
import {townCoverage} from '../simulation/coverage.js';
import {townNeeds,type TownNeeds} from '../simulation/town-needs.js';

export interface CouplerHost {/** Changes identity whenever another company is shown. */session?():object;state():Readonly<GameState>;dispatch(command:GameCommand):CommandResult}
export type CoupleOutcome={kind:'done';cost:number}|{kind:'pending'}|{kind:'blocked';reason:'platform'|'cash'|'other';status:ExtendTrainStatus}|{kind:'failed';reason:string};

const freightKinds=(id:string):CargoKind[]=>Object.entries(vehicleDefinition(id)?.capacity??{}).filter(([kind,units])=>kind!=='passengers'&&kind!=='mail'&&(units??0)>0).map(([kind])=>kind as CargoKind);
export const cheapestWagonFor=(state:Pick<GameState,'tick'|'startingYear'|'campaignId'|'daysPerYear'>,kind:CargoKind):string|null=>[...availableVehicles(currentYear(state),'wagon',state.campaignId)].filter(item=>(item.capacity[kind]??0)>0).sort((a,b)=>a.purchaseCost-b.purchaseCost||a.id.localeCompare(b.id))[0]?.id??null;

/**
 * The wagons worth offering on a train's card: one more of its coaches, and a freight wagon. The freight
 * wagon is the kind the train already pulls, or else one for the building material a town on its route waits for.
 */
export function wagonChoices(state:Readonly<GameState>,train:Pick<Train,'vehicleIds'|'routeId'>):{coach:string|null;freight:string|null} {
  const coach=train.vehicleIds.find(id=>(vehicleDefinition(id)?.capacity.passengers??0)>0)??null;
  let freight=train.vehicleIds.find(id=>freightKinds(id).length>0)??null;
  if(!freight) {
    const route=state.routes.find(item=>item.id===train.routeId),coverage=townCoverage(state);
    const waiting=route?townNeeds(state).find(need=>need.material.waitingSites>0&&!need.material.localSupply&&route.stops.includes(coverage.get(need.townId)!)):undefined;
    freight=waiting?cheapestWagonFor(state,waiting.material.kind):null;
  }
  return {coach,freight};
}

/**
 * Couples wagons to trains. A train must stand at a station for that; for a moving train the wagon is ordered,
 * and the simulation couples it at the next stop. The order is part of the company and is saved with it.
 */
export function createCoupler(host:CouplerHost) {
  type Item={trainId:Id<'train'>;vehicleId:string};
  /** Orders seen at the last look, with the number of such wagons the train had then. */
  let seen:(Item&{had:number})[]=[],session=host.session?.();
  const wagons=(trainId:string,vehicleId:string)=>host.state().trains.find(train=>train.id===trainId)?.vehicleIds.filter(id=>id===vehicleId).length??0;
  const look=()=>{seen=host.state().trains.flatMap(train=>orderedWagons(host.state(),train.id).map(vehicleId=>({trainId:train.id,vehicleId,had:wagons(train.id,vehicleId)})));};
  const waiting=(trainId:string,vehicleId:string)=>orderedWagons(host.state(),trainId as Id<'train'>).includes(vehicleId);
  function request(trainId:Id<'train'>,vehicleId:string):CoupleOutcome {
    if(waiting(trainId,vehicleId))return {kind:'pending'};
    const status=extendTrainStatus(host.state(),trainId,[...orderedWagons(host.state(),trainId),vehicleId]);
    if(status.blocked&&status.blocked!=='moving')return {kind:'blocked',reason:status.blocked==='platform'?'platform':status.blocked==='cash'?'cash':'other',status};
    const cost=extendTrainStatus(host.state(),trainId,[vehicleId]).cost,result=host.dispatch(status.ok?{type:'extendTrain',trainId,vehicleIds:[vehicleId]}:{type:'orderWagon',trainId,vehicleId});
    if(!result.ok)return {kind:'failed',reason:result.reason};
    if(status.ok)return {kind:'done',cost};
    look();return {kind:'pending'};
  }
  /** What became of the orders since the last look: coupled at a stop, or dropped because the train has no room or the money is gone. */
  function retry():(Item&{outcome:CoupleOutcome})[] {
    // Another company is shown: its orders are taken as they are, without a message.
    if(session!==host.session?.()){session=host.session?.();look();return [];}
    const settled:(Item&{outcome:CoupleOutcome})[]=[];
    for(const {had,...item} of seen) {
      if(waiting(item.trainId,item.vehicleId)||!host.state().trains.some(train=>train.id===item.trainId))continue;
      const status=extendTrainStatus(host.state(),item.trainId,[item.vehicleId]);
      settled.push({...item,outcome:wagons(item.trainId,item.vehicleId)>had?{kind:'done',cost:vehicleDefinition(item.vehicleId)!.purchaseCost}:{kind:'blocked',reason:status.blocked==='platform'?'platform':status.blocked==='cash'?'cash':'other',status}});
    }
    look();return settled;
  }
  return {request,retry,waiting};
}
export type Coupler=ReturnType<typeof createCoupler>;

/** What the town card adds about growth, as message keys: size, material store, building sites and what holds the town back. */
export function townCardLines(need:TownNeeds):{phase:string;store:{stored:number;capacity:number};sites:{key:string;count:number};hint:string|null} {
  const sites=need.growth.activeSites,waiting=need.material.waitingSites;
  return {phase:`town.phase.${need.growth.phase}`,store:{stored:need.material.stored,capacity:need.material.capacity},
    sites:sites===0?{key:'town.sites.none',count:0}:waiting>0?{key:'town.sites.waiting',count:waiting}:{key:'town.sites.supplied',count:sites},hint:need.growth.limit?`town.limit.${need.growth.limit}`:null};
}

