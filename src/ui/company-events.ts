import type {GameState,Id,Money} from '../domain/model.js';
import {calendarOf,currentYear,dayOfYear,elapsedDays,MONTHS_PER_YEAR} from '../simulation/calendar.js';
import {companyReport} from '../simulation/accounting.js';
import {stationInternalEdges} from '../rail/station-layout.js';

/** What of a company two looks apart are compared by: the calendar year and the number of goals reached. */
export interface EventMark {year:number;completed:number}
export const eventMark=(state:Readonly<GameState>):EventMark=>({year:currentYear(state),completed:state.operations.completedObjectives.length});

export type CompanyEvent={kind:'all-goals'}|{kind:'year-end';year:number};
/**
 * Moments the game marks with a card of their own: the last goal of the charter, and the turn of a year.
 * A loaded save starts with its own mark, so nothing is announced twice. Several years slept through give
 * the last one only.
 */
export function companyEvents(before:EventMark,after:EventMark,goals:number):CompanyEvent[] {
  const events:CompanyEvent[]=[];
  if(after.year>before.year)events.push({kind:'year-end',year:after.year-1});
  if(goals>0&&before.completed<goals&&after.completed>=goals)events.push({kind:'all-goals'});
  return events;
}

export interface YearReport {
  year:number;revenue:Money;operatingCost:Money;
  /** Revenue less operating cost: what the railway itself earned, before building and buying. */
  result:Money;
  /** Track, stations and vehicles bought in that year. */
  invested:Money;
}
/** One calendar year of the company, from the monthly accounts. */
export function yearReport(state:Pick<GameState,'operations'|'startingYear'|'daysPerYear'>,year:number):YearReport {
  const first=(year-state.startingYear)*MONTHS_PER_YEAR;let revenue=0,operatingCost=0,invested=0;
  for(const account of state.operations.monthlyAccounts)if(account.month>=first&&account.month<first+MONTHS_PER_YEAR){revenue+=account.revenue;operatingCost+=account.operatingCost;invested+=account.capitalCost;}
  return {year,revenue,operatingCost,result:revenue-operatingCost,invested};
}
/** Every finished year, oldest first, and the running one last. */
export function yearReports(state:Readonly<GameState>):YearReport[] {
  return Array.from({length:currentYear(state)-state.startingYear+1},(_,index)=>yearReport(state,state.startingYear+index));
}

export interface CompanySummary {
  days:number;year:number;dayOfYear:number;daysPerYear:number;
  stations:number;trains:number;trackKm:number;
  passengers:number;freight:number;
  cash:Money;companyValue:Money;revenue:Money;operatingResult:Money;
}
const FREIGHT=['timber','lumber','coal','ore','steel','oil','materials'] as const;
/** The company in a handful of figures, for the card that marks the end of the charter. */
export function companySummary(state:Readonly<GameState>):CompanySummary {
  const internal=new Set<Id<'edge'>>(state.stations.flatMap(station=>[...stationInternalEdges(station)])),report=companyReport(state);
  const chord=(edge:GameState['railway']['edges'][number])=>{const c=edge.curve;return (Math.hypot(c.p3.x-c.p0.x,c.p3.z-c.p0.z)+Math.hypot(c.p1.x-c.p0.x,c.p1.z-c.p0.z)+Math.hypot(c.p2.x-c.p1.x,c.p2.z-c.p1.z)+Math.hypot(c.p3.x-c.p2.x,c.p3.z-c.p2.z))/2;};
  return {days:elapsedDays(state),year:currentYear(state),dayOfYear:dayOfYear(state),daysPerYear:calendarOf(state).daysPerYear,
    stations:state.stations.filter(station=>station.layout.kind!=='works-siding').length,trains:state.trains.length,
    trackKm:state.railway.edges.filter(edge=>!internal.has(edge.id)).reduce((sum,edge)=>sum+chord(edge),0)/1000,
    passengers:state.operations.delivered.passengers,freight:FREIGHT.reduce((sum,kind)=>sum+(state.operations.delivered[kind]??0),0),
    cash:state.company.cash,companyValue:report.companyValue,revenue:report.revenue,operatingResult:report.revenue-report.operatingCost};
}

export type NextOffer={kind:'town';townId:Id<'town'>;name:string}|{kind:'freight'}|{kind:'region'};
/** What a finished charter leaves to do, besides the adviser's tip: a town without a station, freight never carried, another region. */
export function nextOffers(state:Readonly<GameState>):NextOffer[] {
  const offers:NextOffer[]=[],open=state.towns.find(town=>!state.stations.some(station=>station.townId===town.id));
  if(open)offers.push({kind:'town',townId:open.id,name:open.name});
  if(state.industries.length&&FREIGHT.every(kind=>(state.operations.delivered[kind]??0)===0))offers.push({kind:'freight'});
  offers.push({kind:'region'});
  return offers;
}

/** The sentence that offers another region names the other two, never the one the player is in. */
export const regionOfferKey=(state:Pick<GameState,'world'>):string=>`event.offer.region.${state.world.biomeId==='rhine'||state.world.biomeId==='tyne'?state.world.biomeId:'norway'}`;
