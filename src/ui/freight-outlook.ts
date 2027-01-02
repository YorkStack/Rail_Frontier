import {industryName} from '../content/industries.js';
import type {GameState,Id} from '../domain/model.js';
import {translate,translateSource} from '../i18n/index.js';
import type {RailNetwork} from '../rail/graph.js';
import {FORECAST_DAYS,type Consist} from '../simulation/forecast.js';
import {forecastFreightService,type FreightBuyer,type FreightFlow,type FreightServiceForecast} from '../simulation/freight-forecast.js';

/** The name a player knows a buyer by: the town, or the works. */
export const buyerName=(state:Pick<GameState,'towns'>,buyer:FreightBuyer):string=>'townId' in buyer?state.towns.find(town=>town.id===buyer.townId)?.name??'':translateSource(industryName(buyer.definitionId));
/** "Timber: Granli Forest → Sundvik Sawmill, about 180 t a month (the train holds no more)" */
export const flowLine=(state:Pick<GameState,'towns'>,flow:FreightFlow):string=>translate('flow.quick.freight.flow',{cargo:translate(`advisor.cargo.${flow.kind}`),source:translateSource(industryName(flow.sourceDefinitionId)),buyer:buyerName(state,flow.buyer),units:Math.round(flow.unitsPerDay*FORECAST_DAYS),limit:translate(`flow.quick.freight.limit.${flow.limit}`)});
/** A works that will stop taking this train's cargo because nobody brings its other input: the plain warning before the purchase. */
export function starvedLine(state:Pick<GameState,'towns'>,forecast:FreightServiceForecast):string|null {
  const flow=forecast.flows.find(item=>item.buyerLacks!==null);
  return flow?translate('flow.quick.freight.lacks',{buyer:buyerName(state,flow.buyer),cargo:translate(`advisor.cargo.${flow.kind}`),lacks:translate(`advisor.cargo.${flow.buyerLacks!}`)}):null;
}
/** The monthly result in one sentence, or why the train would run empty. */
export function resultLine(forecast:FreightServiceForecast,money:(amount:number)=>string):string {
  if(forecast.problem)return translate(`flow.quick.freight.problem.${forecast.problem}`);
  const shared=forecast.sharedWith>0?` ${translate('flow.quick.freight.shared',{count:forecast.sharedWith})}`:'';
  // Alone on its track and earning less than the track costs to keep: said before the purchase, not after a year of losses.
  const upkeep=forecast.profit>0&&forecast.sharedWith===0&&forecast.trackUpkeep>forecast.profit?` ${translate('flow.quick.freight.upkeep',{upkeep:money(forecast.trackUpkeep)})}`:'';
  return translate(forecast.profit>0?'flow.quick.freight.profit':'flow.quick.freight.loss',{amount:money(Math.abs(forecast.profit))})+shared+upkeep;
}
/** Where a freight train bought at this station earns most among the stations track joins it to; null when there is none. */
export function freightOutlook(state:Readonly<GameState>,network:Pick<RailNetwork,'findPath'|'geometry'>,from:Id<'station'>,consist:Consist):{to:Id<'station'>;forecast:FreightServiceForecast}|null {
  return state.stations.filter(station=>station.id!==from).flatMap(station=>{const forecast=forecastFreightService(state,network,{stops:[from,station.id],consist});return forecast?[{to:station.id,forecast}]:[];})
    .sort((a,b)=>Number(a.forecast.problem!==null)-Number(b.forecast.problem!==null)||b.forecast.profit-a.forecast.profit||a.to.localeCompare(b.to))[0]??null;
}
/** The outlook under the train a player puts together by hand: the best line from here, what it carries and what it earns. */
export function outlookText(state:Readonly<GameState>,outlook:ReturnType<typeof freightOutlook>,stationName:(id:Id<'station'>)=>string,money:(amount:number)=>string):string {
  if(!outlook)return translate('flow.builder.freight.none');
  const {to,forecast}=outlook,starved=starvedLine(state,forecast),result=resultLine(forecast,money)+(starved?` ${starved}`:'');
  return forecast.problem?result:translate('flow.builder.freight.best',{to:stationName(to),flows:forecast.flows.map(flow=>flowLine(state,flow)).join(' · '),result});
}
