import type {GameState,Id,Money} from '../domain/model.js';
import type {Terrain} from '../world/terrain.js';
import {quoteStationExpansion} from '../application/stations.js';
import {unitFare} from '../content/tariffs.js';
import {FORECAST_DAYS,paybackMonths} from './forecast.js';
import {FREIGHT_PER_STOP,GOODS_SHED,STATION_TRACK,freightPerStop} from '../content/station-modules.js';
import type {StationTrackRefusal} from '../rail/station-tracks.js';
import {ECONOMY_INTERVAL_TICKS} from './clock.js';
import {townCoverage} from './coverage.js';

/** Facts about one station for the adviser and the suggestion cards. Pure: reads state, writes nothing. */
export interface StationTrackBenefit {
  stationId:Id<'station'>;
  /** Ticks trains stood waiting for a platform here in the last 10 days. */
  platformWaitTicks10d:number;
  trainsCalling:number;tracks:number;
  /** What can be built: a through track, a bay, or nothing (with the reason). */
  option:'track'|'bay'|null;cost:Money;reason:StationTrackRefusal|null;
}
export interface FreightLeftBehind {stationId:Id<'station'>;units10d:number;handled30d:number;limitPerStop:number;nextModule:'goods-shed'|null;nextLimitPerStop:number;cost:Money}
export const ADVICE_THRESHOLDS=Object.freeze({platformWaitTicks:400,freightLeftBehind:120,townPhaseForTrack:3});
const today=(state:Pick<GameState,'tick'>)=>Math.floor(state.tick/ECONOMY_INTERVAL_TICKS);
/** Counters as of today: days that have passed without an entry count as zero. */
const recent=(state:Pick<GameState,'tick'|'operations'>,stationId:Id<'station'>,field:'platformWaitTicks'|'freightLeftBehind'|'freightHandled'):number=>{
  const stats=state.operations.stationStats[stationId];if(!stats)return 0;const shift=Math.max(0,today(state)-stats.day);return stats[field].slice(0,Math.max(0,stats[field].length-shift)).reduce((sum,value)=>sum+value,0);
};

export function stationTrackBenefit(state:Readonly<GameState>,terrain:Terrain,stationId:Id<'station'>):StationTrackBenefit {
  const station=state.stations.find(item=>item.id===stationId),tracks=station?.layout.kind==='single-platform'?1+(station.layout.tracks?.length??0):1;
  const trainsCalling=state.trains.filter(train=>train.routeId!==null&&state.routes.find(route=>route.id===train.routeId)?.stops.includes(stationId)).length;
  const quote=quoteStationExpansion(state as GameState,terrain,stationId,'track');
  return {stationId,platformWaitTicks10d:recent(state,stationId,'platformWaitTicks'),trainsCalling,tracks,option:quote.ok?(quote.track?.bay?'bay':'track'):null,cost:quote.ok?quote.cost:0,reason:quote.ok?null:quote.reason};
}
export function freightLeftBehind(state:Readonly<GameState>,stationId:Id<'station'>):FreightLeftBehind {
  const station=state.stations.find(item=>item.id===stationId),facility=station?.layout.kind==='single-platform'?station.layout.freight?.kind??null:null,canGrow=station?.layout.kind==='single-platform'&&!facility;
  return {stationId,units10d:recent(state,stationId,'freightLeftBehind'),handled30d:recent(state,stationId,'freightHandled'),limitPerStop:freightPerStop(facility),nextModule:canGrow?'goods-shed':null,nextLimitPerStop:canGrow?FREIGHT_PER_STOP['goods-shed']:freightPerStop(facility),cost:canGrow?GOODS_SHED.price:0};
}

export const TICKS_PER_MONTH=FORECAST_DAYS*ECONOMY_INTERVAL_TICKS;
/** What a route's trains take in per day, from their own records. */
export const routeIncomePerDay=(state:Readonly<GameState>,routeIds:ReadonlySet<Id<'route'>>):number=>state.trains.filter(train=>train.routeId!==null&&routeIds.has(train.routeId)).reduce((sum,train)=>{const service=state.operations.trainServices[train.id];return sum+(service?service.revenue/Math.max(1,service.ageDays):0);},0);
export const platformWait=(state:Pick<GameState,'tick'|'operations'>,stationId:Id<'station'>):number=>recent(state,stationId,'platformWaitTicks');
/** What an expansion brings in 30 days after its upkeep, or null when no gain can be shown. */
export interface ExpansionGain {profit:Money|null;paybackMonths:number|null;upkeep:Money}
const gainAfter=(income:Money,upkeep:Money,cost:Money):ExpansionGain=>{const profit=income-upkeep>0?income-upkeep:null;return {profit,paybackMonths:profit?paybackMonths(cost,profit):null,upkeep};};
/** Time the trains stood before the platform is time they did not earn. */
export function stationTrackGain(state:Readonly<GameState>,fact:StationTrackBenefit):ExpansionGain {
  const routes=new Set(state.routes.filter(route=>route.stops.includes(fact.stationId)).map(route=>route.id)),share=Math.min(.5,fact.platformWaitTicks10d*3/(TICKS_PER_MONTH*Math.max(1,fact.trainsCalling)));
  return gainAfter(Math.round(.9*routeIncomePerDay(state,routes)*FORECAST_DAYS*share),STATION_TRACK.maintenancePerDay*FORECAST_DAYS,fact.cost);
}
/** The shed doubles what a stop loads: at most as much again as the station handles now, and no more than was left behind. */
export function goodsShedGain(freight:FreightLeftBehind):ExpansionGain {
  const extra=Math.min(freight.units10d*3,Math.max(freight.handled30d,freight.units10d*3/2));
  return gainAfter(Math.round(.9*extra*unitFare('timber',3_000)),GOODS_SHED.maintenancePerDay*FORECAST_DAYS,freight.cost);
}
/** A card asks for money unasked, so it stays away when the adviser's own figures say it takes longer than this to pay back. */
export const CARD_MAX_PAYBACK_MONTHS=48;

export interface StationSuggestion {
  /** Stable key: a dismissed card with this key stays away for 30 days. */
  key:string;kind:'track'|'goods-shed';stationId:Id<'station'>;townId:Id<'town'>|null;cost:Money;
  /** What triggered it, for the card's sentence. */
  cause:'platform-wait'|'town'|'freight-left';value:number;
  /** The adviser's figure for the same expansion, so both always say the same. */
  monthlyProfit:Money|null;
}
/** The suggestions that apply today, most pressing first. The interface shows one at a time and
 * never while the guided first ride runs; nothing is ever built without the player's click. */
export function stationSuggestions(state:Readonly<GameState>,terrain:Terrain):StationSuggestion[] {
  const day=today(state),silent=(key:string)=>(state.operations.advice.dismissedUntilDay[key]??0)>day,result:(StationSuggestion&{weight:number})[]=[];
  const served=new Map([...townCoverage(state)].map(([townId,stationId])=>[stationId,townId]));
  for(const station of state.stations) {
    if(station.layout.kind!=='single-platform')continue;const townId=station.townId??served.get(station.id)??null;
    const trackKey=`track:${station.id}`,waited=recent(state,station.id,'platformWaitTicks'),phase=townId?state.operations.townDevelopment[townId]?.phase??1:1;
    if(!silent(trackKey)&&!(station.layout.tracks?.length)) {
      const calling=state.trains.filter(train=>train.routeId!==null&&state.routes.find(route=>route.id===train.routeId)?.stops.includes(station.id)).length;
      const cause=waited>=ADVICE_THRESHOLDS.platformWaitTicks?'platform-wait' as const:phase>=ADVICE_THRESHOLDS.townPhaseForTrack&&calling>=2&&state.operations.advice.dismissedUntilDay[trackKey]===undefined?'town' as const:null;
      if(cause){const fact=stationTrackBenefit(state,terrain,station.id);const gain=stationTrackGain(state,fact);if(fact.option&&!(cause==='platform-wait'&&(gain.paybackMonths??0)>CARD_MAX_PAYBACK_MONTHS))result.push({key:trackKey,monthlyProfit:cause==='platform-wait'?gain.profit:null,kind:'track',stationId:station.id,townId,cost:fact.cost,cause,value:waited,weight:waited+1});}
    }
    const shedKey=`goods-shed:${station.id}`,left=recent(state,station.id,'freightLeftBehind');
    if(!silent(shedKey)&&!station.layout.freight&&left>=ADVICE_THRESHOLDS.freightLeftBehind){const gain=goodsShedGain(freightLeftBehind(state,station.id));if((gain.paybackMonths??0)<=CARD_MAX_PAYBACK_MONTHS)result.push({key:shedKey,monthlyProfit:gain.profit,kind:'goods-shed',stationId:station.id,townId,cost:GOODS_SHED.price,cause:'freight-left',value:left,weight:left*3});}
  }
  return result.sort((a,b)=>b.weight-a.weight||a.key.localeCompare(b.key)).map(({weight:_,...item})=>item);
}
