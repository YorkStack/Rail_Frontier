import type {GameState,Id,Money} from '../domain/model.js';
import type {Terrain} from '../world/terrain.js';
import {quoteStationExpansion} from '../application/stations.js';
import {FREIGHT_PER_STOP,GOODS_SHED,freightPerStop} from '../content/station-modules.js';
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

export interface StationSuggestion {
  /** Stable key: a dismissed card with this key stays away for 30 days. */
  key:string;kind:'track'|'goods-shed';stationId:Id<'station'>;townId:Id<'town'>|null;cost:Money;
  /** What triggered it, for the card's sentence. */
  cause:'platform-wait'|'town'|'freight-left';value:number;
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
      const cause=waited>=ADVICE_THRESHOLDS.platformWaitTicks?'platform-wait' as const:phase>=ADVICE_THRESHOLDS.townPhaseForTrack&&calling>=2?'town' as const:null;
      if(cause){const fact=stationTrackBenefit(state,terrain,station.id);if(fact.option)result.push({key:trackKey,kind:'track',stationId:station.id,townId,cost:fact.cost,cause,value:waited,weight:waited+1});}
    }
    const shedKey=`goods-shed:${station.id}`,left=recent(state,station.id,'freightLeftBehind');
    if(!silent(shedKey)&&!station.layout.freight&&left>=ADVICE_THRESHOLDS.freightLeftBehind)result.push({key:shedKey,kind:'goods-shed',stationId:station.id,townId,cost:GOODS_SHED.price,cause:'freight-left',value:left,weight:left*3});
  }
  return result.sort((a,b)=>b.weight-a.weight||a.key.localeCompare(b.key)).map(({weight:_,...item})=>item);
}
