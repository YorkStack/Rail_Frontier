import {classCap,FORECAST_HORIZON_DAYS,MIN_IMPACT,WARRANTY_DAYS} from '../content/director.js';
import {BADGE,conditionFactor,eventDefinitions,NEGATIVE_TYPES,RISK_REFERENCE} from '../content/events.js';
import {BAND_FLOOR} from '../content/wear.js';
import type {Difficulty} from '../domain/events.js';
import type {Money} from '../domain/model.js';
import {bandChance,leadDays,type RiskCandidate} from './director.js';
import {CHANNEL,unitHash} from './event-hash.js';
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
}
export interface TrainSite {siteId:string;lineId:string|null;condition:number;share:number;enginePrice:Money;gang:Gang;reliefDays:number|null;fetchDays:number;passengerShare:number}
export interface RiskInput {
  day:number;difficulty:Difficulty;first:boolean;weather:WeatherKey;edges:readonly EdgeSite[];trains:readonly TrainSite[];
  /** The event seed: the magnitude of the day is a hash of it, so a candidate's cost is known before the roll. */
  seed:number;
  p30:Money;liquid:Money;dayRevenue:Money;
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
  return {...company,share:edge.share,siteCost:edge.siteCost,enginePrice:edge.enginePrice,gang:edge.gang,reliefDays:null,sparse:edge.sparse,fetchDays:0,passengerShare:edge.passengerShare,orderLoss:type==='tree'?edge.orderLoss.forest:type==='grassfire'?edge.orderLoss.fire:0};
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
  for(const edge of input.edges) {
    for(const kind of ['forest','drift','flood','fire'] as const) {
      const exposed=edge.exposure[kind];if(!(exposed>0)||edge.standingDays<WARRANTY_DAYS)continue;
      const type=HAZARD_TYPE[kind],definition=eventDefinitions[type],severity:1|2=type==='flood'?2:type==='snowdrift'&&exposed>=2?2:1,lead=enabledLead(type,leadDays(difficulty,severity,first,definition.leadDays)),on=weather(day+lead),enabled=definition.weather(on);
      if(!(enabled>0))continue;
      // Lightning lights a dry bank in any era; otherwise it takes an engine that throws sparks.
      if(kind==='fire'&&!edge.sparks&&on.spell?.kind!=='storm')continue;
      const band=definition.band(on);
      admit({type,category:'nature',class:severity,siteId:edge.siteId,lineId:edge.lineId,hazard:definition.base*exposed*enabled,measure:edge.measure[kind],badge:exposed>=BADGE.raised,badgeDays:edge.standingDays,leadDays:lead,band,closure:definition.closure});
    }
    // A rail breaks only where the track is in the red band, or in the orange band under sparse upkeep.
    if(breaking(edge)) {
      const definition=eventDefinitions.brokenrail,lead=leadDays(difficulty,1,first,definition.leadDays);
      admit({type:'brokenrail',category:'machine',class:1,siteId:edge.siteId,lineId:edge.lineId,hazard:definition.base*Math.min(4,edge.lengthM/300)*conditionFactor(edge.condition)/2*definition.weather(weather(day+lead)),measure:1,badge:true,leadDays:lead,band:'likely',closure:edge.sparse});
    }
  }
  for(const train of input.trains) {
    if(!failing(input,train))continue;
    const definition=eventDefinitions.failed,lead=leadDays(difficulty,2,first,definition.leadDays),band=train.condition<BAND_FLOOR.poor?'likely' as const:'possible' as const;
    admit({type:'failed',category:'machine',class:2,siteId:train.siteId,lineId:train.lineId,hazard:definition.base*conditionFactor(train.condition)*(train.condition<BAND_FLOOR.poor?2:1),measure:1,badge:true,leadDays:lead,band,closure:true});
  }
  return candidates;
}
