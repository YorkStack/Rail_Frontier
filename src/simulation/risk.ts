import {classCap,FORECAST_HORIZON_DAYS,MIN_IMPACT,WARRANTY_DAYS} from '../content/director.js';
import {BADGE,conditionFactor,eventDefinitions,NEGATIVE_TYPES,RISK_REFERENCE} from '../content/events.js';
import {BAND_FLOOR} from '../content/wear.js';
import type {Difficulty} from '../domain/events.js';
import type {Money} from '../domain/model.js';
import {bandChance,leadDays,type RiskCandidate} from './director.js';
import {CHANNEL,textHash,unitHash} from './event-hash.js';
import {fitted,type EventContext} from './event-plans.js';
import type {HazardKind} from './hazard.js';
import {weatherAt,type WeatherKey} from './weather.js';

type Gang=EventContext['gang'];
/** A stretch of track as the director sees it. The game builds these from its state, the harness invents them. */
export interface EdgeSite {
  siteId:string;lineId:string|null;lengthM:number;
  /** Physical exposure X per hazard, before any measure; 0 where the edge has none of it. The badge reads this. */
  exposure:Readonly<Record<HazardKind,number>>;
  /** Factor of the measures in force per hazard: 1 without, 0.5 with one, never below the floor. */
  measure:Readonly<Record<HazardKind,number>>;
  /** Days the player has been able to see the badge: since the edge was built, the save was opened, or a strip lapsed. */
  standingDays:number;
  condition:number;sparse:boolean;
  /** Share of the company's trains that cross it, 0 to 1. */
  share:number;
  /** A steam engine without a spark arrester works over it. */
  sparks:boolean;
  /** What its ground cost to build, the price of an engine that works the line, the gang that would come, and how much of
   * the line's traffic is passengers and mail. */
  siteCost:Money;enginePrice:Money;gang:Gang;passengerShare:number;
  /** Share of a day's revenue on the line that a speed order costs: through all its forest, and over this one bank. */
  orderLoss:{forest:number;fire:number};
  /** What its line really took per day over the last 60 days; absent while that is not known. */
  revenue?:number|undefined;
  /** Its length as a share of its line's; absent where the line's length is not known. */
  lineShare?:number|undefined;
}
export interface TrainSite {siteId:string;lineId:string|null;condition:number;share:number;enginePrice:Money;gang:Gang;reliefDays:number|null;fetchDays:number;passengerShare:number}
export interface RiskInput {
  day:number;difficulty:Difficulty;first:boolean;weather:WeatherKey;edges:readonly EdgeSite[];trains:readonly TrainSite[];
  /** The event seed: the magnitude of the day is a hash of it, so a candidate's cost is known before the roll. */
  seed:number;
  p30:Money;liquid:Money;dayRevenue:Money;
  /** Places one weather event may reach: 3 for a small company, 6 for a medium one, 10 for a large one. */
  maxPlaces?:number;
  /** Places that were hit or warned lately and rest: the weather passes them over. */
  resting?:ReadonlySet<string>;
}

const HAZARD_TYPE={forest:'tree',drift:'snowdrift',flood:'flood',fire:'grassfire'} as const;
const failing=(input:Pick<RiskInput,'trains'>,train:TrainSite):boolean=>train.condition<BAND_FLOOR.worn&&input.trains.length>=eventDefinitions.failed.minTrains;
const breaking=(edge:EdgeSite):boolean=>edge.standingDays>=WARRANTY_DAYS&&(edge.condition<BAND_FLOOR.poor||edge.sparse&&edge.condition<BAND_FLOOR.worn);
/** The company's risk index R and the machine sites whose badge stands today. Cheap: the director asks for it every day.
 * R is where a measure lowers how often anything happens; at a site it only turns the choice away (see `riskCandidates`). */
export function riskSummary(input:Pick<RiskInput,'edges'|'trains'|'difficulty'>):{risk:number;tracked:string[]} {
  if(input.difficulty==='off')return {risk:1,tracked:[]};
  let nature=0,track=0,km=0,stock=0;const tracked:string[]=[];
  for(const edge of input.edges){km+=edge.lengthM/1000;track+=edge.lengthM/1000*conditionFactor(edge.condition);nature+=edge.exposure.forest*edge.measure.forest+edge.exposure.drift*edge.measure.drift+edge.exposure.flood*edge.measure.flood+edge.exposure.fire*edge.measure.fire;if(breaking(edge))tracked.push(`brokenrail|${edge.siteId}`);}
  for(const train of input.trains){stock+=conditionFactor(train.condition);if(failing(input,train))tracked.push(`failed|${train.siteId}`);}
  const reference=RISK_REFERENCE.naturePerKm*km+RISK_REFERENCE.trackPerKm*km+input.trains.length;
  return {risk:reference>0?(nature+RISK_REFERENCE.trackPerKm*track+stock)/reference:1,tracked};
}
/** The context an event of this type would be priced in at this site today. Null where the site is not in the input. */
export function contextAt(input:RiskInput,type:EventContext['type'],siteId:string,severity:1|2|3|4,band:'likely'|'possible',magnitudeU:number):EventContext|null {
  const company={difficulty:input.difficulty,p30:input.p30,liquid:input.liquid,dayRevenue:input.dayRevenue,magnitudeU,trains:Math.max(1,input.trains.length),type,class:severity,strikeChance:bandChance(band)};
  const train=input.trains.find(item=>item.siteId===siteId);
  if(train)return {...company,share:train.share,siteCost:train.enginePrice,enginePrice:train.enginePrice,gang:train.gang,reliefDays:train.reliefDays,sparse:false,fetchDays:train.fetchDays,passengerShare:train.passengerShare,orderLoss:0};
  const edge=input.edges.find(item=>item.siteId===siteId);if(!edge)return null;
  return {...company,share:edge.share,siteCost:edge.siteCost,enginePrice:edge.enginePrice,gang:edge.gang,reliefDays:null,sparse:edge.sparse,fetchDays:0,passengerShare:edge.passengerShare,orderLoss:type==='tree'?edge.orderLoss.forest:type==='grassfire'?edge.orderLoss.fire:0,...(edge.revenue===undefined?{}:{siteRevenue:edge.revenue}),...(edge.lineShare===undefined?{}:{lineShare:edge.lineShare})};
}
/** The context of one weather event that reaches several places: every place needs its gang, the prices add up, and the
 * traffic lost is that of every line one of the places lies on, each line counted once. */
export function combined(base:EventContext,members:readonly EdgeSite[]):EventContext {
  if(members.length<=1)return base;
  const lines=new Map<string,EdgeSite>();for(const member of members)if(!lines.has(member.lineId??member.siteId))lines.set(member.lineId??member.siteId,member);
  const distinct=[...lines.values()],known=distinct.every(member=>member.revenue!==undefined);
  return {...base,places:members.length,siteCost:members.reduce((sum,member)=>sum+member.siteCost,0),share:Math.min(1,distinct.reduce((sum,member)=>sum+member.share,0)),gang:{days:Math.max(...members.map(member=>member.gang.days)),byWorks:members.every(member=>member.gang.byWorks),costFactor:members.reduce((sum,member)=>sum+member.gang.costFactor,0)/members.length},passengerShare:distinct.reduce((sum,member)=>sum+member.passengerShare,0)/distinct.length,orderLoss:Math.max(base.orderLoss,...(base.type==='tree'?distinct.map(member=>member.orderLoss.forest):[])),...(known?{siteRevenue:distinct.reduce((sum,member)=>sum+member.revenue!,0)}:{}),
    // Several slow places on one line add up; on several lines the busiest line's share stands for all.
    ...(members.every(member=>member.lineShare!==undefined)?{lineShare:Math.min(1,Math.max(...distinct.map(line=>members.filter(member=>(member.lineId??member.siteId)===(line.lineId??line.siteId)).reduce((sum,member)=>sum+member.lineShare!,0))))}:{})};
}
/**
 * Candidates for today's roll. The same function feeds the director in the game and in the harness, so a badge on a card
 * and the chance behind it cannot drift apart. For each exposed site the event is priced as it would fall there (fee from
 * the site's price, revenue from its traffic) and admitted only if that lies inside its class: a tree on a quiet branch of
 * a large company is upkeep and no event.
 */
export function riskCandidates(input:RiskInput):RiskCandidate[] {
  const {day,difficulty,first}=input,candidates:RiskCandidate[]=[];if(difficulty==='off')return candidates;
  const weatherOn=new Map<number,ReturnType<typeof weatherAt>>(),weather=(onDay:number)=>{let value=weatherOn.get(onDay);if(!value){value=weatherAt(input.weather,onDay);weatherOn.set(onDay,value);}return value;};
  const magnitudeU=unitHash(input.seed,day,CHANNEL.magnitude);
  // The weather a type needs is looked for from its lead onward, as far as the horizon: the first enabling day is its onset.
  const leads=new Map<string,number>(),enabledLead=(type:typeof NEGATIVE_TYPES[number],lead:number):number=>{const name=`${type}:${lead}`;let found=leads.get(name);if(found===undefined){found=lead;for(let ahead=lead;ahead<=lead+FORECAST_HORIZON_DAYS;ahead++)if(eventDefinitions[type].weather(weather(day+ahead))>0){found=ahead;break;}leads.set(name,found);}return found;};
  const admit=(candidate:Omit<RiskCandidate,'impactMin'|'impactMax'|'context'>):void=>{
    const context=contextAt(input,candidate.type,candidate.siteId,candidate.class,candidate.band,magnitudeU)!;
    // Below three hundredths of a month's profit it is upkeep; above the class it is made milder, or it is not this event.
    const fit=fitted(context,MIN_IMPACT,classCap(difficulty,candidate.class));
    if(fit)candidates.push({...candidate,impactMin:fit.impact,impactMax:fit.impact,context:fit.context});
  };
  // Weather does not pick one stretch. One event of a type covers the places it reaches, up to the number a company of this
  // size may be hit at; the card lists them, the prices add up, and the whole is admitted if it lies inside the class.
  const groups=new Map<string,{type:typeof NEGATIVE_TYPES[number];kind:HazardKind;severity:1|2;lead:number;enabled:number;band:'likely'|'possible';members:EdgeSite[]}>();
  for(const edge of input.edges)for(const kind of ['forest','drift','flood','fire'] as const) {
    const exposed=edge.exposure[kind];if(!(exposed>=BADGE.raised)||edge.standingDays<WARRANTY_DAYS||input.resting?.has(edge.siteId))continue;
    const type=HAZARD_TYPE[kind],definition=eventDefinitions[type],severity:1|2=type==='flood'?2:type==='snowdrift'&&exposed>=2?2:1,lead=enabledLead(type,leadDays(difficulty,severity,first,definition.leadDays)),on=weather(day+lead),enabled=definition.weather(on);
    if(!(enabled>0))continue;
    // Lightning lights a dry bank in any era; otherwise it takes an engine that throws sparks.
    if(kind==='fire'&&!edge.sparks&&on.spell?.kind!=='storm')continue;
    const name=`${type}:${severity}`,group=groups.get(name);if(group)group.members.push(edge);else groups.set(name,{type,kind,severity,lead,enabled,band:definition.band(on),members:[edge]});
  }
  for(const group of groups.values()) {
    const {type,kind,severity}=group,definition=eventDefinitions[type],cap=classCap(difficulty,severity);
    // Which places: a draw per place, weighted by its exposure and turned away by its measures, fixed by seed and day.
    const order=group.members.map(member=>({member,rank:-Math.log(Math.max(1e-12,unitHash(input.seed,day,CHANNEL.site,textHash(`${type}|${member.siteId}`))))/(member.exposure[kind]*member.measure[kind])})).sort((a,b)=>a.rank-b.rank||a.member.siteId.localeCompare(b.member.siteId));
    const places:EdgeSite[]=[];let fit:ReturnType<typeof fitted>=null;
    for(const {member} of order.slice(0,3*(input.maxPlaces??3))) {
      if(places.length>=(input.maxPlaces??3))break;
      const base=contextAt(input,type,(places[0]??member).siteId,severity,group.band,magnitudeU)!,tried=fitted(combined(base,[...places,member]),0,cap);
      if(tried){places.push(member);fit=tried;}
    }
    // Below three hundredths of a month's profit it is upkeep and no event.
    if(!fit||fit.impact<MIN_IMPACT)continue;
    candidates.push({type,category:'nature',class:severity,siteId:places[0]!.siteId,...(places.length>1?{sites:places.map(place=>place.siteId)}:{}),lineId:places[0]!.lineId,hazard:definition.base*group.enabled*Math.min(4,places.reduce((sum,place)=>sum+place.exposure[kind],0)),measure:places.reduce((sum,place)=>sum+place.measure[kind],0)/places.length,badge:true,badgeDays:Math.min(...places.map(place=>place.standingDays)),leadDays:group.lead,band:group.band,closure:definition.closure,impactMin:fit.impact,impactMax:fit.impact,context:fit.context});
  }
  for(const edge of input.edges) {
    // A rail breaks only where the track is in the red band, or in the orange band under sparse upkeep.
    if(breaking(edge)) {
      const definition=eventDefinitions.brokenrail,lead=leadDays(difficulty,1,first,definition.leadDays);
      admit({type:'brokenrail',category:'machine',class:1,siteId:edge.siteId,lineId:edge.lineId,hazard:definition.base*Math.min(4,edge.lengthM/300)*conditionFactor(edge.condition)/2*definition.weather(weather(day+lead)),measure:1,badge:true,leadDays:lead,band:'likely',closure:edge.sparse});
    }
  }
  for(const train of input.trains) {
    if(!failing(input,train))continue;
    const definition=eventDefinitions.failed,lead=leadDays(difficulty,2,first,definition.leadDays),band='likely' as const;
    admit({type:'failed',category:'machine',class:2,siteId:train.siteId,lineId:train.lineId,hazard:definition.base*conditionFactor(train.condition)*(train.condition<BAND_FLOOR.poor?2:1),measure:1,badge:true,leadDays:lead,band,closure:true});
  }
  return candidates;
}
