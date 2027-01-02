/** Helpers for the migration tests: what schema 19 added, taken out of a current document to build an older one, and put
 * back as the migration puts it. */
import {vehicleDefinition} from '../src/content/vehicles.js';
import {BOILER_TERM_YEARS} from '../src/content/wear.js';
import {emptyEvents,emptyWear} from '../src/domain/events.js';
import type {GameState} from '../src/domain/model.js';

const SERVICE_FIELDS=['stockCondition','status','outUntilDay','overhaulOrdered','boilerOverhaul','certifiedUntilDay','boilerExtended','sparkArrester','wearM','stockWearM','fareShare'] as const;
/** Remove wear, events and the new train fields from a parsed save document. Returns the same object. */
export function withoutSchema19<T extends {state:unknown}>(document:T):T {
  const operations=(document.state as {operations:Record<string,unknown>}).operations;delete operations.wear;delete operations.events;
  for(const service of Object.values(operations.trainServices as Record<string,Record<string,unknown>>))for(const field of SERVICE_FIELDS)delete service[field];
  return document;
}
export const legacyOperations=<T extends {wear:unknown;events:unknown}>(operations:T):Omit<T,'wear'|'events'>=>{const {wear:_,events:__,...rest}=operations;return rest;};
/** The state an older save becomes in schema 19: every track and turnout as new, no hazards yet (the game surveys them when
 * the save is opened), wear and events off with the offer to switch them on, and a boiler certificate for every steam engine. */
export function migratedTo19<T extends Pick<GameState,'operations'|'world'|'tick'|'daysPerYear'|'trains'>>(state:T):T {
  const next=structuredClone(state),today=Math.floor(next.tick/1200),wear=emptyWear(),daysPerYear=next.daysPerYear??360;
  for(const [edgeId,item] of Object.entries(next.operations.infrastructure))wear.edges[edgeId as keyof typeof wear.edges]={builtDay:today,condition:1,tonnes:0,upkeep:'standard',structures:item.spans.map(()=>1)};
  for(const nodeId of Object.keys(next.operations.network?.turnouts??{}))wear.turnouts[nodeId as keyof typeof wear.turnouts]={condition:1,passes:0};
  next.operations.wear=wear;next.operations.events={...emptyEvents(next.world.seed,'off'),offer:true};
  for(const [trainId,service] of Object.entries(next.operations.trainServices)){for(const field of SERVICE_FIELDS)delete (service as Record<string,unknown>)[field];const train=next.trains.find(item=>item.id===trainId);if(train&&vehicleDefinition(train.locomotiveId)?.traction==='steam')service.certifiedUntilDay=Math.max(today+daysPerYear,today-service.ageDays+BOILER_TERM_YEARS*daysPerYear);}
  return next;
}
