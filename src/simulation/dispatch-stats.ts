import type {GameState,Id,Money} from '../domain/model.js';
import type {Terrain} from '../world/terrain.js';
import {quotePassingLoop} from '../application/construction.js';
import {RailNetwork} from '../rail/graph.js';
import {loopLengthFor,type TurnoutRefusal} from '../rail/turnout.js';
import {buildBlockMap} from './occupancy.js';
import {ECONOMY_INTERVAL_TICKS} from './clock.js';

/** Facts about waiting on a route, for the adviser. Pure: reads state, writes nothing. */
export interface LineDelay {
  routeId:Id<'route'>;trains:number;
  /** Trains the route can carry without waiting for each other for good: waiting places minus one. */
  capacity:number;
  /** Game hours (a day has 24) that this route's trains stood waiting for track in the last 30 days. */
  heldTrainHours30d:number;
  /** The same for the last 10 days and for the 10 days before them: whether the waiting grows or falls. */
  recentHours10d:number;earlierHours10d:number;
  /** Passing loops the route already runs through. */
  loops:number;
  /** The longest stretch without a waiting place, where a passing loop helps most. */
  worstSection:{from:Id<'node'>;to:Id<'node'>;lengthM:number;edgeId:Id<'edge'>;edgeDistanceM:number}|null;
}
const TICKS_PER_GAME_HOUR=ECONOMY_INTERVAL_TICKS/24;

function routeSections(state:Readonly<GameState>,network:RailNetwork,routeId:Id<'route'>) {
  const route=state.routes.find(item=>item.id===routeId);if(!route)return null;
  const map=buildBlockMap(state),edges=new Map(state.railway.edges.map(edge=>[edge.id,edge])),slots=new Set<string>(),loops=new Set<string>(),sections:{from:Id<'node'>;to:Id<'node'>;lengthM:number;edgeId:Id<'edge'>;edgeDistanceM:number}[]=[];
  const stops=route.stops.map(id=>state.stations.find(station=>station.id===id)).filter(station=>station!==undefined),legs=route.mode==='loop'?stops.length:stops.length-1;
  // A station without platform track of its own holds any number of trains; count it as two places.
  for(const station of stops){slots.add(`station:${station.id}`);if(station.layout.kind==='legacy-node')slots.add(`station:${station.id}:b`);}
  for(let index=0;index<legs;index++) {
    const path=network.findPath(stops[index]!.nodeId,stops[(index+1)%stops.length]!.nodeId);if(!path)continue;
    let run:typeof path=[];
    const close=()=>{
      if(!run.length)return;const lengthM=run.reduce((sum,item)=>sum+network.geometry.get(item.edgeId)!.lengthM,0),first=edges.get(run[0]!.edgeId)!,last=edges.get(run.at(-1)!.edgeId)!;
      let remaining=lengthM/2,middle=run[0]!,middleDistance=0;for(const item of run){const length=network.geometry.get(item.edgeId)!.lengthM;if(remaining<=length){middle=item;middleDistance=item.reverse?length-remaining:remaining;break;}remaining-=length;}
      sections.push({from:run[0]!.reverse?first.to:first.from,to:run.at(-1)!.reverse?last.from:last.to,lengthM,edgeId:middle.edgeId,edgeDistanceM:middleDistance});run=[];
    };
    for(const item of path){const slot=map.slotOf.get(item.edgeId);if(slot){if(slot.kind==='loop'&&slot.loopKey){loops.add(slot.loopKey);slots.add(`${slot.loopKey}:0`);slots.add(`${slot.loopKey}:1`);}close();}else run.push(item);}
    close();
  }
  return {route,slots:slots.size,sections,loops:loops.size};
}

/** Trains a route carries without locking each other: its waiting places minus one, at least one. */
const capacities=new Map<string,number>();
export function routeCapacity(state:Readonly<GameState>,routeId:Id<'route'>):number {
  // Asked on every refresh of the office; the answer changes only with the railway or the route's stops.
  const route=state.routes.find(item=>item.id===routeId),key=`${state.campaignId}:${state.world.seed}:${state.nextEntityId}:${state.railway.revision}:${state.railway.edges.length}:${state.operations.network.loops.length}:${routeId}:${route?.stops.join(',')??''}`;
  let value=capacities.get(key);if(value===undefined){if(capacities.size>64)capacities.clear();value=Math.max(1,(routeSections(state,new RailNetwork(state.railway),routeId)?.slots??2)-1);capacities.set(key,value);}
  return value;
}

/** Waiting on each route with at least one train. */
export function lineDelay(state:Readonly<GameState>):LineDelay[] {
  const network=new RailNetwork(state.railway);
  return state.routes.flatMap(route=>{
    const trains=state.trains.filter(train=>train.routeId===route.id).length,facts=routeSections(state,network,route.id);if(!trains||!facts)return [];
    // Index 0 is the day of the last entry; days without waiting since then count as zero.
    const stats=state.operations.lineStats[route.id],shift=stats?Math.max(0,Math.floor(state.tick/ECONOMY_INTERVAL_TICKS)-stats.day):0,days=stats?[...Array.from({length:Math.min(shift,stats.heldTicks.length)},()=>0),...stats.heldTicks].slice(0,stats.heldTicks.length):[];
    const span=(from:number,to:number)=>Math.round(days.slice(from,to).reduce((sum,value)=>sum+value,0)/TICKS_PER_GAME_HOUR),held=days.reduce((sum,value)=>sum+value,0),worst=[...facts.sections].sort((a,b)=>b.lengthM-a.lengthM||a.edgeId.localeCompare(b.edgeId))[0]??null;
    return [{routeId:route.id,trains,capacity:Math.max(1,facts.slots-1),heldTrainHours30d:Math.round(held/TICKS_PER_GAME_HOUR),recentHours10d:span(0,10),earlierHours10d:span(10,20),loops:facts.loops,worstSection:worst}];
  }).sort((a,b)=>a.routeId.localeCompare(b.routeId));
}

/** Where a passing loop would go on a route and what it costs: the valid place nearest the
 * middle of the route's longest stretch without a waiting place. The result is the argument of
 * a `buildPassingLoop` command (with `quotedCost: cost`). */
export function passingLoopProposal(state:Readonly<GameState>,terrain:Terrain,routeId:Id<'route'>):{edgeId:Id<'edge'>;edgeDistanceM:number;side:1|-1;usableLengthM:number;cost:Money}|{reason:TurnoutRefusal|'no-route'} {
  const facts=routeSections(state,new RailNetwork(state.railway),routeId);if(!facts)return {reason:'no-route'};
  const usableLengthM=loopLengthFor(state,[routeId]);let first:TurnoutRefusal|null=null;
  for(const section of [...facts.sections].sort((a,b)=>b.lengthM-a.lengthM||a.edgeId.localeCompare(b.edgeId))) {
    const plan=quotePassingLoop(state as GameState,terrain,{edgeId:section.edgeId,edgeDistanceM:section.edgeDistanceM,side:null,usableLengthM},Math.max(0,Math.floor(section.lengthM/2/25)*25));
    if(plan.ok)return {edgeId:plan.anchor.edgeId,edgeDistanceM:plan.anchor.edgeDistanceM,side:plan.side,usableLengthM,cost:plan.cost};
    first??=plan.reason;
  }
  return {reason:first??'no-line'};
}
