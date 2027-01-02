import {stationUpgradeReason} from '../rail/station-upgrade.js';
import type { CommandHandler, CommandHandlers } from './commands.js';
import type { GameCommand } from './ports.js';
import { stationDefinition } from '../content/stations.js';
import { allocateId, type GameState, type Id } from '../domain/model.js';
import type {Terrain} from '../world/terrain.js';
import {GOODS_SHED,STATION_TRACK} from '../content/station-modules.js';
import {trackClass} from '../content/track-classes.js';
import {compileGraph} from '../rail/graph.js';
import {engineeringSpans} from '../rail/planner.js';
import {planStationTrack} from '../rail/station-tracks.js';
import {currentYear} from '../simulation/calendar.js';
import {ECONOMY_INTERVAL_TICKS} from '../simulation/clock.js';
import {slopedAlignmentOperation} from '../world/earthwork-surface.js';
import {commitAnchor,forgetWaiting,markTurnout,planAnchor} from './construction.js';
import { distance } from '../rail/geometry.js';
import { straightCurve,surveyStationSite } from '../rail/station-layout.js';
import { postExpense } from '../simulation/finance.js';
import {stationPadTerrainOperation} from '../rail/earthworks.js';

type BuildStation=Extract<GameCommand,{type:'buildStation'}>;
type PlaceStation=Extract<GameCommand,{type:'placeStation'}>;
type UpgradeStation=Extract<GameCommand,{type:'upgradeStation'}>;

const nearestTown=(state:Parameters<CommandHandler<BuildStation>>[0],position:{x:number;y:number;z:number},radius:number):Id<'town'>|null=>{
  return (state.towns.map(town=>({town,separation:distance(town.position,position)})).filter(item=>item.separation<=radius).sort((a,b)=>a.separation-b.separation||a.town.id.localeCompare(b.town.id))[0]?.town.id??null) as Id<'town'>|null;
};

export const placeStationHandler:CommandHandler<PlaceStation>=(state,command,context)=>{
  const definition=stationDefinition(command.classId);
  if(!definition)throw new Error(`Unknown station class: ${command.classId}`);
  const site=surveyStationSite(context.terrain,command.position,command.orientationRad,definition.platformLengthM);
  const totalCost=definition.purchaseCost+site.earthworkCost;
  if(!Number.isSafeInteger(totalCost)||command.quotedCost!==totalCost)throw new Error('Station quote is stale');
  if(state.company.cash<totalCost)throw new Error('Insufficient funds');
  const overlaps=state.stations.some(station=>{
    const existing=station.layout.kind==='single-platform'?station.layout.pad:undefined;
    const center=existing?.center??state.railway.nodes.find(node=>node.id===station.nodeId)?.position;
    const radius=existing?Math.hypot(existing.lengthM/2,existing.widthM/2):(stationDefinition(station.classId)?.platformLengthM??0)/2;
    return center!==undefined&&distance(center,site.center)<radius+Math.hypot(site.lengthM/2,site.widthM/2);
  });
  if(overlaps)throw new Error('Station footprint overlaps another station');

  const stationId=allocateId(state,'station'),stopNodeId=allocateId(state,'node'),portANodeId=allocateId(state,'node'),portBNodeId=allocateId(state,'node'),edgeAId=allocateId(state,'edge'),edgeBId=allocateId(state,'edge');
  state.railway.nodes.push({id:stopNodeId,position:site.center},{id:portANodeId,position:site.portA},{id:portBNodeId,position:site.portB});
  const edgeA={id:edgeAId,from:portANodeId,to:stopNodeId,curve:straightCurve(site.portA,site.center),speedLimitMps:20,ownerId:state.company.id};
  const edgeB={id:edgeBId,from:stopNodeId,to:portBNodeId,curve:straightCurve(site.center,site.portB),speedLimitMps:20,ownerId:state.company.id};
  state.railway.edges.push(edgeA,edgeB);state.railway.revision++;
  for(const edge of [edgeA,edgeB])state.operations.infrastructure[edge.id]={spans:[{startM:0,endM:site.lengthM/2,kind:'station'}],constructionCost:0,maintenancePerDay:0,electrified:false,electrificationCost:0,electrificationMaintenancePerDay:0};
  state.stations.push({
    id:stationId,nodeId:stopNodeId,townId:nearestTown(state,site.center,definition.coverageRadiusM),classId:definition.id,storage:[],constructionCost:totalCost,
    layout:{kind:'single-platform',version:1,orientationRad:site.orientationRad,stopNodeId,ports:[{key:'a',nodeId:portANodeId,outward:{x:-site.direction.x,z:-site.direction.z},trackClassId:'local',gaugeM:1.435,attachmentCapacity:1},{key:'b',nodeId:portBNodeId,outward:site.direction,trackClassId:'local',gaugeM:1.435,attachmentCapacity:1}],internalEdgeIds:[edgeAId,edgeBId],pad:{center:site.center,lengthM:site.lengthM,widthM:site.widthM,maxReliefM:site.maxReliefM}}
  });
  const terrainSequence=state.operations.terrain.revision+1;state.operations.terrain.operations.push(stationPadTerrainOperation(stationId,site.center,site.orientationRad,site.lengthM,site.widthM,terrainSequence));state.operations.terrain.revision=terrainSequence;
  postExpense(state,'construction',totalCost,stationId,'Station construction');
  return {createdIds:[stationId,stopNodeId,portANodeId,portBNodeId,edgeAId,edgeBId]};
};

export const buildStationHandler:CommandHandler<BuildStation>=(state,command,context)=>{
  const definition=stationDefinition(command.classId);
  if(!definition)throw new Error(`Unknown station class: ${command.classId}`);
  if(state.stations.some(station=>station.nodeId===command.nodeId))throw new Error('A station already occupies this rail node');
  if(!state.railway.edges.some(edge=>edge.from===command.nodeId||edge.to===command.nodeId))throw new Error('Station node is not connected to track');
  const node=state.railway.nodes.find(candidate=>candidate.id===command.nodeId)!;
  const ground=context.terrain.sample(node.position.x,node.position.z).elevationM;
  if(Math.abs(node.position.y-ground)>6)throw new Error('Station must be placed on ground-level track');
  if(state.company.cash<definition.purchaseCost)throw new Error('Insufficient funds');
  const id=allocateId(state,'station');
  const townId=nearestTown(state,node.position,definition.coverageRadiusM);
  state.stations.push({id,nodeId:node.id,townId,classId:definition.id,storage:[],layout:{kind:'legacy-node',version:1},constructionCost:definition.purchaseCost});
  postExpense(state,'construction',definition.purchaseCost,id,'Station construction');
  return {createdIds:[id]};
};

export const upgradeStationHandler:CommandHandler<UpgradeStation>=(state,command)=>{
  const station=state.stations.find(candidate=>candidate.id===command.stationId)!,current=stationDefinition(station.classId),next=stationDefinition(command.classId);
  const reason=stationUpgradeReason(station,command.classId);if(reason)throw new Error(reason);
  if(!current||!next)throw new Error('Station class is unavailable');
  const cost=next.purchaseCost-current.purchaseCost;
  if(!Number.isSafeInteger(cost)||cost<=0)throw new Error('Invalid station upgrade cost');
  if(state.company.cash<cost)throw new Error('Insufficient funds');
  const node=state.railway.nodes.find(candidate=>candidate.id===station.nodeId)!;
  station.classId=next.id;station.townId=nearestTown(state,node.position,next.coverageRadiusM);station.constructionCost+=cost;
  postExpense(state,'construction',cost,station.id,`Station upgrade to ${next.id}`);
  return {createdIds:[]};
};

type ExpandStation=Extract<GameCommand,{type:'expandStation'}>;
/** Price of a station expansion as the card shows it and the command charges it. */
export function quoteStationExpansion(state:GameState,terrain:Terrain,stationId:Id<'station'>,option:ExpandStation['option']) {
  const station=state.stations.find(item=>item.id===stationId);
  if(!station||station.layout.kind!=='single-platform')return {ok:false as const,reason:'no-platform' as const};
  if(option==='goods-shed')return station.layout.freight?{ok:false as const,reason:'full' as const}:{ok:true as const,option,cost:GOODS_SHED.price,track:null};
  const track=planStationTrack(state,compileGraph(state.railway),terrain,stationId);
  return track.ok?{ok:true as const,option,cost:track.cost,track}:{ok:false as const,reason:track.reason};
}
export const expandStationHandler:CommandHandler<ExpandStation>=(state,command,context)=>{
  const station=state.stations.find(item=>item.id===command.stationId)!,quote=quoteStationExpansion(state,context.terrain,command.stationId,command.option);
  if(!quote.ok||station.layout.kind!=='single-platform')throw new Error(`This station cannot be expanded that way (${quote.ok?'no-platform':quote.reason})`);
  if(quote.cost!==command.quotedCost)throw new Error('Station quote is stale');
  if(state.company.cash<quote.cost)throw new Error('Insufficient funds');
  const year=currentYear(state);
  if(!quote.track) {
    // The shed stands on the building side, behind the platform.
    station.layout.freight={kind:'goods-shed',side:1,builtYear:year,constructionCost:quote.cost};
    // The drawing of a station follows the railway revision.
    postExpense(state,'construction',quote.cost,station.id,'Goods shed');state.railway.revision++;return {createdIds:[]};
  }
  const plan=quote.track,createdIds:string[]=[],definition=trackClass('local');
  if(state.nextEntityId+plan.curves.length*2+12>Number.MAX_SAFE_INTEGER)throw new Error('Invalid ID counter');
  // Throat turnouts on the approaches; a bay ends at a buffer stop on the pad.
  const throats=plan.toes.map(toe=>commitAnchor(state,planAnchor(state,{position:toe},toe),createdIds)),nodes:Id<'node'>[]=[throats[0]!];
  for(let index=0;index<plan.curves.length-1;index++){const nodeId=allocateId(state,'node');state.railway.nodes.push({id:nodeId,position:structuredClone(plan.curves[index]!.p3)});createdIds.push(nodeId);nodes.push(nodeId);}
  if(throats[1])nodes.push(throats[1]);else {const nodeId=allocateId(state,'node');state.railway.nodes.push({id:nodeId,position:structuredClone(plan.curves.at(-1)!.p3)});createdIds.push(nodeId);nodes.push(nodeId);}
  const terrainSequence=state.operations.terrain.revision+1,edgeIds:Id<'edge'>[]=[];
  plan.curves.forEach((curve,index)=>{
    const edgeId=allocateId(state,'edge'),track=plan.quotes[index]!,extra=(index===0?STATION_TRACK.price+plan.template.price:0)+(index===plan.curves.length-1&&throats[1]?plan.template.price:0);
    state.railway.edges.push({id:edgeId,from:nodes[index]!,to:nodes[index+1]!,curve:structuredClone(curve),speedLimitMps:Math.min(definition.speedLimitMps,plan.template.branchSpeedMps),ownerId:state.company.id});
    state.operations.infrastructure[edgeId]={spans:engineeringSpans(track).map(({startM,endM,kind})=>({startM,endM,kind})),constructionCost:track.cost+extra,maintenancePerDay:Math.max(1,Math.round((track.cost+(extra-(index===0?STATION_TRACK.price:0)))*.00005)),electrified:false,electrificationCost:0,electrificationMaintenancePerDay:0};
    state.operations.terrain.operations.push(slopedAlignmentOperation(edgeId,curve,context.terrain,track.intervals,terrainSequence));edgeIds.push(edgeId);createdIds.push(edgeId);
  });
  const hand=plan.hand>0?'right' as const:'left' as const;
  markTurnout(state,throats[0]!,{template:plan.template,hand},year);if(throats[1])markTurnout(state,throats[1],{template:plan.template,hand:hand==='right'?'left':'right'},year);
  (station.layout.tracks??=[]).push({index:2,stopNodeId:nodes[plan.stopAfter+1]!,edgeIds,offsetM:STATION_TRACK.offsetM,bay:plan.bay,builtYear:year,constructionCost:quote.cost});
  postExpense(state,'construction',quote.cost,station.id,'Second platform track');
  forgetWaiting(state,state.routes.filter(route=>route.stops.includes(station.id)).map(route=>route.id));
  state.operations.terrain.revision=terrainSequence;state.railway.revision++;
  return {createdIds};
};
export const dismissAdviceHandler:CommandHandler<Extract<GameCommand,{type:'dismissAdvice'}>>=(state,command)=>{
  state.operations.advice.dismissedUntilDay[command.key]=Math.floor(state.tick/ECONOMY_INTERVAL_TICKS)+ADVICE_SILENCE_DAYS;return {createdIds:[]};
};
/** A dismissed suggestion card stays away this long. */
export const ADVICE_SILENCE_DAYS=30;

export const stationCommandHandlers:CommandHandlers={placeStation:placeStationHandler,buildStation:buildStationHandler,upgradeStation:upgradeStationHandler,expandStation:expandStationHandler,dismissAdvice:dismissAdviceHandler};
