import {stationStopNodes} from '../rail/station-layout.js';
import type {GameCommand,CommandResult} from '../application/ports.js';
import type {GameState,Id,Station,Train} from '../domain/model.js';
import {availableVehicles,vehicleDefinition} from '../content/vehicles.js';
import {stationDefinition} from '../content/stations.js';
import {RailNetwork} from '../rail/graph.js';
import {currentYear} from '../simulation/calendar.js';
import {previewConsist} from './service-builder.js';

/** The station a new line from `stationId` should go to first: the other end of the train the office recommends from there. */
export function routePartner(state:Readonly<GameState>,stationId:Id<'station'>):Id<'station'>|null {
  const plan=quickServicePlan(state,[stationId]);
  if((plan.kind==='ready'||plan.kind==='blocked')&&(plan.from===stationId||plan.to===stationId))return plan.from===stationId?plan.to:plan.from;
  return state.stations.find(station=>station.id!==stationId)?.id??null;
}

/** Two coaches behind the cheapest locomotive is the consist the campaign is balanced for. */
export const RECOMMENDED_COACHES=2;

export interface QuickServiceOffer {
  kind:'ready'|'blocked';
  from:Id<'station'>;to:Id<'station'>;
  /** A stopped, unassigned train already standing at one of the two stations is used instead of buying. */
  trainId:Id<'train'>|null;
  /** An existing shuttle between exactly these two stations is reused. */
  routeId:Id<'route'>|null;
  locomotiveId:string;wagonId:string;wagonCount:number;
  /** Money still to be spent by the button; 0 when the train is already owned. */
  cost:number;
  seats:number;mail:number;
  /** Why the button cannot work right now, with the amount missing for 'cash'. */
  blocked:null|{reason:'cash';missing:number}|{reason:'platform'}|{reason:'other';detail:string};
  /** A train runs between the two already: the waiting train will share the track with it. */
  shared?:boolean;
}
export type QuickServicePlan=
  | {kind:'need-stations';stations:number}
  | {kind:'need-track'}
  | {kind:'served'}
  | QuickServiceOffer;

const restingStation=(state:Readonly<GameState>,train:Train,candidates:readonly Station[]):Station|null=>{
  if(train.routeId!==null||train.phase!=='idle'||train.motion.distanceM!==0)return null;
  const leg=train.motion.path[train.motion.leg],edge=state.railway.edges.find(item=>item.id===leg?.edgeId),nodeId=leg?.reverse?edge?.to:edge?.from;
  return candidates.find(station=>nodeId!==undefined&&stationStopNodes(station).includes(nodeId))??null;
};
const passengerSeats=(train:Pick<Train,'vehicleIds'>)=>train.vehicleIds.reduce((sum,id)=>sum+(vehicleDefinition(id)?.capacity.passengers??0),0);

/**
 * Recommends the next passenger shuttle for a beginner: a connected pair of stations without a running
 * service, and the best standard consist that fits both platforms and the cash at hand.
 * Read-only; `runQuickService` performs it through the normal commands.
 * `another` names a pair that shall get one more train although one runs there already.
 * Callers that ask repeatedly may pass a network compiled for the current railway revision.
 */
export function quickServicePlan(state:Readonly<GameState>,preferred:readonly Id<'station'>[]=[],network:Pick<RailNetwork,'findPath'>|null=null,another:readonly Id<'station'>[]=[]):QuickServicePlan {
  if(state.stations.length<2)return {kind:'need-stations',stations:state.stations.length};
  network??=new RailNetwork(state.railway);const pairs:{a:Station;b:Station;rank:number;through:number;served:boolean}[]=[],calls=new Set(state.stations.map(station=>station.nodeId)),edges=new Map(state.railway.edges.map(edge=>[edge.id,edge]));let connected=0;
  // A passenger train already bought and standing without a line comes before any purchase: it can only start from where it stands.
  const waiting=state.trains.map(train=>({train,station:restingStation(state,train,state.stations)})).find(item=>item.station!==null&&passengerSeats(item.train)>0)?.station??null;
  for(let i=0;i<state.stations.length;i++)for(let j=i+1;j<state.stations.length;j++) {
    const a=state.stations[i]!,b=state.stations[j]!;const path=network.findPath(a.nodeId,b.nodeId);if(!path)continue;connected++;
    const served=state.routes.some(route=>route.stops.includes(a.id)&&route.stops.includes(b.id)&&state.trains.some(train=>train.routeId===route.id));if(served&&!(another.includes(a.id)&&another.includes(b.id))&&!(waiting&&(a.id===waiting.id||b.id===waiting.id)))continue;
    const rank=preferred.includes(a.id)&&preferred.includes(b.id)?0:a.townId&&b.townId&&a.townId!==b.townId?1:2;
    // Neighbours come before pairs with another station between them.
    const through=path.slice(0,-1).filter(leg=>{const edge=edges.get(leg.edgeId);return edge&&calls.has(leg.reverse?edge.from:edge.to);}).length;pairs.push({a,b,rank,through,served});
  }
  if(connected===0)return {kind:'need-track'};
  const order=(x:typeof pairs[number],y:typeof pairs[number])=>x.rank-y.rank||x.through-y.through,open=(item:typeof pairs[number])=>!item.served||another.includes(item.a.id)&&another.includes(item.b.id);
  // The waiting train's own station first, a pair without a train before one that has one; a pair it cannot start on is not offered to it.
  const own=waiting?pairs.filter(item=>item.a.id===waiting.id||item.b.id===waiting.id).sort((x,y)=>Number(x.served)-Number(y.served)||order(x,y))[0]:undefined;
  const pair=own??pairs.filter(open).sort(order)[0];if(!pair)return {kind:'served'};
  let [from,to]=[pair.a,pair.b];if(preferred.indexOf(to.id)>=0&&(preferred.indexOf(from.id)<0||preferred.indexOf(to.id)<preferred.indexOf(from.id)))[from,to]=[to,from];
  const routeId=state.routes.find(route=>route.mode==='shuttle'&&route.stops.length===2&&route.stops.includes(from.id)&&route.stops.includes(to.id))?.id??null;
  const shortest=Math.min(stationDefinition(from.classId)?.platformLengthM??0,stationDefinition(to.classId)?.platformLengthM??0);
  for(const train of state.trains) {
    const station=restingStation(state,train,[from,to]),length=[train.locomotiveId,...train.vehicleIds].reduce((sum,id)=>sum+(vehicleDefinition(id)?.lengthM??Infinity),0);
    if(!station||passengerSeats(train)===0||length>shortest)continue;
    if(station.id!==from.id)[from,to]=[to,from];
    return {kind:'ready',from:from.id,to:to.id,trainId:train.id,routeId,locomotiveId:train.locomotiveId,wagonId:train.vehicleIds[0]??'',wagonCount:train.vehicleIds.length,cost:0,seats:passengerSeats(train),mail:train.vehicleIds.reduce((sum,id)=>sum+(vehicleDefinition(id)?.capacity.mail??0),0),blocked:null,...(pair.served?{shared:true}:{})};
  }
  // The waiting train is too long for this pair's platforms: with no other pair open, nothing is sold on top of it.
  if(own&&!open(own))return {kind:'served'};
  const year=currentYear(state),locomotive=[...availableVehicles(year,'locomotive',state.campaignId)].filter(item=>item.traction!=='electric').sort((a,b)=>a.purchaseCost-b.purchaseCost||a.id.localeCompare(b.id))[0];
  const wagon=[...availableVehicles(year,'wagon',state.campaignId)].filter(item=>(item.capacity.passengers??0)>0).sort((a,b)=>a.purchaseCost/a.capacity.passengers!-b.purchaseCost/b.capacity.passengers!||a.id.localeCompare(b.id))[0];
  const offer=(count:number)=>{
    const preview=previewConsist(state,{stationId:from.id,locomotiveId:locomotive?.id??'',wagonId:wagon?.id??'',wagonCount:count,year}),tooLong=preview.lengthM>shortest;
    const blocked:QuickServiceOffer['blocked']=preview.valid&&!tooLong?null:tooLong||/too long/.test(preview.reason)?{reason:'platform'}:preview.purchaseCost>0&&state.company.cash<preview.purchaseCost?{reason:'cash',missing:preview.purchaseCost-state.company.cash}:{reason:'other',detail:preview.reason};
    return {kind:blocked?'blocked':'ready',from:from.id,to:to.id,trainId:null,routeId,locomotiveId:locomotive?.id??'',wagonId:wagon?.id??'',wagonCount:count,cost:preview.purchaseCost,seats:preview.passengers,mail:preview.mail,blocked} satisfies QuickServiceOffer;
  };
  let first:QuickServiceOffer|null=null;
  for(let count=RECOMMENDED_COACHES;count>=1;count--){const candidate=offer(count);if(candidate.kind==='ready')return candidate;first??=candidate;}
  return first!;
}

/**
 * The freight train for a cargo from one station to another, ready to buy and send off with one click:
 * the cheapest engine with two of the wagons (or the count the adviser sized), fewer where the platform or the money allows no more. An
 * unassigned train of that kind at one of the stations is used first. Null when no track joins the two.
 */
export function freightServicePlan(state:Readonly<GameState>,from:Id<'station'>,to:Id<'station'>,wagonId:string,network:Pick<RailNetwork,'findPath'>|null=null,/** The adviser's count, where its forecast found that more or fewer than two wagons pay best. */wagons=2):QuickServiceOffer|null {
  const a=state.stations.find(station=>station.id===from),b=state.stations.find(station=>station.id===to),wagon=vehicleDefinition(wagonId);
  if(!a||!b||wagon?.kind!=='wagon'||!(network??new RailNetwork(state.railway)).findPath(a.nodeId,b.nodeId))return null;
  const routeId=state.routes.find(route=>route.mode==='shuttle'&&route.stops.length===2&&route.stops.includes(from)&&route.stops.includes(to))?.id??null,base={from,to,routeId,wagonId,seats:0,mail:0};
  const idle=state.trains.find(train=>train.vehicleIds.includes(wagonId)&&restingStation(state,train,[a,b]));
  if(idle)return {...base,kind:'ready',trainId:idle.id,locomotiveId:idle.locomotiveId,wagonCount:idle.vehicleIds.length,cost:0,blocked:null};
  const year=currentYear(state),locomotive=[...availableVehicles(year,'locomotive',state.campaignId)].filter(item=>item.traction!=='electric').sort((x,y)=>x.purchaseCost-y.purchaseCost||x.id.localeCompare(y.id))[0],shortest=Math.min(stationDefinition(a.classId)?.platformLengthM??0,stationDefinition(b.classId)?.platformLengthM??0);
  let first:QuickServiceOffer|null=null;
  for(let wagonCount=Math.max(1,wagons);wagonCount>=1;wagonCount--) {
    const preview=previewConsist(state,{stationId:from,locomotiveId:locomotive?.id??'',wagonId,wagonCount,year}),tooLong=preview.lengthM>shortest;
    const blocked:QuickServiceOffer['blocked']=preview.valid&&!tooLong?null:tooLong?{reason:'platform'}:preview.purchaseCost>0&&state.company.cash<preview.purchaseCost?{reason:'cash',missing:preview.purchaseCost-state.company.cash}:{reason:'other',detail:preview.reason};
    const offer:QuickServiceOffer={...base,kind:blocked?'blocked':'ready',trainId:null,locomotiveId:locomotive?.id??'',wagonCount,cost:preview.purchaseCost,blocked};
    if(!blocked)return offer;first??=offer;
  }
  return first;
}

export type QuickServiceStep='purchase'|'route'|'assign';
export type QuickServiceResult=
  | {ok:true;trainId:Id<'train'>;routeId:Id<'route'>;steps:QuickServiceStep[]}
  | {ok:false;failed:QuickServiceStep;reason:string;trainId:Id<'train'>|null;routeId:Id<'route'>|null};

/**
 * Buys the train, creates the shuttle and starts it, in that order, through the ordinary commands.
 * Nothing is rolled back on failure: whatever succeeded stays, and the next plan reuses it.
 */
export function runQuickService(offer:QuickServiceOffer,dispatch:(command:GameCommand)=>CommandResult):QuickServiceResult {
  let trainId=offer.trainId,routeId=offer.routeId;const steps:QuickServiceStep[]=[];
  if(offer.kind!=='ready')return {ok:false,failed:'purchase',reason:offer.blocked?.reason==='other'?offer.blocked.detail:offer.blocked?.reason??'blocked',trainId,routeId};
  if(!trainId){const result=dispatch({type:'purchaseTrain',locomotiveId:offer.locomotiveId,vehicleIds:Array<string>(offer.wagonCount).fill(offer.wagonId),stationId:offer.from});if(!result.ok)return {ok:false,failed:'purchase',reason:result.reason,trainId,routeId};trainId=result.createdIds[0] as Id<'train'>;steps.push('purchase');}
  if(!routeId){const result=dispatch({type:'createRoute',stops:[offer.from,offer.to],mode:'shuttle'});if(!result.ok)return {ok:false,failed:'route',reason:result.reason,trainId,routeId};routeId=result.createdIds[0] as Id<'route'>;steps.push('route');}
  const result=dispatch({type:'assignRoute',trainId,routeId});if(!result.ok)return {ok:false,failed:'assign',reason:result.reason,trainId,routeId};steps.push('assign');
  return {ok:true,trainId,routeId,steps};
}
