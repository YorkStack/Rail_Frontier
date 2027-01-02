import {vehicleDefinition} from '../content/vehicles.js';
import {AGE_WEAR_PER_YEAR,BAND_FLOOR,BOILER_EXTENSION_FORCE,BRIDGE_WEAR_PER_TONNE,HEAVY_LOAD_FACTOR,HEAVY_LOAD_SHARE,LOCO_WEAR_PER_M,OVERHAUL_FLOOR,OVERHAUL_FULL_YEARS,OVERHAUL_LOSS_PER_YEAR,RENEWAL,SPAN_COST_WEIGHT,STEEP_GRADE_PERMILLE,STEEP_WEAR_FACTOR,STOCK_BAND,STOCK_WEAR_PER_M,STRUCTURE_AGE_WEAR_PER_YEAR,TIGHT_RADIUS_M,TIGHT_WEAR_FACTOR,TRACK_AGE_WEAR_PER_YEAR,TRACK_BAND_SPEED,TRACK_CRAWL_BELOW,TRACK_CRAWL_MPS,TRACK_WEAR_PER_TONNE,TURNOUT_WEAR_PER_PASS,UPKEEP,WORKS} from '../content/wear.js';
import type {ConditionBand,EdgeWear,WearState} from '../domain/events.js';
import type {GameState,Id,Money,Train} from '../domain/model.js';
import {compileCurve} from '../rail/geometry.js';
import {accountingMonth} from './accounting.js';
import {eventSpeedCaps,trainModifiers} from './modifiers.js';
import {GRAVITY} from './traction.js';

type Service=GameState['operations']['trainServices'][Id<'train'>];
const OPERATING_YEAR_DAYS=360;
export const dayOf=(state:Pick<GameState,'tick'>):number=>Math.floor(state.tick/1200);
export const bandOf=(condition:number):ConditionBand=>condition>=BAND_FLOOR.good?'good':condition>=BAND_FLOOR.worn?'worn':condition>=BAND_FLOOR.poor?'poor':'bad';
/** Wear stands still with difficulty "off" and during the guided introduction. */
export const wearRuns=(state:Pick<GameState,'operations'|'learning'>):boolean=>state.operations.events.difficulty!=='off'&&state.learning?.status!=='active';
export const newEdgeWear=(builtDay:number,spans:number):EdgeWear=>({builtDay,condition:1,tonnes:0,upkeep:'standard',structures:Array.from({length:spans},()=>1)});
/** A train's band follows the worse of its locomotive and its wagons. */
export const trainCondition=(service:Pick<Service,'condition'|'stockCondition'>):number=>Math.min(service.condition,service.stockCondition??1);
export const inService=(service:Pick<Service,'status'>|undefined):boolean=>service?.status===undefined;
/** Whether the train stands on the track: a failed train does, one in the works or in reserve does not. */
export const onTrack=(service:Pick<Service,'status'>|undefined):boolean=>service?.status!=='overhaul'&&service?.status!=='reserve';

/** What wear and modifiers do to one train: factors on running cost, top speed and tractive force, and a speed cap. */
export function trainLimits(state:Pick<GameState,'tick'|'operations'>,trainId:Id<'train'>):{cost:number;speed:number;force:number;speedCapMps:number} {
  const service=state.operations.trainServices[trainId],band=STOCK_BAND[bandOf(service?trainCondition(service):1)],speed=STOCK_BAND[bandOf(service?.condition??1)].speed;
  if(band.cost===1&&speed===1&&!service?.boilerExtended&&!service?.sparkArrester&&state.operations.events.modifiers.length===0)return {cost:1,speed:1,force:1,speedCapMps:Infinity};
  const modifiers=trainModifiers(state,trainId);
  return {cost:band.cost,speed,force:(service?.boilerExtended?BOILER_EXTENSION_FORCE:1)*(service?.sparkArrester?.95:1)*modifiers.forceFactor,speedCapMps:modifiers.speedCapMps};
}
const trackCap=(condition:number,lineSpeedMps:number):number=>condition<TRACK_CRAWL_BELOW?Math.min(TRACK_CRAWL_MPS,lineSpeedMps*TRACK_BAND_SPEED.bad):lineSpeedMps*TRACK_BAND_SPEED[bandOf(condition)];
const capCaches=new WeakMap<object,{edges:object;revision:number;day:number;caps:Map<Id<'edge'>,number>}>();
/** The speed each edge allows today where that is below its line speed: worn track and structures, and whatever events
 * and works impose. Edges at line speed are not in the map. Trains and the forecast both read it. */
export function speedCaps(state:Pick<GameState,'tick'|'railway'|'operations'>):ReadonlyMap<Id<'edge'>,number> {
  const {wear,events}=state.operations,day=dayOf(state);let cache=capCaches.get(state.operations);
  if(!cache||cache.edges!==wear.edges||cache.revision!==events.revision||cache.day!==day) {
    const caps=new Map<Id<'edge'>,number>(eventSpeedCaps(state));
    const worn=(Object.entries(wear.edges) as [Id<'edge'>,EdgeWear][]).filter(([,item])=>Math.min(item.condition,...item.structures)<BAND_FLOOR.worn);
    if(worn.length>0){const limits=new Map(state.railway.edges.map(edge=>[edge.id,edge.speedLimitMps]));for(const [edgeId,item] of worn){const limit=limits.get(edgeId);if(limit!==undefined)caps.set(edgeId,Math.min(caps.get(edgeId)??Infinity,trackCap(Math.min(item.condition,...item.structures),limit)));}}
    cache={edges:wear.edges,revision:events.revision,day,caps};capCaches.set(state.operations,cache);
  }
  return cache.caps;
}
export const edgeSpeedMps=(state:Pick<GameState,'tick'|'railway'|'operations'>,edge:{id:Id<'edge'>;speedLimitMps:number}):number=>Math.min(edge.speedLimitMps,speedCaps(state).get(edge.id)??Infinity);

const lengthCaches=new WeakMap<object,Map<Id<'edge'>,number>>();
export function edgeLengths(state:Pick<GameState,'railway'>):ReadonlyMap<Id<'edge'>,number> {
  let lengths=lengthCaches.get(state.railway);
  if(!lengths){lengths=new Map(state.railway.edges.map(edge=>[edge.id,compileCurve(edge.curve).lengthM]));lengthCaches.set(state.railway,lengths);}
  return lengths;
}
const grossTonnes=(train:Train):number=>[train.locomotiveId,...train.vehicleIds].reduce((sum,id)=>sum+(vehicleDefinition(id)?.massKg??0),0)/1000+train.cargo.reduce((sum,lot)=>sum+(lot.kind==='passengers'?lot.quantity*.075:lot.kind==='mail'?lot.quantity*.02:lot.quantity),0);
/** Count one run of a train over one edge: tonnes for the track, wear-weighted metres for engine and wagons, a pass for the
 * turnout it leaves over. Called when the train's head leaves the edge. Nothing is counted while wear stands still. */
export function recordRun(state:GameState,train:Train,edgeId:Id<'edge'>,lengthM:number,leftAt:Id<'node'>|null):void {
  if(!wearRuns(state))return;
  const {wear}=state.operations,service=state.operations.trainServices[train.id],hazard=wear.hazards[edgeId],tonnes=grossTonnes(train);
  wear.traffic[edgeId]=(wear.traffic[edgeId]??0)+tonnes;
  if(leftAt&&wear.turnouts[leftAt])wear.passes[leftAt]=(wear.passes[leftAt]??0)+1;
  if(!service)return;
  const grade=(hazard?.gradePermille??0)/1000,force=[train.locomotiveId,...train.vehicleIds].reduce((sum,id)=>sum+(vehicleDefinition(id)?.tractiveForceN??0),0);
  service.wearM=(service.wearM??0)+lengthM*(grade*1000>STEEP_GRADE_PERMILLE?STEEP_WEAR_FACTOR:1);
  service.stockWearM=(service.stockWearM??0)+lengthM*(force>0&&tonnes*1000*GRAVITY*(grade+.002)>HEAVY_LOAD_SHARE*force?HEAVY_LOAD_FACTOR:1);
}
/** Add what worn stock cost on top of the normal running cost to this month's figure for the report. */
export function recordSurcharge(state:GameState,amount:number):void {
  if(amount<=0)return;
  const {wear}=state.operations,month=accountingMonth(state,state.tick),last=wear.surcharge.at(-1);
  if(last?.month===month)last.amount+=amount;else wear.surcharge=[...wear.surcharge,{month,amount}].slice(-24);
}
/** "Wear cost this month": what the band surcharges added to running cost in the current accounting month. */
export const wearCostThisMonth=(state:Pick<GameState,'tick'|'operations'|'daysPerYear'>):Money=>{const last=state.operations.wear.surcharge.at(-1);return last?.month===accountingMonth(state,state.tick)?Math.round(last.amount):0;};

/** The works a train is based at: the first works station its route calls at. */
export function homeWorks(state:Pick<GameState,'routes'|'operations'>,train:Pick<Train,'routeId'>):Id<'station'>|null {
  const route=train.routeId===null?null:state.routes.find(item=>item.id===train.routeId);
  return route?.stops.find(stop=>state.operations.wear.works[stop]!==undefined)??null;
}
const trackClassOf=(speedLimitMps:number):keyof typeof TRACK_WEAR_PER_TONNE=>speedLimitMps>=38?'mainline':speedLimitMps>=30?'regional':'local';
const freeze=<T>(value:T):T=>{if(value!==null&&typeof value==='object'&&!Object.isFrozen(value)){for(const child of Object.values(value))freeze(child);Object.freeze(value);}return value;};

/**
 * One day of wear: engines and wagons by what they ran, track by the tonnes it carried, everything a little by age.
 * Nothing here ever closes a line or stops a train: a worn asset only gets slower and dearer to run.
 * Track records are replaced, never edited in place, so published snapshots can share them.
 */
export function advanceWear(state:GameState):void {
  const {wear,trainServices,infrastructure}=state.operations,perDay=1/OPERATING_YEAR_DAYS;
  if(!wearRuns(state)){if(Object.keys(wear.traffic).length)wear.traffic={};if(Object.keys(wear.passes).length)wear.passes={};return;}
  for(const train of state.trains) {
    const service=trainServices[train.id];if(!service)continue;
    const ran=service.wearM??0,stockRan=service.stockWearM??0;if(service.wearM!==undefined)delete service.wearM;if(service.stockWearM!==undefined)delete service.stockWearM;
    if(!onTrack(service))continue;
    const traction=vehicleDefinition(train.locomotiveId)?.traction??'none',home=homeWorks(state,train)?WORKS.homeWearFactor:1;
    service.condition=Math.max(0,service.condition-(ran*LOCO_WEAR_PER_M[traction]+AGE_WEAR_PER_YEAR*perDay)*home);
    if(train.vehicleIds.length>0)service.stockCondition=Math.max(0,(service.stockCondition??1)-(stockRan*STOCK_WEAR_PER_M+AGE_WEAR_PER_YEAR*perDay)*home);
  }
  const limits=new Map(state.railway.edges.map(edge=>[edge.id,edge.speedLimitMps])),edges:WearState['edges']={};
  for(const [edgeId,record] of Object.entries(infrastructure) as [Id<'edge'>,typeof infrastructure[Id<'edge'>]][]) {
    const limit=limits.get(edgeId);if(limit===undefined)continue;
    const old=wear.edges[edgeId]??newEdgeWear(dayOf(state),record.spans.length);
    // Station tracks belong to the station and are kept up with it.
    if(record.spans.every(span=>span.kind==='station')){edges[edgeId]=old;continue;}
    const tonnes=wear.traffic[edgeId]??0,hazard=wear.hazards[edgeId],upkeep=UPKEEP[old.upkeep].wear;
    const shape=((hazard?.minRadiusM??Infinity)<TIGHT_RADIUS_M?TIGHT_WEAR_FACTOR:1)*((hazard?.gradePermille??0)>STEEP_GRADE_PERMILLE?STEEP_WEAR_FACTOR:1);
    const structures=old.structures.length===record.spans.length?old.structures:record.spans.map(()=>Math.min(1,...old.structures));
    edges[edgeId]={...old,tonnes:old.tonnes+tonnes,condition:Math.max(0,old.condition-(tonnes*TRACK_WEAR_PER_TONNE[trackClassOf(limit)]*shape+TRACK_AGE_WEAR_PER_YEAR*perDay)*upkeep),
      structures:structures.map((value,index)=>{const kind=record.spans[index]!.kind;return kind==='bridge'||kind==='tunnel'?Math.max(0,value-STRUCTURE_AGE_WEAR_PER_YEAR*perDay-(kind==='bridge'?tonnes*BRIDGE_WEAR_PER_TONNE:0)):value;})};
  }
  const turnouts:WearState['turnouts']={};
  for(const nodeId of Object.keys(state.operations.network.turnouts) as Id<'node'>[]){const old=wear.turnouts[nodeId]??{condition:1,passes:0},passes=wear.passes[nodeId]??0;turnouts[nodeId]={condition:Math.max(0,old.condition-passes*TURNOUT_WEAR_PER_PASS-AGE_WEAR_PER_YEAR*perDay*.5),passes:old.passes+passes};}
  wear.edges=freeze(edges);wear.turnouts=freeze(turnouts);wear.traffic={};wear.passes={};
}
/** Replace one edge's wear record. Records are shared with published snapshots and must not be edited in place. */
export function updateEdgeWear(state:Pick<GameState,'operations'>,edgeId:Id<'edge'>,patch:Partial<EdgeWear>|((old:EdgeWear)=>EdgeWear)):void {
  const {wear,infrastructure}=state.operations,old=wear.edges[edgeId]??newEdgeWear(0,infrastructure[edgeId]?.spans.length??0);
  wear.edges={...wear.edges,[edgeId]:typeof patch==='function'?patch(old):{...old,...patch}};
}
/** Give every edge and turnout a wear record and drop records of track that is gone. Run after each command. */
export function reconcileWear(state:Pick<GameState,'tick'|'railway'|'operations'>):void {
  const {wear,infrastructure,network}=state.operations,day=dayOf(state);
  for(const [edgeId,record] of Object.entries(infrastructure) as [Id<'edge'>,typeof infrastructure[Id<'edge'>]][]){const old=wear.edges[edgeId];if(!old)wear.edges[edgeId]=newEdgeWear(day,record.spans.length);else if(old.structures.length!==record.spans.length)wear.edges[edgeId]={...old,structures:record.spans.map(()=>Math.min(1,...old.structures))};}
  for(const edgeId of Object.keys(wear.edges) as Id<'edge'>[])if(!infrastructure[edgeId])delete wear.edges[edgeId];
  for(const edgeId of Object.keys(wear.traffic) as Id<'edge'>[])if(!infrastructure[edgeId])delete wear.traffic[edgeId];
  for(const nodeId of Object.keys(network.turnouts) as Id<'node'>[])wear.turnouts[nodeId]??={condition:1,passes:0};
  for(const nodeId of Object.keys(wear.turnouts) as Id<'node'>[])if(!network.turnouts[nodeId])delete wear.turnouts[nodeId];
  for(const nodeId of Object.keys(wear.passes) as Id<'node'>[])if(!network.turnouts[nodeId])delete wear.passes[nodeId];
}
/** An edge was cut in two: both halves inherit its condition, its measures and whatever is in force on it. */
export function splitEdgeRecords(state:Pick<GameState,'operations'>,oldId:Id<'edge'>,leftId:Id<'edge'>,rightId:Id<'edge'>):void {
  const {wear,events,infrastructure}=state.operations,old=wear.edges[oldId];
  if(old){for(const id of [leftId,rightId])wear.edges[id]={...old,structures:(infrastructure[id]?.spans??[]).map(()=>Math.min(1,...old.structures))};delete wear.edges[oldId];}
  delete wear.hazards[oldId];if(wear.traffic[oldId]!==undefined)delete wear.traffic[oldId];
  if(events.modifiers.some(modifier=>'edgeId' in modifier&&modifier.edgeId===oldId)){events.modifiers=events.modifiers.flatMap(modifier=>'edgeId' in modifier&&modifier.edgeId===oldId?[{...modifier,edgeId:leftId},{...modifier,id:events.nextId++,edgeId:rightId}]:[modifier]);events.revision++;}
  for(const record of events.records)if(record.siteKind==='edge'&&record.siteIds.includes(oldId))record.siteIds=record.siteIds.flatMap(id=>id===oldId?[leftId,rightId]:[id]);
}

/** The best condition an overhaul gives an engine of this age. */
export const overhaulTarget=(ageDays:number):number=>Math.max(OVERHAUL_FLOOR,1-Math.max(0,ageDays/OPERATING_YEAR_DAYS-OVERHAUL_FULL_YEARS)*OVERHAUL_LOSS_PER_YEAR);
/** The edges between two stations or junctions that contain this edge: what one renewal covers. */
export function sectionOf(state:Pick<GameState,'railway'|'operations'>,edgeId:Id<'edge'>):Id<'edge'>[] {
  const {infrastructure}=state.operations,open=(id:Id<'edge'>)=>infrastructure[id]!==undefined&&!infrastructure[id]!.spans.every(span=>span.kind==='station');
  if(!open(edgeId))return [];
  const at=new Map<Id<'node'>,Id<'edge'>[]>(),ends=new Map(state.railway.edges.map(edge=>[edge.id,[edge.from,edge.to] as const]));
  for(const edge of state.railway.edges)for(const node of [edge.from,edge.to]){const list=at.get(node);if(list)list.push(edge.id);else at.set(node,[edge.id]);}
  const section=new Set<Id<'edge'>>([edgeId]),queue=[edgeId];
  for(let edge=queue.pop();edge!==undefined;edge=queue.pop())for(const node of ends.get(edge)!){const incident=at.get(node)!;if(incident.length!==2)continue;const other=incident.find(id=>id!==edge)!;if(open(other)&&!section.has(other)){section.add(other);queue.push(other);}}
  return [...section].sort((a,b)=>a.localeCompare(b));
}
/** What the ground spans of an edge cost to build: its price less the share of its bridges and tunnels. */
export function groundCost(state:Pick<GameState,'operations'>,edgeId:Id<'edge'>):Money {
  const record=state.operations.infrastructure[edgeId];if(!record)return 0;
  let ground=0,all=0;for(const span of record.spans){const weight=(span.endM-span.startM)*SPAN_COST_WEIGHT[span.kind];all+=weight;if(span.kind==='ground')ground+=weight;}
  return all>0?Math.round(record.constructionCost*ground/all):0;
}
export interface RenewalQuote {edgeIds:Id<'edge'>[];lengthM:number;cost:Money;days:number;mode:'closed'|'traffic';byWorks:boolean;/** Mean condition of the section today. */condition:number}
export function renewalQuote(state:Pick<GameState,'railway'|'operations'|'stations'>,edgeId:Id<'edge'>,mode:'closed'|'traffic',edgesOnly?:readonly Id<'edge'>[]):RenewalQuote {
  const edgeIds=edgesOnly?[...edgesOnly]:sectionOf(state,edgeId),lengths=edgeLengths(state),lengthM=edgeIds.reduce((sum,id)=>sum+(lengths.get(id)??0),0),byWorks=edgeIds.length>0&&worksInReach(state,edgeIds[0]!)!==null;
  const base=edgeIds.reduce((sum,id)=>sum+groundCost(state,id),0)*RENEWAL.share,days=Math.max(1,Math.ceil(lengthM/1000*(byWorks?RENEWAL.daysPerKmWorks:RENEWAL.daysPerKmContract)));
  return {edgeIds,lengthM,cost:Math.round(base*(mode==='traffic'?RENEWAL.underTraffic.cost:1)),days:mode==='traffic'?days*RENEWAL.underTraffic.days:days,mode,byWorks,condition:edgeIds.length?edgeIds.reduce((sum,id)=>sum+(state.operations.wear.edges[id]?.condition??1),0)/edgeIds.length:1};
}

/** Distance along the company's own track from a node to every node it can reach, in metres. */
export function trackDistances(state:Pick<GameState,'railway'>,from:Id<'node'>,limitM=Infinity):Map<Id<'node'>,number> {
  const lengths=edgeLengths(state),at=new Map<Id<'node'>,{to:Id<'node'>;lengthM:number}[]>();
  for(const edge of state.railway.edges){const lengthM=lengths.get(edge.id)!;for(const [a,b] of [[edge.from,edge.to],[edge.to,edge.from]] as const){const list=at.get(a);if(list)list.push({to:b,lengthM});else at.set(a,[{to:b,lengthM}]);}}
  const distances=new Map<Id<'node'>,number>([[from,0]]),open=[from];
  while(open.length){let best=0;for(let index=1;index<open.length;index++)if(distances.get(open[index]!)!<distances.get(open[best]!)!)best=index;const node=open.splice(best,1)[0]!,distance=distances.get(node)!;
    for(const next of at.get(node)??[]){const total=distance+next.lengthM;if(total<=limitM&&total<(distances.get(next.to)??Infinity)){if(!distances.has(next.to))open.push(next.to);distances.set(next.to,total);}}}
  return distances;
}
const reaches=new WeakMap<object,{works:string;nodes:Map<Id<'node'>,{stationId:Id<'station'>;distanceM:number}>}>();
/** For every node within reach of a works: the nearest works and the distance along the track. Kept until track or works change. */
function worksReach(state:Pick<GameState,'railway'|'operations'|'stations'>):Map<Id<'node'>,{stationId:Id<'station'>;distanceM:number}> {
  const ids=(Object.keys(state.operations.wear.works) as Id<'station'>[]).sort(),works=ids.join(',');let cache=reaches.get(state.railway);
  if(!cache||cache.works!==works) {
    const nodes=new Map<Id<'node'>,{stationId:Id<'station'>;distanceM:number}>();
    for(const stationId of ids){const station=state.stations.find(item=>item.id===stationId);if(!station)continue;for(const [nodeId,distanceM] of trackDistances(state,station.nodeId,WORKS.reachM)){const old=nodes.get(nodeId);if(!old||distanceM<old.distanceM)nodes.set(nodeId,{stationId,distanceM});}}
    cache={works,nodes};reaches.set(state.railway,cache);
  }
  return cache.nodes;
}
/** The nearest works whose gang reaches this edge along the track, with the distance; null when none does. */
export function worksInReach(state:Pick<GameState,'railway'|'operations'|'stations'>,edgeId:Id<'edge'>):{stationId:Id<'station'>;distanceM:number}|null {
  if(Object.keys(state.operations.wear.works).length===0)return null;
  const edge=state.railway.edges.find(item=>item.id===edgeId);if(!edge)return null;
  const nodes=worksReach(state),a=nodes.get(edge.from),b=nodes.get(edge.to);
  return !a?b??null:!b||a.distanceM<=b.distanceM?a:b;
}
/** Days until a repair gang is at an edge: a day to turn out and a day per 3 km from the works, or the contractor's wait. */
export function gangDays(state:Pick<GameState,'railway'|'operations'|'stations'>,edgeId:Id<'edge'>):{days:number;byWorks:boolean;costFactor:number} {
  const works=worksInReach(state,edgeId);
  return works?{days:1+Math.ceil(works.distanceM/1000/WORKS.gangKmPerDay),byWorks:true,costFactor:1}:{days:WORKS.contractorDays,byWorks:false,costFactor:WORKS.contractorCost};
}
/** Days until a relief engine reaches an edge, and the works it comes from; null without one in reach. */
export function reliefDays(state:Pick<GameState,'railway'|'operations'|'stations'>,edgeId:Id<'edge'>):{days:number;stationId:Id<'station'>}|null {
  const edge=state.railway.edges.find(item=>item.id===edgeId);if(!edge)return null;let best:{days:number;stationId:Id<'station'>}|null=null;
  for(const [stationId,works] of Object.entries(state.operations.wear.works) as [Id<'station'>,WearState['works'][Id<'station'>]][]){if(!works.reliefTrainId)continue;const station=state.stations.find(item=>item.id===stationId);if(!station)continue;const distances=trackDistances(state,station.nodeId,WORKS.reachM),distanceM=Math.min(distances.get(edge.from)??Infinity,distances.get(edge.to)??Infinity);if(distanceM>WORKS.reachM)continue;const days=1+Math.ceil(distanceM/1000/WORKS.reliefKmPerDay);if(!best||days<best.days)best={days,stationId};}
  return best;
}
