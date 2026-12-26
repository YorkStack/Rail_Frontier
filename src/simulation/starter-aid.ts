import {starterLineTarget} from '../content/starter-aid.js';
import {industryDefinition} from '../content/industries.js';
import {townPlan} from '../content/town-growth.js';
import {stationDefinitions} from '../content/stations.js';
import {availableVehicles,vehicleDefinition} from '../content/vehicles.js';
import type {CargoKind,GameState,Id,Money,Train} from '../domain/model.js';
import {currentYear} from './calendar.js';
import {industryCoverage,townCoverage} from './coverage.js';

export interface StarterAidStatus {available:boolean;amount:Money;used:boolean}

/** Label every rail node with its connected component. */
function railComponents(state:Readonly<GameState>):Map<Id<'node'>,number> {
  const neighbours=new Map<Id<'node'>,Id<'node'>[]>(state.railway.nodes.map(node=>[node.id,[]])),component=new Map<Id<'node'>,number>();
  for(const edge of state.railway.edges){neighbours.get(edge.from)?.push(edge.to);neighbours.get(edge.to)?.push(edge.from);}
  let next=0;
  for(const node of state.railway.nodes) {
    if(component.has(node.id))continue;
    const stack=[node.id];component.set(node.id,next);
    while(stack.length)for(const other of neighbours.get(stack.pop()!)??[])if(!component.has(other)){component.set(other,next);stack.push(other);}
    next++;
  }
  return component;
}

/** Cheapest available passenger train that fits a rural halt and needs no overhead line. */
export function starterConsistCost(state:Readonly<GameState>):Money {
  const year=currentYear(state),platform=stationDefinitions['rural-halt'].platformLengthM;
  const coaches=availableVehicles(year,'wagon',state.campaignId).filter(vehicle=>(vehicle.capacity.passengers??0)>0),costs=availableVehicles(year,'locomotive',state.campaignId).filter(vehicle=>vehicle.traction!=='electric').flatMap(engine=>coaches.filter(coach=>engine.lengthM+coach.lengthM<=platform).map(coach=>engine.purchaseCost+coach.purchaseCost));
  return costs.length===0?0:Math.min(...costs);
}

export function starterAidStatus(state:Readonly<GameState>):StarterAidStatus {
  if(state.company.bank.founderLoanUsed||state.company.ledger.some(entry=>entry.category==='grant'))return {available:false,amount:0,used:true};
  const none:StarterAidStatus={available:false,amount:0,used:false},lineTarget=starterLineTarget(state.campaignId);
  if(state.company.cash>=lineTarget)return none;
  const component=railComponents(state),stationNode=new Map(state.stations.map(station=>[station.id,station.nodeId])),townsIn=new Map<number,Set<Id<'station'>>>();
  for(const stationId of townCoverage(state).values()) {
    const label=component.get(stationNode.get(stationId)!);if(label===undefined)continue;
    const stations=townsIn.get(label)??new Set<Id<'station'>>();stations.add(stationId);townsIn.set(label,stations);
  }
  const passengerLine=(label:number|undefined):boolean=>label!==undefined&&(townsIn.get(label)?.size??0)>=2;
  const freightLine=(label:number|undefined,carries:(kind:CargoKind)=>boolean):boolean=>{
    if(label===undefined)return false;
    const served=[...industryCoverage(state)].filter(([,stationId])=>component.get(stationNode.get(stationId)!)===label).map(([industryId,stationId])=>({stationId,recipe:industryDefinition(state.industries.find(industry=>industry.id===industryId)!.definitionId)}));
    return served.some(source=>Object.keys(source.recipe?.outputs??{}).some(kind=>carries(kind as CargoKind)&&(served.some(target=>target.stationId!==source.stationId&&(target.recipe?.inputs[kind as CargoKind]??0)>0)||kind===townPlan(state.world.biomeId).material&&[...(townsIn.get(label)??[])].some(stationId=>stationId!==source.stationId))));
  };
  const canEarn=(train:Train):boolean=>{
    if((state.operations.trainServices[train.id]?.revenue??0)>0)return true;
    if(vehicleDefinition(train.locomotiveId)?.traction==='electric'&&train.routeId===null)return false;
    const edge=state.railway.edges.find(item=>item.id===train.motion.path[train.motion.leg]?.edgeId),label=edge&&component.get(edge.from),carries=(kind:CargoKind)=>train.vehicleIds.some(id=>(vehicleDefinition(id)?.capacity[kind]??0)>0);
    return (carries('passengers')||carries('mail'))&&passengerLine(label)||freightLine(label,carries);
  };
  if(state.trains.some(canEarn))return none;
  const target=[...townsIn.keys()].some(passengerLine)?starterConsistCost(state):lineTarget,amount=target-state.company.cash;
  return amount>0?{available:true,amount,used:false}:none;
}
