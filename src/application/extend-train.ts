import {stationStopNodes} from '../rail/station-layout.js';
import {stationDefinition} from '../content/stations.js';
import {vehicleDefinition,vehicleInCampaign} from '../content/vehicles.js';
import type {GameState,Id,Money,Train} from '../domain/model.js';
import {SAVE_LIMITS} from '../persistence/save.js';
import {currentYear} from '../simulation/calendar.js';
import {postExpense} from '../simulation/finance.js';
import type {CommandHandler,CommandHandlers} from './commands.js';
import type {GameCommand} from './ports.js';

export type ExtendTrainBlock='unknown-train'|'unknown-vehicle'|'platform'|'cash'|'moving';
export interface ExtendTrainStatus {ok:boolean;cost:Money;lengthM:number;platformM:number;/** 'moving' only means: try again at the next stop. */blocked:ExtendTrainBlock|null}
const reasons:Readonly<Record<ExtendTrainBlock,string>>={'unknown-train':'Unknown train','unknown-vehicle':'Vehicle is not available',platform:'Train would be too long for a platform on its route',cash:'Insufficient funds',moving:'Train must be standing at a station'};

/** Can these wagons be coupled right now? Lasting obstacles are reported before the passing one. */
export function extendTrainStatus(state:Readonly<GameState>,trainId:Id<'train'>,vehicleIds:readonly string[]):ExtendTrainStatus {
  const train=state.trains.find(item=>item.id===trainId),none={ok:false,cost:0,lengthM:0,platformM:0};if(!train)return {...none,blocked:'unknown-train'};
  const added=vehicleIds.map(id=>vehicleDefinition(id));
  if(added.length===0||train.vehicleIds.length+added.length>SAVE_LIMITS.vehicleIdsPerTrain||added.some((vehicle,index)=>!vehicle||vehicle.kind!=='wagon'||vehicle.availableYear>currentYear(state)||!vehicleInCampaign(vehicleIds[index]!,state.campaignId)))return {...none,blocked:'unknown-vehicle'};
  const cost=added.reduce((sum,vehicle)=>sum+vehicle!.purchaseCost,0),lengthM=[train.locomotiveId,...train.vehicleIds,...vehicleIds].reduce((sum,id)=>sum+vehicleDefinition(id)!.lengthM,0);
  const leg=train.motion.path[train.motion.leg],edge=state.railway.edges.find(item=>item.id===leg?.edgeId),node=!edge?null:train.motion.distanceM===0?(leg!.reverse?edge.to:edge.from):train.motion.arrived?(leg!.reverse?edge.from:edge.to):null;
  const here=state.stations.find(station=>node!==null&&stationStopNodes(station).includes(node)),stops=state.routes.find(route=>route.id===train.routeId)?.stops??(here?[here.id]:[]);
  const platformM=stops.length===0?0:Math.min(...stops.map(id=>stationDefinition(state.stations.find(station=>station.id===id)?.classId??'')?.platformLengthM??0)),result={cost,lengthM,platformM};
  if(stops.length>0&&lengthM>platformM)return {ok:false,...result,blocked:'platform'};
  if(state.company.cash<cost)return {ok:false,...result,blocked:'cash'};
  if(!here||train.speedMps>0)return {ok:false,...result,blocked:'moving'};
  return {ok:true,...result,blocked:null};
}

function couple(state:GameState,train:Train,vehicleIds:readonly string[],cost:Money):void {train.vehicleIds.push(...vehicleIds);postExpense(state,'vehicle',cost,train.id,'Train extension');}

type ExtendTrain=Extract<GameCommand,{type:'extendTrain'}>;
/** Coupled wagons load at once when the train is still boarding, because dwell service runs again at departure. */
export const extendTrainHandler:CommandHandler<ExtendTrain>=(state,command)=>{
  const status=extendTrainStatus(state,command.trainId,command.vehicleIds);if(status.blocked)throw new Error(reasons[status.blocked]);
  couple(state,state.trains.find(item=>item.id===command.trainId)!,command.vehicleIds,status.cost);
  return {createdIds:[]};
};

/** Wagons on order for a train, oldest first. */
export const orderedWagons=(state:Pick<GameState,'operations'>,trainId:Id<'train'>):readonly string[]=>state.operations.trainServices[trainId]?.orderedVehicleIds??[];

type OrderWagon=Extract<GameCommand,{type:'orderWagon'}>;
/** An order is part of the company, so it survives saving and loading. Money is taken only when the wagon is coupled. */
export const orderWagonHandler:CommandHandler<OrderWagon>=(state,command)=>{
  const service=state.operations.trainServices[command.trainId];if(!service)throw new Error('Train service state is missing');
  const ordered=service.orderedVehicleIds??[];if(ordered.includes(command.vehicleId))throw new Error('This wagon is already on order');
  const status=extendTrainStatus(state,command.trainId,[...ordered,command.vehicleId]);
  if(status.blocked&&status.blocked!=='moving')throw new Error(reasons[status.blocked]);
  if(ordered.length>=SAVE_LIMITS.orderedVehiclesPerTrain)throw new Error(reasons['unknown-vehicle']);
  service.orderedVehicleIds=[...ordered,command.vehicleId];return {createdIds:[]};
};
/** Called when a train has come to a stop. What cannot be coupled here for good (no room, no money) is dropped, never charged. */
export function coupleOrderedWagons(state:GameState,train:Train):void {
  const service=state.operations.trainServices[train.id];if(!service?.orderedVehicleIds)return;
  const waiting:string[]=[];
  for(const vehicleId of service.orderedVehicleIds) {
    const status=extendTrainStatus(state,train.id,[vehicleId]);
    if(status.ok)couple(state,train,[vehicleId],status.cost);else if(status.blocked==='moving')waiting.push(vehicleId);
  }
  if(waiting.length)service.orderedVehicleIds=waiting;else delete service.orderedVehicleIds;
}
export const extendTrainCommandHandlers:CommandHandlers={extendTrain:extendTrainHandler,orderWagon:orderWagonHandler};
