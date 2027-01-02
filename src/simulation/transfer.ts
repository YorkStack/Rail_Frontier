import {FREIGHT_BUFFER,FREIGHT_PER_STOP,freightPerStop} from '../content/station-modules.js';
import {isWorksSiding,sidingIndustryId} from '../rail/station-layout.js';
import {stationStatsFor} from '../domain/operations.js';
import {ECONOMY_INTERVAL_TICKS} from './clock.js';
import { vehicleDefinition } from '../content/vehicles.js';
import { industryDefinition } from '../content/industries.js';
import { unitFare } from '../content/tariffs.js';
import { MATERIAL_BONUS_PER_UNIT,townPlan } from '../content/town-growth.js';
import type { CargoKind, GameState, Id, Industry, Money, Station, Train } from '../domain/model.js';
import { industryCoverage, townCoverage } from './coverage.js';
import { postIncome } from './finance.js';
import { inputRoom, isSink } from './industry.js';
import { noteDelivery, orderBuyerRoom } from './orders.js';

const passengerCapacity=(train:Train)=>train.vehicleIds.reduce((sum,id)=>sum+(vehicleDefinition(id)?.capacity.passengers??0),0);
const mailCapacity=(train:Train)=>train.vehicleIds.reduce((sum,id)=>sum+(vehicleDefinition(id)?.capacity.mail??0),0);
export const freightKinds=['timber','lumber','coal','ore','steel','oil','materials'] as const;
export type FreightKind=typeof freightKinds[number];
export const isFreight=(kind:CargoKind):kind is FreightKind=>freightKinds.includes(kind as FreightKind);
/** Reserve occupied wagon space before finding room for a compatible new shipment. */
export function freightRoom(train:Train,kind:FreightKind):number {
 const wagons=train.vehicleIds.map(id=>({capacity:vehicleDefinition(id)?.capacity??{},used:0}));
 for(const lot of train.cargo.filter(l=>isFreight(l.kind))){let remaining=lot.quantity;
  const compatible=wagons.filter(w=>(w.capacity[lot.kind]??0)>0).sort((a,b)=>Object.keys(a.capacity).length-Object.keys(b.capacity).length);
  for(const w of compatible){const amount=Math.min(remaining,Math.max(0,(w.capacity[lot.kind]??0)-w.used));w.used+=amount;remaining-=amount;}if(remaining>0)return 0;
 }
 return wagons.reduce((sum,w)=>sum+Math.max(0,(w.capacity[kind]??0)-w.used),0);
}

/** Unload payable destinations once, then board oldest valid OD queues. */
export function servicePassengers(state:GameState,train:Train,stationId:Id<'station'>):void {
  const route=train.routeId===null?null:state.routes.find(candidate=>candidate.id===train.routeId);
  if(!route)return;
  const delivered=train.cargo.filter(lot=>lot.kind==='passengers'&&lot.destinationId===stationId);
  let fare:Money=0,quantity=0;
  for(const lot of delivered) {
    const unit=unitFare('passengers',lot.distanceM,state.campaignId),amount=lot.quantity*unit;
    if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(fare+amount))throw new Error('Passenger fare exceeds finance range');
    fare+=amount;quantity+=lot.quantity;
  }
  const service=state.operations.trainServices[train.id];if(!service)throw new Error('Train service state is missing');
  if(!Number.isSafeInteger(service.revenue+fare)||!Number.isSafeInteger(state.operations.delivered.passengers+quantity))throw new Error('Passenger totals exceed range');
  if(fare>0)postIncome(state,'passenger',fare,train.id,`Passenger fares at ${stationId}`);
  if(delivered.length>0)train.cargo=train.cargo.filter(lot=>!delivered.includes(lot));
  service.revenue+=fare;state.operations.delivered.passengers+=quantity;
  for(const lot of delivered)noteDelivery(state,train,stationId,lot,lot.quantity);

  let free=passengerCapacity(train)-train.cargo.filter(lot=>lot.kind==='passengers').reduce((sum,lot)=>sum+lot.quantity,0);
  if(free<=0)return;
  const coverage=townCoverage(state),originTowns=[...coverage].filter(([,covered])=>covered===stationId).map(([town])=>town),routeStops=new Set(route.stops);
  const queues=state.operations.demand.filter(queue=>originTowns.includes(queue.originTownId)).map(queue=>({queue,destination:coverage.get(queue.destinationTownId)})).filter((item):item is typeof item&{destination:Id<'station'>}=>item.destination!==undefined&&item.destination!==stationId&&routeStops.has(item.destination)).sort((a,b)=>a.queue.generatedTick-b.queue.generatedTick||a.queue.destinationTownId.localeCompare(b.queue.destinationTownId));
  for(const {queue,destination} of queues) {
    const boarded=Math.min(free,queue.quantity);if(boarded<=0)continue;
    train.cargo.push({kind:'passengers',quantity:boarded,destinationId:destination,originId:stationId,loadedTick:state.tick,distanceM:0});
    state.operations.townDevelopment[queue.originTownId]!.boardedToday+=boarded;queue.quantity-=boarded;free-=boarded;if(free===0)break;
  }
  state.operations.demand=state.operations.demand.filter(queue=>queue.quantity>0);
}

function mailDestination(state:GameState,routeStops:readonly Id<'station'>[],current:Id<'station'>,originTownId:Id<'town'>):Id<'station'>|undefined {
  const origin=state.towns.find(town=>town.id===originTownId);if(!origin)return undefined;
  const coverage=townCoverage(state),destinations=routeStops.filter(stationId=>stationId!==current).flatMap(stationId=>state.towns.filter(town=>coverage.get(town.id)===stationId).map(town=>({stationId,town,distance:Math.hypot(town.position.x-origin.position.x,town.position.z-origin.position.z)})));
  destinations.sort((a,b)=>b.distance-a.distance||a.town.id.localeCompare(b.town.id)||a.stationId.localeCompare(b.stationId));
  return destinations[0]?.stationId;
}

/** Deliver addressed mail once, then fill the train's separate mail compartments with local outbound bags. */
export function serviceMail(state:GameState,train:Train,stationId:Id<'station'>):void {
  const route=train.routeId===null?null:state.routes.find(candidate=>candidate.id===train.routeId);if(!route)return;
  const delivered=train.cargo.filter(lot=>lot.kind==='mail'&&lot.destinationId===stationId);
  let fare:Money=0,quantity=0;
  for(const lot of delivered) {
    const unit=unitFare('mail',lot.distanceM,state.campaignId),amount=lot.quantity*unit;
    if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(fare+amount))throw new Error('Mail fare exceeds finance range');
    fare+=amount;quantity+=lot.quantity;
  }
  const service=state.operations.trainServices[train.id];if(!service)throw new Error('Train service state is missing');
  if(!Number.isSafeInteger(service.revenue+fare)||!Number.isSafeInteger(state.operations.delivered.mail+quantity))throw new Error('Mail totals exceed range');
  if(fare>0)postIncome(state,'mail',fare,train.id,`Mail delivery at ${stationId}`);
  if(delivered.length>0)train.cargo=train.cargo.filter(lot=>!delivered.includes(lot));
  service.revenue+=fare;state.operations.delivered.mail+=quantity;
  for(const lot of delivered)noteDelivery(state,train,stationId,lot,lot.quantity);

  let free=mailCapacity(train)-train.cargo.filter(lot=>lot.kind==='mail').reduce((sum,lot)=>sum+lot.quantity,0);
  if(free<=0)return;
  const coverage=townCoverage(state),origins=state.towns.filter(town=>coverage.get(town.id)===stationId).sort((a,b)=>a.id.localeCompare(b.id));
  for(const town of origins) {
    const economy=state.operations.townEconomy[town.id];if(!economy)throw new Error('Town economy is missing');
    const destination=mailDestination(state,route.stops,stationId,town.id),loaded=Math.min(free,economy.mailWaiting);
    if(!destination||loaded<=0)continue;
    economy.mailWaiting-=loaded;
    const existing=train.cargo.find(lot=>lot.kind==='mail'&&lot.destinationId===destination&&lot.originId===stationId&&lot.distanceM===0);
    if(existing)existing.quantity+=loaded;
    else train.cargo.push({kind:'mail',quantity:loaded,destinationId:destination,originId:stationId,loadedTick:state.tick,distanceM:0});

  }
}

export function industriesAtStation(state:Readonly<GameState>,stationId:Id<'station'>):Industry[] {
  // The loading point of a private siding serves its works and nothing else.
  const own=sidingIndustryId(state.stations.find(station=>station.id===stationId)??{layout:{kind:'legacy-node',version:1}});
  if(own)return state.industries.filter(industry=>industry.id===own);
  const coverage=industryCoverage(state);
  return state.industries.filter(industry=>coverage.get(industry.id)===stationId).sort((a,b)=>a.id.localeCompare(b.id));
}

export function freightDestination(state:Readonly<GameState>,routeStops:readonly Id<'station'>[],current:Id<'station'>,kind:FreightKind,/** For a forecast: a town counts as a buyer even while its store is full today. */anyDay=false):Id<'station'>|undefined {
  const coverage=industryCoverage(state);
  for(const stationId of routeStops) {
    if(stationId===current)continue;
    const station=state.stations.find(candidate=>candidate.id===stationId),own=station?sidingIndustryId(station):null;
    if(state.industries.some(industry=>(industryDefinition(industry.definitionId)?.inputs[kind]??0)>0&&(own?industry.id===own:coverage.get(industry.id)===stationId)))return stationId;if(kind===townPlan(state.world.biomeId).material&&station?.townId!=null&&(anyDay||(state.operations.townEconomy[station.townId]?.lumberDemand??0)>0||orderBuyerRoom(state,stationId,kind)>0))return stationId;
  }
  return undefined;
}

function postFreightDelivery(state:GameState,train:Train,stationId:Id<'station'>,kind:FreightKind,quantity:number,distanceM:number,bonusPerUnit:Money=0):void {
  if(quantity<=0)return;
  const fare=quantity*(unitFare(kind,distanceM,state.campaignId)+bonusPerUnit),service=state.operations.trainServices[train.id];
  if(!Number.isSafeInteger(fare)||!service||!Number.isSafeInteger(service.revenue+fare)||!Number.isSafeInteger((state.operations.delivered[kind]??0)+quantity))throw new Error('Freight totals exceed range');
  postIncome(state,'freight',fare,train.id,`${kind} freight at ${stationId}`);
  service.revenue+=fare;state.operations.delivered[kind]=(state.operations.delivered[kind]??0)+quantity;
}

/** Units of one cargo a stop at this station loads: more with a goods shed, a freight yard or at a works siding. */
export function stationFreightLimit(station:Station):number {
  return isWorksSiding(station)?FREIGHT_PER_STOP.siding:freightPerStop(station.layout.kind==='single-platform'?station.layout.freight?.kind??null:null);
}
/** Room the works at a station has for one cargo, less what this train already carries there. Unlimited for a town. */
function buyerRoom(state:Readonly<GameState>,train:Train,stationId:Id<'station'>,kind:FreightKind):number {
  const receiver=industriesAtStation(state,stationId).find(industry=>(industryDefinition(industry.definitionId)?.inputs[kind]??0)>0);if(!receiver)return Infinity;
  const station=state.stations.find(item=>item.id===stationId),facility=station?.layout.kind==='single-platform'?station.layout.freight?.kind??null:null,recipe=industryDefinition(receiver.definitionId)!;
  const aboard=train.cargo.reduce((sum,lot)=>sum+(lot.kind===kind&&lot.destinationId===stationId?lot.quantity:0),0);
  return Math.max(0,inputRoom(receiver,{...recipe,storageCapacity:recipe.storageCapacity+(facility?FREIGHT_BUFFER[facility]:0)},kind)-aboard);
}
/** Deliver industrial inputs and town lumber, then load the next valid route shipment. */
export function serviceFreight(state:GameState,train:Train,stationId:Id<'station'>):void {
  const route=train.routeId===null?null:state.routes.find(candidate=>candidate.id===train.routeId);if(!route)return;
  const station=state.stations.find(candidate=>candidate.id===stationId);if(!station)return;
  const local=industriesAtStation(state,stationId),sawmill=local.find(industry=>industry.definitionId==='sawmill');
  // A stop moves a limited amount of each cargo; a goods shed doubles it and lets served industries store more.
  const facility=station.layout.kind==='single-platform'?station.layout.freight?.kind??null:null,limit=stationFreightLimit(station),buffer=facility?FREIGHT_BUFFER[facility]:0,stats=()=>stationStatsFor(state.operations,stationId,Math.floor(state.tick/ECONOMY_INTERVAL_TICKS));
  const retained=[] as Train['cargo'];
  for(const lot of train.cargo) {
    if(lot.destinationId!==stationId||!isFreight(lot.kind)){retained.push(lot);continue;}
    let delivered=0,bonus=0;
    const receiver=local.find(i=>(industryDefinition(i.definitionId)?.inputs[lot.kind]??0)>0);
    if(receiver) {
      const recipe=industryDefinition(receiver.definitionId)!;
      delivered=Math.min(lot.quantity,inputRoom(receiver,{...recipe,storageCapacity:recipe.storageCapacity+buffer},lot.kind));
      if(delivered>0)receiver.inventory[lot.kind]=(receiver.inventory[lot.kind]??0)+delivered;
    } else if(lot.kind===townPlan(state.world.biomeId).material&&station.townId!==null) {
      const economy=state.operations.townEconomy[station.townId];if(!economy)throw new Error('Town economy is missing');
      delivered=Math.min(lot.quantity,economy.lumberDemand);if(!Number.isSafeInteger(economy.lumberDelivered+delivered)||!Number.isSafeInteger(economy.lumberReceivedToday+delivered))throw new Error('Town delivery exceeds range');economy.lumberDemand-=delivered;economy.lumberDelivered+=delivered;economy.lumberReceivedToday+=delivered;bonus=MATERIAL_BONUS_PER_UNIT;
      const development=state.operations.townDevelopment[station.townId]!;development.materialStock+=delivered;development.materialReceived+=delivered;
    }
    if(delivered>0){postFreightDelivery(state,train,stationId,lot.kind,delivered,lot.distanceM,bonus);stats().freightHandled[0]!+=delivered;}
    // What the town's own builders do not take, the giver of a running delivery commission buys at the plain freight rate.
    const yard=receiver?0:Math.min(lot.quantity-delivered,orderBuyerRoom(state,stationId,lot.kind));
    if(yard>0){postFreightDelivery(state,train,stationId,lot.kind,yard,lot.distanceM);stats().freightHandled[0]!+=yard;delivered+=yard;}
    noteDelivery(state,train,stationId,lot,delivered);
    if(delivered<lot.quantity)retained.push({...lot,quantity:lot.quantity-delivered});
  }
  train.cargo=retained;

  // One train often brings a works two of its inputs, coal and ore for a steelworks. Loaded one after the other, the
  // first cargo filled the wagons and the works stood still until its store of that one was full (blind test 3: three
  // trips of coal before the first ore). Each such cargo first gets its share of the wagon space by the works' recipe;
  // whatever space is left after that goes to the cargo that still waits.
  const shares=new Map<FreightKind,number>(),together=new Map<Id<'industry'>,FreightKind[]>();
  for(const kind of freightKinds) {
    if(freightRoom(train,kind)<=0||!local.some(industry=>(industry.inventory[kind]??0)>0&&(industryDefinition(industry.definitionId)?.outputs[kind]??0)>0))continue;
    const destination=freightDestination(state,route.stops,stationId,kind),receiver=destination?industriesAtStation(state,destination).find(industry=>(industryDefinition(industry.definitionId)?.inputs[kind]??0)>0):undefined;
    if(receiver&&!isSink(industryDefinition(receiver.definitionId)!))together.set(receiver.id,[...(together.get(receiver.id)??[]),kind]);
  }
  for(const [receiverId,kinds] of together) {
    if(kinds.length<2)continue;
    const inputs=industryDefinition(state.industries.find(industry=>industry.id===receiverId)!.definitionId)!.inputs,total=kinds.reduce((sum,kind)=>sum+(inputs[kind]??0),0);
    for(const kind of kinds)shares.set(kind,Math.ceil(freightRoom(train,kind)*(inputs[kind]??0)/total));
  }
  const aboardOnArrival=new Map<FreightKind,number>();
  for(const shared of shares.size?[true,false]:[false])for(const kind of freightKinds) {
    const free=freightRoom(train,kind);if(free<=0)continue;
    const source=local.find(industry=>(industryDefinition(industry.definitionId)?.outputs[kind]??0)>0);
    const destination=freightDestination(state,route.stops,stationId,kind),available=source?.inventory[kind]??0;
    if(!source||!destination||available<=0)continue;
    // What was loaded on arrival counts toward the same stop when the train loads again before it leaves.
    const existing=train.cargo.find(lot=>lot.kind===kind&&lot.destinationId===destination&&lot.originId===stationId&&lot.distanceM===0),before=train.cargo.filter(lot=>lot.kind===kind&&lot.originId===stationId&&lot.distanceM===0).reduce((sum,lot)=>sum+lot.quantity,0);
    if(!aboardOnArrival.has(kind))aboardOnArrival.set(kind,before);
    // Nothing is loaded that the works at the other end has no room for: it would ride back and forth in the wagons
    // and keep the cargo out that the works is waiting for.
    const wanted=Math.min(free,available,buyerRoom(state,train,destination,kind)),share=shared&&shares.has(kind)?Math.max(0,shares.get(kind)!-before):Infinity,loaded=Math.min(wanted,share,Math.max(0,limit-before));
    if(!shared&&aboardOnArrival.get(kind)===0&&wanted>loaded)stats().freightLeftBehind[0]!+=wanted-loaded;
    if(loaded<=0)continue;
    stats().freightHandled[0]!+=loaded;source.inventory[kind]=available-loaded;
    if(source.inventory[kind]===0)delete source.inventory[kind];
    if(existing)existing.quantity+=loaded;
    else train.cargo.push({kind,quantity:loaded,destinationId:destination,originId:stationId,loadedTick:state.tick,distanceM:0});
  }
}

export function serviceStop(state:GameState,train:Train,stationId:Id<'station'>):void {
  servicePassengers(state,train,stationId);
  serviceMail(state,train,stationId);
  serviceFreight(state,train,stationId);
}
