import {BOILER_EXTENSION_SHARE} from '../content/wear.js';
import {vehicleDefinition} from '../content/vehicles.js';
import type {ChronicleEntry,EventRecord} from '../domain/events.js';
import type {GameState,Id} from '../domain/model.js';
import {translate} from '../i18n/index.js';
import {calendarOf} from '../simulation/calendar.js';
import {bandChance} from '../simulation/director.js';
import {committedWeather,contextOf,eventCourses,orderFromDay,siteName,weatherKey} from '../simulation/events.js';
import {defaultCourse,lostRevenue,preLoss,type Course} from '../simulation/event-plans.js';
import {spanState} from '../simulation/modifiers.js';
import {bandOf,dayOf,trainCondition} from '../simulation/wear.js';
import {forecast,weatherAt} from '../simulation/weather.js';
import {worksVisit} from '../simulation/works.js';

/** What the texts need from the shell: money in the region's unit and the names the player sees. */
export interface EventFormat {money(amount:number):string;trainLabel(id:string):string;stationName(id:string):string}
export interface CardChoice {id:string;label:string;disabled:boolean;reason:string|null;subjectId?:string}
export interface CardRow {subjectId:string;title:string;decided:string|null;choices:CardChoice[]}
export interface EventCardModel {
  id:string;kind:'warning'|'onset'|'running'|'duty'|'announcement';eyebrow:string;title:string;
  /** Two sentences: what and where, then why here. */
  lead:string;why:string|null;
  figures:{label:string;value:string}[];
  /** Equal buttons; empty when nothing is left to decide. */
  choices:CardChoice[];rows:CardRow[];
  prompt:string|null;defaultLine:string|null;done:string|null;
  /** The card waits for an answer and the game stands while it is open. */
  decision:boolean;
}
const percent=(share:number)=>`${Math.round(share*100)} %`;
/** The first clause of a button: "Fahrplan halten" of "Fahrplan halten. Fällt ein Baum: ...". */
export const shortChoice=(label:string):string=>label.split(/[:.]/)[0]!.trim();
const daysText=(days:number)=>days===1?translate('event.days.one'):translate('event.days',{days});

/** A day as the clock names it, with how far off it is: "Tag 214 (in 3 Tagen)". */
export function eventDate(state:Pick<GameState,'tick'|'daysPerYear'>,day:number,relative=true):string {
  const today=dayOf(state),shown=String(day%calendarOf(state).daysPerYear+1),ahead=day-today;
  if(!relative||ahead<0)return translate('event.date',{day:shown});
  return ahead===0?translate('event.date.today',{day:shown}):ahead===1?translate('event.date.tomorrow',{day:shown}):translate('event.date.in',{day:shown,days:ahead});
}
export const eventTitle=(record:Pick<EventRecord,'type'>):string=>translate(`event.${record.type}.title`);

function siteLabel(state:GameState,record:EventRecord,format:EventFormat):string {
  if(record.siteKind==='train')return siteName(state,record)||format.trainLabel(record.siteIds[0]!);
  return siteName(state,record)||translate('condition.section.plain');
}
function courseLabel(state:GameState,record:EventRecord,course:Course,format:EventFormat):string {
  const money=format.money,context=contextOf(record,state.operations.events.difficulty),risk=course.risk;
  // Sending a failing engine for overhaul is the ordinary overhaul, at the price the works or the contractor quotes.
  const train=record.type==='failed'&&course.id==='overhaul'?state.trains.find(item=>item.id===record.siteIds[0]):undefined,visit=train?worksVisit(state,train):null;
  const key=record.type==='tree'&&course.id==='keep'&&course.closedDays===0?'event.tree.keep.open':`event.${record.type}.${course.id}`;
  if(visit)return translate(key,{cost:money(visit.cost),days:String(visit.days)});
  return translate(key,{
    from:eventDate(state,orderFromDay(record,dayOf(state)),false),repair:money(risk?.cost??0),
    cost:money(course.cost),capital:money(course.capital),days:String(Math.max(1,course.closedDays||course.slowDays)),slow:String(course.slowDays),day:eventDate(state,record.onsetDay,false),
    percent:percent(risk?.chance??0),out:String(risk?.trainOutDays??0),extra:String(risk?.closedDays??0),stuck:money(risk?.cost??0),
    fee:money(course.provisional?.feePerDay??0),lost:money(Math.round(course.stage==='warning'&&course.preSlowMps!==null?preLoss(course,context):lostRevenue(course,context)))});
}
function choiceOf(state:GameState,record:EventRecord,course:Course,format:EventFormat):CardChoice {
  const short=course.cost+course.capital>Math.max(0,state.company.cash)&&course.cost+course.capital>0,key=`event.${record.type}.${course.id}.unavailable`,named=translate(key);
  // A course the ledger could not pay for stays on the card and says why; the no-cash course is never disabled.
  const reason=!course.available?(named===key?translate('event.cash-short'):named):null;
  return {id:course.id,label:courseLabel(state,record,course,format),disabled:!course.available,reason:reason??(short&&course.capital>0?translate('event.cash-short'):null)};
}
function boilerRows(state:GameState,record:EventRecord,format:EventFormat):CardRow[] {
  return record.siteIds.flatMap(trainId=>{
    const train=state.trains.find(item=>item.id===trainId),service=state.operations.trainServices[trainId as Id<'train'>];if(!train||!service)return [];
    const visit=worksVisit(state,train,undefined,true),extend=Math.round((vehicleDefinition(train.locomotiveId)?.purchaseCost??0)*BOILER_EXTENSION_SHARE),decided=record.decisions[trainId];
    const labels:Record<string,string>={overhaul:translate('event.boiler.overhaul',{cost:format.money(visit.cost),days:String(visit.days)}),extend:translate('event.boiler.extend',{cost:format.money(extend)}),'lay-up':translate('event.boiler.lay-up')};
    return [{subjectId:trainId,title:translate('event.boiler.line',{train:format.trainLabel(trainId),day:eventDate(state,service.certifiedUntilDay??record.onsetDay)}),decided:decided?translate('event.boiler.decided',{choice:shortChoice(labels[decided]??decided)}):null,
      choices:decided?[]:(['overhaul','extend','lay-up'] as const).map(id=>({id,label:labels[id]!,disabled:false,reason:null,subjectId:trainId}))}];
  });
}

/** Everything a card shows, composed from the record and the figures the ledger will book. */
export function eventCard(state:GameState,record:EventRecord,format:EventFormat):EventCardModel {
  const {events}=state.operations,today=dayOf(state),title=eventTitle(record),site=siteLabel(state,record,format),train=record.siteKind==='train'?format.trainLabel(record.siteIds[0]!):'';
  const why=record.kind==='negative'&&record.factors.length>=2?translate('event.why',{first:translate(record.factors[0]!),second:translate(record.factors[1]!)}):null;
  const base={id:record.id,title,why,rows:[] as CardRow[],choices:[] as CardChoice[],prompt:null as string|null,defaultLine:null as string|null,done:null as string|null};
  if(record.type==='boiler') {
    const rows=boilerRows(state,record,format),extend=rows.find(row=>row.choices.length)?.choices[1]?.label;
    return {...base,kind:'duty',eyebrow:translate('event.eyebrow.duty'),lead:translate('event.boiler.card'),rows,figures:[],decision:record.needsDecision,
      defaultLine:extend&&record.needsDecision?translate('event.default',{day:eventDate(state,record.decideByDay??record.onsetDay),choice:shortChoice(extend)}):null};
  }
  if(record.type==='exhibition') {
    const town=state.towns.find(item=>item.id===record.siteIds[0])?.name??'',contract=events.contracts.find(item=>item.eventId===record.id),limit=translate('event.exhibition.limit',{limit:record.data.limit??0,town});
    if(record.state==='pending')return {...base,kind:'announcement',eyebrow:translate('event.eyebrow.good'),lead:translate('event.exhibition.announce',{town,day:eventDate(state,record.onsetDay),visitors:record.data.visitors??0}),why:translate('event.exhibition.prepare'),figures:[],prompt:limit,decision:false};
    return {...base,kind:'running',eyebrow:translate('event.eyebrow.good'),lead:translate('event.exhibition.running',{town,days:String(Math.max(0,(record.endDay??today)-today)),carried:contract?.progress??0,leftBehind:events.gaveUp[record.siteIds[0] as Id<'town'>]??0}),why:limit,figures:[],decision:false};
  }
  const courses=eventCourses(state,record),stage=record.state==='pending'?'warning':'onset',staged=courses.filter(course=>course.stage===stage),fallback=defaultCourse(courses,record.type,stage);
  const band=events.difficulty==='gentle'?percent(bandChance(record.band)):translate(`band.${record.band}`);
  const figures:{label:string;value:string}[]=[{label:translate('event.figure.where'),value:site||train}];
  if(record.state==='pending') {
    const lead=translate(`event.${record.type}.warning`,{day:eventDate(state,record.onsetDay),site,band,train});
    figures.push({label:translate('event.figure.when'),value:eventDate(state,record.onsetDay)},{label:translate('event.figure.expected'),value:format.money(Math.round(record.plannedImpact*record.p30))});
    const open=record.prepared.length===0&&staged.length>1&&today<record.onsetDay,taken=staged.find(course=>course.id===record.prepared[0]);
    return {...base,kind:'warning',eyebrow:translate('event.eyebrow.warning'),lead,figures,decision:false,
      choices:open?staged.map(course=>choiceOf(state,record,course,format)):[],prompt:open?translate('event.choose.warning'):null,
      defaultLine:open&&fallback?translate('event.default',{day:eventDate(state,record.onsetDay),choice:shortChoice(courseLabel(state,record,fallback,format))}):null,
      done:taken?translate('event.prepared',{choice:shortChoice(courseLabel(state,record,taken,format))}):null};
  }
  // Struck: what happened, what it has cost, and (while a card waits) the responses.
  const struckKey=record.type==='brokenrail'&&record.data.sparse===1?'event.brokenrail.struck.sparse':`event.${record.type}.struck`,across=courses.find(course=>course.provisional)?.provisional?.days??0;
  const named=translate(struckKey,{site,train,places:record.siteIds.length,days:String(across||Math.max(1,(record.endDay??today+1)-today))});
  const lead=named===struckKey?translate(`event.${record.type}.warning`,{day:eventDate(state,record.onsetDay),site,band,train}):named;
  figures.push({label:translate('event.figure.booked'),value:format.money(record.costBooked)});
  if(record.endDay!==null&&!record.needsDecision)figures.push({label:translate('event.figure.left'),value:daysText(Math.max(0,record.endDay-today))});
  const chosen=[...courses].find(course=>course.id===(record.choice??record.prepared[0]));
  return {...base,kind:record.needsDecision?'onset':'running',eyebrow:translate(record.needsDecision?'event.eyebrow.onset':'event.eyebrow.running'),lead,figures,decision:record.needsDecision,
    choices:record.needsDecision?staged.map(course=>choiceOf(state,record,course,format)):[],prompt:record.needsDecision?translate('event.choose'):null,
    defaultLine:record.needsDecision&&fallback&&record.decideByDay!==null?translate('event.default',{day:eventDate(state,record.decideByDay),choice:shortChoice(courseLabel(state,record,fallback,format))}):null,
    done:!record.needsDecision&&chosen?translate(record.choice?'event.chosen':'event.prepared',{choice:shortChoice(courseLabel(state,record,chosen,format))}):null};
}

export interface StripLine {id:string;text:string;tone:'warning'|'decide'|'active'|'good';recordId:string}
/** At most three lines for what is warned or running; a card that waits comes first. */
export function stripLines(state:GameState,format:EventFormat):StripLine[] {
  const today=dayOf(state),rank=(record:EventRecord)=>record.needsDecision?0:record.state==='active'?1:2;
  return [...state.operations.events.records].sort((a,b)=>rank(a)-rank(b)||a.onsetDay-b.onsetDay).slice(0,3).map(record=>{
    const title=eventTitle(record),town=record.siteKind==='town'?state.towns.find(item=>item.id===record.siteIds[0])?.name??'':'';
    if(record.needsDecision)return {id:record.id,recordId:record.id,tone:'decide' as const,text:translate('event.strip.decide',{title})};
    if(record.type==='exhibition')return {id:record.id,recordId:record.id,tone:'good' as const,text:record.state==='pending'?translate('event.strip.exhibition.ahead',{town,when:eventDate(state,record.onsetDay)}):translate('event.exhibition.running',{town,days:String(Math.max(0,(record.endDay??today)-today)),carried:state.operations.events.contracts.find(item=>item.eventId===record.id)?.progress??0,leftBehind:state.operations.events.gaveUp[record.siteIds[0] as Id<'town'>]??0})};
    if(record.state==='pending')return {id:record.id,recordId:record.id,tone:'warning' as const,text:translate('event.strip.warning',{title:translate('event.marker.warning',{title}),when:eventDate(state,record.onsetDay)})};
    return {id:record.id,recordId:record.id,tone:'active' as const,text:translate('event.strip.active',{title,days:daysText(Math.max(0,(record.endDay??today)-today)),cost:format.money(record.costBooked)})};
  });
}

/** Title, text and the figures of one past event, from the keys and the names frozen on the day. */
export function chronicleText(entry:ChronicleEntry,format:EventFormat):{date:string;title:string;text:string;extra:string|null} {
  const params={...entry.params,year:String(entry.year),site:entry.siteName,cost:format.money(Number(entry.params.cost??entry.costBooked)),lost:format.money(Number(entry.params.lost??entry.revenueLost))};
  const named=translate(entry.textKey,params),text=named===entry.textKey&&entry.textKey.endsWith('.withdrawn')?translate('chronicle.withdrawn'):named,shown=text===entry.textKey?translate(`chronicle.${entry.type}.${entry.struck?'struck':'spared'}`,params):text;
  const notes=[entry.defaultUsed&&entry.struck&&entry.kind==='negative'?translate('chronicle.default'):null,entry.alternativeEstimate!==null&&entry.struck?translate('chronicle.alternative',{cost:format.money(entry.alternativeEstimate)}):null].filter((note):note is string=>note!==null);
  return {date:translate('chronicle.date',{year:String(entry.year),day:String(entry.dayOfYear)}),title:translate(entry.titleKey,params),text:shown.startsWith('chronicle.')?'':shown,extra:notes.length?notes.join(' '):null};
}

/** One quiet line: today's weather and the days ahead. */
export function weatherLine(state:Pick<GameState,'tick'|'world'|'campaignId'|'daysPerYear'|'operations'>):{text:string;bars:{name:string;level:number}[];level:string} {
  const key=weatherKey(state),today=dayOf(state),now=weatherAt(key,today),ahead=forecast(key,today,3);
  const spell=(kind:string|null,severe:boolean)=>kind?translate(`weather.spell.${kind}`)+(severe?` (${translate('weather.severe')})`:''):translate('weather.calm');
  const bars=[{name:translate('weather.snowpack'),level:now.snowpack},{name:translate('weather.wetness'),level:now.wetness},{name:translate('weather.dryness'),level:now.dryness}];
  const marked=bars.filter(bar=>bar.level>=3).map(bar=>translate('weather.level',{name:bar.name,level:String(bar.level)}));
  const later=ahead.slice(1).find(day=>day.spell)??ahead[1];
  // A day a warning is out for is named from the moment its card exists, however far the forecast reaches.
  const warned=committedWeather(state).filter(item=>item.day>today).slice(0,2).map(item=>{const name=translate(`weather.committed.${item.weather}`);return translate('weather.committed',{weather:name===`weather.committed.${item.weather}`?translate(`weather.spell.${item.weather}`):name,day:eventDate(state,item.day)});});
  return {text:translate('weather.line',{today:[spell(now.spell?.kind??null,now.spell?.severe??false),...marked].join(', '),forecast:translate('weather.forecast',{tomorrow:spell(ahead[0]?.spell??null,ahead[0]?.severe??false),later:spell(later?.spell??null,later?.severe??false)})})+(warned.length?` ${warned.join('. ')}.`:''),bars,level:now.level};
}

/** The one line the spec gives for a train in its band. */
export function trainConditionLine(state:GameState,trainId:Id<'train'>):{band:ReturnType<typeof bandOf>;percent:number;line:string} {
  const service=state.operations.trainServices[trainId],value=service?trainCondition(service):1,band=bandOf(value);
  return {band,percent:Math.round(value*100),line:translate(`condition.train.${band}`)};
}
/** State of a stretch of track in words: shut, provisional or slowed, and until when. */
export function spanLine(state:GameState,edgeId:Id<'edge'>):{kind:string;text:string}|null {
  const span=spanState(state.operations.events,edgeId,dayOf(state));if(span.kind==='open')return null;
  const day=span.untilDay===null?null:eventDate(state,span.untilDay,false),kmh=String(Math.round((span.speedMps??0)*3.6));
  if(span.kind==='closed'||span.kind==='out')return {kind:span.kind,text:day?translate('span.closed',{day}):translate('span.closed.open')};
  if(span.kind==='provisional')return {kind:span.kind,text:translate('span.provisional',{day:day??''})};
  return {kind:span.kind,text:day?translate('span.slowed',{day,kmh}):translate('span.slowed.open',{kmh})};
}
