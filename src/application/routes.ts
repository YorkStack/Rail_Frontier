import {stationStopNodes} from '../rail/station-layout.js';
import type { CommandHandler, CommandHandlers } from './commands.js';
import type { GameCommand } from './ports.js';
import { allocateId, type GameState, type Id, type Route, type Train } from '../domain/model.js';
import { RailNetwork } from '../rail/graph.js';
import { serviceStop } from '../simulation/transfer.js';
import { departurePath } from '../simulation/departure.js';
import { stationDefinition } from '../content/stations.js';
import { vehicleDefinition } from '../content/vehicles.js';
import { pathIsElectrified,routeIsElectrified } from './electrification.js';

type CreateRoute=Extract<GameCommand,{type:'createRoute'}>;
type AssignRoute=Extract<GameCommand,{type:'assignRoute'}>;

export const createRouteHandler:CommandHandler<CreateRoute>=(state,command)=>{
  if(new Set(command.stops).size!==command.stops.length)throw new Error('A route cannot repeat a station');
  const network=new RailNetwork(state.railway),nodes=command.stops.map(id=>state.stations.find(station=>station.id===id)!.nodeId);
  const legCount=command.mode==='loop'?nodes.length:nodes.length-1;
  for(let index=0;index<legCount;index++)if(!network.findPath(nodes[index]!,nodes[(index+1)%nodes.length]!))throw new Error('Route contains disconnected stops');
  const id=allocateId(state,'route');
  state.routes.push({id,stops:[...command.stops],mode:command.mode});
  return {createdIds:[id]};
};

function restingNode(state:Readonly<GameState>,train:Train):Id<'node'>|null {
  const traversal=train.motion.path[train.motion.leg];if(!traversal)return null;
  const edge=state.railway.edges.find(candidate=>candidate.id===traversal.edgeId);if(!edge)return null;
  if(train.motion.distanceM===0)return traversal.reverse?edge.to:edge.from;
  if(train.motion.arrived)return traversal.reverse?edge.from:edge.to;
  return null;
}

export type AssignmentBlock='moving'|'unknown-vehicle'|'platform'|'electric'|'not-at-station'|'not-at-stop'|'disconnected';
type Assignment={blocked:null;stopIndex:number;direction:1|-1;nextStopIndex:number;path:NonNullable<ReturnType<typeof departurePath>>}|{blocked:AssignmentBlock;/** The stop whose platform is too short. */stationId:Id<'station'>|null;reason:string};
const refuse=(blocked:AssignmentBlock,reason:string,stationId:Id<'station'>|null=null):Assignment=>({blocked,reason,stationId});

/** Can this train start on this line right now, and by which way? The command and the office ask the same question. */
export function assignmentFor(state:Readonly<GameState>,train:Train,route:Route,network?:Pick<RailNetwork,'findPath'>):Assignment {
  if(train.phase!=='idle'&&train.phase!=='dwelling'&&train.phase!=='blocked')return refuse('moving','Train must be stopped before route assignment');
  const consist=[vehicleDefinition(train.locomotiveId),...train.vehicleIds.map(vehicleDefinition)];if(consist.some(item=>!item))return refuse('unknown-vehicle','Train contains unknown vehicle content');
  const length=consist.reduce((sum,item)=>sum+item!.lengthM,0),short=route.stops.find(id=>{const station=state.stations.find(candidate=>candidate.id===id)!,definition=stationDefinition(station.classId);return !definition||definition.platformLengthM<length;});
  if(short)return refuse('platform',`Train is too long for the platform at ${short}`,short);
  if(consist[0]!.traction==='electric'&&!routeIsElectrified(state,route))return refuse('electric','Electric traction requires a fully electrified route');
  const node=restingNode(state,train);
  if(!node)return refuse('not-at-station','Train is not stopped at a station node');
  const stopIndex=route.stops.findIndex(id=>stationStopNodes(state.stations.find(station=>station.id===id)!).includes(node));
  if(stopIndex<0)return refuse('not-at-stop','Train is not at a stop on this route');
  const direction:1|-1=route.mode==='shuttle'&&stopIndex===route.stops.length-1?-1:1,nextStopIndex=(stopIndex+direction+route.stops.length)%route.stops.length;
  const destination=state.stations.find(station=>station.id===route.stops[nextStopIndex])!.nodeId,path=departurePath(state,network??new RailNetwork(state.railway),node,destination);
  if(!path)return refuse('disconnected','Route leg is disconnected',route.stops[nextStopIndex]!);
  if(consist[0]!.traction==='electric'&&!pathIsElectrified(state,path))return refuse('electric','Electric traction requires an electrified departure path');
  return {blocked:null,stopIndex,direction,nextStopIndex,path};
}
/** The station a stopped train stands at, on whichever of its platform tracks. */
export function trainStation(state:Readonly<GameState>,train:Train):Id<'station'>|null {
  const node=restingNode(state,train);return node?state.stations.find(station=>stationStopNodes(station).includes(node))?.id??null:null;
}

export const assignRouteHandler:CommandHandler<AssignRoute>=(state,command)=>{
  const train=state.trains.find(candidate=>candidate.id===command.trainId)!,route=state.routes.find(candidate=>candidate.id===command.routeId)!,assignment=assignmentFor(state,train,route);
  if(assignment.blocked!==null)throw new Error(assignment.reason);
  const {stopIndex,direction,nextStopIndex,path}=assignment;
  train.routeId=route.id;serviceStop(state,train,route.stops[stopIndex]!);train.motion={path,leg:0,distanceM:0,arrived:false};train.phase='running';train.dwellTicks=0;train.speedMps=0;
  const service=state.operations.trainServices[train.id];if(!service)throw new Error('Train service state is missing');service.nextStopIndex=nextStopIndex;service.direction=direction;
  return {createdIds:[]};
};

export const routeCommandHandlers:CommandHandlers={createRoute:createRouteHandler,assignRoute:assignRouteHandler};
