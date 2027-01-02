import {vehicleDefinition} from '../content/vehicles.js';
import {BAND_FLOOR,BOILER_OVERHAUL,BOILER_TERM_YEARS,OVERHAUL,WORKS} from '../content/wear.js';
import type {GameState,Id,Money,Train} from '../domain/model.js';
import {calendarOf} from './calendar.js';
import {postExpense} from './finance.js';
import {dayOf,homeWorks,onTrack,overhaulTarget,trainCondition} from './wear.js';

type Service=GameState['operations']['trainServices'][Id<'train'>];
const locomotivePrice=(train:Pick<Train,'locomotiveId'>):Money=>vehicleDefinition(train.locomotiveId)?.purchaseCost??0;
const consistPrice=(train:Pick<Train,'locomotiveId'|'vehicleIds'>):Money=>[train.locomotiveId,...train.vehicleIds].reduce((sum,id)=>sum+(vehicleDefinition(id)?.purchaseCost??0),0);
export interface WorksVisit {by:'works'|'contract';worksId:Id<'station'>|null;cost:Money;days:number;boiler:boolean;stallsFull:boolean}
/** What the ordered visit costs and how long it takes: an overhaul of the whole train, or the general overhaul of the
 * boiler. At the train's home works where that has a free stall, else by contract. */
export function worksVisit(state:Pick<GameState,'routes'|'operations'>,train:Train,by?:'works'|'contract',boiler=false):WorksVisit {
  const worksId=homeWorks(state,train),works=worksId?state.operations.wear.works[worksId]:undefined,stallsFull=works!==undefined&&works.stalls.length>=WORKS.stalls,mode=by??(works&&!stallsFull?'works':'contract'),terms=(boiler?BOILER_OVERHAUL:OVERHAUL)[mode];
  return {by:mode,worksId:mode==='works'?worksId:null,cost:Math.round((boiler?locomotivePrice(train):consistPrice(train))*terms.share),days:terms.days,boiler,stallsFull};
}
/** Take a train out of traffic. It keeps its place on the map but holds no track until it returns. */
export function takeOut(service:Service,status:'overhaul'|'reserve',untilDay?:number):void {
  service.status=status;if(untilDay===undefined)delete service.outUntilDay;else service.outUntilDay=untilDay;service.hold=null;service.waitingSinceTick=null;
}
/**
 * Called when a train has finished a stop. With an overhaul on order it goes in now: at the works only when this stop is
 * the works station and a stall is free, by contract anywhere. Returns true when the train has left traffic. A train that
 * cannot go in (no stall, not enough cash) keeps running and tries again at its next stop.
 */
export function beginOrderedOverhaul(state:GameState,train:Train,stationId:Id<'station'>|null):boolean {
  const service=state.operations.trainServices[train.id];if(!service?.overhaulOrdered||service.status!==undefined)return false;
  const visit=worksVisit(state,train,service.overhaulOrdered,service.boilerOverhaul===true);
  if(visit.by==='works'&&(visit.worksId===null||visit.stallsFull||visit.worksId!==stationId))return false;
  if(state.company.cash<visit.cost)return false;
  postExpense(state,'overhaul',visit.cost,train.id,visit.boiler?'Boiler overhaul':'Train overhaul');
  if(visit.worksId)state.operations.wear.works[visit.worksId]!.stalls.push(train.id);
  takeOut(service,'overhaul',dayOf(state)+visit.days);delete service.overhaulOrdered;
  // The result is fixed when the train goes in, so nothing is left to remember but the day it comes out.
  service.condition=overhaulTarget(service.ageDays);service.stockCondition=1;
  if(visit.boiler){delete service.boilerOverhaul;delete service.boilerExtended;service.certifiedUntilDay=dayOf(state)+visit.days+BOILER_TERM_YEARS*calendarOf(state).daysPerYear;}
  return true;
}
/** Whether the track a returning train stands on is free of other trains. */
function berthFree(state:GameState,train:Train):boolean {
  const edgeId=train.motion.path[train.motion.leg]?.edgeId;if(!edgeId)return true;
  return !state.operations.reservations.some(item=>item.edgeId===edgeId&&item.trainId!==train.id)&&!state.trains.some(other=>other.id!==train.id&&onTrack(state.operations.trainServices[other.id])&&other.motion.path[other.motion.leg]?.edgeId===edgeId);
}
/** Put a train back into traffic where it stood, if the track is free. */
export function returnToTraffic(state:GameState,train:Train):boolean {
  const service=state.operations.trainServices[train.id];if(!service)return false;
  if(service.status!=='failed'&&!berthFree(state,train))return false;
  for(const works of Object.values(state.operations.wear.works)){if(works.stalls.includes(train.id))works.stalls=works.stalls.filter(id=>id!==train.id);if(works.reliefTrainId===train.id)works.reliefTrainId=null;}
  delete service.status;delete service.outUntilDay;
  if(train.motion.arrived||train.motion.path.length===0||train.phase==='dwelling'){train.dwellTicks=0;if(train.routeId!==null&&train.motion.path.length>0)train.phase='dwelling';}
  else{train.phase='blocked';train.speedMps=0;}
  return true;
}
/** Once a day: trains whose time out of traffic is up come back. */
export function advanceWorks(state:GameState):void {
  const day=dayOf(state);
  const {overhaulAt}=state.operations.wear.policy,floor=overhaulAt==='never'?-1:BAND_FLOOR[overhaulAt==='worn'?'good':'worn'];
  for(const train of [...state.trains].sort((a,b)=>a.id.localeCompare(b.id))) {
    const service=state.operations.trainServices[train.id];if(!service)continue;
    if(service.status!==undefined&&service.status!=='failed'&&service.outUntilDay!==undefined&&service.outUntilDay<=day)returnToTraffic(state,train);
    // The company rule orders an overhaul when a train has reached the chosen band; the train goes in at its next stop.
    else if(service.status===undefined&&service.overhaulOrdered===undefined&&train.routeId!==null&&trainCondition(service)<floor)service.overhaulOrdered=homeWorks(state,train)?'works':'contract';
  }
}
