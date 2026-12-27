import {stationStopNodes} from '../rail/station-layout.js';
import type {GameCommand,CommandResult} from '../application/ports.js';
import type {GameState,Id,Station,Train} from '../domain/model.js';
import {availableVehicles,vehicleDefinition} from '../content/vehicles.js';
import {stationDefinition} from '../content/stations.js';
import {RailNetwork} from '../rail/graph.js';
import {currentYear} from '../simulation/calendar.js';
import {previewConsist} from './service-builder.js';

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
 * Callers that ask repeatedly may pass a network compiled for the current railway revision.
 */
export function quickServicePlan(state:Readonly<GameState>,preferred:readonly Id<'station'>[]=[],network:Pick<RailNetwork,'findPath'>|null=null):QuickServicePlan {
  if(state.stations.length<2)return {kind:'need-stations',stations:state.stations.length};
  network??=new RailNetwork(state.railway);const pairs:{a:Station;b:Station;rank:number}[]=[];let connected=0;
  for(let i=0;i<state.stations.length;i++)for(let j=i+1;j<state.stations.length;j++) {
    const a=state.stations[i]!,b=state.stations[j]!;if(!network.findPath(a.nodeId,b.nodeId))continue;connected++;
    const served=state.routes.some(route=>route.stops.includes(a.id)&&route.stops.includes(b.id)&&state.trains.some(train=>train.routeId===route.id));if(served)continue;
    const rank=preferred.includes(a.id)&&preferred.includes(b.id)?0:a.townId&&b.townId&&a.townId!==b.townId?1:2;pairs.push({a,b,rank});
  }
  if(connected===0)return {kind:'need-track'};
  const pair=pairs.sort((x,y)=>x.rank-y.rank)[0];if(!pair)return {kind:'served'};
  let [from,to]=[pair.a,pair.b];if(preferred.indexOf(to.id)>=0&&(preferred.indexOf(from.id)<0||preferred.indexOf(to.id)<preferred.indexOf(from.id)))[from,to]=[to,from];
  const routeId=state.routes.find(route=>route.mode==='shuttle'&&route.stops.length===2&&route.stops.includes(from.id)&&route.stops.includes(to.id))?.id??null;
  const shortest=Math.min(stationDefinition(from.classId)?.platformLengthM??0,stationDefinition(to.classId)?.platformLengthM??0);
  for(const train of state.trains) {
    const station=restingStation(state,train,[from,to]),length=[train.locomotiveId,...train.vehicleIds].reduce((sum,id)=>sum+(vehicleDefinition(id)?.lengthM??Infinity),0);
    if(!station||passengerSeats(train)===0||length>shortest)continue;
    if(station.id!==from.id)[from,to]=[to,from];
    return {kind:'ready',from:from.id,to:to.id,trainId:train.id,routeId,locomotiveId:train.locomotiveId,wagonId:train.vehicleIds[0]??'',wagonCount:train.vehicleIds.length,cost:0,seats:passengerSeats(train),mail:train.vehicleIds.reduce((sum,id)=>sum+(vehicleDefinition(id)?.capacity.mail??0),0),blocked:null};
  }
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
