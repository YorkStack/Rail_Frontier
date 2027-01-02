import {forecastRules} from '../content/bank.js';
import {industryDefinition} from '../content/industries.js';
import {unitFare} from '../content/tariffs.js';
import {dailyMaterialUse,LOCAL_SUPPLY_PER_DAY,MATERIAL_BONUS_PER_UNIT,STAGE_MATERIALS,townPlan} from '../content/town-growth.js';
import {vehicleDefinition} from '../content/vehicles.js';
import type {CargoKind,GameState,Id,Industry,Money,Route,Station,Train} from '../domain/model.js';
import type {RailNetwork} from '../rail/graph.js';
import {sidingIndustryId} from '../rail/station-layout.js';
import {ECONOMY_INTERVAL_TICKS,FIXED_DT} from './clock.js';
import {industryCoverage,townCoverage} from './coverage.js';
import {consistFigures,FORECAST_DAYS,runSeconds,type Consist} from './forecast.js';
import {isSink,withFreightBuffer} from './industry.js';
import {localProducers,nextSitePlot} from './town-development.js';
import {freightDestination,freightKinds,industriesAtStation,stationFreightLimit,type FreightKind} from './transfer.js';

const DAY_SECONDS=ECONOMY_INTERVAL_TICKS*FIXED_DT;
/** Trains that share a single track wait for each other: with one other train a run takes about twice as long. */
export const SHARED_TRACK_FLOOR=1/3;

/** Why a freight train on these stops would carry nothing at all. */
export type FreightProblem=
  /** No works with goods to sell at any stop. */'no-works'
  /** The works sell goods this train's wagons cannot carry. */|'wrong-wagon'
  /** Nobody at the other stops buys what the works at this line sell. */|'no-buyer'
  /** The works at the line stand still for want of their own supply. */|'source-idle'
  /** Other trains and the town's carts already take all the works make. */|'source-taken';
export type FreightBuyer={industryId:Id<'industry'>;definitionId:string}|{townId:Id<'town'>};
export interface FreightFlow {
  kind:FreightKind;from:Id<'station'>;to:Id<'station'>;lengthM:number;
  sourceId:Id<'industry'>;sourceDefinitionId:string;buyer:FreightBuyer;
  /** Units a day this train moves, and what holds that number down. */
  unitsPerDay:number;limit:'source'|'buyer'|'train';
  /** What the source can sell, the buyer takes and the train can carry per day. */
  sourcePerDay:number;buyerPerDay:number;trainPerDay:number;
  /** What the works makes a day before carts and other trains take their share. */
  madePerDay:number;
  /** An input the buying works lacks: without it the works stops taking this cargo once its store is full. */
  buyerLacks:CargoKind|null;
  /** What one delivered unit earns on this line, and the modelled income of 30 days. */
  farePerUnit:Money;income:Money;
}
export interface FreightServiceForecast {
  /** Metres and seconds of one run from the first stop to the last. */
  lengthM:number;runSeconds:number;
  /** Other trains on the same track. */
  sharedWith:number;
  flows:FreightFlow[];
  /** Modelled income of 30 days before the caution factor, all costs, and the cautious result. */
  income:Money;cost:Money;profit:Money;
  /** Upkeep per 30 days of the track the train runs on. The line costs it whether this train runs or not, so it is
   * no part of `cost`; but a train that is alone on its track and earns less than this leaves the line in the red. */
  trackUpkeep:Money;
  problem:FreightProblem|null;
  /** Goods the works at the line sell, for the messages about a problem. */
  offered:FreightKind[];
}
export interface FreightServiceInput {stops:readonly Id<'station'>[];consist:Consist;/** Daily upkeep besides the train's own. */extraUpkeepPerDay?:Money}

const perDay=(units:number,cycleTicks:number)=>units*ECONOMY_INTERVAL_TICKS/cycleTicks;
const carries=(consist:Consist,kind:CargoKind)=>consist.vehicleIds.reduce((sum,id)=>sum+(vehicleDefinition(id)?.capacity[kind]??0),0);
const routeOf=(state:Readonly<GameState>,train:Train):Route|undefined=>train.routeId===null?undefined:state.routes.find(route=>route.id===train.routeId);
/** Stations where a works can load: the one that covers it and its own siding. */
function stationsOf(state:Readonly<GameState>,industry:Industry,coverage:Map<Id<'industry'>,Id<'station'>>):Id<'station'>[] {
  const own=state.stations.filter(station=>sidingIndustryId(station)===industry.id).map(station=>station.id),covered=coverage.get(industry.id);
  return covered?[...own,covered]:own;
}
/** Carts run while the town at the works' own station builds; they take this share of their daily limit on average. */
const CART_SHARE=.7;
const stillBuilding=(state:Readonly<GameState>,townId:Id<'town'>):boolean=>{const development=state.operations.townDevelopment[townId];return development!==undefined&&(development.sites.length>0||nextSitePlot(state,townId)!==null);};
/** Material the open building sites of a town still need, spread over a month. */
function siteNeedPerDay(state:Readonly<GameState>,townId:Id<'town'>):number {
  return (state.operations.townDevelopment[townId]?.sites??[]).reduce((sum,site)=>sum+STAGE_MATERIALS.reduce((units,needed,stage)=>units+(stage>site.stage||stage===site.stage&&!site.supplied?needed:0),0),0)/FORECAST_DAYS;
}
/** What a town buys a day from the railway: its daily use and what its open building sites still need. A town with a works of its own is supplied by cart and buys nothing. */
export function townMaterialPerDay(state:Readonly<GameState>,townId:Id<'town'>):number {
  const town=state.towns.find(item=>item.id===townId);if(!town||localProducers(state,townId).length>0)return 0;
  return dailyMaterialUse(town.population)+siteNeedPerDay(state,townId);
}

/**
 * Expected result per 30 days of one freight train shuttling over the given stops. It follows the rules of
 * `serviceFreight`: a works loads at the station that covers it, each cargo goes to the first other stop with a
 * buyer, a stop loads no more than the station handles, and a wagon carries what it has room for. Sources are
 * counted at what they make, buyers at what they use up, and trains already carrying the same cargo are taken
 * off both. `except` leaves one running train out, to ask what that train itself should earn.
 * Null when the stops are not joined by track.
 */
export function forecastFreightService(state:Readonly<GameState>,network:Pick<RailNetwork,'findPath'|'geometry'>,input:FreightServiceInput,except:Id<'train'>|null=null,depth=0):FreightServiceForecast|null {
  const stops=input.stops.map(id=>state.stations.find(station=>station.id===id));if(stops.length<2||stops.some(station=>!station))return null;
  const stations=stops as Station[],edges=new Map(state.railway.edges.map(edge=>[edge.id,edge])),used=new Set<Id<'edge'>>(),offsets=[0];let seconds=0;
  for(let index=0;index<stations.length-1;index++) {
    const path=network.findPath(stations[index]!.nodeId,stations[index+1]!.nodeId);if(!path||path.length===0)return null;
    const sections=path.map(leg=>{used.add(leg.edgeId);return {lengthM:network.geometry.get(leg.edgeId)!.lengthM,speedLimitMps:edges.get(leg.edgeId)!.speedLimitMps};});
    seconds+=runSeconds(sections,input.consist);offsets.push(offsets[index]!+sections.reduce((sum,section)=>sum+section.lengthM,0));
  }
  const lengthM=offsets.at(-1)!,figures=consistFigures(input.consist),others=state.trains.filter(train=>train.id!==except&&routeOf(state,train)!==undefined);
  // Other trains on any part of the same track slow this one down.
  const sharing=others.filter(train=>{const route=routeOf(state,train)!,calls=route.stops.map(id=>state.stations.find(station=>station.id===id));
    for(let index=0;index<calls.length-1;index++){const path=calls[index]&&calls[index+1]?network.findPath(calls[index]!.nodeId,calls[index+1]!.nodeId):null;if(path?.some(leg=>used.has(leg.edgeId)))return true;}return false;}).length;
  const pace=Math.max(SHARED_TRACK_FLOOR,1/(1+sharing)),roundTripsPerDay=DAY_SECONDS/(2*seconds)*pace;
  const coverage=industryCoverage(state),towns=townCoverage(state),material=townPlan(state.world.biomeId).material,ids=input.stops as Id<'station'>[];
  /** What the other trains already carry, from their own forecasts; one step deep, so two trains do not count each other twice. */
  const rivals=depth>0?[]:others.filter(train=>freightKinds.some(kind=>carries(train,kind)>0)).flatMap(train=>forecastFreightService(state,network,{stops:routeOf(state,train)!.stops,consist:train},train.id,depth+1)?.flows??[]);
  const loadedElsewhere=(kind:FreightKind,sourceId:Id<'industry'>)=>rivals.reduce((sum,flow)=>sum+(flow.kind===kind&&flow.sourceId===sourceId?flow.unitsPerDay:0),0);
  const broughtElsewhere=(kind:FreightKind,buyer:FreightBuyer)=>rivals.reduce((sum,flow)=>sum+(flow.kind===kind&&('townId' in buyer?'townId' in flow.buyer&&flow.buyer.townId===buyer.townId:'industryId' in flow.buyer&&flow.buyer.industryId===buyer.industryId)?flow.unitsPerDay:0),0);
  /** Units a day that trains, this one included, bring to the works from a works that makes the cargo. */
  const brought=new Map<string,number>();
  const supplied=(industry:Industry,kind:CargoKind,inbound:ReadonlyMap<string,number>):number=>{
    const key=`${industry.id}|${kind}`,own=inbound.get(key)??0;let rest=brought.get(key);
    if(rest===undefined) {
      const at=stationsOf(state,industry,coverage),makers=state.industries.filter(other=>(industryDefinition(other.definitionId)?.outputs[kind]??0)>0).flatMap(other=>stationsOf(state,other,coverage));rest=0;
      // Deeper down the chain a train that brings the cargo is taken at its word.
      if(depth>0)rest=others.some(train=>{const route=routeOf(state,train)!;return carries(train,kind)>0&&route.stops.some(id=>at.includes(id))&&route.stops.some(id=>makers.includes(id)&&!at.includes(id));})?Infinity:0;
      else rest=rivals.reduce((sum,flow)=>sum+('industryId' in flow.buyer&&flow.buyer.industryId===industry.id&&flow.kind===kind?flow.unitsPerDay:0),0);
      brought.set(key,rest);
    }
    return own+rest;
  };
  const offered=new Set<FreightKind>();let carriable=false,buyable=false;
  /** True when this train itself loads the cargo at another stop for the works at this one. */
  const bringsItself=(to:Id<'station'>,raw:CargoKind):boolean=>freightKinds.includes(raw as FreightKind)&&carries(input.consist,raw)>0&&stations.some(station=>station.id!==to&&industriesAtStation(state,station.id).some(industry=>(industryDefinition(industry.definitionId)?.outputs[raw]??0)>0)&&freightDestination(state,ids,station.id,raw as FreightKind,true)===to);
  /** Units a day of one input a works is counted to take, where this train brings several of its inputs: no more than
   * the others allow it to use up. Keyed by works and cargo. */
  const caps=new Map<string,number>();
  const pass=(inbound:ReadonlyMap<string,number>):FreightFlow[]=>{
    const flows:FreightFlow[]=[];
    for(const station of stations) {
      // Wagon space is used up wagon by wagon, the wagons for fewer kinds of cargo first, as at the loading dock.
      const local=industriesAtStation(state,station.id),wagons=input.consist.vehicleIds.map(id=>({capacity:vehicleDefinition(id)?.capacity??{},used:0})).sort((a,b)=>Object.keys(a.capacity).length-Object.keys(b.capacity).length);
      for(const kind of freightKinds) {
        const source=local.find(industry=>(industryDefinition(industry.definitionId)?.outputs[kind]??0)>0);if(!source)continue;offered.add(kind);
        const space=carries(input.consist,kind);if(space<=0)continue;carriable=true;
        const to=freightDestination(state,ids,station.id,kind,true),target=to?state.stations.find(item=>item.id===to):undefined;if(!to||!target)continue;buyable=true;
        const recipe=industryDefinition(source.definitionId)!;
        // A works that needs supply makes only as much as trains bring. Stores are not counted: they are sold once, not every month.
        let made=perDay(recipe.outputs[kind]!,recipe.cycleTicks);
        const full=made;for(const [raw,units] of Object.entries(recipe.inputs) as [CargoKind,number][])made=Math.min(made,full*supplied(source,raw,inbound)/perDay(units,recipe.cycleTicks));
        // Carts take their share to the town at the same station first.
        const carts=kind===material?state.towns.filter(town=>towns.get(town.id)===coverage.get(source.id)&&stillBuilding(state,town.id)).length*LOCAL_SUPPLY_PER_DAY*CART_SHARE:0;
        const sourcePerDay=Math.max(0,made-carts-loadedElsewhere(kind,source.id));
        const receiver=industriesAtStation(state,to).find(industry=>(industryDefinition(industry.definitionId)?.inputs[kind]??0)>0);
        let buyerPerDay=0,buyer:FreightBuyer,buyerLacks:CargoKind|null=null,bonus:Money=0;
        if(receiver) {
          const wanted=industryDefinition(receiver.definitionId)!;
          buyer={industryId:receiver.id,definitionId:receiver.definitionId};buyerPerDay=perDay(wanted.inputs[kind]!,wanted.cycleTicks);
          // A works that lacks another input fills its store and then takes no more. A harbour ships each cargo on its own.
          if(!isSink(wanted))for(const [raw,units] of Object.entries(wanted.inputs) as [CargoKind,number][])if(raw!==kind&&(receiver.inventory[raw]??0)<units&&supplied(receiver,raw,inbound)===0&&!bringsItself(to,raw)){buyerLacks=raw;buyerPerDay=0;break;}
          buyerPerDay=Math.min(buyerPerDay,caps.get(`${receiver.id}|${kind}`)??Infinity);
        } else {
          const townId=target.townId!;buyer={townId};bonus=MATERIAL_BONUS_PER_UNIT;
          buyerPerDay=townMaterialPerDay(state,townId);
        }
        buyerPerDay=Math.max(0,buyerPerDay-broughtElsewhere(kind,buyer));
        const free=wagons.reduce((sum,wagon)=>sum+Math.max(0,(wagon.capacity[kind]??0)-wagon.used),0),perTrip=Math.min(free,stationFreightLimit(station)),trainPerDay=perTrip*roundTripsPerDay,unitsPerDay=Math.max(0,Math.min(sourcePerDay,buyerPerDay,trainPerDay));
        let load=roundTripsPerDay>0?unitsPerDay/roundTripsPerDay:0;for(const wagon of wagons){const part=Math.min(load,Math.max(0,(wagon.capacity[kind]??0)-wagon.used));wagon.used+=part;load-=part;}
        const distance=Math.abs(offsets[ids.indexOf(to)]!-offsets[ids.indexOf(station.id)]!),farePerUnit=unitFare(kind,distance,state.campaignId)+bonus;
        flows.push({kind,from:station.id,to,lengthM:distance,sourceId:source.id,sourceDefinitionId:source.definitionId,buyer,unitsPerDay,limit:unitsPerDay===trainPerDay?'train':unitsPerDay===sourcePerDay?'source':'buyer',sourcePerDay,buyerPerDay,trainPerDay,madePerDay:made,buyerLacks,farePerUnit,income:Math.round(unitsPerDay*FORECAST_DAYS*farePerUnit)});
      }
    }
    return flows;
  };
  // The second pass knows what the first one brings to works that make something of it. Where the train brings a
  // works two of its inputs, each is counted only as far as the other lets the works use it; a few more passes settle that.
  let flows=pass(new Map());
  for(let round=0;round<(caps.size||round===0?8:0);round++) {
    const inbound=new Map<string,number>(),byWorks=new Map<Id<'industry'>,FreightFlow[]>();
    for(const flow of flows)if('industryId' in flow.buyer){inbound.set(`${flow.buyer.industryId}|${flow.kind}`,flow.unitsPerDay);byWorks.set(flow.buyer.industryId,[...(byWorks.get(flow.buyer.industryId)??[]),flow]);}
    for(const [worksId,own] of byWorks) {
      const recipe=industryDefinition(state.industries.find(industry=>industry.id===worksId)!.definitionId)!;if(own.length<2||isSink(recipe))continue;
      for(const flow of own){const target=recipe.inputs[flow.kind]!*Math.min(...own.filter(other=>other!==flow).map(other=>other.unitsPerDay/recipe.inputs[other.kind]!)),key=`${worksId}|${flow.kind}`;caps.set(key,((caps.get(key)??flow.unitsPerDay)+target)/2);}
    }
    flows=pass(inbound);
  }
  const income=flows.reduce((sum,flow)=>sum+flow.income,0);
  const runsPerMonth=FORECAST_DAYS*DAY_SECONDS/seconds*pace,cost=Math.round(runsPerMonth*lengthM/1000*figures.runningCostPerKm)+FORECAST_DAYS*(figures.maintenancePerDay+(input.extraUpkeepPerDay??0));
  const problem:FreightProblem|null=offered.size===0?'no-works':!carriable?'wrong-wagon':!buyable?'no-buyer':flows.every(flow=>flow.sourcePerDay<=0)?flows.some(flow=>flow.madePerDay>0)?'source-taken':'source-idle':null;
  const trackUpkeep=FORECAST_DAYS*[...used].reduce((sum,edgeId)=>{const item=state.operations.infrastructure[edgeId];return sum+(item?item.maintenancePerDay+item.electrificationMaintenancePerDay:0);},0);
  return {lengthM,runSeconds:seconds,sharedWith:sharing,flows,income,cost,profit:Math.round(forecastRules.incomeCaution*income)-cost,trackUpkeep,problem,offered:[...offered]};
}

/** Why a freight line that has run for a while loses money, most basic reason first. */
export type FreightTrouble=
  | {reason:FreightProblem;cargo:FreightKind|null;works:string|null}
  /** The buyer's store is full: it takes no more today. */
  | {reason:'buyer-full';cargo:FreightKind;buyer:FreightBuyer}
  /** The buying works stands still because another input is missing. */
  | {reason:'buyer-lacks';cargo:FreightKind;buyer:FreightBuyer;lacks:CargoKind}
  /** The works makes less than the train could carry. */
  | {reason:'store-empty';cargo:FreightKind;works:string;unitsPerDay:number}
  /** The trains stand waiting for each other. */
  | {reason:'waiting';sharedWith:number}
  /** Everything runs, but the line carries too little for a train of its own. */
  | {reason:'thin';unitsPerMonth:number;lengthM:number};

/** True for a train with freight wagons only: its losses have freight reasons. */
export const isFreightTrain=(train:Consist):boolean=>train.vehicleIds.length>0&&consistFigures(train).seats===0&&train.vehicleIds.some(id=>freightKinds.some(kind=>(vehicleDefinition(id)?.capacity[kind]??0)>0));

/** The freight reason behind a losing line, from the same forecast and from what the stores hold today. */
export function freightTrouble(state:Readonly<GameState>,network:Pick<RailNetwork,'findPath'|'geometry'>,route:Route,train:Train):FreightTrouble|null {
  const forecast=forecastFreightService(state,network,{stops:route.stops,consist:train},train.id);if(!forecast)return null;
  if(forecast.problem) {
    const cargo=forecast.offered[0]??null,works=cargo?state.industries.find(industry=>(industryDefinition(industry.definitionId)?.outputs[cargo]??0)>0&&route.stops.some(id=>industriesAtStation(state,id).includes(industry)))?.definitionId??null:null;
    return {reason:forecast.problem,cargo,works};
  }
  const main=[...forecast.flows].sort((a,b)=>b.trainPerDay*b.farePerUnit-a.trainPerDay*a.farePerUnit)[0]!;
  for(const flow of forecast.flows) {
    if(flow.buyerLacks)return {reason:'buyer-lacks',cargo:flow.kind,buyer:flow.buyer,lacks:flow.buyerLacks};
    if('industryId' in flow.buyer) {
      const receiver=state.industries.find(industry=>industry.id===(flow.buyer as {industryId:Id<'industry'>}).industryId)!,recipe=withFreightBuffer(state,receiver,industryDefinition(receiver.definitionId)!);
      if(Object.values(receiver.inventory).reduce((sum,value)=>sum+(value??0),0)>=recipe.storageCapacity&&train.cargo.some(lot=>lot.kind===flow.kind))return {reason:'buyer-full',cargo:flow.kind,buyer:flow.buyer};
    }
  }
  if(main.limit==='source'&&(state.industries.find(industry=>industry.id===main.sourceId)?.inventory[main.kind]??0)<main.trainPerDay)return {reason:'store-empty',cargo:main.kind,works:main.sourceDefinitionId,unitsPerDay:Math.round(main.sourcePerDay)};
  if(forecast.sharedWith>0&&(state.operations.lineStats[route.id]?.heldTicks.reduce((sum,value)=>sum+value,0)??0)>=ECONOMY_INTERVAL_TICKS)return {reason:'waiting',sharedWith:forecast.sharedWith};
  return {reason:'thin',unitsPerMonth:Math.round(forecast.flows.reduce((sum,flow)=>sum+flow.unitsPerDay,0)*FORECAST_DAYS),lengthM:forecast.lengthM};
}

/** Someone who buys what a works makes, and what a unit earns on the track that joins them today. */
export interface FreightOutlet {
  kind:FreightKind;buyer:FreightBuyer;
  /** The stations a train would load and unload at; null where one is missing. */
  from:Id<'station'>|null;to:Id<'station'>|null;
  /** Metres of track between the two, and the fare of one unit over it, town bonus included; null without track. */
  lengthM:number|null;farePerUnit:Money|null;
}
/** Every buyer of a works' goods on the map, nearest by track first; buyers without track come last. */
export function freightOutlets(state:Readonly<GameState>,network:Pick<RailNetwork,'findPath'|'geometry'>,industryId:Id<'industry'>):FreightOutlet[] {
  const industry=state.industries.find(item=>item.id===industryId),recipe=industry&&industryDefinition(industry.definitionId);if(!industry||!recipe)return [];
  const coverage=industryCoverage(state),material=townPlan(state.world.biomeId).material,from=stationsOf(state,industry,coverage)[0]??null,origin=state.stations.find(station=>station.id===from);
  const reach=(to:Id<'station'>|null):number|null=>{const target=state.stations.find(station=>station.id===to);if(!origin||!target||origin.id===target.id)return null;const path=network.findPath(origin.nodeId,target.nodeId);return path?path.reduce((sum,leg)=>sum+network.geometry.get(leg.edgeId)!.lengthM,0):null;};
  const result:FreightOutlet[]=[];
  for(const kind of freightKinds) {
    if(!(recipe.outputs[kind]??0))continue;
    const outlet=(buyer:FreightBuyer,to:Id<'station'>|null,bonus:Money)=>{const lengthM=reach(to);result.push({kind,buyer,from,to,lengthM,farePerUnit:lengthM===null?null:unitFare(kind,lengthM,state.campaignId)+bonus});};
    for(const other of state.industries)if(other.id!==industry.id&&(industryDefinition(other.definitionId)?.inputs[kind]??0)>0)outlet({industryId:other.id,definitionId:other.definitionId},stationsOf(state,other,coverage)[0]??null,0);
    // A town buys at its own station; one with a works of this kind at its station is supplied by cart.
    if(kind===material)for(const town of state.towns)if(localProducers(state,town.id).length===0)outlet({townId:town.id},state.stations.find(station=>station.townId===town.id&&station.id!==from)?.id??null,MATERIAL_BONUS_PER_UNIT);
  }
  return result.sort((a,b)=>freightKinds.indexOf(a.kind)-freightKinds.indexOf(b.kind)||(a.lengthM??Infinity)-(b.lengthM??Infinity));
}

/** One input of a works: who makes it and whether a train brings it today. */
export interface FreightSupply {kind:CargoKind;/** The nearest works that makes it; null when nobody on the map does. */sourceDefinitionId:string|null;/** A train with a wagon for it calls at the maker and at this works. */carried:boolean;/** Units in the store and units one cycle uses. */inStore:number;perCycle:number}
/** What a works needs to run, input by input, so its card can say what is still missing and where it comes from. */
export function freightSupply(state:Readonly<GameState>,industryId:Id<'industry'>):FreightSupply[] {
  const industry=state.industries.find(item=>item.id===industryId),recipe=industry&&industryDefinition(industry.definitionId);if(!industry||!recipe)return [];
  const coverage=industryCoverage(state),at=stationsOf(state,industry,coverage);
  return (Object.entries(recipe.inputs) as [CargoKind,number][]).map(([kind,perCycle])=>{
    const makers=state.industries.filter(other=>other.id!==industry.id&&(industryDefinition(other.definitionId)?.outputs[kind]??0)>0).sort((a,b)=>Math.hypot(a.position.x-industry.position.x,a.position.z-industry.position.z)-Math.hypot(b.position.x-industry.position.x,b.position.z-industry.position.z)||a.id.localeCompare(b.id));
    const from=makers.flatMap(maker=>stationsOf(state,maker,coverage)),carried=state.trains.some(train=>{const route=routeOf(state,train);return route!==undefined&&carries(train,kind)>0&&route.stops.some(id=>at.includes(id))&&route.stops.some(id=>from.includes(id)&&!at.includes(id));});
    return {kind,sourceDefinitionId:makers[0]?.definitionId??null,carried,inStore:industry.inventory[kind]??0,perCycle};
  });
}
