import {GROWTH_POINTS_PER_SITE,activityPoints,MATERIAL_STORE,STAGE_MATERIALS,townPlan} from '../content/town-growth.js';
import type {CargoKind,GameState,Id} from '../domain/model.js';
import {dailyMailDemand,type TownPhase} from '../domain/operations.js';
import {connectedTowns} from './city.js';
import {townCoverage} from './coverage.js';
import {dailyPassengerAllocations} from './demand.js';
import {localProducers,nextSitePlot,waitingSites} from './town-development.js';

/** What holds the town back right now, most basic reason first. Null: growing without a bottleneck. */
export type GrowthLimit='no-service'|'at-cap'|'no-material'|'train-full';
export interface PassengerNeed {destinationTownId:Id<'town'>;/** People waiting now. */waiting:number;/** New passengers per economic day. */perDay:number;/** A train already runs between the two towns. */served:boolean}
export interface TownNeeds {
  townId:Id<'town'>;stationId:Id<'station'>|null;served:boolean;
  passengers:PassengerNeed[];mail:{waiting:number;perDay:number};
  material:{kind:CargoKind;/** Units the open sites still have to take from the store. */neededBySites:number;stored:number;capacity:number;/** Units a train could sell today. */accepts:number;waitingSites:number;/** Carts from a producer at the same station supply the town. */localSupply:boolean};
  growth:{population:number;phase:TownPhase;activity:number;pointsPerDay:number;/** Days at today's activity; null without growth or without a plot. */daysToNextSite:number|null;lastPopulationChange:number;trend:'growing'|'stable';activeSites:number;limit:GrowthLimit|null};
}
/** A served queue counts as full from this many days of waiting passengers. */
export const FULL_TRAIN_QUEUE_DAYS=4;

/** Town pairs that a train with a route calls at, as `from|to` station IDs in both directions. */
function servedPairs(state:Readonly<GameState>):Set<string> {
  const operated=new Set(state.trains.map(train=>train.routeId)),pairs=new Set<string>();
  for(const route of state.routes)if(operated.has(route.id))for(const from of route.stops)for(const to of route.stops)if(from!==to)pairs.add(`${from}|${to}`);
  return pairs;
}
/** Needs of every town, in town order. Read-only and derived from the snapshot, so nothing here is saved. */
export function townNeeds(state:Readonly<GameState>):TownNeeds[] {
  const coverage=townCoverage(state),served=connectedTowns(state),pairs=servedPairs(state),plan=townPlan(state.world.biomeId);
  return state.towns.map(town=>{
    const economy=state.operations.townEconomy[town.id]!,development=state.operations.townDevelopment[town.id]!,stationId=coverage.get(town.id)??null,allocations=dailyPassengerAllocations(town,state.towns);
    const passengers=state.towns.filter(other=>other.id!==town.id).map(other=>{const target=coverage.get(other.id);return {destinationTownId:other.id,waiting:state.operations.demand.reduce((sum,item)=>sum+(item.originTownId===town.id&&item.destinationTownId===other.id?item.quantity:0),0),perDay:allocations.get(other.id)??0,served:stationId!==null&&target!==undefined&&pairs.has(`${stationId}|${target}`)};});
    const neededBySites=development.sites.reduce((sum,site)=>sum+STAGE_MATERIALS.reduce((units,needed,stage)=>units+(stage>site.stage||stage===site.stage&&!site.supplied?needed:0),0),0);
    const stalled=waitingSites(development),pointsPerDay=Math.max(0,economy.economicActivity-activityPoints.growthFrom),plot=nextSitePlot(state,town.id),isServed=served.has(town.id);
    const full=passengers.some(need=>need.served&&need.perDay>0&&need.waiting>=need.perDay*FULL_TRAIN_QUEUE_DAYS);
    const limit:GrowthLimit|null=!isServed?'no-service':!plot&&development.sites.length===0?'at-cap':stalled>0?'no-material':full?'train-full':null;
    return {townId:town.id,stationId,served:isServed,passengers,mail:{waiting:economy.mailWaiting,perDay:dailyMailDemand(town.population)},
      material:{kind:plan.material,neededBySites,stored:development.materialStock,capacity:MATERIAL_STORE,accepts:MATERIAL_STORE-development.materialStock,waitingSites:stalled,localSupply:localProducers(state,town.id).length>0},
      growth:{population:town.population,phase:development.phase,activity:economy.economicActivity,pointsPerDay,daysToNextSite:pointsPerDay===0||!plot||!isServed?null:Math.ceil((GROWTH_POINTS_PER_SITE-development.growthPoints)/pointsPerDay),lastPopulationChange:economy.lastPopulationChange,trend:isServed?'growing' as const:'stable' as const,activeSites:development.sites.length,limit}};
  });
}
