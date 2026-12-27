import type { CommandHandler, CommandHandlers } from './commands.js';
import type { GameCommand } from './ports.js';
import { vehicleDefinition,vehicleInCampaign } from '../content/vehicles.js';
import { stationDefinition } from '../content/stations.js';
import { allocateId, type Id, type Money } from '../domain/model.js';
import { currentYear } from '../simulation/calendar.js';
import { postExpense } from '../simulation/finance.js';
import { stationHasExternalConnection,stationInternalEdges } from '../rail/station-layout.js';

type PurchaseTrain=Extract<GameCommand,{type:'purchaseTrain'}>;

export const purchaseTrainHandler:CommandHandler<PurchaseTrain>=(state,command)=>{
  const station=state.stations.find(candidate=>candidate.id===command.stationId)!;
  if(!stationHasExternalConnection(state,station))throw new Error('Purchase station needs an external track connection');
  if([command.locomotiveId,...command.vehicleIds].some(id=>!vehicleInCampaign(id,state.campaignId)))throw new Error('Vehicle is not available in this region');
  const locomotive=vehicleDefinition(command.locomotiveId);
  if(!locomotive||locomotive.kind!=='locomotive')throw new Error(`Unknown locomotive: ${command.locomotiveId}`);
  const vehicles=command.vehicleIds.map(id=>vehicleDefinition(id));
  const invalidIndex=vehicles.findIndex(vehicle=>!vehicle||vehicle.kind!=='wagon');
  if(invalidIndex>=0)throw new Error(`Unknown rail vehicle: ${command.vehicleIds[invalidIndex]}`);
  if([locomotive,...vehicles].some(vehicle=>vehicle!.availableYear>currentYear(state)))throw new Error('A selected vehicle is not available yet');
  const cost=[locomotive,...vehicles].reduce<Money>((sum,vehicle)=>sum+vehicle!.purchaseCost,0);
  if(!Number.isSafeInteger(cost))throw new Error('Vehicle purchase exceeds finance range');
  if(state.company.cash<cost)throw new Error('Insufficient funds');
  const platform=stationDefinition(station.classId);if(!platform)throw new Error(`Unknown station class: ${station.classId}`);
  const length=[locomotive,...vehicles].reduce((sum,vehicle)=>sum+vehicle!.lengthM,0);if(length>platform.platformLengthM)throw new Error('Train is too long for the purchase station platform');
  const internal=stationInternalEdges(station),adjacent=state.railway.edges.filter(candidate=>(candidate.from===station.nodeId||candidate.to===station.nodeId)&&(station.layout.kind==='legacy-node'||internal.has(candidate.id)));
  if(adjacent.length===0)throw new Error('Purchase station is disconnected from track');
  const edge=adjacent.find(candidate=>locomotive.traction!=='electric'||state.operations.infrastructure[candidate.id]?.electrified);
  if(!edge)throw new Error('Electric traction requires electrified track at the purchase station');
  // With a train already on the first platform track, the new one is delivered to a free further track.
  const standing=(edgeIds:ReadonlySet<Id<'edge'>>|readonly Id<'edge'>[])=>state.trains.some(train=>{const leg=train.motion.path[train.motion.leg];return leg!==undefined&&[...edgeIds].includes(leg.edgeId);});
  const spare=station.layout.kind==='single-platform'&&standing(internal)?(station.layout.tracks??[]).find(track=>!standing(track.edgeIds)&&(locomotive.traction!=='electric'||track.edgeIds.every(edgeId=>state.operations.infrastructure[edgeId]?.electrified))):undefined;
  const spareEdge=spare&&state.railway.edges.find(candidate=>spare.edgeIds.includes(candidate.id)&&(candidate.from===spare.stopNodeId||candidate.to===spare.stopNodeId)),berth=spareEdge??edge,berthNode=spareEdge?spare!.stopNodeId:station.nodeId;
  const id=allocateId(state,'train'),reverse=berth.to===berthNode;
  state.trains.push({id,routeId:null,locomotiveId:locomotive.id,vehicleIds:[...command.vehicleIds],motion:{path:[{edgeId:berth.id,reverse}],leg:0,distanceM:0,arrived:false},speedMps:0,phase:'idle',dwellTicks:0,cargo:[]});
  state.operations.trainServices[id]={nextStopIndex:0,direction:1,ageDays:0,condition:1,distanceM:0,revenue:0,operatingCosts:0,costRemainder:0};
  postExpense(state,'vehicle',cost,id,'Train purchase');
  return {createdIds:[id]};
};

export const trainCommandHandlers:CommandHandlers={purchaseTrain:purchaseTrainHandler};
