/**
 * Layer A of the proof in `docs/studio/events/DIRECTOR.md` 5.1: seeded careers for the event director alone, without the
 * renderer or the train simulation. A career is a company of a given size whose track, trains and weather are invented from
 * the seed; the director, the risk model, the weather and the event plans are the game's own code.
 */
import {DIFFICULTY,type Stage} from '../../src/content/director.js';
import {eventDefinitions} from '../../src/content/events.js';
import {BOILER_EXTENSION_YEARS,BOILER_TERM_YEARS} from '../../src/content/wear.js';
import {emptyDirector,type Difficulty,type DirectorState,type EventCategory,type EventTypeId,type SeverityClass} from '../../src/domain/events.js';
import {bandChance,leadDays,rememberCommitment,stageOf,stepDirector,strikes,type Commitment,type RiskSnapshot} from '../../src/simulation/director.js';
import {unitHash} from '../../src/simulation/event-hash.js';
import {courses,decisionCourses,defaultCourse,lostRevenue,preLoss,riskLoss,shutDays,type Course,type EventContext} from '../../src/simulation/event-plans.js';
import {riskCandidates,riskSummary,type EdgeSite,type TrainSite} from '../../src/simulation/risk.js';
import type {WeatherKey} from '../../src/simulation/weather.js';

export type CompanySize='small'|'medium'|'large'|'growing';
export type Bot='absent'|'prudent';
export interface CareerOptions {seed:number;size:CompanySize;bot:Bot;years:number;difficulty:Difficulty;daysPerYear?:360|60;
  /** Serialise and parse the whole career state every so many days, as a save and a reload would. */
  reloadEvery?:number}
export interface CareerEvent {
  id:string;type:EventTypeId;category:EventCategory;class:number;siteId:string;lineId:string|null;warnedDay:number;onsetDay:number;endDay:number;
  struck:boolean;first:boolean;stage:Stage;badgeDays:number;leadRequired:number;
  /** Planned impact and booked loss, as shares of P30. */
  impact:number;loss:number;
  choice:string;best:string;
  /** Best against worst course, as a share of the impact and of P30. */
  margin:number;marginP30:number;
  share:number;shutDays:number;closure:boolean;lines:number;
}
export interface CareerResult {options:CareerOptions;events:CareerEvent[];good:{day:number;type:EventTypeId}[];duties:{day:number;impact:number}[];
  counters:DirectorState['counters'];graceEndedDay:number|null;days:number;maxActive:number;stageDays:Record<Stage,number>;violations:string[]}

const REGIONS=['norwegian-fjords','middle-rhine','tyne-wear-coast'] as const;
const SHAPE={small:{lines:1,trains:2,p30:7_000_000,traffic:.03},medium:{lines:4,trains:10,p30:40_000_000,traffic:.06},large:{lines:10,trains:30,p30:150_000_000,traffic:.08}} as const;
const EDGES_PER_LINE=20,EDGE_M=400,EDGE_COST=7_000_000,ENGINE_PRICE=12_000_000;
type Mutable<T>={-readonly [K in keyof T]:T[K]};
interface ModelEdge {line:number;exposure:{forest:number;drift:number;flood:number;fire:number};measures:{forest:number;drift:number;flood:number;fire:number};
  /** The site as the risk model reads it, kept up to date in place. */
  site:Mutable<EdgeSite>&{standing:{forest:number;drift:number;flood:number;fire:number}}}
interface ModelTrain {line:number;certifiedUntilDay:number;site:Mutable<TrainSite>}
interface Running {id:string;class:SeverityClass;closure:boolean;endDay:number}
interface Pending {id:string;commitment:Commitment;course:Course|null;badgeDays:number;stage:Stage}
interface Model {day:number;director:DirectorState;edges:ModelEdge[];trains:ModelTrain[];running:Running[];pending:Pending[];cardOpenDay:number;nextId:number;lines:number}

const draw=(seed:number,a:number,b:number):number=>unitHash(seed,a,90,b);
function addLine(model:Model,seed:number,region:string,line:number,day:number):void {
  const share={forest:region==='norwegian-fjords'?.45:.3,drift:region==='norwegian-fjords'?.2:region==='tyne-wear-coast'?.1:.04,flood:region==='middle-rhine'?.2:.1,fire:region==='middle-rhine'?.35:.25};
  for(let index=0;index<EDGES_PER_LINE;index++){const at=line*1000+index,pick=(kind:keyof typeof share,channel:number)=>draw(seed,at,channel)<share[kind]?.3+draw(seed,at,channel+1)*2.2:0;
    const exposure={forest:pick('forest',0),drift:pick('drift',2),flood:pick('flood',4),fire:pick('fire',6)};
    model.edges.push({line,exposure,measures:{forest:1,drift:1,flood:1,fire:1},site:{siteId:`edge:${at+1}`,lineId:`route:${line+1}`,lengthM:EDGE_M,standing:{...exposure},standingDays:0,condition:1,sparse:false,share:1,sparks:true}});}
  void day;
}
function addTrain(model:Model,line:number,day:number,daysPerYear:number):void {model.trains.push({line,certifiedUntilDay:day+BOILER_TERM_YEARS*daysPerYear,site:{siteId:`train:${model.trains.length+1}`,lineId:`route:${line+1}`,condition:1,share:1}});}
/** The growing company follows the build order of a beginner and crosses all stages. */
const growth=(year:number)=>year<2?{lines:1,trains:2}:year<4?{lines:2,trains:4}:year<7?{lines:4,trains:8}:year<11?{lines:6,trains:14}:{lines:8,trains:20};

export function runCareer(options:CareerOptions):CareerResult {
  const {seed,size,bot,years,difficulty}=options,daysPerYear=options.daysPerYear??360,region=REGIONS[seed%REGIONS.length]!,weather:WeatherKey={seed,campaignId:region,daysPerYear};
  let model:Model={day:0,director:emptyDirector(),edges:[],trains:[],running:[],pending:[],cardOpenDay:-1,nextId:1,lines:0};
  const result:CareerResult={options,events:[],good:[],duties:[],counters:model.director.counters,graceEndedDay:null,days:years*360,maxActive:0,stageDays:{0:0,1:0,2:0,3:0},violations:[]};
  const eventSeed=(Math.imul(seed,0x9e3779b1)^0x52464556)>>>0,rules=DIFFICULTY[difficulty==='off'?'normal':difficulty];
  for(let day=0;day<result.days;day++) {
    model.day=day;
    if(options.reloadEvery&&day%options.reloadEvery===options.reloadEvery-1)model=JSON.parse(JSON.stringify(model)) as Model;
    const {director}=model,year=Math.floor(day/360),want=size==='growing'?growth(year):SHAPE[size];
    while(model.lines<want.lines){addLine(model,seed,region,model.lines,day);model.lines++;}
    while(model.trains.length<want.trains){const index=model.trains.length;addTrain(model,index%want.lines,day,daysPerYear);if(day===0&&size!=='growing')model.trains.at(-1)!.certifiedUntilDay+=Math.floor(draw(seed,index,21)*2*daysPerYear);}
    const p30=size==='growing'?SHAPE.small.p30*want.trains/2:SHAPE[size].p30,traffic=size==='growing'?.05:SHAPE[size].traffic,liquid=p30*6,// Whether a company of four trains or more has built a works is a property of the company, not of who answers its cards.
    hasWorks=want.trains>=4&&draw(seed,bot==='prudent'?1:0,40)<.5;
    // A trunk carries more than a branch: line k has a weight of 1/(k+1) of the traffic.
    const lines=model.lines,weights=Array.from({length:lines},(_,index)=>1/(index+1)),weightSum=weights.reduce((sum,value)=>sum+value,0),shareOf=(line:number)=>weights[line]!/weightSum,lineOf=(lineId:string|null)=>Number((lineId??'route:1').split(':')[1])-1;
    // Wear, and what each policy does about it.
    for(const train of model.trains){const {site}=train;site.share=shareOf(train.line);site.condition=Math.max(.05,site.condition-.13/360*(hasWorks?.6:1));if(bot==='prudent'&&site.condition<.7)site.condition=1;}
    for(const edge of model.edges){const {site}=edge;site.standingDays++;site.share=shareOf(edge.line);site.condition=Math.max(.05,site.condition-(.005+traffic)/360);if(bot==='prudent'&&site.condition<.5)site.condition=1;
      if(bot==='prudent')for(const kind of ['forest','drift','flood','fire'] as const)if(site.standing[kind]>=1.5){edge.measures[kind]=Math.max(rules.mitigationFloor,edge.measures[kind]*.5);site.standing[kind]=edge.exposure[kind]*edge.measures[kind];}}
    // Boiler certificates: the default is the extension, which comes due again two years later.
    const duties:{day:number;impact:number}[]=[];
    for(const train of model.trains){if(train.certifiedUntilDay<=day){result.duties.push({day,impact:eventDefinitions.boiler.impact[0]});train.certifiedUntilDay=day+(bot==='prudent'?BOILER_TERM_YEARS:BOILER_EXTENSION_YEARS)*daysPerYear;}if(train.certifiedUntilDay-day<400)duties.push({day:train.certifiedUntilDay,impact:eventDefinitions.boiler.impact[0]});}
    model.running=model.running.filter(item=>item.endDay>day);
    const first=!director.firstNegativeSeen,edges=model.edges.map(edge=>edge.site),trains=model.trains.map(train=>train.site),input={day,difficulty,first,weather,edges,trains};
    const {risk,tracked}=riskSummary(input);let listed:ReturnType<typeof riskCandidates>|null=null;const candidates=()=>listed??=riskCandidates(input);
    const context=(commitment:Commitment):EventContext=>{const at=Number(commitment.siteId.split(':')[1]),share=shareOf(lineOf(commitment.lineId));return {type:commitment.type,difficulty,class:commitment.class,p30,liquid,impact:commitment.impact,magnitudeU:commitment.magnitudeU,share,siteCost:commitment.type==='failed'?ENGINE_PRICE:Math.round(EDGE_COST*(.3+2.7*draw(seed,at,8))),gang:hasWorks?{days:1+Math.ceil(draw(seed,commitment.warnedDay,30)*3),byWorks:true,costFactor:1}:{days:8,byWorks:false,costFactor:1.5},reliefDays:hasWorks&&draw(seed,commitment.warnedDay,31)<.6?1+Math.floor(draw(seed,commitment.warnedDay,33)*3):null,trains:model.trains.length,sparse:false,passengerShare:.2+.8*draw(seed,at,9),strikeChance:bandChance(commitment.band),fetchDays:2+Math.floor(draw(seed,commitment.warnedDay,32)*4)};};
    const choose=(list:Course[],type:EventTypeId,stage:Course['stage']):Course|null=>{const staged=list.filter(course=>course.stage===stage&&course.available);if(staged.length===0)return null;return bot==='absent'?defaultCourse(list,type,stage):[...staged].sort((a,b)=>a.estimate-b.estimate||a.id.localeCompare(b.id))[0]!;};
    // Strikes that are due today.
    const due=model.pending.filter(item=>item.commitment.onsetDay===day),resolutions=due.map(item=>({id:item.id,struck:strikes(item.commitment.strikeU,bandChance(item.commitment.band)*(item.course?.strikeFactor??1))}));
    for(const item of due) {
      const {commitment}=item,struck=resolutions.find(entry=>entry.id===item.id)!.struck,list=courses(context(commitment)),decision=decisionCourses(list),onset=choose(list,commitment.type,'onset'),course=onset??item.course!;
      const ctx=context(commitment),share=ctx.share,hit=struck&&course.risk!==null&&commitment.riskU<course.risk.chance,ahead=item.course?preLoss(item.course,ctx)+(item.course.flags.includes('paid-ahead')?item.course.cost:0):0;
      const loss=(ahead+(!struck?0:(course===item.course&&course.flags.includes('paid-ahead')?0:course.cost)+lostRevenue(course,ctx)+(hit?riskLoss(course,ctx):0)))/p30;
      const estimates=decision.map(entry=>entry.estimateStruck),best=[...decision].sort((a,b)=>a.estimate-b.estimate||a.id.localeCompare(b.id))[0]!,spread=Math.max(...estimates)-Math.min(...estimates);
      const active=Math.max(1,course.closedDays+(course.provisional?.days??0)+(course.flags.includes('spot')?0:Math.min(course.slowDays,5))+(hit?course.risk!.closedDays:0)),endDay=day+(struck?active:0);
      result.events.push({id:item.id,type:commitment.type,category:commitment.category,class:commitment.class,siteId:commitment.siteId,lineId:commitment.lineId,warnedDay:commitment.warnedDay,onsetDay:day,endDay,struck,first:commitment.first,stage:item.stage,badgeDays:item.badgeDays,leadRequired:leadDays(difficulty,commitment.class,commitment.first),impact:commitment.impact,loss,choice:course.id,best:best.id,margin:spread/(commitment.impact*p30),marginP30:spread/p30,share,shutDays:shutDays(course,hit),closure:commitment.closure,lines});
      if(struck){model.running.push({id:item.id,class:commitment.class,closure:course.closedDays>0,endDay});if(onset)model.cardOpenDay=day;}
    }
    model.pending=model.pending.filter(item=>item.commitment.onsetDay!==day);
    result.maxActive=Math.max(result.maxActive,model.running.length);
    const snapshot:RiskSnapshot={day,difficulty,seed:eventSeed,lines,trains:model.trains.length,earningTrains:model.trains.length,profitPositive:true,tutorialDone:true,rescuePlan:false,missedTwo:false,p30,risk,cardOpen:model.cardOpenDay===day,hasWorks,candidates,tracked,active:model.running,duties,goodCandidates:year>=1&&(director.goodDay.exhibition===undefined||day-director.goodDay.exhibition>5400)?[{type:'exhibition',siteId:'town:1',weight:1}]:[]};
    const output=stepDirector(director,snapshot,resolutions);
    result.stageDays[stageOf(director.graceEndedDay===null,lines,model.trains.length)]++;
    if(output.good)result.good.push({day,type:output.good.type});
    if(output.commitment) {
      const {commitment}=output,id=`event:${model.nextId++}`,candidate=candidates().find(item=>item.type===commitment.type&&item.siteId===commitment.siteId)!;
      rememberCommitment(director,id,commitment);
      model.pending.push({id,commitment,course:choose(courses(context(commitment)),commitment.type,'warning'),badgeDays:candidate.badgeDays??director.badgeDays[`${commitment.type}|${commitment.siteId}`]??0,stage:stageOf(false,lines,model.trains.length)});
    }
    if(director.graceEndedDay!==null&&result.graceEndedDay===null)result.graceEndedDay=director.graceEndedDay;
  }
  result.counters=model.director.counters;
  return result;
}
