import type { GameState, Id, Train } from '../domain/model.js';
import { LINE_STATS_DAYS, stationStatsFor, type TrainHold } from '../domain/operations.js';
import { CLEAR_STOP_MARGIN_M } from '../content/turnouts.js';
import { vehicleDefinition } from '../content/vehicles.js';
import { RailNetwork } from '../rail/graph.js';
import { ECONOMY_INTERVAL_TICKS } from './clock.js';
import { SERVICE_BRAKE_MPS2 } from './traction.js';
import { closedEdges } from './modifiers.js';
import { inService,onTrack } from './wear.js';

/** `authority` is how far each train may run this tick, in metres ahead of its head; `toEnd` is
 * true when that reaches the end of its path. */
export interface OccupancyResult {allowed:Set<Id<'train'>>;reservedNext:Set<Id<'train'>>;authority:Map<Id<'train'>,{distanceM:number;toEnd:boolean}>}

/** A place where a train may stand without blocking the line: a platform track or one track of a passing loop. */
export interface WaitingSlot {key:string;kind:'platform'|'loop';edges:Id<'edge'>[];stationId:Id<'station'>|null;loopKey:string|null;usableLengthM:number;stopMarginM:number;
  /** Where a train that calls here stops; platform tracks only. */
  stopNodeId?:Id<'node'>}
export interface BlockMap {slotOf:ReadonlyMap<Id<'edge'>,WaitingSlot>;slots:readonly WaitingSlot[]}

/** Whether a train that calls at this stop could go on to its next one. A bay track leads out on one side only. */
function leadsOn(state:GameState,network:RailNetwork,train:Train,stopNodeId:Id<'node'>):boolean {
  const route=state.routes.find(item=>item.id===train.routeId),service=state.operations.trainServices[train.id];if(!route||!service)return true;
  const at=service.nextStopIndex,last=route.stops.length-1,step=route.mode==='loop'?1:at===last?-1:at===0?1:service.direction;
  const next=state.stations.find(item=>item.id===route.stops[(at+step+route.stops.length)%route.stops.length]);
  return !next||network.findPath(stopNodeId,next.nodeId)!==null;
}

const EPSILON=1e-6;
/** A held train asks again this far before the end of its authority, on top of its braking distance. */
const LOOKAHEAD_M=150;
/** Track behind a train is free once the head is the train length plus this margin past it. */
const TAIL_MARGIN_M=10;
const PLATFORM_STOP_MARGIN_M=2;
/** Clearance length of the standard turnout plus the stop margin. */
const THROAT_STOP_MARGIN_M=47;
const STOP_TOLERANCE_M=.1;
/** After this many ticks without any way forward, one train of a locked group may pass. */
export const DEADLOCK_BREAKER_TICKS=200;

export const consistLengthM=(train:Pick<Train,'locomotiveId'|'vehicleIds'>):number=>[train.locomotiveId,...train.vehicleIds].reduce((sum,id)=>sum+(vehicleDefinition(id)?.lengthM??15),0);

/** The two tracks of a passing loop as edge chains from nodeA to nodeB. */
export function loopTracks(state:Pick<GameState,'railway'>,loop:{nodeA:Id<'node'>;nodeB:Id<'node'>}):Id<'edge'>[][] {
  const at=new Map<Id<'node'>,GameState['railway']['edges']>();
  for(const edge of state.railway.edges)for(const node of [edge.from,edge.to]){const list=at.get(node);if(list)list.push(edge);else at.set(node,[edge]);}
  const tracks:Id<'edge'>[][]=[];
  for(const first of at.get(loop.nodeA)??[]) {
    const chain=[first.id];let edge=first,node=edge.from===loop.nodeA?edge.to:edge.from;
    for(let guard=0;guard<500&&node!==loop.nodeB;guard++){const incident=at.get(node)!;if(incident.length!==2){chain.length=0;break;}edge=incident.find(item=>item.id!==edge.id)!;chain.push(edge.id);node=edge.from===node?edge.to:edge.from;}
    if(chain.length&&node===loop.nodeB)tracks.push(chain);
  }
  return tracks.sort((a,b)=>a[0]!.localeCompare(b[0]!));
}

export function buildBlockMap(state:Pick<GameState,'railway'|'stations'|'operations'>):BlockMap {
  const slotOf=new Map<Id<'edge'>,WaitingSlot>(),slots:WaitingSlot[]=[],add=(slot:WaitingSlot)=>{slots.push(slot);for(const edge of slot.edges)slotOf.set(edge,slot);};
  for(const station of state.stations)if(station.layout.kind==='single-platform') {
    add({key:`platform:${station.id}`,kind:'platform',edges:[...station.layout.internalEdgeIds],stationId:station.id,loopKey:null,usableLengthM:Infinity,stopMarginM:PLATFORM_STOP_MARGIN_M,stopNodeId:station.layout.stopNodeId});
    // Further platform tracks reach from throat to throat; a train running through stops clear of the far turnout.
    for(const track of station.layout.tracks??[])add({key:`platform:${station.id}:${track.index}`,kind:'platform',edges:[...track.edgeIds],stationId:station.id,loopKey:null,usableLengthM:Infinity,stopMarginM:THROAT_STOP_MARGIN_M,stopNodeId:track.stopNodeId});
  }
  // The loading track of a private siding: a waiting place as long as the track.
  for(const station of state.stations)if(station.layout.kind==='works-siding')add({key:`siding:${station.id}`,kind:'platform',edges:[...station.layout.edgeIds],stationId:station.id,loopKey:null,usableLengthM:station.layout.usableLengthM,stopMarginM:PLATFORM_STOP_MARGIN_M,stopNodeId:station.layout.stopNodeId});
  for(const loop of state.operations.network.loops)loopTracks(state,loop).forEach((edges,index)=>add({key:`loop:${loop.key}:${index}`,kind:'loop',edges,stationId:null,loopKey:loop.key,usableLengthM:loop.usableLengthM,stopMarginM:loop.clearM+CLEAR_STOP_MARGIN_M}));
  return {slotOf,slots};
}
const blockMaps=new WeakMap<RailNetwork,BlockMap>();
const blockMapFor=(state:GameState,network:RailNetwork):BlockMap=>{let map=blockMaps.get(network);if(!map){map=buildBlockMap(state);blockMaps.set(network,map);}return map;};

/**
 * Grants track to trains. A grant lasts until the train's tail has left the track, so it is saved.
 * A train asks for everything from where it stands to the next waiting place on its path (a
 * platform track or a passing-loop track that fits it), all of it or nothing. A standing train
 * holds its platform or loop track. Requests are served longest wait first, then by train ID.
 */
export function updateReservations(state:GameState,network:RailNetwork=new RailNetwork(state.railway)):OccupancyResult {
  const allowed=new Set<Id<'train'>>(),reservedNext=new Set<Id<'train'>>(),authority=new Map<Id<'train'>,{distanceM:number;toEnd:boolean}>();
  const map=blockMapFor(state,network),lengthOf=(edgeId:Id<'edge'>)=>network.geometry.get(edgeId)?.lengthM??0;
  // A train in the works or in reserve stands on no track and holds none.
  const trains=state.trains.filter(train=>onTrack(state.operations.trainServices[train.id])).sort((a,b)=>a.id.localeCompare(b.id)),shut=closedEdges(state),trainIds=new Set(trains.map(train=>train.id)),byId=new Map(trains.map(train=>[train.id,train]));
  const owner=new Map<Id<'edge'>,Id<'train'>>();
  for(const item of state.operations.reservations)if(trainIds.has(item.trainId)&&network.geometry.has(item.edgeId)&&!owner.has(item.edgeId))owner.set(item.edgeId,item.trainId);
  const current=(train:Train)=>train.motion.path[train.motion.leg]?.edgeId,standing=(train:Train)=>train.motion.arrived||train.phase==='idle'||train.phase==='dwelling';
  const withSlot=(edgeId:Id<'edge'>):Id<'edge'>[]=>map.slotOf.get(edgeId)?.edges??[edgeId];

  // Release what each train has left behind.
  const owned=new Map<Id<'train'>,Id<'edge'>[]>();for(const [edgeId,trainId] of owner){const list=owned.get(trainId);if(list)list.push(edgeId);else owned.set(trainId,[edgeId]);}
  for(const train of trains) {
    const mine=owned.get(train.id);if(!mine)continue;
    const edge=current(train),keep=new Set<Id<'edge'>>(edge&&map.slotOf.has(edge)?withSlot(edge):[]),service=state.operations.trainServices[train.id];
    if(service?.passUntilLeg!=null&&(train.motion.arrived||train.motion.leg>service.passUntilLeg))service.passUntilLeg=null;
    if(!standing(train)&&edge) {
      const path=train.motion.path,index=new Map<Id<'edge'>,number>();path.forEach((item,position)=>{if(!index.has(item.edgeId))index.set(item.edgeId,position);});
      const clear=consistLengthM(train)+TAIL_MARGIN_M;let travelled=train.motion.distanceM;for(let position=0;position<train.motion.leg;position++)travelled+=lengthOf(path[position]!.edgeId);
      const behind:number[]=[];let gap=train.motion.distanceM;for(let position=train.motion.leg-1;position>=0;position--){behind[position]=gap;gap+=lengthOf(path[position]!.edgeId);}
      for(const edgeId of mine){const position=index.get(edgeId);if(position===undefined?travelled<clear:position>=train.motion.leg||behind[position]!<clear)keep.add(edgeId);}
    }
    for(const edgeId of mine)if(!keep.has(edgeId))owner.delete(edgeId);
  }
  // A train holds the track it stands on when nobody else has it.
  const claim=(train:Train,edges:readonly Id<'edge'>[]):boolean=>{if(!edges.every(edgeId=>{const holder=owner.get(edgeId);return holder===undefined||holder===train.id;}))return false;for(const edgeId of edges)owner.set(edgeId,train.id);return true;};
  for(const train of trains){const edge=current(train);if(edge&&(map.slotOf.has(edge)||!standing(train)&&train.motion.distanceM>EPSILON))claim(train,withSlot(edge));}

  // Requests for more track.
  const day=Math.floor(state.tick/ECONOMY_INTERVAL_TICKS),waiting:{train:Train;blocker:Id<'train'>|null;until:number}[]=[];
  const active=trains.filter(train=>(train.phase==='running'||train.phase==='blocked')&&!train.motion.arrived&&current(train)!==undefined&&inService(state.operations.trainServices[train.id]));
  const since=(train:Train)=>state.operations.trainServices[train.id]?.waitingSinceTick??Infinity;
  for(const train of [...active].sort((a,b)=>since(a)-since(b)||a.id.localeCompare(b.id))) {
    const path=train.motion.path,last=path.length-1,leg=train.motion.leg,service=state.operations.trainServices[train.id];
    // A grant ends in front of track that has been shut since it was given; a train already on shut track runs out of it.
    const frontier=()=>{let k=leg-1;while(k<last&&owner.get(path[k+1]!.edgeId)===train.id&&(k+1<=leg||!shut.has(path[k+1]!.edgeId)))k++;return k;};
    const distanceTo=(k:number)=>{if(k<leg)return 0;let result=lengthOf(path[leg]!.edgeId)-train.motion.distanceM;for(let position=leg+1;position<=k;position++)result+=lengthOf(path[position]!.edgeId);return result;};
    const usable=(k:number)=>k<leg?0:k>=last?distanceTo(k):Math.max(0,distanceTo(k)-(map.slotOf.get(path[k]!.edgeId)?.stopMarginM??PLATFORM_STOP_MARGIN_M));
    let k=frontier(),hold:TrainHold|null=null,blocker:Id<'train'>|null=null,until=last;
    if(k<last&&(train.speedMps<=EPSILON||usable(k)<train.speedMps*train.speedMps/(2*SERVICE_BRAKE_MPS2)+LOOKAHEAD_M)) {
      const here=map.slotOf.get(path[Math.max(k,leg)]!.edgeId),length=consistLengthM(train);let entered:WaitingSlot|null=null;
      for(let position=k+1;position<=last;position++) {
        const slot=map.slotOf.get(path[position]!.edgeId)??null;
        if(entered===null){if(slot&&slot!==here&&slot.usableLengthM>=length)entered=slot;}
        else if(slot!==entered){until=position-1;break;}
      }
      const wanted=new Set<Id<'edge'>>();for(let position=k+1;position<=until;position++)for(const edgeId of withSlot(path[position]!.edgeId))wanted.add(edgeId);
      const taken=[...wanted].find(edgeId=>{const holder=owner.get(edgeId);return holder!==undefined&&holder!==train.id;});
      // Track shut by an event or by renewal work is granted to nobody: the train waits where it can stand.
      if([...wanted].some(edgeId=>shut.has(edgeId)))hold={reason:'closure',stationId:here?.stationId??null,loopKey:here?.loopKey??null,otherTrainId:null};
      else if(taken===undefined){for(const edgeId of wanted)owner.set(edgeId,train.id);k=until;}
      else {
        blocker=owner.get(taken)!;const slot=map.slotOf.get(taken);
        // The platform track the train was heading for is taken: another free one at the same station will do.
        const goal=map.slotOf.get(path[last]!.edgeId),other=slot?.kind==='platform'&&goal===slot&&slot.stationId?map.slots.find(item=>item.stationId===slot.stationId&&item!==slot&&item.stopNodeId!==undefined&&leadsOn(state,network,train,item.stopNodeId)&&item.edges.every(edgeId=>{const holder=owner.get(edgeId);return holder===undefined||holder===train.id;})):undefined;
        const from=Math.max(k,leg),detour=other?.stopNodeId?network.findPathVia(path[from]!,other.stopNodeId):null;
        if(detour){train.motion.path=[...path.slice(0,from),...detour];if(service?.passUntilLeg!=null)service.passUntilLeg=null;continue;}
        hold={reason:slot?.kind==='platform'?'platform':slot?.kind==='loop'?'loop':'line',stationId:here?.stationId??null,loopKey:here?.loopKey??null,otherTrainId:blocker};
        if(slot?.kind==='platform'&&slot.stationId&&train.speedMps<=EPSILON)stationStatsFor(state.operations,slot.stationId,day).platformWaitTicks[0]!++;
      }
    }
    if(service?.passUntilLeg!=null&&service.passUntilLeg>k&&hold?.reason!=='closure'){k=Math.min(last,service.passUntilLeg);hold=null;}
    // A train that has not started and cannot leave its platform or loop track stays at its stop.
    const parked=hold!==null&&train.speedMps<=EPSILON&&train.motion.distanceM<=EPSILON&&k>=leg&&k<last&&map.slotOf.get(path[k]!.edgeId)!==undefined&&map.slotOf.get(path[k]!.edgeId)===map.slotOf.get(path[leg]!.edgeId);
    const distanceM=parked?0:usable(k),toEnd=k>=last;
    // Braking toward the end of a grant never quite arrives: the last decimetre counts as standing.
    if(distanceM>STOP_TOLERANCE_M||toEnd&&k>=leg) {
      allowed.add(train.id);authority.set(train.id,{distanceM,toEnd});if(toEnd)reservedNext.add(train.id);train.phase='running';
      if(service&&(service.hold||service.waitingSinceTick!=null)&&(hold===null||train.speedMps>EPSILON)){service.hold=null;service.waitingSinceTick=null;}
    } else {
      train.phase='blocked';train.speedMps=0;
      if(service){service.hold=hold;service.waitingSinceTick??=state.tick;waiting.push({train,blocker,until});}
      if(train.routeId!==null&&hold){const stats=state.operations.lineStats[train.routeId]??={day,heldTicks:Array.from({length:LINE_STATS_DAYS},()=>0)};if(stats.day!==day){const shift=Math.min(LINE_STATS_DAYS,Math.max(0,day-stats.day));stats.heldTicks=[...Array.from({length:shift},()=>0),...stats.heldTicks].slice(0,LINE_STATS_DAYS);stats.day=day;}stats.heldTicks[0]!++;}
    }
  }
  // Breaker: when a group of trains can never move again, the lowest ID may pass the train in its way.
  const stuck=(start:Train):boolean=>{
    const seen=new Set<Id<'train'>>([start.id]);let blocker=waiting.find(item=>item.train===start)?.blocker??null;
    for(let guard=0;guard<waiting.length+2&&blocker;guard++) {
      if(seen.has(blocker))return true;seen.add(blocker);
      const other=byId.get(blocker);if(!other)return false;
      if(other.phase==='idle'||other.phase==='blocked'&&other.motion.arrived)return true;
      const entry=waiting.find(item=>item.train===other);if(!entry)return false;
      blocker=entry.blocker;
    }
    return false;
  };
  const breaker=waiting.filter(item=>state.tick-(state.operations.trainServices[item.train.id]!.waitingSinceTick??state.tick)>=DEADLOCK_BREAKER_TICKS).sort((a,b)=>a.train.id.localeCompare(b.train.id)).find(item=>stuck(item.train));
  if(breaker){const service=state.operations.trainServices[breaker.train.id]!;service.passUntilLeg=breaker.until;service.waitingSinceTick=state.tick;}

  state.operations.reservations=[...owner].map(([edgeId,trainId])=>({edgeId,trainId})).sort((a,b)=>a.edgeId.localeCompare(b.edgeId));
  return {allowed,reservedNext,authority};
}
