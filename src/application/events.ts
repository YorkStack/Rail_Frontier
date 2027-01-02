import type {CommandHandlers} from './commands.js';
import {EVENT_RULES} from '../content/events.js';
import {vehicleDefinition} from '../content/vehicles.js';
import {RENEWAL,STRIP_LASTS_DAYS,WORKS} from '../content/wear.js';
import {DIFFICULTIES,UPKEEP_LEVELS} from '../domain/events.js';
import type {GameState,Id,Money} from '../domain/model.js';
import {stationStopNodes} from '../rail/station-layout.js';
import {AVOID_SHARE} from '../simulation/hazard.js';
import {acknowledgeEvent,answerEvent,prepareEvent} from '../simulation/events.js';
import {postExpense} from '../simulation/finance.js';
import {addModifier} from '../simulation/modifiers.js';
import {dayOf,groundCost,inService,renewalQuote,sectionOf,updateEdgeWear} from '../simulation/wear.js';
import {returnToTraffic,takeOut,worksVisit} from '../simulation/works.js';

export const MEASURE_SHARE={'felled-strip':EVENT_RULES.tree.stripShare,'snow-fence':EVENT_RULES.snowdrift.fenceShare,firebreak:EVENT_RULES.grassfire.firebreakShare,raise:AVOID_SHARE.raise} as const;
/** Price of a measure on one section, or of a spark arrester: a share of what the protected track or engine cost. */
export function measureQuote(state:Pick<GameState,'railway'|'operations'|'trains'>,measure:'felled-strip'|'snow-fence'|'firebreak'|'raise'|'spark-arrester',target:string):{cost:Money;edgeIds:Id<'edge'>[]} {
  if(measure==='spark-arrester'){const train=state.trains.find(item=>item.id===target);return {cost:Math.round((vehicleDefinition(train?.locomotiveId??'')?.purchaseCost??0)*EVENT_RULES.grassfire.arresterShare),edgeIds:[]};}
  const day=Math.floor((state as GameState).tick/1200),need=(edgeId:Id<'edge'>)=>{const hazard=state.operations.wear.hazards[edgeId],wear=state.operations.wear.edges[edgeId];if(!hazard)return false;return measure==='felled-strip'?hazard.forestM>0&&!(wear?.felledDay!==undefined&&day-wear.felledDay<STRIP_LASTS_DAYS):measure==='snow-fence'?hazard.openCutM>0&&!wear?.snowFence:measure==='raise'?hazard.lowM>0&&!wear?.raised:hazard.fireM>0&&!wear?.firebreak;};
  const edgeIds=sectionOf(state,target as Id<'edge'>).filter(need);
  return {cost:Math.max(edgeIds.length?10_000:0,Math.round(edgeIds.reduce((sum,edgeId)=>sum+groundCost(state,edgeId),0)*MEASURE_SHARE[measure])),edgeIds};
}
const standsAt=(state:GameState,trainId:Id<'train'>,stationId:Id<'station'>):boolean=>{
  const train=state.trains.find(item=>item.id===trainId),station=state.stations.find(item=>item.id===stationId);if(!train||!station)return false;
  const leg=train.motion.path[train.motion.leg],edge=leg&&state.railway.edges.find(item=>item.id===leg.edgeId),nodes=stationStopNodes(station);
  return edge!==undefined&&(train.phase==='idle'||train.phase==='dwelling'||train.motion.arrived)&&(nodes.includes(edge.from)||nodes.includes(edge.to));
};

export const eventCommandHandlers:CommandHandlers={
  setDifficulty:(state,command)=>{
    if(!DIFFICULTIES.includes(command.difficulty))throw new Error('Unknown difficulty');
    const {events}=state.operations;
    // An older company that was opened with everything off answers the offer here, and the answer applies at once.
    if(events.offer){const day=dayOf(state);delete events.offer;if(command.difficulty!=='off')events.enabledDay=day;events.difficulty=command.difficulty;events.nextDifficulty=null;}
    else if(state.tick===0){events.difficulty=command.difficulty;events.nextDifficulty=null;}else events.nextDifficulty=command.difficulty===events.difficulty?null:command.difficulty;
    return {createdIds:[]};
  },
  setUpkeepLevel:(state,command)=>{
    if(!UPKEEP_LEVELS.includes(command.level))throw new Error('Unknown upkeep level');
    const section=sectionOf(state,command.edgeId);if(section.length===0)throw new Error('This track has no upkeep of its own');
    for(const edgeId of section)updateEdgeWear(state,edgeId,{upkeep:command.level});
    return {createdIds:[]};
  },
  setOverhaulPolicy:(state,command)=>{
    if(!['worn','poor','never'].includes(command.overhaulAt))throw new Error('Unknown overhaul rule');
    state.operations.wear.policy={overhaulAt:command.overhaulAt};return {createdIds:[]};
  },
  overhaulTrain:(state,command)=>{
    const train=state.trains.find(item=>item.id===command.trainId),service=train&&state.operations.trainServices[train.id];
    if(!train||!service)throw new Error(`Unknown train: ${command.trainId}`);
    if(command.by==='cancel'){delete service.overhaulOrdered;delete service.boilerOverhaul;return {createdIds:[]};}
    if(service.status==='overhaul'||service.status==='failed')throw new Error('The train is out of service');
    const visit=worksVisit(state,train,command.by,service.boilerOverhaul===true);
    if(visit.by==='works'&&visit.worksId===null)throw new Error('No works on this train\'s line');
    if(visit.cost!==command.expectedCost)throw new Error('Overhaul price has changed');
    if(state.company.cash<visit.cost)throw new Error('Insufficient funds');
    service.overhaulOrdered=visit.by;
    return {createdIds:[]};
  },
  renewSection:(state,command)=>{
    const quote=renewalQuote(state,command.edgeId,command.mode);
    if(quote.edgeIds.length===0)throw new Error('Nothing to renew here');
    if(quote.cost!==command.expectedCost)throw new Error('Renewal price has changed');
    if(state.company.cash<quote.cost)throw new Error('Insufficient funds');
    const day=dayOf(state),{events}=state.operations;
    if(events.modifiers.some(modifier=>modifier.eventId===null&&'edgeId' in modifier&&quote.edgeIds.includes(modifier.edgeId)&&modifier.kind==='edge-closed'))throw new Error('This section is already being renewed');
    postExpense(state,'renewal',quote.cost,command.edgeId,'Track renewal');
    // The new rails count from today; the section is shut, or slowed, while the gang works.
    for(const edgeId of quote.edgeIds) {
      const edge=state.railway.edges.find(item=>item.id===edgeId)!;
      updateEdgeWear(state,edgeId,{condition:1,tonnes:0});
      addModifier(events,command.mode==='closed'?{kind:'edge-closed',edgeId,state:'closed',eventId:null,fromDay:day,untilDay:day+quote.days}:{kind:'edge-speed',edgeId,speedMps:edge.speedLimitMps*RENEWAL.underTraffic.speed,eventId:null,fromDay:day,untilDay:day+quote.days});
    }
    return {createdIds:[]};
  },
  buildWorks:(state,command)=>{
    const station=state.stations.find(item=>item.id===command.stationId);
    if(!station||station.layout.kind!=='single-platform')throw new Error('A works needs a station with a platform');
    if(state.operations.wear.works[station.id])throw new Error('This station already has a works');
    if(command.quotedCost!==WORKS.price)throw new Error('Works price has changed');
    if(state.company.cash<WORKS.price)throw new Error('Insufficient funds');
    postExpense(state,'construction',WORKS.price,station.id,'Railway works');
    state.operations.wear.works[station.id]={level:1,builtDay:dayOf(state),constructionCost:WORKS.price,stalls:[],reliefTrainId:null,gangBusyUntilDay:null};
    return {createdIds:[]};
  },
  assignReliefEngine:(state,command)=>{
    const works=state.operations.wear.works[command.stationId];if(!works)throw new Error('This station has no works');
    if(command.trainId===null) {
      const train=state.trains.find(item=>item.id===works.reliefTrainId);
      if(train&&!returnToTraffic(state,train))throw new Error('The platform is taken; the relief engine cannot come out yet');
      works.reliefTrainId=null;return {createdIds:[]};
    }
    const service=state.operations.trainServices[command.trainId];
    if(!service||!inService(service))throw new Error('This train cannot be put in reserve');
    if(works.reliefTrainId)throw new Error('This works already has a relief engine');
    if(!standsAt(state,command.trainId,command.stationId))throw new Error('The engine must stand at the works station');
    takeOut(service,'reserve');works.reliefTrainId=command.trainId;
    return {createdIds:[]};
  },
  buyMeasure:(state,command)=>{
    const day=dayOf(state);
    if(command.measure==='spark-arrester') {
      const train=state.trains.find(item=>item.id===command.trainId),service=train&&state.operations.trainServices[train.id];
      if(!train||!service||vehicleDefinition(train.locomotiveId)?.traction!=='steam'||service.sparkArrester)throw new Error('This engine takes no spark arrester');
      const quote=measureQuote(state,'spark-arrester',train.id);
      if(quote.cost!==command.expectedCost)throw new Error('Price has changed');if(state.company.cash<quote.cost)throw new Error('Insufficient funds');
      postExpense(state,'vehicle',quote.cost,train.id,'Spark arrester');service.sparkArrester=true;return {createdIds:[]};
    }
    const quote=measureQuote(state,command.measure,command.edgeId);
    if(quote.edgeIds.length===0)throw new Error('Nothing to protect on this section');
    if(quote.cost!==command.expectedCost)throw new Error('Price has changed');if(state.company.cash<quote.cost)throw new Error('Insufficient funds');
    postExpense(state,'construction',quote.cost,command.edgeId,`Measure: ${command.measure}`);
    for(const edgeId of quote.edgeIds)updateEdgeWear(state,edgeId,command.measure==='felled-strip'?{felledDay:day}:command.measure==='snow-fence'?{snowFence:true}:command.measure==='raise'?{raised:true}:{firebreak:true});
    return {createdIds:[]};
  },
  acknowledgeEvent:(state,command)=>{acknowledgeEvent(state,command.eventId);return {createdIds:[]};},
  setEventPause:(state,command)=>{if(command.pause)delete state.operations.events.pauseOnCards;else state.operations.events.pauseOnCards=false;return {createdIds:[]};},
  prepareEvent:(state,command)=>{prepareEvent(state,command.eventId,command.actionId);return {createdIds:[]};},
  answerEvent:(state,command)=>{answerEvent(state,command.eventId,command.choiceId,command.subjectId);return {createdIds:[]};}
};
