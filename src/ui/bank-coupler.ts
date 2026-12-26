import {extendTrainStatus,type ExtendTrainStatus} from '../application/extend-train.js';
import type {CommandResult,GameCommand} from '../application/ports.js';
import {availableVehicles,vehicleDefinition} from '../content/vehicles.js';
import type {CargoKind,GameState,Id,Train} from '../domain/model.js';
import {currentYear} from '../simulation/calendar.js';
import {townCoverage} from '../simulation/coverage.js';
import {townNeeds,type TownNeeds} from '../simulation/town-needs.js';

export interface CouplerHost {state():Readonly<GameState>;dispatch(command:GameCommand):CommandResult}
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
 * Couples wagons to trains. A train must stand at a station for that, so a request for a moving train
 * is kept and carried out at its next stop; a platform that is too short or missing money is said at once.
 */
export function createCoupler(host:CouplerHost) {
  const pending=new Map<string,{trainId:Id<'train'>;vehicleId:string}>(),key=(trainId:string,vehicleId:string)=>`${trainId}|${vehicleId}`;
  function request(trainId:Id<'train'>,vehicleId:string):CoupleOutcome {
    const status=extendTrainStatus(host.state(),trainId,[vehicleId]);
    if(status.ok){pending.delete(key(trainId,vehicleId));const result=host.dispatch({type:'extendTrain',trainId,vehicleIds:[vehicleId]});return result.ok?{kind:'done',cost:status.cost}:{kind:'failed',reason:result.reason};}
    if(status.blocked==='moving'){pending.set(key(trainId,vehicleId),{trainId,vehicleId});return {kind:'pending'};}
    pending.delete(key(trainId,vehicleId));return {kind:'blocked',reason:status.blocked==='platform'?'platform':status.blocked==='cash'?'cash':'other',status};
  }
  /** Try the waiting requests again; returns what happened to each that is no longer waiting. */
  function retry():{trainId:Id<'train'>;vehicleId:string;outcome:CoupleOutcome}[] {
    const settled:{trainId:Id<'train'>;vehicleId:string;outcome:CoupleOutcome}[]=[];
    for(const item of [...pending.values()]) {
      if(!host.state().trains.some(train=>train.id===item.trainId)){pending.delete(key(item.trainId,item.vehicleId));continue;}
      const outcome=request(item.trainId,item.vehicleId);if(outcome.kind!=='pending')settled.push({...item,outcome});
    }
    return settled;
  }
  return {request,retry,waiting:(trainId:string,vehicleId:string)=>pending.has(key(trainId,vehicleId)),clear:()=>pending.clear()};
}
export type Coupler=ReturnType<typeof createCoupler>;

/** What the town card adds about growth, as message keys: size, material store, building sites and what holds the town back. */
export function townCardLines(need:TownNeeds):{phase:string;store:{stored:number;capacity:number};sites:{key:string;count:number};hint:string|null} {
  const sites=need.growth.activeSites,waiting=need.material.waitingSites;
  return {phase:`town.phase.${need.growth.phase}`,store:{stored:need.material.stored,capacity:need.material.capacity},
    sites:sites===0?{key:'town.sites.none',count:0}:waiting>0?{key:'town.sites.waiting',count:waiting}:{key:'town.sites.supplied',count:sites},hint:need.growth.limit?`town.limit.${need.growth.limit}`:null};
}

