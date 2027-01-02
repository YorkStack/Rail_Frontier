import {difficultyLevels,firstLineProfit30} from '../content/career.js';
import {industryDefinition} from '../content/industries.js';
import {orderRules,orderTemplate,orderTemplates,riskClasses,type OrderCondition,type OrderTemplate} from '../content/orders.js';
import {availableVehicles,vehicleDefinition} from '../content/vehicles.js';
import type {Commission,OrderObjective,OrderOffer,OrdersState,RiskBand} from '../domain/career.js';
import type {CargoKind,CargoLot,GameState,Id,Money,Station,Town,Train} from '../domain/model.js';
import {dailyMailDemand} from '../domain/operations.js';
import {derivative} from '../rail/constraints.js';
import {compileCurve} from '../rail/geometry.js';
import {stationHasExternalConnection,stationInternalEdges} from '../rail/station-layout.js';
import {ESTIMATE_DETOUR,ESTIMATE_GROUND_PER_M} from './advisor.js';
import {creditLineLimit,recentPeriodProfit} from './bank-credit-line.js';
import {currentYear} from './calendar.js';
import {noteGoodsDelivery,recordCommission} from './career.js';
import {ECONOMY_INTERVAL_TICKS} from './clock.js';
import {industryCoverage} from './coverage.js';
import {dailyPassengerAllocations} from './demand.js';
import {postTransaction} from './finance.js';

/**
 * The order book: a round of offers every 60 economic days, one commission running at a time.
 * Nothing here rolls dice after acceptance, and no offer depends on anything but the seed, the region, the round and
 * the company's own trailing figures, so loading a save gives the same offers again.
 */
const dayOf=(state:Pick<GameState,'tick'>):number=>Math.floor(state.tick/ECONOMY_INTERVAL_TICKS);
const PERIOD_DAYS=30,TRAILING_PERIODS=3;

/** FNV-1a over the parts, as an unsigned 32-bit number. */
export function hash32(...parts:(string|number)[]):number {
  let hash=0x811c9dc5;for(const char of parts.join('|')){hash^=char.codePointAt(0)!;hash=Math.imul(hash,0x01000193);}
  // One more mix, so that neighbouring rounds do not give neighbouring values.
  hash^=hash>>>15;hash=Math.imul(hash,0x2c1b3c6d);hash^=hash>>>12;hash=Math.imul(hash,0x297a2d39);hash^=hash>>>15;
  return hash>>>0;
}
const unit=(state:Pick<GameState,'campaignId'>,orders:Pick<OrdersState,'seed'>,round:number,channel:number,index:number):number=>hash32(orders.seed,state.campaignId,round,channel,index)/2**32;

// ---- places ---------------------------------------------------------------------------------------
/** The town a station belongs to for the order book: its own, or for a loading point the town nearest its works. */
export function stationTown(state:Pick<GameState,'stations'|'towns'|'industries'>,stationId:Id<'station'>):Id<'town'>|null {
  const station=state.stations.find(item=>item.id===stationId);if(!station)return null;
  if(station.townId)return station.townId;
  const industry=station.layout.kind==='works-siding'?state.industries.find(item=>item.id===(station.layout as Extract<Station['layout'],{kind:'works-siding'}>).industryId):undefined;if(!industry)return null;
  return [...state.towns].sort((a,b)=>Math.hypot(a.position.x-industry.position.x,a.position.z-industry.position.z)-Math.hypot(b.position.x-industry.position.x,b.position.z-industry.position.z)||a.id.localeCompare(b.id))[0]?.id??null;
}
/** Connected parts of the railway, by node. */
function components(state:Pick<GameState,'railway'>):Map<Id<'node'>,number> {
  const neighbours=new Map<Id<'node'>,Id<'node'>[]>(state.railway.nodes.map(node=>[node.id,[]])),label=new Map<Id<'node'>,number>();
  for(const edge of state.railway.edges){neighbours.get(edge.from)?.push(edge.to);neighbours.get(edge.to)?.push(edge.from);}
  let next=0;
  for(const node of state.railway.nodes){if(label.has(node.id))continue;const stack=[node.id];label.set(node.id,next);while(stack.length)for(const other of neighbours.get(stack.pop()!)??[])if(!label.has(other)){label.set(other,next);stack.push(other);}next++;}
  return label;
}
type NetworkState=Pick<GameState,'railway'|'stations'|'towns'|'industries'>;
interface NetworkFacts {
  /** Parts of the railway in which each town has a station with track. */
  townParts:Map<Id<'town'>,Set<number>>;
  /** The part that holds the most towns, and those towns. */
  main:number|null;mainTowns:Set<Id<'town'>>;
  worksParts:Map<string,Set<number>>;
}
function networkFacts(state:NetworkState):NetworkFacts {
  const label=components(state),townParts=new Map<Id<'town'>,Set<number>>(),worksParts=new Map<string,Set<number>>(),stationPart=new Map<Id<'station'>,number>();
  for(const station of state.stations) {
    const part=label.get(station.nodeId);if(part===undefined||!stationHasExternalConnection(state,station))continue;
    stationPart.set(station.id,part);
    if(station.townId){const parts=townParts.get(station.townId)??new Set<number>();parts.add(part);townParts.set(station.townId,parts);}
    if(station.layout.kind==='works-siding'){const industry=state.industries.find(item=>station.layout.kind==='works-siding'&&item.id===station.layout.industryId);if(industry){const parts=worksParts.get(industry.definitionId)??new Set<number>();parts.add(part);worksParts.set(industry.definitionId,parts);}}
  }
  for(const [industryId,stationId] of industryCoverage(state)){const industry=state.industries.find(item=>item.id===industryId),part=stationPart.get(stationId);if(!industry||part===undefined)continue;const parts=worksParts.get(industry.definitionId)??new Set<number>();parts.add(part);worksParts.set(industry.definitionId,parts);}
  const count=new Map<number,number>();for(const parts of townParts.values())for(const part of parts)count.set(part,(count.get(part)??0)+1);
  const main=[...count].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0]?.[0]??null;
  return {townParts,main,mainTowns:new Set([...townParts].filter(([,parts])=>main!==null&&parts.has(main)).map(([townId])=>townId)),worksParts};
}
const joined=(facts:NetworkFacts,a:Id<'town'>|undefined,b:Id<'town'>|undefined):boolean=>{const first=a&&facts.townParts.get(a),second=b&&facts.townParts.get(b);return Boolean(first&&second&&[...first].some(part=>second.has(part)));};
/** The first town outside the largest network, and its nearest neighbour on it. */
function townApart(state:NetworkState,facts:NetworkFacts):{to:Town;from:Town}|null {
  if(facts.mainTowns.size<2)return null;
  const to=state.towns.find(town=>!facts.mainTowns.has(town.id));if(!to)return null;
  const from=state.towns.filter(town=>facts.mainTowns.has(town.id)).sort((a,b)=>Math.hypot(a.position.x-to.position.x,a.position.z-to.position.z)-Math.hypot(b.position.x-to.position.x,b.position.z-to.position.z)||a.id.localeCompare(b.id))[0]!;
  return {to,from};
}

// ---- money ----------------------------------------------------------------------------------------
/**
 * Cash and the unused working-capital line. A founder loan of the last 30 days is taken off: it is paid out as cash and
 * is no cushion. A project loan is not, because the command that draws it spends it on the line or the train at once.
 */
export function liquidMeans(state:Readonly<GameState>):Money {
  const fresh=state.company.bank.loans.reduce((sum,loan)=>loan.kind!=='project'&&loan.startTick>state.tick-PERIOD_DAYS*ECONOMY_INTERVAL_TICKS?sum+loan.principal:sum,0);
  return Math.max(0,state.company.cash+creditLineLimit(state)-fresh);
}
/** The most deposit and penalty together a commission may put at risk on this level, today. */
export const exposureLimit=(state:Readonly<GameState>):Money=>state.career?Math.floor(liquidMeans(state)*difficultyLevels[state.career.difficulty].exposureLimit):0;
export const exposureOf=(offer:Pick<OrderOffer,'deposit'|'penalty'>):Money=>offer.deposit+offer.penalty;
/** The company's operating profit per 30 days that rewards are scaled by: the last 90 days, never below a first line's. */
export const rewardBase=(state:Readonly<GameState>):Money=>Math.max(firstLineProfit30(state.campaignId),Math.round(recentPeriodProfit(state)??0));
const roundMoney=(amount:number):Money=>Math.max(0,Math.round(amount/10_000)*10_000);

// ---- deliveries -----------------------------------------------------------------------------------
const deliveryKey=(cargo:CargoKind,townId:Id<'town'>):string=>`${cargo}|${townId}`;
function rollDeliveries(orders:OrdersState,day:number):void {
  const period=Math.floor(day/PERIOD_DAYS),shift=period-orders.deliveriesPeriod;if(shift<=0)return;
  for(const key of Object.keys(orders.deliveries)){const values=[...Array.from({length:Math.min(shift,TRAILING_PERIODS+1)},()=>0),...orders.deliveries[key]!].slice(0,TRAILING_PERIODS+1);if(values.some(value=>value>0))orders.deliveries[key]=values;else delete orders.deliveries[key];}
  orders.deliveriesPeriod=period;
}
/** Units of a cargo delivered at a town over the last three full 30-day periods, scaled to `days`. */
export function trailingDeliveries(orders:Pick<OrdersState,'deliveries'>,cargo:CargoKind,townId:Id<'town'>,days:number):number {
  const values=orders.deliveries[deliveryKey(cargo,townId)];if(!values)return 0;
  return Math.round(values.slice(1).reduce((sum,value)=>sum+value,0)*days/(TRAILING_PERIODS*PERIOD_DAYS));
}
const isFreight=(kind:CargoKind):boolean=>kind!=='passengers'&&kind!=='mail';
const carriesPassengers=(train:Pick<Train,'vehicleIds'>):boolean=>train.vehicleIds.some(id=>(vehicleDefinition(id)?.capacity.passengers??0)>0);
/** Called for every paid delivery. Only what was loaded after acceptance counts towards a running commission. */
export function noteDelivery(state:GameState,train:Pick<Train,'vehicleIds'>,stationId:Id<'station'>,lot:Pick<CargoLot,'kind'|'originId'|'loadedTick'>,quantity:number):void {
  if(quantity<=0)return;
  if(isFreight(lot.kind)&&!carriesPassengers(train))noteGoodsDelivery(state,quantity);
  const orders=state.orders;if(!orders)return;
  const townId=stationTown(state,stationId);if(!townId)return;
  rollDeliveries(orders,dayOf(state));
  const key=deliveryKey(lot.kind,townId),values=orders.deliveries[key]??=[0,0,0,0];values[0]!+=quantity;
  const active=orders.active,objective=active?.objective;
  if(active&&objective&&lot.loadedTick>active.acceptedTick) {
    if(objective.type==='deliver'&&objective.cargo===lot.kind&&objective.townId===townId)active.progress+=quantity;
    else if(objective.type==='connect'&&lot.kind==='passengers'&&objective.townId===townId)active.progress+=quantity;
    else if(objective.type==='line'&&(objective.toTownId===townId||objective.fromTownId===townId)){const origin=stationTown(state,lot.originId);if(origin!==townId&&(origin===objective.toTownId||origin===objective.fromTownId))active.progress+=quantity;}
  }
  for(const item of orders.history) {
    if(!item.holdback||item.objective.type!=='line'||lot.loadedTick<=item.acceptedTick)continue;
    const origin=stationTown(state,lot.originId),pair=[item.objective.fromTownId,item.objective.toTownId];
    if(origin!==townId&&pair.includes(townId)&&origin!==null&&pair.includes(origin))item.holdback.traffic+=quantity;
  }
}
/** Room the giver of a running delivery commission has at this station for the cargo, beyond what the town itself takes. */
export function orderBuyerRoom(state:Pick<GameState,'orders'|'stations'|'towns'|'industries'>,stationId:Id<'station'>,kind:CargoKind):number {
  const active=state.orders?.active;if(!active||active.objective.type!=='deliver'||active.objective.cargo!==kind)return 0;
  return stationTown(state,stationId)===active.objective.townId?Math.max(0,active.objective.quantity-active.progress):0;
}

// ---- the line objective ---------------------------------------------------------------------------
const grades=new Map<string,number>();
function steepest(state:Pick<GameState,'railway'|'world'>,edgeId:Id<'edge'>):number {
  const edge=state.railway.edges.find(item=>item.id===edgeId);if(!edge)return 0;
  const key=`${state.world.seed}:${edgeId}:${edge.curve.p0.x}:${edge.curve.p0.z}:${edge.curve.p3.x}:${edge.curve.p3.z}`;let value=grades.get(key);
  if(value===undefined){value=0;for(let index=0;index<=32;index++){const d=derivative(edge.curve,index/32),horizontal=Math.hypot(d.x,d.z);if(horizontal>1e-9)value=Math.max(value,Math.abs(d.y)/horizontal);}if(grades.size>4_096)grades.clear();grades.set(key,value);}
  return value;
}
export interface LineFacts {joined:boolean;/** Steepest gradient of the track laid since acceptance, in permille. */gradePermille:number;/** What that track cost. */cost:Money;lengthM:number}
/** The shortest way by rail between the two towns and what the part of it built since `entityBaseline` is like. */
export function lineFacts(state:Pick<GameState,'railway'|'stations'|'operations'|'world'>,fromTownId:Id<'town'>,toTownId:Id<'town'>,entityBaseline:number):LineFacts {
  const none:LineFacts={joined:false,gradePermille:0,cost:0,lengthM:0},starts=state.stations.filter(station=>station.townId===fromTownId).map(station=>station.nodeId),goals=new Set(state.stations.filter(station=>station.townId===toTownId).map(station=>station.nodeId));
  if(!starts.length||!goals.size)return none;
  const incident=new Map<Id<'node'>,typeof state.railway.edges>();for(const edge of state.railway.edges)for(const nodeId of [edge.from,edge.to]){const list=incident.get(nodeId)??[];list.push(edge);incident.set(nodeId,list);}
  const lengths=new Map<Id<'edge'>,number>(),lengthOf=(edge:typeof state.railway.edges[number])=>{let value=lengths.get(edge.id);if(value===undefined){value=compileCurve(edge.curve).lengthM;lengths.set(edge.id,value);}return value;};
  // Dijkstra over a small graph: a plain scan for the nearest open node is enough.
  const distance=new Map<Id<'node'>,number>(starts.map(nodeId=>[nodeId,0])),via=new Map<Id<'node'>,{edge:typeof state.railway.edges[number];from:Id<'node'>}>(),done=new Set<Id<'node'>>();let goal:Id<'node'>|null=null;
  for(;;) {
    let current:Id<'node'>|null=null,best=Infinity;for(const [nodeId,value] of distance)if(!done.has(nodeId)&&value<best){best=value;current=nodeId;}
    if(current===null)break;if(goals.has(current)){goal=current;break;}done.add(current);
    for(const edge of incident.get(current)??[]){const other=edge.from===current?edge.to:edge.from,next=best+lengthOf(edge);if(next<(distance.get(other)??Infinity)){distance.set(other,next);via.set(other,{edge,from:current});}}
  }
  if(goal===null)return none;
  const internal=new Set(state.stations.flatMap(station=>[...stationInternalEdges(station)]));let gradePermille=0,cost=0,lengthM=0;
  for(let nodeId=goal,step=via.get(nodeId);step;nodeId=step.from,step=via.get(nodeId)) {
    const {edge}=step;if(Number(edge.id.split(':')[1])<entityBaseline||internal.has(edge.id))continue;
    gradePermille=Math.max(gradePermille,steepest(state,edge.id)*1000);cost+=state.operations.infrastructure[edge.id]?.constructionCost??0;lengthM+=lengthOf(edge);
  }
  return {joined:true,gradePermille:Math.round(gradePermille*10)/10,cost,lengthM};
}

// ---- drawing a round ------------------------------------------------------------------------------
function holds(state:Readonly<GameState>,facts:NetworkFacts,condition:OrderCondition):boolean {
  const town=(index:number)=>state.towns[index]?.id;
  switch(condition.kind) {
    case 'town-served':{const id=town(condition.town);return id!==undefined&&facts.townParts.has(id);}
    case 'towns-joined':return joined(facts,town(condition.a),town(condition.b));
    case 'works-served':return facts.worksParts.has(condition.works);
    case 'town-apart':return townApart(state,facts)!==null;
    case 'kept':return state.orders!.history.some(item=>item.templateId===condition.template&&item.status==='kept');
  }
}
/** What the region can yield towards an objective in `days`: production of the works, or the travellers and mail of the towns on the rails. */
export function reachOf(state:Readonly<GameState>,cargo:CargoKind,townId:Id<'town'>,days:number,withStore:boolean):number {
  if(cargo==='passengers'||cargo==='mail') {
    const facts=networkFacts(state),origins=state.towns.filter(town=>town.id!==townId&&joined(facts,town.id,townId));
    if(cargo==='passengers')return origins.reduce((sum,origin)=>sum+(dailyPassengerAllocations(origin,[...state.towns]).get(townId)??0),0)*days;
    // Mail goes to the farthest town of its route; half of what the joined towns post is a careful figure for one of them.
    return Math.floor(origins.reduce((sum,origin)=>sum+dailyMailDemand(origin.population),0)*days/2);
  }
  let perDay=0,store=0;
  for(const industry of state.industries){const recipe=industryDefinition(industry.definitionId),output=recipe?.outputs[cargo]??0;if(!recipe||output<=0)continue;perDay+=output*ECONOMY_INTERVAL_TICKS/recipe.cycleTicks;store+=recipe.storageCapacity;}
  return Math.floor(perDay*days+(withStore?store:0));
}
/** The cheapest goods or passenger train for a cargo, or 0 when the company already runs one that can carry it. */
function trainNeeded(state:Readonly<GameState>,cargo:CargoKind):Money {
  if(state.trains.some(train=>train.vehicleIds.some(id=>(vehicleDefinition(id)?.capacity[cargo]??0)>0)))return 0;
  const year=currentYear(state),engines=availableVehicles(year,'locomotive',state.campaignId).filter(item=>item.traction!=='electric'),wagons=availableVehicles(year,'wagon',state.campaignId).filter(item=>(item.capacity[cargo]??0)>0);
  if(!engines.length||!wagons.length)return Infinity;
  return Math.min(...engines.map(item=>item.purchaseCost))+2*Math.min(...wagons.map(item=>item.purchaseCost));
}
const bandOf=(share:number):RiskBand=>share<.45?'low':share<.7?'medium':'high';
/** The county's table rate for a line between two towns: flat ground, the usual detour. No survey is involved. */
export const tableCost=(from:Pick<Town,'position'>,to:Pick<Town,'position'>):Money=>Math.round(Math.hypot(to.position.x-from.position.x,to.position.z-from.position.z)*ESTIMATE_DETOUR*ESTIMATE_GROUND_PER_M/100_000)*100_000;

/** `stretched` lets a delivery ask for as much of the region as a fill may: the last resort for a round that is still thin. */
function offerFrom(state:Readonly<GameState>,orders:OrdersState,facts:NetworkFacts,template:OrderTemplate,round:number,index:number,templateIndex:number,stretched=false):OrderOffer|null {
  const terms=riskClasses[template.riskClass],level=difficultyLevels[state.career!.difficulty],base=rewardBase(state),means=liquidMeans(state),day=dayOf(state),spec=template.objective;
  // What is at risk is a share of the liquid means of the day: a stake has to be felt by a rich company and a poor one alike.
  const atRisk=means*level.stakes,depositShare=terms.deposit*template.money.deposit,penaltyShare=terms.penalty*template.money.penalty;
  const deposit=roundMoney(atRisk*(level.penalties?depositShare:depositShare+penaltyShare)),penalty=level.penalties?roundMoney(atRisk*penaltyShare):0;
  let objective:OrderObjective,baseline=0,reach=0,band:RiskBand,investment=0,reward=roundMoney(Math.max((deposit+penalty)*terms.reward,base*terms.rewardFloor)*template.money.reward);
  if(spec.type==='deliver') {
    const townId=state.towns[spec.town]?.id;if(!townId)return null;
    baseline=trailingDeliveries(orders,spec.cargo,townId,template.durationDays);reach=reachOf(state,spec.cargo,townId,template.durationDays,spec.store);
    const [low,high]=terms.stretch,stretch=low+(high-low)*unit(state,orders,round,1,templateIndex),limit=reach*(stretched?Math.max(orderRules.fillShare,spec.cap??0):spec.cap??orderRules.reachShare[template.riskClass]);
    // The catalogue's share of what the region yields, or a stretch over what the company does today, whichever is more;
    // never above what the class may ask of the region. Where that leaves less than a real stretch, the offer is dropped.
    const quantity=Math.floor(Math.min(Math.max(spec.share*reach,baseline*stretch),limit)/spec.step)*spec.step;
    if(quantity<spec.step||quantity<baseline*(stretched?orderRules.fillStretch:spec.least??orderRules.leastStretch)||quantity<=baseline)return null;
    objective={type:'deliver',cargo:spec.cargo,townId,quantity};band=bandOf(quantity/reach);investment=trainNeeded(state,spec.cargo);
  } else {
    const apart=townApart(state,facts);if(!apart)return null;
    const table=tableCost(apart.from,apart.to);investment=table*orderRules.lineOwnShare;
    if(spec.type==='connect'){objective={type:'connect',townId:apart.to.id,quantity:spec.quantity};band='medium';}
    else {
      const costCeiling=Math.round(table*spec.ceiling/100_000)*100_000;
      objective={type:'line',fromTownId:apart.from.id,toTownId:apart.to.id,maxGradePermille:spec.maxGradePermille,costCeiling,subsidyPercent:spec.subsidyPercent};
      reward=roundMoney(costCeiling*spec.subsidyPercent/100);band='medium';
    }
  }
  // Never an offer the company could not pay for, and never one that puts more at risk than the level allows.
  if(investment>means*(spec.type==='deliver'?terms.investment:1))return null;
  if(deposit+penalty>Math.floor(means*level.exposureLimit)||deposit>Math.max(0,state.company.cash))return null;
  return {templateId:template.id,round,index,riskClass:template.riskClass,objective,durationDays:template.durationDays,deposit,reward,penalty,baseline,reach,band,expiresDay:day+orderRules.offerOpenDays};
}
/** The offers of a round: a pure function of the seed, the region, the round and the company's state at that moment. */
export function drawRound(state:Readonly<GameState>,round:number):OrderOffer[] {
  const orders=state.orders;if(!orders||!state.career)return [];
  const facts=networkFacts(state),templates=orderTemplates(state.campaignId),offers:OrderOffer[]=[];
  const standing=templates.map((template,templateIndex)=>({template,templateIndex,order:unit(state,orders,round,0,templateIndex)}))
    .filter(({template})=>template.needs.every(condition=>holds(state,facts,condition))&&orders.active?.templateId!==template.id)
    .sort((a,b)=>a.order-b.order||a.templateIndex-b.templateIndex);
  const candidates=standing.filter(({template})=>{const last=orders.offered[template.id];return last===undefined||round-last>template.cooldownRounds;});
  /** What an offer is about: a cargo at a town, or building. Two offers of a round name the same thing only as a last resort. */
  const measure=(objective:OrderObjective|OrderTemplate['objective']):string=>objective.type==='deliver'?`${objective.cargo}|${'townId' in objective?objective.townId:state.towns[objective.town]?.id}`:objective.type;
  const take=(template:OrderTemplate,templateIndex:number,stretched=false):void=>{const offer=offerFrom(state,orders,facts,template,round,offers.length,templateIndex,stretched);if(offer)offers.push(offer);};
  const givers=()=>offers.map(item=>orderTemplate(state.campaignId,item.templateId)?.giver),passed:typeof candidates=[];
  for(const candidate of candidates) {
    const {template,templateIndex}=candidate;
    if(offers.length>=orderRules.offersPerRound)break;
    if(template.fill||givers().includes(template.giver)||(template.riskClass==='W'&&offers.some(item=>item.riskClass==='W')))continue;
    if(offers.filter(item=>item.objective.type===template.objective.type).length>=2||offers.some(item=>measure(item.objective)===measure(template.objective))){passed.push(candidate);continue;}
    take(template,templateIndex);
  }
  // A thin round is filled: from the standing business, then from what the rules above passed over, each for a cargo
  // and town no other offer of the round names. Only when that still leaves a gap may two offers ask for the same cargo
  // at the same town, as a solid and a daring version of one job.
  const fills=[...candidates.filter(item=>item.template.fill),...passed];
  for(const distinct of [true,false])for(const {template,templateIndex} of fills) {
    if(offers.length>=orderRules.offersPerRound)break;
    if(offers.some(item=>item.templateId===template.id)||givers().includes(template.giver)||(template.riskClass==='W'&&offers.some(item=>item.riskClass==='W'))||distinct&&offers.some(item=>measure(item.objective)===measure(template.objective)))continue;
    take(template,templateIndex);
  }
  // Still thin: the solid deliveries of the catalogue that a developed company has outgrown (they may ask for six tenths
  // of the region, and it carries more) are offered with the fills' reach instead, also those that would still be resting.
  // Wagers and daring ones keep their terms and their rest.
  for(const distinct of [true,false])for(const {template,templateIndex} of standing) {
    if(offers.length>=orderRules.offersPerRound)break;
    if(template.fill||template.riskClass!=='B'||template.objective.type!=='deliver'||offers.some(item=>item.templateId===template.id)||givers().includes(template.giver)||distinct&&offers.some(item=>measure(item.objective)===measure(template.objective)))continue;
    take(template,templateIndex,true);
  }
  return offers;
}

// ---- accepting, abandoning, closing ---------------------------------------------------------------
export type AcceptRefusal='none'|'closed'|'busy'|'taken'|'exposure'|'cash';
/** Why an offer cannot be accepted right now, or 'none'. */
export function acceptRefusal(state:Readonly<GameState>,offer:OrderOffer):AcceptRefusal {
  const orders=state.orders;if(!orders||!state.career)return 'closed';
  if(offer.round!==orders.round||dayOf(state)>offer.expiresDay||!orders.offers.some(item=>item.index===offer.index&&item.templateId===offer.templateId))return 'closed';
  if(orders.active)return 'busy';
  if(orders.acceptedRound===orders.round)return 'taken';
  if(exposureOf(offer)>exposureLimit(state))return 'exposure';
  if(offer.deposit>state.company.cash)return 'cash';
  return 'none';
}
export function acceptCommission(state:GameState,round:number,index:number):void {
  const orders=state.orders,offer=orders?.offers.find(item=>item.round===round&&item.index===index);if(!orders||!offer)throw new Error('orders.refused.closed');
  const refusal=acceptRefusal(state,offer);if(refusal!=='none')throw new Error(`orders.refused.${refusal}`);
  if(offer.deposit>0)postTransaction(state,{category:'deposit',amount:-offer.deposit,entityId:state.company.id,description:`Deposit for commission ${offer.templateId}`});
  const day=dayOf(state);
  orders.active={...structuredClone(offer),acceptedDay:day,acceptedTick:state.tick,deadlineDay:day+offer.durationDays,progress:0,status:'running',closedDay:null,entityBaseline:state.nextEntityId,paid:0,holdback:null};
  orders.acceptedRound=round;orders.offers=orders.offers.filter(item=>item!==offer);
}
function close(state:GameState,status:Commission['status']):Commission {
  const orders=state.orders!,active=orders.active!;active.status=status;active.closedDay=dayOf(state);orders.active=null;
  orders.history.push(active);if(orders.history.length>orderRules.historyLength)orders.history.splice(0,orders.history.length-orderRules.historyLength);
  return active;
}
const pay=(state:GameState,amount:Money,description:string):void=>{if(amount>0)postTransaction(state,{category:'commission',amount,entityId:state.company.id,description});};
/** Giving a commission back costs the deposit and nothing more; it counts as not kept. */
export function abandonCommission(state:GameState):void {
  if(!state.orders?.active)throw new Error('orders.refused.none-running');
  close(state,'abandoned');
}
function keep(state:GameState,reward:Money,held:Money):void {
  const active=state.orders!.active!;
  if(active.deposit>0)postTransaction(state,{category:'deposit',amount:active.deposit,entityId:state.company.id,description:`Deposit returned for commission ${active.templateId}`});
  pay(state,reward-held,`Reward for commission ${active.templateId}`);active.paid=reward-held;
  if(held>0)active.holdback={amount:held,releaseDay:dayOf(state)+orderRules.holdbackDays,traffic:0,needed:orderRules.holdbackTraffic};
  recordCommission(state,active.templateId,active.riskClass);close(state,'kept');
}
function fail(state:GameState):void {
  const active=state.orders!.active!,payable=Math.min(active.penalty,Math.max(0,state.company.cash+creditLineLimit(state)));
  // The deposit stays with the giver. The penalty is taken as far as cash and the working-capital line reach.
  if(payable>0)postTransaction(state,{category:'commission',amount:-payable,entityId:state.company.id,description:`Penalty for commission ${active.templateId}`});
  close(state,'failed');
}
/** How far a running commission has come, for the chip and the dialog. */
export function commissionProgress(state:Readonly<GameState>,commission:Commission):{done:number;of:number;line:LineFacts|null;met:boolean} {
  const objective=commission.objective;
  if(objective.type!=='line')return {done:Math.min(commission.progress,objective.quantity),of:objective.quantity,line:null,met:commission.progress>=objective.quantity};
  const line=lineFacts(state,objective.fromTownId,objective.toTownId,commission.entityBaseline),within=line.joined&&line.gradePermille<=objective.maxGradePermille+.05&&line.cost<=objective.costCeiling;
  return {done:within?commission.progress>0?2:1:0,of:2,line,met:within&&commission.progress>0};
}

/** Once per economic day: judge the running commission, release what was kept back, and draw a round every 60 days. */
export function advanceOrders(state:GameState):void {
  const orders=state.orders;if(!orders||!state.career)return;
  const day=dayOf(state);rollDeliveries(orders,day);
  const active=orders.active;
  if(active) {
    const progress=commissionProgress(state,active);
    if(progress.met) {
      if(active.objective.type==='line'){const subsidy=Math.min(active.reward,roundMoney(progress.line!.cost*active.objective.subsidyPercent/100));keep(state,subsidy,roundMoney(subsidy*orderRules.holdbackShare));}
      else keep(state,active.reward,0);
    } else if(day>=active.deadlineDay)fail(state);
  }
  for(const item of orders.history) {
    const held=item.holdback;if(!held)continue;
    if(held.traffic>=held.needed){pay(state,held.amount,`Remainder of the reward for commission ${item.templateId}`);item.paid+=held.amount;item.holdback=null;}
    else if(day>=held.releaseDay)item.holdback=null;
  }
  const round=Math.floor(day/orderRules.roundDays);
  if(round>orders.round&&day%orderRules.roundDays===0) {
    orders.round=round;orders.offers=[];orders.offers=drawRound(state,round);
    for(const offer of orders.offers)orders.offered[offer.templateId]=round;
  } else if(orders.offers.length&&orders.offers.every(offer=>day>offer.expiresDay))orders.offers=[];
}
