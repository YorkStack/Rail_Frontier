import {BADGE_DAYS,BAND_CHANCE,BUDGET,COOLDOWN,DIFFICULTY,FIRST_EVENT_LEAD_DAYS,GOOD_FROM_DAY,LIMITS,MEAN_STRIKE,MEAN_FOUND,NO_GOOD_AFTER_S2_DAYS,QUIET,RISK_CLAMP,RISK_EXPONENT,S2_AFTER_FIRST_S1,S2_FROM_DAY,S3_FROM_DAY,STAGE_RATE,WORST,CLASS_LIMITS,type Stage} from '../content/director.js';
import type {Difficulty,DirectorState,EventCategory,EventTypeId,SeverityClass} from '../domain/events.js';
import {CHANNEL,unitHash} from './event-hash.js';
import type {EventContext} from './event-plans.js';

/**
 * The event director: when something happens, how often, and to which site. It invents no events. It is a pure function of
 * its own saved state and a snapshot of the company's risk, so it can be proven on thousands of careers without the game.
 * One roll a day for the whole company decides whether an incident opens; an opened incident is committed with its onset
 * day and its draws, and the player is warned at once. Every number comes from a hash of seed, day and channel.
 */
export interface RiskCandidate {
  type:EventTypeId;category:EventCategory;class:1|2|3|4;siteId:string;lineId:string|null;
  /** Every place the event reaches, the first being `siteId`; absent for a single place. */
  sites?:string[];
  /** Hazard on the onset day: exposure, condition, season, weather and measures multiplied. 0 when the type cannot strike then. */
  hazard:number;
  /** The site's standing risk badge shows raised or high today. */
  badge:boolean;
  /** Days the badge has stood, where the caller knows it (track: since it was built). Left out, the director counts them. */
  badgeDays?:number;
  /** Days between warning and onset for this candidate, difficulty and first-event rule included. */
  leadDays:number;
  /** Factor of the measures in force at the site. It turns the choice away from a protected site and enters nowhere else:
   * the badge and the chance read the exposure, and the company's index R carries what care does to the rate. */
  measure:number;
  /** What the event costs at this site with nobody answering, as a share of P30 (both figures are the same where the
   * caller has priced the site), and the context it was priced in, which the cards then use. */
  impactMin:number;impactMax:number;context?:EventContext;
  band:'likely'|'possible';
  /** The default response shuts track. Without a works only one closure runs at a time. */
  closure:boolean;
}
export interface RiskSnapshot {
  day:number;difficulty:Difficulty;seed:number;
  lines:number;trains:number;earningTrains:number;
  /** The day wear and events were switched on, where that was after the founding: the grace period counts from it. */
  graceFromDay?:number;
  profitPositive:boolean;tutorialDone:boolean;rescuePlan:boolean;missedTwo:boolean;
  /** Operating profit per 30 days over the last 90, in money; only its changes matter here. */
  p30:number;
  /** Company risk index R: standing risk over what an ordinary company of this size carries. */
  risk:number;
  cardOpen:boolean;hasWorks:boolean;
  /** Everything that could strike, with today's hazard. Asked for only on a day when the roll opens. */
  candidates:()=>readonly RiskCandidate[];
  /** Keys (`type|site`) of machine candidates whose badge stands today: the director counts their days. */
  tracked:readonly string[];
  /** Negative events running today. */
  active:readonly {id:string;class:SeverityClass;closure:boolean;endDay:number|null}[];
  /** Scheduled duties ahead with the loss of their default response, so that a flood and the certificates never share a month. */
  duties:readonly {day:number;impact:number}[];
  goodCandidates:readonly {type:EventTypeId;siteId:string;weight:number}[];
}
export interface Commitment {type:EventTypeId;category:EventCategory;class:1|2|3|4;siteId:string;lineId:string|null;warnedDay:number;onsetDay:number;band:'likely'|'possible';strikeU:number;magnitudeU:number;riskU:number;impact:number;closure:boolean;first:boolean;context?:EventContext;sites?:string[]}
export interface Resolution {id:string;struck:boolean}
export interface DirectorOutput {commitment:Commitment|null;good:{type:EventTypeId;siteId:string}|null;quiet:number;openChance:number;veto:'budget'|'limits'|'none'|'lapsed'|null}

export const stageOf=(inGrace:boolean,lines:number,trains:number):Stage=>inGrace?0:trains>12&&lines>=5?3:lines<=2||trains<=4?1:2;
const rules=(difficulty:Difficulty)=>DIFFICULTY[difficulty==='off'?'normal':difficulty];
/** Days between warning and onset: the class's lead, longer on gentle, and at least five days for the first event of a career. */
export const leadDays=(difficulty:Difficulty,severity:1|2|3|4,first:boolean,own=0):number=>Math.max(Math.ceil(Math.max(CLASS_LIMITS[severity].leadDays,own)*rules(difficulty).lead),first?FIRST_EVENT_LEAD_DAYS:0);
/** Whether a committed incident strikes, given the chance the warning named and what the player did about it since. */
export const strikes=(strikeU:number,chance:number):boolean=>strikeU<chance;
export const bandChance=(band:'certain'|'likely'|'possible'):number=>BAND_CHANCE[band];

/** The quiet gate Q: 0 while nothing may open, rising to 1. */
export function quietGate(director:DirectorState,snapshot:RiskSnapshot):number {
  const {day}=snapshot;
  if(director.graceEndedDay===null||!snapshot.profitPositive||snapshot.missedTwo||snapshot.rescuePlan||snapshot.cardOpen)return 0;
  let gate=1;
  for(const onset of director.onsets) {
    if(onset.struck!==true||onset.day>day)continue;
    const since=day-onset.day;
    if(onset.class>=3&&since<rules(snapshot.difficulty).quietAfterS3)return 0;
    if(onset.class===2&&since<QUIET.afterS2)return 0;
    if(since<QUIET.refractoryDays)return 0;
    if(since<QUIET.rampUntilDay&&QUIET.rampUntilDay>QUIET.refractoryDays)gate=Math.min(gate,(since-QUIET.refractoryDays)/(QUIET.rampUntilDay-QUIET.refractoryDays));
  }
  return gate;
}

const key=(candidate:Pick<RiskCandidate,'type'|'siteId'>):string=>`${candidate.type}|${candidate.siteId}`;
/** The soft part of the type cooldown: 0 during the hard days after the type was last warned or struck, rising to 1. */
function typeRamp(director:DirectorState,candidate:RiskCandidate,day:number):number {
  const last=director.typeDay[candidate.type];if(last===undefined)return 1;
  const since=day-last;return since<COOLDOWN.typeHardDays?0:Math.min(1,(since-COOLDOWN.typeHardDays)/COOLDOWN.typeSoftDays);
}
function cooldown(director:DirectorState,candidate:RiskCandidate,day:number,choice:{types:number;categories:number;last:DirectorState['onsets'][number]|undefined}):number {
  let weight=typeRamp(director,candidate,day);if(weight<=0)return 0;
  // The same type again, counted over warnings and over struck events alike: never within 180 days, never while today
  // offers another type, and never a third time running for a company that has ever had a second type to meet.
  if(director.lastType===candidate.type||director.struckType===candidate.type) {
    const last=director.typeDay[candidate.type];
    if(last!==undefined&&day-last<COOLDOWN.repeatDays||choice.types>1)return 0;
    if(Math.max(director.lastType===candidate.type?director.typeRun??1:0,director.struckType===candidate.type?director.struckRun??1:0)>=2&&director.otherTypeDay!==undefined)return 0;
  }
  for(const place of candidate.sites??[candidate.siteId]){const site=director.siteDay[place];if(site!==undefined&&day-site<COOLDOWN.siteDays)return 0;}
  const {last}=choice;
  if(director.lastCategories.length===2&&director.lastCategories.every(category=>category===candidate.category)&&choice.categories>1)return 0;
  if(last&&last.category===candidate.category){const since=day-last.day;if(since<COOLDOWN.categorySoftDays)weight*=COOLDOWN.categorySoft+(1-COOLDOWN.categorySoft)*since/COOLDOWN.categorySoftDays;}
  // Two technical incidents are at least 90 days apart (`SELECTION.md` 4.5).
  if(candidate.category==='machine'&&director.onsets.some(onset=>onset.category==='machine'&&onset.struck!==false&&Math.abs(day+candidate.leadDays-onset.day)<COOLDOWN.machineDays))return 0;
  if(candidate.lineId!==null){const line=director.lineDay[candidate.lineId];if(line!==undefined&&day-line<COOLDOWN.lineDays)weight*=COOLDOWN.lineFactor;}
  return weight;
}
/** The hard limits of `DIRECTOR.md` 2.7 for an onset on the candidate's day. Pending incidents count as if they will strike. */
function withinLimits(director:DirectorState,snapshot:RiskSnapshot,candidate:RiskCandidate,onsetDay:number,impact:number,stage:Stage):boolean {
  const near=director.onsets.filter(onset=>onset.struck!==false&&Math.abs(onset.day-onsetDay)<LIMITS.windowDays);
  if(near.some(onset=>Math.abs(onset.day-onsetDay)<LIMITS.minGapDays))return false;
  // Two in sixty days, never three; the second must be minor and, where there is more than one line, on another line.
  if(near.length>=LIMITS.perWindow||near.some(a=>near.some(b=>a!==b&&Math.abs(a.day-b.day)<LIMITS.windowDays)))return false;
  if(near.length===1&&(candidate.class!==1||near[0]!.class!==1&&near[0]!.day>onsetDay||snapshot.lines>1&&candidate.lineId!==null&&near[0]!.lineId===candidate.lineId))return false;
  if(candidate.class>=2&&director.onsets.some(onset=>onset.struck!==false&&onset.class>=2&&Math.abs(onset.day-onsetDay)<LIMITS.s2GapDays))return false;
  // Running and pending events on the onset day: two at most, one of class 2 or higher, and one closure without a works.
  const running=[...snapshot.active.filter(item=>item.endDay===null||item.endDay>onsetDay),...director.onsets.filter(onset=>onset.struck===null).map(onset=>({id:onset.id,class:onset.class,closure:true,endDay:null}))];
  if(running.length>=LIMITS.maxActive||candidate.class>=2&&running.some(item=>item.class>=2)||candidate.closure&&!snapshot.hasWorks&&running.some(item=>item.closure))return false;
  // Worst thirty days and worst year, duties included.
  const loss=(days:number)=>director.onsets.reduce((sum,onset)=>sum+(onset.struck!==false&&Math.abs(onset.day-onsetDay)<days?onset.impact:0),0)+snapshot.duties.reduce((sum,duty)=>sum+(Math.abs(duty.day-onsetDay)<days?duty.impact:0),0);
  // The 30-day limit is held with a tenth to spare: a speed order ahead of a warning that comes to nothing costs a little
  // and is not in this sum, and a player's own choice may cost more than the default the impact was priced on.
  return loss(30)+impact<=WORST[stage].days30*LIMITS.worstMargin+1e-9&&loss(360)+impact<=WORST[stage].year+1e-9;
}

/** One day of the director. Mutates and returns nothing of the game: `director` is changed in place, the output says what
 * was committed today. `due` are the incidents whose onset day this is, with whether they strike. */
export function stepDirector(director:DirectorState,snapshot:RiskSnapshot,due:readonly Resolution[]=[]):DirectorOutput {
  const {day,difficulty,seed}=snapshot,output:DirectorOutput={commitment:null,good:null,quiet:0,openChance:0,veto:null};
  // 1. Strikes that are due.
  for(const resolution of due) {
    const onset=director.onsets.find(item=>item.id===resolution.id);if(!onset||onset.struck!==null)continue;
    const sites=onset.sites??[onset.siteId];
    // A warning that came to nothing still happened to the player: its places rest for 60 days.
    if(!resolution.struck){for(const site of sites)director.siteDay[site]=Math.max(director.siteDay[site]??0,day-COOLDOWN.siteDays+COOLDOWN.falseAlarmSiteDays,0);director.onsets=director.onsets.filter(item=>item!==onset);director.counters.falseAlarms++;continue;}
    // Every place a storm hit is marked, not only the first.
    onset.struck=true;director.budget=Math.max(0,director.budget-onset.impact);director.typeDay[onset.type]=day;for(const site of sites)director.siteDay[site]=day;if(onset.lineId!==null)director.lineDay[onset.lineId]=day;
    director.lastCategories=[...director.lastCategories,onset.category].slice(-2);director.counters.struck++;director.struckRun=director.struckType===onset.type?(director.struckRun??1)+1:1;director.struckType=onset.type;if(onset.class===1)director.firstS1Day??=day;
  }
  director.onsets=director.onsets.filter(onset=>onset.day>day-400);
  for(const [site,last] of Object.entries(director.siteDay))if(day-last>COOLDOWN.siteDays)delete director.siteDay[site];
  for(const [line,last] of Object.entries(director.lineDay))if(day-last>COOLDOWN.lineDays)delete director.lineDay[line];
  // Standing badges: a site whose risk rose yesterday is not eligible today.
  const badges:Record<string,number>={};for(const name of snapshot.tracked)badges[name]=Math.min(400,(director.badgeDays[name]??0)+1);
  director.badgeDays=badges;
  if(difficulty==='off')return output;
  const terms=rules(difficulty);
  // 2. Grace: all conditions must hold to leave it, and a company that falls below two earning trains re-enters it.
  if(director.graceEndedDay===null){if(day>=(snapshot.graceFromDay??0)+terms.graceDays&&snapshot.earningTrains>=2&&snapshot.profitPositive&&snapshot.tutorialDone&&!snapshot.rescuePlan){director.graceEndedDay=day;director.budget=BUDGET.opening;}}
  else if(snapshot.earningTrains<2)director.graceEndedDay=null;
  const inGrace=director.graceEndedDay===null,stage=stageOf(inGrace,snapshot.lines,snapshot.trains);
  // 3. The trouble budget is a ceiling, never a trigger.
  if(!inGrace)director.budget=Math.min(BUDGET.ceiling[stage],director.budget+terms.beta*12/360);
  // The budget is counted in P30, so it follows the company; a fall of more than 30 % within 90 days cuts it in proportion.
  if(director.p30Marks.length===0||day-director.p30Marks.at(-1)!.day>=30)director.p30Marks=[...director.p30Marks,{day,p30:snapshot.p30}].slice(-4);
  {const old=director.p30Marks.find(mark=>day-mark.day>=60&&day-mark.day<=120);if(old&&old.p30>0&&snapshot.p30<old.p30*.7){director.budget*=Math.max(0,snapshot.p30)/old.p30;director.p30Marks=[{day,p30:snapshot.p30}];}}
  // 4. Good events have their own roll and ignore budget and quiet gate.
  if(!snapshot.cardOpen&&snapshot.goodCandidates.length>0&&day>=GOOD_FROM_DAY&&!director.onsets.some(onset=>onset.struck===true&&onset.class>=2&&day-onset.day>=0&&day-onset.day<NO_GOOD_AFTER_S2_DAYS)&&unitHash(seed,day,CHANNEL.good)<1-Math.exp(-STAGE_RATE[stage].good/360)) {
    const list=[...snapshot.goodCandidates].sort((a,b)=>a.type.localeCompare(b.type)||a.siteId.localeCompare(b.siteId)),total=list.reduce((sum,item)=>sum+item.weight,0);let pick=unitHash(seed,day,CHANNEL.goodSite)*total;
    for(const item of list){pick-=item.weight;if(pick<0){output.good={type:item.type,siteId:item.siteId};director.lastGoodDay=day;director.goodDay[item.type]=day;director.counters.good++;break;}}
  }
  // 5. One roll for the whole company.
  const quiet=quietGate(director,snapshot);output.quiet=quiet;
  const rate=STAGE_RATE[stage].negative/360/MEAN_STRIKE/MEAN_FOUND*Math.max(RISK_CLAMP[0],Math.min(RISK_CLAMP[1],Math.pow(Math.max(0,snapshot.risk),RISK_EXPONENT)))*quiet*terms.rate;
  output.openChance=1-Math.exp(-rate);
  if(!(unitHash(seed,day,CHANNEL.open)<output.openChance))return output;
  director.counters.rolls++;
  const first=!director.firstNegativeSeen,magnitudeU=unitHash(seed,day,CHANNEL.magnitude),afterS3=director.onsets.some(onset=>onset.struck===true&&onset.class>=3&&day-onset.day<QUIET.s1OnlyAfterS3);
  const possible=snapshot.candidates().filter(candidate=>{
    if(!(candidate.hazard>0)||!candidate.badge||(candidate.badgeDays??director.badgeDays[key(candidate)]??0)<BADGE_DAYS||terms.cap[candidate.class]<=0)return false;
    if(candidate.class>=2&&(first||afterS3||day<S2_FROM_DAY||director.firstS1Day===null||day-director.firstS1Day<S2_AFTER_FIRST_S1))return false;
    if(candidate.class>=3&&(stage<terms.s3FromStage||day<S3_FROM_DAY))return false;
    return candidate.class<4||stage===3;
  });
  // Where today offers only one type or one category, the repeat rules cannot be kept without ending events for good.
  const choice={types:new Set(possible.map(candidate=>candidate.type)).size,categories:new Set(possible.map(candidate=>candidate.category)).size,last:director.onsets.filter(onset=>onset.struck===true&&onset.day<=day).at(-1)};
  if(choice.types>1||possible.some(candidate=>candidate.type!==(director.struckType??director.lastType??candidate.type)))director.otherTypeDay=day;
  const eligible=possible.map(candidate=>({candidate,weight:candidate.hazard*candidate.measure*cooldown(director,candidate,day,choice),impact:candidate.impactMin+magnitudeU*(candidate.impactMax-candidate.impactMin)})).filter(item=>item.weight>0);
  if(eligible.length===0){director.counters.vetoNoCandidate++;output.veto='none';return output;}
  const lawful=eligible.filter(item=>withinLimits(director,snapshot,item.candidate,day+item.candidate.leadDays,item.impact,stage));
  if(lawful.length===0){director.counters.vetoLimits++;output.veto='limits';return output;}
  const affordable=lawful.filter(item=>item.impact<=director.budget+1e-9);
  if(affordable.length===0){director.counters.vetoBudget++;output.veto='budget';return output;}
  affordable.sort((a,b)=>a.candidate.type.localeCompare(b.candidate.type)||a.candidate.siteId.localeCompare(b.candidate.siteId));
  let pick=unitHash(seed,day,CHANNEL.candidate)*affordable.reduce((sum,item)=>sum+item.weight,0),chosen=affordable.at(-1)!;
  for(const item of affordable){pick-=item.weight;if(pick<0){chosen=item;break;}}
  const {candidate}=chosen;
  // A hazard below 1 is a chance: a short stretch of forest under an ordinary gale does not always lose a tree. This is
  // what lets a base rate lower a type's share; relative weights alone only matter when two types compete on one day.
  // The ramp after a type's cooldown thins it here too: where a type is the day's only candidate, its weight alone decides nothing.
  const repeat=(director.lastType===candidate.type||director.struckType===candidate.type)&&director.otherTypeDay!==undefined?COOLDOWN.repeatChance:1;
  if(!(unitHash(seed,day,CHANNEL.site)<candidate.hazard*typeRamp(director,candidate,day)*repeat)){director.counters.lapsed++;output.veto='lapsed';return output;}
  const onsetDay=day+candidate.leadDays;
  output.commitment={type:candidate.type,category:candidate.category,class:candidate.class,siteId:candidate.siteId,lineId:candidate.lineId,warnedDay:day,onsetDay,band:candidate.band,strikeU:unitHash(seed,onsetDay,CHANNEL.strike),magnitudeU,riskU:unitHash(seed,day,CHANNEL.risk),impact:chosen.impact,closure:candidate.closure,first,...(candidate.context?{context:candidate.context}:{}),...(candidate.sites?{sites:candidate.sites}:{})};
  // To the player the warning is the event: it is the last type from now on, struck or not.
  director.typeRun=director.lastType===candidate.type?(director.typeRun??1)+1:1;director.lastType=candidate.type;director.typeDay[candidate.type]=day;
  director.firstNegativeSeen=true;director.counters.opened++;
  return output;
}
/** Remember a commitment under the ID its record got. Kept apart from `stepDirector` so the caller names the record. */
export function rememberCommitment(director:DirectorState,id:string,commitment:Commitment,sites:readonly string[]=commitment.sites??[commitment.siteId]):void {
  director.onsets=[...director.onsets,{...(sites.length>1?{sites:[...sites]}:{}),id,day:commitment.onsetDay,class:commitment.class,type:commitment.type,category:commitment.category,lineId:commitment.lineId,struck:null,impact:commitment.impact,siteId:commitment.siteId}].sort((a,b)=>a.day-b.day||a.id.localeCompare(b.id));
}
