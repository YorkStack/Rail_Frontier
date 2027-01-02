import {classCap,FORECAST_HORIZON_DAYS,MIN_IMPACT,WARRANTY_DAYS,DIFFICULTY} from '../content/director.js';
import {BADGE,conditionFactor,eventDefinitions,NEGATIVE_TYPES,RISK_REFERENCE} from '../content/events.js';
import {BAND_FLOOR} from '../content/wear.js';
import type {Difficulty} from '../domain/events.js';
import {leadDays,type RiskCandidate} from './director.js';
import type {HazardKind} from './hazard.js';
import {weatherAt,type WeatherKey} from './weather.js';

/** A stretch of track as the director sees it. The game builds these from its state, the harness invents them. */
export interface EdgeSite {
  siteId:string;lineId:string|null;lengthM:number;
  /** Exposure X times measures M per hazard; 0 where the edge has none of it. */
  standing:Readonly<Record<HazardKind,number>>;
  /** Days since the edge was built or its risk last changed. */
  standingDays:number;
  condition:number;sparse:boolean;
  /** Share of the company's trains that cross it, 0 to 1. */
  share:number;
  /** A steam engine without a spark arrester works over it. */
  sparks:boolean;
}
export interface TrainSite {siteId:string;lineId:string|null;condition:number;share:number;
  /** Where the track it runs on is the company's only line, a failure shuts everything. */
  edgeSiteId?:string}
export interface RiskInput {day:number;difficulty:Difficulty;first:boolean;weather:WeatherKey;edges:readonly EdgeSite[];trains:readonly TrainSite[]}

const HAZARD_TYPE={forest:'tree',drift:'snowdrift',flood:'flood',fire:'grassfire'} as const;
const failing=(input:Pick<RiskInput,'trains'>,train:TrainSite):boolean=>train.condition<BAND_FLOOR.worn&&input.trains.length>=eventDefinitions.failed.minTrains;
const breaking=(edge:EdgeSite):boolean=>edge.standingDays>=WARRANTY_DAYS&&(edge.condition<BAND_FLOOR.poor||edge.sparse&&edge.condition<BAND_FLOOR.worn);
/** The company's risk index R and the machine sites whose badge stands today. Cheap: the director asks for it every day. */
export function riskSummary(input:Pick<RiskInput,'edges'|'trains'|'difficulty'>):{risk:number;tracked:string[]} {
  if(input.difficulty==='off')return {risk:1,tracked:[]};
  let nature=0,track=0,km=0,stock=0;const tracked:string[]=[];
  for(const edge of input.edges){km+=edge.lengthM/1000;track+=edge.lengthM/1000*conditionFactor(edge.condition);nature+=edge.standing.forest+edge.standing.drift+edge.standing.flood+edge.standing.fire;if(breaking(edge))tracked.push(`brokenrail|${edge.siteId}`);}
  for(const train of input.trains){stock+=conditionFactor(train.condition);if(failing(input,train))tracked.push(`failed|${train.siteId}`);}
  const reference=RISK_REFERENCE.naturePerKm*km+RISK_REFERENCE.trackPerKm*km+input.trains.length;
  return {risk:reference>0?(nature+RISK_REFERENCE.trackPerKm*track+stock)/reference:1,tracked};
}
/** Candidates for today's roll. The same function feeds the director in the game and in the
 * harness, so a badge on a card and the chance behind it cannot drift apart. */
export function riskCandidates(input:RiskInput):RiskCandidate[] {
  const {day,difficulty,first}=input,candidates:RiskCandidate[]=[];if(difficulty==='off')return candidates;
  const scale=(severity:1|2|3|4)=>classCap(difficulty,severity)/DIFFICULTY.normal.cap[severity],weatherOn=new Map<number,ReturnType<typeof weatherAt>>(),weather=(onDay:number)=>{let value=weatherOn.get(onDay);if(!value){value=weatherAt(input.weather,onDay);weatherOn.set(onDay,value);}return value;};
  const sized=(type:typeof NEGATIVE_TYPES[number],severity:1|2,_share:number)=>{const definition=eventDefinitions[type],factor=scale(severity),impactMin=Math.max(MIN_IMPACT,definition.impact[0]*factor);return {impactMin,impactMax:Math.max(impactMin,Math.min(classCap(difficulty,severity),definition.impact[1]*factor))};};
  // The weather a type needs is looked for from its lead onward, as far as the horizon: the first enabling day is its onset.
  const leads=new Map<string,number>(),enabledLead=(type:typeof NEGATIVE_TYPES[number],lead:number):number=>{const name=`${type}:${lead}`;let found=leads.get(name);if(found===undefined){found=lead;for(let ahead=lead;ahead<=lead+FORECAST_HORIZON_DAYS;ahead++)if(eventDefinitions[type].weather(weather(day+ahead))>0){found=ahead;break;}leads.set(name,found);}return found;};
  for(const edge of input.edges) {
    for(const kind of ['forest','drift','flood','fire'] as const) {
      const standing=edge.standing[kind];if(!(standing>0)||edge.standingDays<WARRANTY_DAYS)continue;
      const type=HAZARD_TYPE[kind],definition=eventDefinitions[type],severity:1|2=type==='flood'?2:type==='snowdrift'&&standing>=2?2:1,lead=enabledLead(type,leadDays(difficulty,severity,first,definition.leadDays)),on=weather(day+lead);
      // Lightning lights a dry bank in any era; otherwise it takes an engine that throws sparks.
      const cause=kind!=='fire'||edge.sparks?1:on.spell?.kind==='storm'?1:0;
      candidates.push({type,category:'nature',class:severity,siteId:edge.siteId,lineId:edge.lineId,hazard:definition.base*standing*definition.weather(on)*cause,badge:standing>=BADGE.raised,badgeDays:edge.standingDays,leadDays:lead,...sized(type,severity,edge.share),band:definition.band,closure:definition.closure});
    }
    // A rail breaks only where the track is in the red band, or in the orange band under sparse upkeep.
    if(breaking(edge)) {
      const definition=eventDefinitions.brokenrail,lead=leadDays(difficulty,1,first,definition.leadDays);
      candidates.push({type:'brokenrail',category:'machine',class:1,siteId:edge.siteId,lineId:edge.lineId,hazard:definition.base*Math.min(4,edge.lengthM/300)*conditionFactor(edge.condition)/2*definition.weather(weather(day+lead)),badge:true,leadDays:lead,...sized('brokenrail',1,edge.share),band:definition.band,closure:edge.sparse});
    }
  }
  for(const train of input.trains) {
    if(!failing(input,train))continue;
    const definition=eventDefinitions.failed,lead=leadDays(difficulty,2,first,definition.leadDays);
    candidates.push({type:'failed',category:'machine',class:2,siteId:train.siteId,lineId:train.lineId,hazard:definition.base*conditionFactor(train.condition)*(train.condition<BAND_FLOOR.poor?2:1),badge:true,leadDays:lead,...sized('failed',2,train.share),band:definition.band,closure:true});
  }
  return candidates;
}
