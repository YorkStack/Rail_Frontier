import type {EventsState,SpanState,TimedModifier} from '../domain/events.js';
import type {GameState,Id} from '../domain/model.js';

type Events=Pick<EventsState,'modifiers'|'nextId'|'revision'>;
type New<T>=T extends unknown?Omit<T,'id'>:never;
export const isActive=(modifier:TimedModifier,day:number):boolean=>modifier.fromDay<=day&&(modifier.untilDay===null||day<modifier.untilDay);
/** Add a timed modifier. Everything that slows, shuts or changes demand for a while goes through here, so the forecast,
 * the dispatcher and the trains read one list. */
export function addModifier(events:Events,modifier:New<TimedModifier>):number {
  const id=events.nextId++;events.modifiers=[...events.modifiers,{...modifier,id} as TimedModifier];events.revision++;return id;
}
/** End every open-ended modifier of an event on `day`, and drop modifiers that ended before it. */
export function endModifiers(events:Events,eventId:string,day:number):void {
  events.modifiers=events.modifiers.flatMap(modifier=>modifier.eventId!==eventId?[modifier]:modifier.fromDay>=day?[]:[{...modifier,untilDay:modifier.untilDay===null?day:Math.min(modifier.untilDay,day)}]);events.revision++;
}
export function dropExpiredModifiers(events:Events,day:number):void {
  if(!events.modifiers.some(modifier=>modifier.untilDay!==null&&modifier.untilDay<=day))return;
  events.modifiers=events.modifiers.filter(modifier=>modifier.untilDay===null||modifier.untilDay>day);events.revision++;
}
const RANK={open:0,slowed:1,provisional:2,closed:3,out:4} as const;
/** The state of one edge today: the worst of what its modifiers say. Open when none applies. */
export function spanState(events:Pick<EventsState,'modifiers'>,edgeId:Id<'edge'>,day:number):SpanState {
  let state:SpanState={kind:'open',speedMps:null,fareShare:1,untilDay:null,eventId:null},closed:SpanState|null=null,provisional=false;
  for(const modifier of events.modifiers) {
    if(!isActive(modifier,day)||!('edgeId' in modifier)||modifier.edgeId!==edgeId)continue;
    const next:SpanState=modifier.kind==='edge-closed'?{kind:modifier.state,speedMps:null,fareShare:0,untilDay:modifier.untilDay,eventId:modifier.eventId}:modifier.kind==='edge-provisional'?{kind:'provisional',speedMps:modifier.speedMps,fareShare:modifier.fareShare,untilDay:modifier.untilDay,eventId:modifier.eventId}:{kind:'slowed',speedMps:modifier.speedMps,fareShare:1,untilDay:modifier.untilDay,eventId:modifier.eventId};
    if(next.kind==='closed'||next.kind==='out'){if(!closed||RANK[next.kind]>RANK[closed.kind])closed=next;continue;}
    if(next.kind==='provisional')provisional=true;
    const speedMps=Math.min(next.speedMps??Infinity,state.speedMps??Infinity);
    state=RANK[next.kind]>=RANK[state.kind]?{...next,speedMps,fareShare:Math.min(next.fareShare,state.fareShare)}:{...state,speedMps,fareShare:Math.min(next.fareShare,state.fareShare)};
  }
  // Provisional working takes passengers round a gap: while it is in force the edge is not shut to them.
  return closed&&!provisional?closed:state;
}
const dayOf=(state:Pick<GameState,'tick'>):number=>Math.floor(state.tick/1200);
const caches=new WeakMap<object,{revision:number;day:number;closed:Set<Id<'edge'>>;caps:Map<Id<'edge'>,number>;shares:Map<Id<'edge'>,number>}>();
function edgeStates(state:Pick<GameState,'tick'|'operations'>) {
  const {events}=state.operations,day=dayOf(state);let cache=caches.get(events);
  if(!cache||cache.revision!==events.revision||cache.day!==day) {
    cache={revision:events.revision,day,closed:new Set(),caps:new Map(),shares:new Map()};
    for(const edgeId of new Set(events.modifiers.flatMap(modifier=>'edgeId' in modifier&&isActive(modifier,day)?[modifier.edgeId]:[]))){const span=spanState(events,edgeId,day);if(span.kind==='closed'||span.kind==='out')cache.closed.add(edgeId);else{if(span.speedMps!==null)cache.caps.set(edgeId,span.speedMps);if(span.fareShare<1)cache.shares.set(edgeId,span.fareShare);}}
    caches.set(events,cache);
  }
  return cache;
}
/** Edges no train may enter today. */
export const closedEdges=(state:Pick<GameState,'tick'|'operations'>):ReadonlySet<Id<'edge'>>=>edgeStates(state).closed;
/** Speed caps that events and works put on edges today, in m/s. */
export const eventSpeedCaps=(state:Pick<GameState,'tick'|'operations'>):ReadonlyMap<Id<'edge'>,number>=>edgeStates(state).caps;
/** Share of the fares kept on edges worked provisionally today. */
export const fareShares=(state:Pick<GameState,'tick'|'operations'>):ReadonlyMap<Id<'edge'>,number>=>edgeStates(state).shares;
/** Product of the demand factors on a town today; 1 when there is none. */
export function townDemandFactor(state:Pick<GameState,'tick'|'operations'>,townId:Id<'town'>):number {
  const {modifiers}=state.operations.events;if(modifiers.length===0)return 1;
  const day=dayOf(state);let factor=1;for(const modifier of modifiers)if(modifier.kind==='town-demand'&&modifier.townId===townId&&isActive(modifier,day))factor*=modifier.factor;
  return factor;
}
/** What modifiers do to one train today: a cap on its speed and a factor on its tractive force. */
export function trainModifiers(state:Pick<GameState,'tick'|'operations'>,trainId:Id<'train'>):{speedCapMps:number;forceFactor:number} {
  const {modifiers}=state.operations.events,day=dayOf(state);let speedCapMps=Infinity,forceFactor=1;
  for(const modifier of modifiers){if(!('trainId' in modifier)||modifier.trainId!==trainId||!isActive(modifier,day))continue;if(modifier.kind==='train-speed')speedCapMps=Math.min(speedCapMps,modifier.speedMps);else forceFactor*=modifier.factor;}
  return {speedCapMps,forceFactor};
}
