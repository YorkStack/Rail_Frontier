import {classCap,COOLDOWN,DIFFICULTY,GOOD_FROM_DAY,MIN_IMPACT,PLACES} from '../content/director.js';
import {BADGE,EVENT_RULES,eventDefinitions} from '../content/events.js';
import {vehicleDefinition} from '../content/vehicles.js';
import {BAND_FLOOR,BOILER_EXTENSION_SHARE,BOILER_EXTENSION_YEARS,BOILER_NOTICE_DAYS,STRIP_LASTS_DAYS,WORKS} from '../content/wear.js';
import {CHRONICLE_LIMIT,type ChronicleEntry,type EventRecord,type EventTypeId} from '../domain/events.js';
import type {GameState,Id,Money,Train} from '../domain/model.js';
import {RailNetwork} from '../rail/graph.js';
import {pointAt} from '../rail/geometry.js';
import {recentPeriodAverage,recentPeriodProfit,creditLineLimit} from './bank-credit-line.js';
import {calendarOf,dayOfYear,yearAt} from './calendar.js';
import {townCoverage} from './coverage.js';
import {dailyPassengerAllocations} from './demand.js';
import {bandChance,rememberCommitment,stageOf,stepDirector,strikes,type Commitment,type Resolution,type RiskSnapshot} from './director.js';
import {CHANNEL,textHash,unitHash} from './event-hash.js';
import {courses,defaultCourse,eventImpact,fitted,lostRevenue,preLoss,riskLoss,type Course,type EventContext} from './event-plans.js';
import {postIncidentCost,postExpense} from './finance.js';
import {exposure} from './hazard.js';
import {addModifier,dropExpiredModifiers,endModifiers} from './modifiers.js';
import {contextAt,riskCandidates,riskSummary,type EdgeSite,type RiskInput,type TrainSite} from './risk.js';
import {dayOf,gangDays,groundCost,homeWorks,inService,reliefDays,trackDistances,updateEdgeWear,wearRuns} from './wear.js';
import {weatherAt,type WeatherKey} from './weather.js';
import {returnToTraffic,takeOut} from './works.js';

/**
 * Events in the running game: once a day the state is turned into a risk snapshot, the director decides, and what it
 * committed becomes a record with a warning, an onset, a response and an ending. Every effect on trains goes through the
 * timed modifiers and the train status that dispatch already reads. Nothing here draws from `rngState`.
 */
export const weatherKey=(state:Pick<GameState,'world'|'campaignId'|'daysPerYear'>):WeatherKey=>({seed:state.world.seed,campaignId:state.campaignId,daysPerYear:state.daysPerYear});
/** Operating profit per 30 days the events are sized against, and the company's liquid means. */
export const sizingProfit=(state:GameState):Money=>Math.max(EVENT_RULES.p30Floor,Math.round(recentPeriodProfit(state)??0));
export const liquidMeans=(state:GameState):Money=>Math.max(0,state.company.cash)+creditLineLimit(state);

interface RouteUse {edges:Map<Id<'edge'>,{routeId:Id<'route'>;trains:number}>;signature:string}
const routeUses=new WeakMap<object,RouteUse>();
/** Which line each edge lies on and how many trains in service cross it. Rebuilt when track, routes or trains change. */
export function edgeUse(state:GameState):RouteUse['edges'] {
  const serving=state.trains.filter(train=>train.routeId!==null&&inService(state.operations.trainServices[train.id])),signature=`${state.railway.revision}|${state.routes.map(route=>`${route.id}:${route.stops.join(',')}`).join(';')}|${serving.map(train=>`${train.id}>${train.routeId}`).join(';')}`;
  let use=routeUses.get(state.railway);
  if(!use||use.signature!==signature) {
    const network=new RailNetwork(state.railway),edges:RouteUse['edges']=new Map();
    for(const route of state.routes) {
      const trains=serving.filter(train=>train.routeId===route.id).length;if(trains===0)continue;
      const nodes=route.stops.map(stop=>state.stations.find(station=>station.id===stop)?.nodeId),pairs=route.mode==='loop'?nodes.length:nodes.length-1;
      for(let index=0;index<pairs;index++){const from=nodes[index],to=nodes[(index+1)%nodes.length];if(!from||!to)continue;for(const leg of network.findPath(from,to)??[]){const old=edges.get(leg.edgeId);if(!old)edges.set(leg.edgeId,{routeId:route.id,trains});else if(old.routeId!==route.id)old.trains+=trains;}}
    }
    use={edges,signature};routeUses.set(state.railway,use);
  }
  return use.edges;
}
const serviceCount=(state:GameState):number=>state.trains.filter(train=>train.routeId!==null&&inService(state.operations.trainServices[train.id])).length;
const steamOver=(state:GameState,routeId:Id<'route'>):{any:boolean;unfitted:boolean}=>{let any=false,unfitted=false;for(const train of state.trains)if(train.routeId===routeId&&vehicleDefinition(train.locomotiveId)?.traction==='steam'){any=true;if(!state.operations.trainServices[train.id]?.sparkArrester)unfitted=true;}return {any,unfitted};};

const TAKINGS_DAYS=60;
/** Note what every line took today. Kept for 60 days: cards state it as a fact about the past, and the plans count a
 * closure's loss in it instead of in a share of the company's revenue. */
function recordTakings(state:GameState):void {
  const {events,trainServices}=state.operations,old=events.takings??{},next:NonNullable<typeof events.takings>={};
  for(const route of state.routes){const total=state.trains.reduce((sum,train)=>sum+(train.routeId===route.id?trainServices[train.id]?.revenue??0:0),0),before=old[route.id];next[route.id]={total,days:before?[Math.max(0,total-before.total),...before.days].slice(0,TAKINGS_DAYS):[]};}
  events.takings=next;
}
/** What a line took per day over the last 60 days; null until 30 days are known. */
export function lineTakings(state:Pick<GameState,'operations'>,routeId:Id<'route'>|string|null):number|null {
  const record=routeId===null?undefined:state.operations.events.takings?.[routeId as Id<'route'>];if(!record||record.days.length<30)return null;
  return record.days.reduce((sum,value)=>sum+value,0)/record.days.length;
}
/** A figure of the past for a card, rounded to two digits so that it reads as what it is. */
export const roundedTakings=(value:number):number=>{if(value<=0)return 0;const scale=10**Math.max(0,Math.floor(Math.log10(value))-1);return Math.round(value/scale)*scale;};
/** Revenue per day the losses of a closure are counted in: the last three months' average, and never less than the floor of P30 implies. */
export const dayRevenue=(state:GameState):Money=>Math.max(EVENT_RULES.p30Floor*1.5,Math.round(recentPeriodAverage(state,account=>account.revenue)??0))/30;
/** The company's track and trains as the risk model reads them. Only track that trains run over counts. */
export function riskInput(state:GameState):RiskInput {
  const day=dayOf(state),{wear,infrastructure,events}=state.operations,use=edgeUse(state),total=Math.max(1,serviceCount(state)),floor=DIFFICULTY[events.difficulty==='off'?'normal':events.difficulty].mitigationFloor;
  const contractor={days:WORKS.contractorDays,byWorks:false,costFactor:WORKS.contractorCost},gangAt=(edgeId:Id<'edge'>|undefined)=>edgeId?gangDays(state,edgeId):contractor;
  // Per line: its length, its forest, what its engines cost and how much of its traffic is people.
  const lines=new Map<Id<'route'>,{lengthM:number;forestM:number;enginePrice:Money;passengers:number;steam:{any:boolean;unfitted:boolean}}>();
  for(const [edgeId,used] of use){const hazard=wear.hazards[edgeId];if(!hazard)continue;let line=lines.get(used.routeId);if(!line){const engine=state.trains.find(train=>train.routeId===used.routeId);line={lengthM:0,forestM:0,enginePrice:vehicleDefinition(engine?.locomotiveId??'')?.purchaseCost??0,passengers:passengerShare(state,used.routeId),steam:steamOver(state,used.routeId)};lines.set(used.routeId,line);}line.lengthM+=hazard.lengthM;if(exposure('forest',hazard,state.campaignId)>=BADGE.raised)line.forestM+=hazard.forestM;}
  // A stretch at half speed takes twice as long: a share f of the line under the order costs f/(1+f) of its runs.
  const order=(coveredM:number,lineM:number)=>{const share=lineM>0?Math.min(1,coveredM/lineM):0;return share/(1+share);};
  const edges:EdgeSite[]=[];
  for(const [edgeId,used] of use) {
    const hazard=wear.hazards[edgeId],record=wear.edges[edgeId],line=lines.get(used.routeId);if(!hazard||!record||!line||!infrastructure[edgeId])continue;
    const strip=record.felledDay!==undefined&&day-record.felledDay<STRIP_LASTS_DAYS,lapsedDay=record.felledDay!==undefined&&!strip?record.felledDay+STRIP_LASTS_DAYS:0;
    edges.push({siteId:edgeId,lineId:used.routeId,lengthM:hazard.lengthM,
      // A stretch raised above the flood bench is out of the water for good: a change of structure, not a measure.
      exposure:{forest:exposure('forest',hazard,state.campaignId),drift:exposure('drift',hazard,state.campaignId),flood:record.raised?0:exposure('flood',hazard,state.campaignId),fire:exposure('fire',hazard,state.campaignId)},
      measure:{forest:strip?.5:1,drift:record.snowFence?.5:1,flood:1,fire:Math.max(floor,(record.firebreak?.5:1)*(line.steam.any&&!line.steam.unfitted?.5:1))},
      // The badge counts from the day the player could see it: the day the track was built or the save was opened, or the day a felled strip had grown back.
      standingDays:day-Math.max(record.builtDay,lapsedDay,events.enabledDay??0),condition:Math.min(record.condition,...record.structures),sparse:record.upkeep==='sparse',share:Math.min(1,used.trains/total),sparks:line.steam.unfitted,
      siteCost:groundCost(state,edgeId),enginePrice:line.enginePrice,gang:gangAt(edgeId),passengerShare:line.passengers,orderLoss:{forest:order(line.forestM,line.lengthM),fire:order(hazard.fireM,line.lengthM)},...(lineTakings(state,used.routeId)===null?{}:{revenue:lineTakings(state,used.routeId)!}),...(line.lengthM>0?{lineShare:Math.min(1,hazard.lengthM/line.lengthM)}:{})});
  }
  const trains:TrainSite[]=state.trains.filter(train=>train.routeId!==null&&inService(state.operations.trainServices[train.id])).map(train=>{
    const service=state.operations.trainServices[train.id]!,at=train.motion.path[train.motion.leg]?.edgeId,worn=service.condition<BAND_FLOOR.worn;
    // Where help would come from is only worked out for an engine that can fail.
    return {siteId:train.id,lineId:train.routeId,condition:service.condition,share:state.trains.filter(other=>other.routeId===train.routeId&&inService(state.operations.trainServices[other.id])).length/total,enginePrice:vehicleDefinition(train.locomotiveId)?.purchaseCost??0,gang:worn?gangAt(at):contractor,reliefDays:worn&&at?reliefDays(state,at)?.days??null:null,fetchDays:worn?fetchDays(state,train):3,passengerShare:lines.get(train.routeId!)?.passengers??1};
  });
  const stage=stageOf(false,lines.size,trains.length),resting=new Set(Object.entries(events.director.siteDay).filter(([,last])=>day-last<COOLDOWN.siteDays).map(([site])=>site));
  return {day,difficulty:events.difficulty,first:!events.director.firstNegativeSeen,weather:weatherKey(state),edges,trains,seed:events.seed,p30:sizingProfit(state),liquid:liquidMeans(state),dayRevenue:dayRevenue(state),maxPlaces:PLACES[stage],resting};
}
/** The risk badge of one edge per hazard, and of the company as a whole: what the interface shows and the director uses. */
export function riskBadges(state:GameState):{risk:number;edges:Map<Id<'edge'>,{kind:'forest'|'drift'|'flood'|'fire';level:'raised'|'high';standing:number;measure:number}[]>} {
  const input=riskInput(state),edges=new Map<Id<'edge'>,{kind:'forest'|'drift'|'flood'|'fire';level:'raised'|'high';standing:number;measure:number}[]>();
  // The badge reads the exposure of the ground; a measure is shown beside it and does not hide it.
  for(const edge of input.edges){const list=(['forest','drift','flood','fire'] as const).flatMap(kind=>edge.exposure[kind]>=BADGE.raised?[{kind,level:edge.exposure[kind]>=BADGE.high?'high' as const:'raised' as const,standing:edge.exposure[kind],measure:edge.measure[kind]}]:[]);if(list.length)edges.set(edge.siteId as Id<'edge'>,list);}
  return {risk:riskSummary(input).risk,edges};
}

const eventId=(state:GameState):string=>`event:${state.operations.events.nextId++}`;
const edgeOf=(state:GameState,id:string)=>state.railway.edges.find(edge=>edge.id===id);
const townOfStation=(state:GameState,stationId:Id<'station'>|undefined):string=>{const station=state.stations.find(item=>item.id===stationId),town=state.towns.find(item=>item.id===station?.townId);return town?.name??'';};
/** "Sundvik–Granli" for a stretch of track or a train: the ends of the line it belongs to, as named on the day. */
function siteName(state:GameState,record:Pick<EventRecord,'siteKind'|'siteIds'|'lineId'>):string {
  if(record.siteKind==='town')return state.towns.find(town=>town.id===record.siteIds[0])?.name??'';
  const route=state.routes.find(item=>item.id===record.lineId);if(!route)return '';
  return [townOfStation(state,route.stops[0]),townOfStation(state,route.stops.at(-1))].filter(Boolean).join('–');
}
function sitePosition(state:GameState,record:Pick<EventRecord,'siteKind'|'siteIds'>):{x:number;y:number;z:number}|null {
  if(record.siteKind==='edge'){const edge=edgeOf(state,record.siteIds[0]!);return edge?pointAt(edge.curve,.5):null;}
  if(record.siteKind==='town')return state.towns.find(town=>town.id===record.siteIds[0])?.position??null;
  if(record.siteKind==='train'){const train=state.trains.find(item=>item.id===record.siteIds[0]),leg=train?.motion.path[train.motion.leg],edge=leg&&edgeOf(state,leg.edgeId);return edge?pointAt(edge.curve,.5):null;}
  return null;
}
/** The context an event was committed in, rebuilt from the figures stored with it: the cards of a loaded game show what
 * they showed before, and a response costs what its button said. */
export function contextOf(record:EventRecord,difficulty:GameState['operations']['events']['difficulty']):EventContext {
  const {data}=record,mild=data.mild===1||data.mild===2?data.mild:undefined;
  return {type:record.type,difficulty,class:(record.class||1) as 1|2|3|4,p30:record.p30,liquid:data.liquid??0,dayRevenue:data.dayRevenue??record.p30*1.5/30,magnitudeU:record.magnitudeU,share:data.share??1,siteCost:data.siteCost??0,enginePrice:data.enginePrice??0,gang:{days:data.gangDays??8,byWorks:data.gangByWorks===1,costFactor:data.gangCost??1},reliefDays:data.reliefDays!==undefined&&data.reliefDays>=0?data.reliefDays:null,trains:data.trains??1,sparse:data.sparse===1,strikeChance:bandChance(record.band),fetchDays:data.fetchDays??2,passengerShare:data.passengerShare??1,orderLoss:data.orderLoss??0,...(mild?{mild}:{}),...(data.siteRevenue===undefined?{}:{siteRevenue:data.siteRevenue}),...(data.places!==undefined&&data.places>1?{places:data.places}:{}),...(data.lineShare===undefined?{}:{lineShare:data.lineShare})};
}
/** The courses of an event with what the company can afford today. */
export function eventCourses(state:GameState,record:EventRecord):Course[] {
  if(record.kind!=='negative')return [];
  return courses(contextOf(record,state.operations.events.difficulty)).map(course=>course.capital>state.company.cash?{...course,available:false}:course);
}
const currentStage=(record:EventRecord):Course['stage']=>record.state==='pending'?'warning':'onset';

function passengerShare(state:GameState,routeId:Id<'route'>|null):number {
  let people=0,all=0;
  for(const train of state.trains)if(train.routeId===routeId)for(const id of train.vehicleIds){const capacity=vehicleDefinition(id)?.capacity??{};for(const [kind,space] of Object.entries(capacity)){all+=space??0;if(kind==='passengers'||kind==='mail')people+=space??0;}}
  return all>0?people/all:1;
}
/** Days until the nearest other train of the company could reach a failed one, over the company's own track. */
function fetchDays(state:GameState,failed:Train):number {
  const edge=edgeOf(state,failed.motion.path[failed.motion.leg]?.edgeId??'');if(!edge)return 3;
  const distances=trackDistances(state,edge.from);let best=Infinity;
  for(const other of state.trains){if(other.id===failed.id||!inService(state.operations.trainServices[other.id]))continue;const at=edgeOf(state,other.motion.path[other.motion.leg]?.edgeId??'');if(at)best=Math.min(best,distances.get(at.from)??Infinity,distances.get(at.to)??Infinity);}
  return Number.isFinite(best)?Math.min(5,2+Math.floor(best/4_000)):5;
}
function commit(state:GameState,commitment:Commitment,input:RiskInput):EventRecord {
  const {events}=state.operations,definition=eventDefinitions[commitment.type],id=eventId(state),onTrain=commitment.type==='failed',on=weatherAt(input.weather,commitment.onsetDay);
  // The event is priced where it falls. The director hands the priced context on; an incident placed by hand is priced here.
  const plain=commitment.context??contextAt(input,commitment.type,commitment.siteId,commitment.class,commitment.band,commitment.magnitudeU),context=commitment.context??(plain?fitted(plain,0,classCap(events.difficulty==='off'?'normal':events.difficulty,commitment.class))?.context??plain:null);
  if(!context)throw new Error(`No traffic at ${commitment.siteId}`);
  // One weather event covers every place it reaches; the director named them.
  const siteIds=commitment.sites??[commitment.siteId];
  const record:EventRecord={id,type:commitment.type,category:commitment.category,kind:'negative',class:commitment.class,state:'pending',siteKind:onTrain?'train':'edge',siteIds,lineId:commitment.lineId as Id<'route'>|null,
    warnedDay:commitment.warnedDay,onsetDay:commitment.onsetDay,endDay:null,band:commitment.band,strikeU:commitment.strikeU,magnitudeU:commitment.magnitudeU,riskU:commitment.riskU,p30:context.p30,plannedImpact:commitment.context?commitment.impact:eventImpact(context),
    prepared:[],choice:null,decisions:{},defaultUsed:false,needsDecision:false,decideByDay:null,costBooked:0,revenueLost:0,
    data:{liquid:context.liquid,dayRevenue:context.dayRevenue,share:context.share,siteCost:context.siteCost,enginePrice:context.enginePrice,gangDays:context.gang.days,gangByWorks:context.gang.byWorks?1:0,gangCost:context.gang.costFactor,reliefDays:context.reliefDays??-1,trains:context.trains,sparse:context.sparse?1:0,fetchDays:context.fetchDays,passengerShare:context.passengerShare,orderLoss:context.orderLoss,mild:context.mild??0,places:context.places??1,...(context.siteRevenue===undefined?{}:{siteRevenue:context.siteRevenue}),...(context.lineShare===undefined?{}:{lineShare:context.lineShare}),
      // What the line took per day over the last 60 days: the one money figure about traffic a card may state.
      ...(lineTakings(state,commitment.lineId)===null?{}:{takings:roundedTakings(lineTakings(state,commitment.lineId)!)})},
    factors:[definition.hazard?`factor.${definition.hazard}`:commitment.type==='failed'?'factor.engine':'factor.track',on.spell?`factor.${on.spell.kind}`:commitment.type==='flood'?'factor.river':commitment.type==='grassfire'?'factor.dry':'factor.wear'],weather:on.spell?.kind??null};
  events.records=[...events.records,record];rememberCommitment(events.director,id,commitment,siteIds);
  return record;
}

const book=(state:GameState,record:EventRecord,amount:Money,description:string):void=>{if(amount>0)record.costBooked+=postIncidentCost(state,amount,record.siteIds[0]??state.company.id,description);};
const siteEdges=(state:GameState,record:EventRecord):Id<'edge'>[]=>record.siteKind==='edge'?record.siteIds.filter(id=>edgeOf(state,id)) as Id<'edge'>[]:[];
/** Every forest section of the event's line, for the caution order of a gale. */
function cautionEdges(state:GameState,record:EventRecord):Id<'edge'>[] {
  if(record.type!=='tree')return siteEdges(state,record);
  const input=riskInput(state),lines=new Set(input.edges.filter(edge=>record.siteIds.includes(edge.siteId)).map(edge=>edge.lineId));lines.add(record.lineId);
  return input.edges.filter(edge=>lines.has(edge.lineId)&&edge.exposure.forest>=BADGE.raised).map(edge=>edge.siteId as Id<'edge'>);
}
/** The first train in service on the event's line: the one that meets the tree or sits in the drift. */
const trainMet=(state:GameState,record:EventRecord):Train|undefined=>[...state.trains].sort((a,b)=>a.id.localeCompare(b.id)).find(train=>train.routeId===record.lineId&&inService(state.operations.trainServices[train.id]));

/** Put a chosen course into effect from `day`: costs, closures, provisional working, speed orders, and its stated risk if
 * the draw fixed at commitment says so. Sets the day the event ends. */
function applyCourse(state:GameState,record:EventRecord,course:Course,day:number):void {
  const {events}=state.operations,context=contextOf(record,events.difficulty),edges=siteEdges(state,record),hit=course.risk!==null&&record.riskU<course.risk.chance;
  if(!(course.stage==='warning'&&course.flags.includes('paid-ahead')))book(state,record,course.cost,`Event: ${record.type}`);
  if(course.capital>0){postExpense(state,'renewal',course.capital,record.siteIds[0]!,`Event: ${record.type} (${course.id})`);record.costBooked+=course.capital;}
  const closed=course.closedDays+(hit?course.risk!.closedDays:0),across=course.provisional?.days??0,slow=course.slowDays+(hit?course.risk!.slowDays:0);
  if(record.siteKind==='edge') {
    for(const edgeId of edges) {
      if(closed>0)addModifier(events,{kind:'edge-closed',edgeId,state:'closed',eventId:record.id,fromDay:day,untilDay:day+closed});
      if(course.provisional)addModifier(events,{kind:'edge-provisional',edgeId,speedMps:course.provisional.speedMps,fareShare:course.provisional.fareShare,feePerDay:course.provisional.feePerDay,eventId:record.id,fromDay:day+closed,untilDay:day+closed+across});
      // A speed order that outlasts the event stays in force by itself.
      if(slow>0)addModifier(events,{kind:'edge-speed',edgeId,speedMps:course.slowMps||EVENT_RULES.snowdrift.crawlMps,eventId:null,fromDay:day+closed+across,untilDay:day+closed+across+slow});
    }
    if(course.provisional)book(state,record,course.provisional.days*course.provisional.feePerDay,'Passengers taken round the gap');
    if(course.flags.includes('re-rail'))for(const edgeId of edges)updateEdgeWear(state,edgeId,{condition:1,tonnes:0});
    if(course.flags.includes('raise'))for(const edgeId of edges)updateEdgeWear(state,edgeId,{raised:true});
    if(hit) {
      book(state,record,course.risk!.cost,`Event: ${record.type} (train)`);
      const train=trainMet(state,record),service=train&&state.operations.trainServices[train.id];
      if(train&&service&&course.risk!.trainOutDays>0){service.condition=Math.max(0,service.condition-course.risk!.conditionLoss);if(record.type==='tree')takeOut(service,'overhaul',day+course.risk!.trainOutDays);else{service.status='failed';service.outUntilDay=day+course.risk!.trainOutDays;}record.data.hit=1;}
    }
    if(record.type==='brokenrail'&&context.sparse){const train=trainMet(state,record),service=train&&state.operations.trainServices[train.id];if(service)service.condition=Math.max(0,service.condition-EVENT_RULES.brokenrail.engineLoss);}
  } else if(record.siteKind==='train') {
    // The failed train stands in its section until it is cleared, then it is out of traffic while it is mended.
    const train=state.trains.find(item=>item.id===record.siteIds[0]),service=train&&state.operations.trainServices[train.id];
    if(service){service.status='failed';delete service.outUntilDay;record.data.clearDay=day+closed;record.data.backDay=day+Math.max(closed,course.trainOutDays);service.condition=Math.max(service.condition,EVENT_RULES.failed.repairCondition);}
  }
  record.revenueLost+=Math.round(lostRevenue(course,context)-(course.provisional?course.provisional.days*course.provisional.feePerDay:0)+(hit?riskLoss(course,context)-course.risk!.cost:0));
  // The event is over when the line is open again and the first days of a speed order have passed; a plated spot is not an event.
  record.endDay=day+Math.max(1,closed+across+(course.flags.includes('spot')?0:Math.min(slow,5)),record.siteKind==='train'?course.trainOutDays:0);
  record.needsDecision=false;record.decideByDay=null;
}
/** Commit an incident the director opened, or one a test or a scenario places by hand. */
export const commitIncident=(state:GameState,commitment:Commitment):EventRecord=>commit(state,commitment,riskInput(state));
/** Whether an incident of this type would be admitted at this place today: its cost there, made milder if need be, lies inside its class. */
export function admitted(state:GameState,commitment:Pick<Commitment,'type'|'siteId'|'class'|'band'|'magnitudeU'>):boolean {
  const input=riskInput(state),plain=contextAt(input,commitment.type,commitment.siteId,commitment.class,commitment.band,commitment.magnitudeU),difficulty=state.operations.events.difficulty==='off'?'normal':state.operations.events.difficulty;
  return plain!==null&&fitted(plain,MIN_IMPACT,classCap(difficulty,commitment.class))!==null;
}
/** The day a speed order from a warning takes effect: two days before the onset, so it costs what its button said however early it is given. */
export const orderFromDay=(record:Pick<EventRecord,'onsetDay'>,today:number):number=>Math.max(today,record.onsetDay-EVENT_RULES.orderDays);
/** Whether decision cards stop the clock. On by default; with it off a card's default waits three days instead of one. */
export const pausesOnCards=(state:Pick<GameState,'operations'>):boolean=>state.operations.events.pauseOnCards!==false;
/** Whether a warning stops the game with a card. A minor incident that is merely possible does not: it is a line in the
 * weather strip with a marker on the stretch, and the same card opens when the player clicks it. */
export const interrupts=(record:Pick<EventRecord,'class'|'band'>):boolean=>record.class>=2||record.band!=='possible';
/** The cards that wait for the player: a running event that needs a response, a boiler card, and a warning whose actions
 * have been neither taken nor set aside. While one waits and pausing is on, the game does not advance. */
export function waitingCards(state:Pick<GameState,'operations'>):EventRecord[] {
  return state.operations.events.records.filter(record=>record.needsDecision||record.kind==='negative'&&record.state==='pending'&&!record.acknowledged&&interrupts(record)&&eventDefinitions[record.type].warningActions.length>1);
}
/** Set a warning card aside without taking an action: the default of the warning stands. */
export function acknowledgeEvent(state:GameState,id:string):void {
  const record=state.operations.events.records.find(item=>item.id===id);if(!record)throw new Error('Unknown event');
  record.acknowledged=true;
}
/** Days the weather strip must mark because a warning is out for them, whatever the three-day forecast shows yet. */
export function committedWeather(state:Pick<GameState,'operations'>):{day:number;eventId:string;type:EventTypeId;weather:string;/** False for a strip-only warning: no card has stopped the game for it. */card:boolean;band:EventRecord['band'];siteIds:string[]}[] {
  return state.operations.events.records.filter(record=>record.kind==='negative'&&record.state==='pending'&&record.category==='nature').map(record=>({day:record.onsetDay,eventId:record.id,type:record.type,weather:record.weather??(record.type==='flood'?'river':'dry'),card:interrupts(record),band:record.band,siteIds:[...record.siteIds]})).sort((a,b)=>a.day-b.day||a.eventId.localeCompare(b.eventId));
}
/** Take an action on a warning card. One action per warning; it cannot be taken back. */
export function prepareEvent(state:GameState,id:string,actionId:string):void {
  const {events}=state.operations,record=events.records.find(item=>item.id===id),day=dayOf(state);
  if(!record||record.state!=='pending'||record.kind!=='negative'||day>=record.onsetDay)throw new Error('This warning can no longer be answered');
  if(record.prepared.length>0)throw new Error('This warning has been answered');
  const course=eventCourses(state,record).find(item=>item.stage==='warning'&&item.id===actionId);
  if(!course||!course.available)throw new Error(`Unknown or unavailable action: ${actionId}`);
  record.prepared=[course.id];record.acknowledged=true;
  const context=contextOf(record,events.difficulty);
  // An overhaul ordered from the warning is the ordinary one at its ordinary price; the train goes in at its next stop.
  if(course.flags.includes('overhaul')){const train=state.trains.find(item=>item.id===record.siteIds[0]),service=train&&state.operations.trainServices[train.id];if(train&&service)service.overhaulOrdered??=homeWorks(state,train)?'works':'contract';}
  if(course.flags.includes('paid-ahead'))book(state,record,course.cost,`Event: ${record.type} (${course.id})`);
  if(course.preSlowMps!==null)for(const edgeId of cautionEdges(state,record))addModifier(events,{kind:'edge-speed',edgeId,speedMps:course.preSlowMps,eventId:record.id,fromDay:orderFromDay(record,day),untilDay:record.onsetDay});
  if(course.flags.includes('held'))for(const edgeId of siteEdges(state,record))addModifier(events,{kind:'edge-closed',edgeId,state:'closed',eventId:null,fromDay:record.onsetDay,untilDay:record.onsetDay+1});
  record.revenueLost+=Math.round(preLoss(course,context));
}
/** Answer the card of a running event: a response to a misfortune, or one decision per engine on the boiler card. */
export function answerEvent(state:GameState,id:string,choiceId:string,subjectId?:string):void {
  const record=state.operations.events.records.find(item=>item.id===id),day=dayOf(state);
  if(!record||record.state!=='active'||!record.needsDecision)throw new Error('This event is not waiting for a decision');
  if(record.type==='boiler'){decideBoiler(state,record,subjectId??'',choiceId,false);return;}
  const course=eventCourses(state,record).find(item=>item.stage==='onset'&&item.id===choiceId);
  if(!course||!course.available)throw new Error(`Unknown or unavailable response: ${choiceId}`);
  endModifiers(state.operations.events,record.id,day);record.choice=course.id;applyCourse(state,record,course,day);
}

function chronicle(state:GameState,record:EventRecord,struck:boolean,day:number):void {
  const {events}=state.operations,list=record.kind==='negative'?eventCourses(state,record):[],chosen=record.choice??record.prepared[0]??null,others=list.filter(course=>course.stage===(list.some(item=>item.stage==='onset')?'onset':'warning')&&course.id!==chosen).map(course=>course.estimateStruck);
  const entry:ChronicleEntry={id:record.id,type:record.type,category:record.category,kind:record.kind,class:record.class,siteKind:record.siteKind,siteIds:[...record.siteIds],siteName:siteName(state,record),year:yearAt(state,record.onsetDay*1200),dayOfYear:record.onsetDay%calendarOf(state).daysPerYear+1,weather:record.weather,
    warnedDay:record.warnedDay,onsetDay:record.onsetDay,endDay:day,struck,choice:chosen,defaultUsed:record.defaultUsed,// No revenue figure and no estimate of what another answer would have cost: neither has been shown to predict.
    costBooked:record.costBooked,revenueLost:0,alternativeEstimate:null,
    mitigations:record.prepared.filter(id=>id!=='keep'&&id!=='run'&&id!=='carry-on'),titleKey:`chronicle.${record.type}.title`,textKey:`chronicle.${record.type}.${struck?chosen??'struck':record.data.withdrawn===1?'withdrawn':record.data.overhauled===1?'overhauled':'spared'}`,params:{site:siteName(state,record),places:record.siteIds.length,cost:record.costBooked,days:day-record.onsetDay,...(record.data.carried!==undefined?{carried:record.data.carried,leftBehind:record.data.leftBehind??0}:{})},position:sitePosition(state,record)};
  events.chronicle=Object.freeze([...events.chronicle,Object.freeze(entry)].slice(-CHRONICLE_LIMIT)) as ChronicleEntry[];
  events.records=events.records.filter(item=>item.id!==record.id);endModifiers(events,record.id,day);
}

// ---- The boiler certificate: a duty with a date, never rolled. ----
const isSteam=(train:Pick<Train,'locomotiveId'>):boolean=>vehicleDefinition(train.locomotiveId)?.traction==='steam';
const extensionCost=(train:Pick<Train,'locomotiveId'>):Money=>Math.round((vehicleDefinition(train.locomotiveId)?.purchaseCost??0)*BOILER_EXTENSION_SHARE);
function decideBoiler(state:GameState,record:EventRecord,trainId:string,choice:string,byDefault:boolean):void {
  const train=state.trains.find(item=>item.id===trainId),service=train&&state.operations.trainServices[train.id];
  if(!train||!service||!record.siteIds.includes(trainId)||record.decisions[trainId])throw new Error('This engine is not waiting for a decision');
  const day=dayOf(state),years=calendarOf(state).daysPerYear;
  if(choice==='extend'){book(state,record,extensionCost(train),'Boiler certificate extended');service.certifiedUntilDay=Math.max(day,service.certifiedUntilDay??day)+BOILER_EXTENSION_YEARS*years;service.boilerExtended=true;}
  else if(choice==='overhaul'){service.overhaulOrdered??='contract';service.boilerOverhaul=true;service.certifiedUntilDay=Math.max(service.certifiedUntilDay??day,day+BOILER_NOTICE_DAYS);}
  else if(choice==='lay-up'){if(!train.motion.arrived&&train.phase!=='idle'&&train.motion.distanceM>0)throw new Error('The engine must stand at a station to be laid up');takeOut(service,'reserve');}
  else throw new Error(`Unknown decision: ${choice}`);
  record.decisions={...record.decisions,[trainId]:choice};if(byDefault)record.defaultUsed=true;
  if(record.siteIds.every(id=>record.decisions[id])){record.needsDecision=false;record.endDay=day;}
}
function boilerDuties(state:GameState,day:number):void {
  const {events}=state.operations,years=calendarOf(state).daysPerYear,open=events.records.find(record=>record.type==='boiler');
  // A new steam engine is certified for eight years from the day it first runs.
  for(const train of state.trains){const service=state.operations.trainServices[train.id];if(service&&isSteam(train)&&service.certifiedUntilDay===undefined)service.certifiedUntilDay=day-service.ageDays+8*years;}
  const due=state.trains.filter(train=>{const service=state.operations.trainServices[train.id];return service!==undefined&&isSteam(train)&&service.certifiedUntilDay!==undefined&&!service.boilerOverhaul&&service.status!=='overhaul';});
  // The calendar lists every certificate with its date, years ahead.
  const list=(card:EventRecord|undefined)=>{events.calendar=[...events.calendar.filter(entry=>entry.kind!=='boiler'),...due.map(train=>({day:state.operations.trainServices[train.id]!.certifiedUntilDay!,kind:'boiler' as const,refId:train.id,eventId:card?.siteIds.includes(train.id)?card.id:null}))].sort((a,b)=>a.day-b.day||a.refId.localeCompare(b.refId));};
  list(open);
  if(open) {
    // On its date an engine without a decision runs on at reduced pressure: the extension is the default.
    for(const trainId of open.siteIds){const service=state.operations.trainServices[trainId as Id<'train'>];if(!service){open.decisions={...open.decisions,[trainId]:'gone'};continue;}if(!open.decisions[trainId]&&(service.certifiedUntilDay??Infinity)<=day)decideBoiler(state,open,trainId,'extend',true);}
    if(open.siteIds.every(id=>open.decisions[id])){open.needsDecision=false;open.endDay??=day;}
    return;
  }
  // One card a year lists every certificate that runs out within the notice or before the year ends.
  const yearEnd=(Math.floor(day/years)+1)*years,soon=due.filter(train=>{const until=state.operations.trainServices[train.id]!.certifiedUntilDay!;return until-day<=BOILER_NOTICE_DAYS;}),listed=soon.length?due.filter(train=>{const until=state.operations.trainServices[train.id]!.certifiedUntilDay!;return until-day<=BOILER_NOTICE_DAYS||until<yearEnd;}):[];
  if(listed.length===0)return;
  const first=Math.min(...listed.map(train=>state.operations.trainServices[train.id]!.certifiedUntilDay!)),p30=sizingProfit(state);
  const card:EventRecord={id:eventId(state),type:'boiler',category:'machine',kind:'duty',class:0,state:'active',siteKind:'train',siteIds:listed.map(train=>train.id),lineId:null,warnedDay:day,onsetDay:Math.max(day,first),endDay:null,band:'certain',strikeU:0,magnitudeU:0,riskU:0,p30,plannedImpact:listed.reduce((sum,train)=>sum+extensionCost(train),0)/p30,prepared:[],choice:null,decisions:{},defaultUsed:false,needsDecision:true,decideByDay:Math.max(day,first),costBooked:0,revenueLost:0,data:{},factors:['factor.certificate'],weather:null};
  events.records=[...events.records,card];list(card);
}

// ---- The regional exhibition: an announced opportunity. ----
function exhibitionTown(state:GameState):Id<'town'>|null {
  const coverage=townCoverage(state),called=new Set(state.routes.filter(route=>state.trains.some(train=>train.routeId===route.id)).flatMap(route=>route.stops));
  const served=[...state.towns].filter(town=>{const station=coverage.get(town.id);return station!==undefined&&called.has(station);}).sort((a,b)=>b.population-a.population||a.id.localeCompare(b.id));
  // The second largest served town, so that it is never simply the company's biggest market.
  return (served[1]??null)?.id??null;
}
function announceExhibition(state:GameState,townId:Id<'town'>,day:number):void {
  const {events}=state.operations,rules=EVENT_RULES.exhibition,years=calendarOf(state).daysPerYear,monthDays=years/12,lead=years===360?eventDefinitions.exhibition.leadDays:rules.leadShortDays;
  // It opens in summer: the first day of June, July or August that leaves the full notice.
  let onset=day+lead;while(![5,6,7].includes(Math.floor((onset%years)/monthDays)))onset++;
  const coverage=townCoverage(state),stationId=coverage.get(townId)??null,town=state.towns.find(item=>item.id===townId)!,arrivals=state.towns.reduce((sum,origin)=>sum+(origin.id===townId?0:dailyPassengerAllocations(origin,state.towns).get(townId)??0),0),visitors=Math.round(arrivals*(rules.factor-1)*rules.days);
  const id=eventId(state);
  events.records=[...events.records,{id,type:'exhibition',category:'people',kind:'good',class:0,state:'pending',siteKind:'town',siteIds:[townId],lineId:null,warnedDay:day,onsetDay:onset,endDay:null,band:'certain',strikeU:0,magnitudeU:0,riskU:0,p30:sizingProfit(state),plannedImpact:0,prepared:[],choice:null,decisions:{},defaultUsed:false,needsDecision:false,decideByDay:null,costBooked:0,revenueLost:0,data:{visitors,limit:Math.round(visitors*rules.leftBehindShare),population:town.population},factors:['factor.announced'],weather:null}];
  events.calendar=[...events.calendar,{day:onset,kind:'exhibition' as const,refId:townId,eventId:id}].sort((a,b)=>a.day-b.day||a.refId.localeCompare(b.refId));
  events.contracts=[...events.contracts,{id:events.nextId++,eventId:id,cargo:'passengers',fromStationId:null,toStationId:stationId,quantity:visitors,progress:0,startDay:onset,deadlineDay:onset+rules.days,premium:0,state:'open'}];
  events.director.goodDay.exhibition=day;events.director.lastGoodDay=day;
}
function advanceExhibitions(state:GameState,day:number):void {
  const {events}=state.operations,rules=EVENT_RULES.exhibition;
  for(const record of events.records.filter(item=>item.type==='exhibition')) {
    const townId=record.siteIds[0] as Id<'town'>;
    if(record.state==='pending'&&day>=record.onsetDay){record.state='active';record.endDay=record.onsetDay+rules.days;addModifier(events,{kind:'town-demand',townId,factor:rules.factor,eventId:record.id,fromDay:day,untilDay:record.endDay});events.gaveUp={...events.gaveUp,[townId]:0};}
    else if(record.state==='active'&&record.endDay!==null&&day>=record.endDay) {
      const leftBehind=events.gaveUp[townId]??0,contract=events.contracts.find(item=>item.eventId===record.id),well=leftBehind<=(record.data.limit??0);
      // Too many left standing and the town travels a little less for a year; carried well, a little more.
      addModifier(events,{kind:'town-demand',townId,factor:1+(well?1:-1)*rules.after.factor,eventId:null,fromDay:day,untilDay:day+rules.after.days});
      record.data.carried=contract?.progress??0;record.data.leftBehind=leftBehind;record.choice=well?'carried':'left-behind';
      events.contracts=events.contracts.filter(item=>item.eventId!==record.id);const {[townId]:_,...rest}=events.gaveUp;events.gaveUp=rest;
      events.calendar=events.calendar.filter(entry=>entry.eventId!==record.id);
      chronicle(state,record,true,day);
    }
  }
}
/** Passengers delivered at a station count toward an open contract for it. Called when fares are paid. */
export function countDelivered(state:GameState,stationId:Id<'station'>,quantity:number):void {
  const {contracts}=state.operations.events;if(contracts.length===0||quantity<=0)return;
  const day=dayOf(state);for(const contract of contracts)if(contract.state==='open'&&contract.cargo==='passengers'&&contract.toStationId===stationId&&day>=contract.startDay&&day<contract.deadlineDay)contract.progress+=quantity;
}

const earningTrains=(state:GameState):number=>state.trains.filter(train=>train.routeId!==null&&(state.operations.trainServices[train.id]?.revenue??0)>0).length;
/** The director's view of the company today. */
export function riskSnapshot(state:GameState,input:RiskInput=riskInput(state)):RiskSnapshot {
  const {events}=state.operations,day=dayOf(state),summary=riskSummary(input),p30=sizingProfit(state);
  let listed:ReturnType<typeof riskCandidates>|null=null;
  const lastMonth=recentPeriodAverage(state,account=>account.revenue-account.operatingCost,1),served=new Set(state.trains.filter(train=>train.routeId!==null&&inService(state.operations.trainServices[train.id])).map(train=>train.routeId));
  const duties=state.trains.flatMap(train=>{const until=state.operations.trainServices[train.id]?.certifiedUntilDay;return isSteam(train)&&until!==undefined&&until>=day&&until-day<400?[{day:until,impact:extensionCost(train)/p30}]:[];});
  const town=events.records.some(record=>record.type==='exhibition')||(events.director.goodDay.exhibition!==undefined&&day-events.director.goodDay.exhibition<EVENT_RULES.exhibition.cooldownDays)?null:exhibitionTown(state);
  return {day,difficulty:events.difficulty,seed:events.seed,lines:served.size,trains:input.trains.length,earningTrains:earningTrains(state),graceFromDay:events.enabledDay??0,
    profitPositive:(lastMonth??0)>0,tutorialDone:state.learning?.status!=='active',rescuePlan:state.company.bank.loans.some(loan=>loan.rescue),missedTwo:state.company.bank.loans.some(loan=>loan.missedInRow>=2),p30,risk:summary.risk,
    cardOpen:waitingCards(state).some(record=>record.kind==='negative'),hasWorks:Object.keys(state.operations.wear.works).length>0,candidates:()=>listed??=riskCandidates(input),tracked:summary.tracked,
    active:events.records.filter(record=>record.kind==='negative'&&record.state==='active').map(record=>({id:record.id,class:record.class,closure:true,endDay:record.endDay})),duties,goodCandidates:town?[{type:'exhibition',siteId:town,weight:1}]:[]};
}

/** One day of events, at the day boundary and after upkeep, bank and accounts: end what is over, apply defaults, resolve
 * the strikes that are due, let the director roll, and keep duties and offers. The order is fixed. */
export function advanceEvents(state:GameState):void {
  const {events}=state.operations,day=dayOf(state),years=calendarOf(state).daysPerYear;
  dropExpiredModifiers(events,day);
  if(events.difficulty!=='off')recordTakings(state);
  // A change of difficulty takes effect with the new calendar year.
  if(events.nextDifficulty!==null&&day%years===0){if(events.difficulty==='off'&&events.nextDifficulty!=='off')events.enabledDay=day;events.difficulty=events.nextDifficulty;events.nextDifficulty=null;}
  // With difficulty "off", and during the guided introduction, nothing new begins; what is running is still brought to its end.
  const quiet=events.difficulty==='off'||!wearRuns(state);
  if(quiet&&events.records.length===0)return;
  // Failed trains: cleared from their section, then mended, then back.
  for(const record of events.records)if(record.type==='failed'&&record.state==='active'&&!record.needsDecision){const train=state.trains.find(item=>item.id===record.siteIds[0]),service=train&&state.operations.trainServices[train.id];if(train&&service){if(service.status==='failed'&&day>=(record.data.clearDay??0))takeOut(service,'overhaul',record.data.backDay??day);}}
  for(const train of state.trains){const service=state.operations.trainServices[train.id];if(service?.status==='failed'&&service.outUntilDay!==undefined&&service.outUntilDay<=day)returnToTraffic(state,train);}
  advanceExhibitions(state,day);
  for(const record of [...events.records])if(record.state==='active'&&record.endDay!==null&&!record.needsDecision&&day>=record.endDay&&record.type!=='exhibition')chronicle(state,record,true,day);
  // Cards nobody answered: the default applies at its deadline.
  for(const record of events.records)if(record.kind==='negative'&&record.state==='active'&&record.needsDecision&&record.decideByDay!==null&&day>=record.decideByDay){const course=defaultCourse(eventCourses(state,record),record.type,'onset');if(course){endModifiers(events,record.id,day);record.choice=course.id;record.defaultUsed=true;applyCourse(state,record,course,day);}}
  // Strikes that are due.
  const due:Resolution[]=[];
  // A warning is withdrawn when the company goes into a rescue plan or falls back into its grace period: nothing strikes a railway in that state.
  if(state.company.bank.loans.some(loan=>loan.rescue)||events.director.graceEndedDay!==null&&earningTrains(state)<2)for(const record of [...events.records])if(record.kind==='negative'&&record.state==='pending'){record.data.withdrawn=1;due.push({id:record.id,struck:false});endModifiers(events,record.id,day);chronicle(state,record,false,day);}
  for(const record of [...events.records]) {
    if(record.kind!=='negative'||record.state!=='pending'||record.onsetDay>day)continue;
    const list=eventCourses(state,record),prepared=list.find(course=>course.stage==='warning'&&course.id===record.prepared[0])??defaultCourse(list,record.type,'warning'),train=record.siteKind==='train'?state.trains.find(item=>item.id===record.siteIds[0]):undefined;
    // An engine that went into the works in time cannot fail on the road. One that is merely out of traffic on the day (in
    // reserve, laid up, stuck elsewhere) has not escaped: the failure waits for its return.
    const service=train&&state.operations.trainServices[train.id];
    if(record.siteKind==='train'&&service&&!inService(service)&&service.status!=='overhaul'&&service.condition<BAND_FLOOR.good){record.onsetDay=day+1;const onset=events.director.onsets.find(item=>item.id===record.id);if(onset)onset.day=day+1;continue;}
    const overhauled=record.siteKind==='train'&&service!==undefined&&(service.status==='overhaul'||service.condition>=BAND_FLOOR.good);if(overhauled||record.prepared[0]==='overhaul')record.data.overhauled=1;
    // A site that is gone cannot be hit.
    const possible=record.siteKind==='train'?train!==undefined&&!overhauled:siteEdges(state,record).length>0;
    const struck=possible&&strikes(record.strikeU,bandChance(record.band)*(prepared?.strikeFactor??1));
    due.push({id:record.id,struck});endModifiers(events,record.id,day);
    if(!struck){chronicle(state,record,false,day);continue;}
    record.state='active';
    const onset=list.filter(course=>course.stage==='onset'&&course.available);
    if(onset.length===0&&prepared){if(record.prepared.length===0){record.prepared=[prepared.id];record.defaultUsed=true;}applyCourse(state,record,prepared,day);continue;}
    // Until the card is answered the site is shut (or the train stands): the default follows within a day.
    record.needsDecision=true;record.decideByDay=day+(pausesOnCards(state)?1:3);
    if(record.siteKind==='edge'){const found=record.type!=='brokenrail'||record.data.sparse===1;for(const edgeId of siteEdges(state,record))addModifier(events,found?{kind:'edge-closed',edgeId,state:'closed',eventId:record.id,fromDay:day,untilDay:null}:{kind:'edge-speed',edgeId,speedMps:EVENT_RULES.brokenrail.spotMps,eventId:record.id,fromDay:day,untilDay:null});}
    else if(train){const service=state.operations.trainServices[train.id]!;service.status='failed';delete service.outUntilDay;train.speedMps=0;}
  }
  if(!quiet)boilerDuties(state,day);
  for(const record of [...events.records])if(record.type==='boiler'&&record.endDay!==null&&!record.needsDecision)chronicle(state,record,true,day);
  const input=riskInput(state),snapshot=riskSnapshot(state,input);
  // The director is told what struck even while it may open nothing.
  if(quiet){stepDirector(events.director,{...snapshot,difficulty:'off'},due);return;}
  // The first card of a career is an announced opportunity.
  if(snapshot.goodCandidates.length>0&&day>=GOOD_FROM_DAY&&events.director.goodDay.exhibition===undefined)announceExhibition(state,snapshot.goodCandidates[0]!.siteId as Id<'town'>,day);
  const output=stepDirector(events.director,{...snapshot,goodCandidates:events.records.some(record=>record.type==='exhibition')?[]:snapshot.goodCandidates},due);
  if(output.good?.type==='exhibition')announceExhibition(state,output.good.siteId as Id<'town'>,day);
  if(output.commitment)commit(state,output.commitment,input);
}
export type {EventTypeId};
