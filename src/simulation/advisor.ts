import {bankTerms} from '../content/bank.js';
import {industryDefinition} from '../content/industries.js';
import {stationDefinition,stationDefinitions} from '../content/stations.js';
import {unitFare} from '../content/tariffs.js';
import {trackClasses} from '../content/track-classes.js';
import {availableVehicles,vehicleDefinition} from '../content/vehicles.js';
import type {CargoKind,GameState,Id,Industry,Money,Station,Town} from '../domain/model.js';
import {RailNetwork} from '../rail/graph.js';
import type {Terrain} from '../world/terrain.js';
import {bankApplicant,defaultLoanRequest,evaluateLoan,loanLimits,type BankApplicant,type PlanSummary} from './bank.js';
import {currentYear} from './calendar.js';
import {ECONOMY_INTERVAL_TICKS} from './clock.js';
import {industryCoverage,townCoverage} from './coverage.js';
import {consistFigures,FORECAST_DAYS,forecastRun,paybackMonths,recommendedConsist,runSeconds,shortestPlatformM,type Consist} from './forecast.js';
import {townNeeds,type TownNeeds} from './town-needs.js';

/**
 * The adviser: one pure analysis of where the railway could earn more. It reads the same demand model,
 * fares and costs as the forecast and the bank, writes nothing and has no random part, so the interface
 * and the loan decision always quote the same numbers.
 *
 * The list of kinds is open: junctions, station tracks, further industries and harbours add theirs
 * (build-loop, expand-station-track, add-freight-module, connect-siding, grow-industry,
 * export-via-harbour, import-for-town) by adding a finder below.
 */
export type OpportunityKind='connect-towns'|'strengthen-line'|'supply-town'|'connect-industry'|'losing-line'
  |'build-loop'|'expand-station-track'|'add-freight-module'|'connect-siding'|'grow-industry'|'export-via-harbour'|'import-for-town';
/** What the interface should open, already filled in. */
export type OpportunityAction=
  | {type:'plan-line';townIds:Id<'town'>[];stationIds:Id<'station'>[];/** A town that still needs a station, first one first. */needsStation:Id<'town'>|null}
  | {type:'buy-train';stationIds:[Id<'station'>,Id<'station'>]}
  | {type:'extend-train';trainId:Id<'train'>;vehicleId:string}
  | {type:'open-office'};
export interface Opportunity {
  id:string;kind:OpportunityKind;
  /** A warning tells of money being lost; it has no purchase behind it. */
  warning:boolean;
  /** Cautious extra result per 30 days, or null when the adviser cannot put a number on it. */
  monthlyProfit:Money|null;
  /** What it costs to act; 0 when nothing has to be bought. */
  cost:Money;
  /** True while the cost is the adviser's estimate from the map and not a certified quote. */
  estimated:boolean;
  paybackMonths:number|null;
  /** Message key and its values. `money` values are minor units for the interface to format. */
  reason:{key:string;params:Record<string,string|number>;money:Record<string,Money>};
  action:OpportunityAction;
  /** Whether the player can pay it, or what the bank would say to it: 'unknown' without a forecast. */
  funding:'cash'|'loan'|'refused'|'unknown';
  /** Ranking value: larger is better. */
  score:number;
}

/** What an estimated line costs per metre on easy ground, in minor units, before the track class multiplier. */
export const ESTIMATE_GROUND_PER_M=17_500;
/** Extra cost per metre where the straight line would need a bridge or tunnel. */
export const ESTIMATE_STRUCTURE_PER_M=160_000;
/** A real line is longer than the straight line between its ends. */
export const ESTIMATE_DETOUR=1.08;
const SAMPLE_M=100;

export interface LineEstimate {lengthM:number;cost:Money;/** Share of the straight line that would need a structure. */structureShare:number;/** Mean absolute grade of the ground along it. */roughness:number}
/**
 * A cheap cost estimate for a line nobody has drawn yet: distance times the class price, raised by how
 * rough the ground is along the straight line, plus a surcharge where it crosses water or climbs
 * faster than the class allows. Always shown as an estimate; the planner's certified quote replaces it.
 */
export function estimateLine(terrain:Pick<Terrain,'sample'>,from:{x:number;z:number},to:{x:number;z:number},classId:keyof typeof trackClasses='local'):LineEstimate {
  const definition=trackClasses[classId],distance=Math.hypot(to.x-from.x,to.z-from.z),steps=Math.max(1,Math.round(distance/SAMPLE_M)),stepM=distance/steps;
  let climb=0,structures=0,previous=terrain.sample(from.x,from.z);
  for(let index=1;index<=steps;index++) {
    const t=index/steps,sample=terrain.sample(from.x+(to.x-from.x)*t,from.z+(to.z-from.z)*t),rise=Math.abs(sample.elevationM-previous.elevationM);
    const wet=sample.waterLevelM!==null&&sample.elevationM<=sample.waterLevelM;
    climb+=rise;if(wet||rise/stepM>definition.constraints.maxGrade*2)structures++;previous=sample;
  }
  const roughness=distance>0?climb/distance:0,structureShare=structures/steps,lengthM=distance*ESTIMATE_DETOUR;
  const perM=ESTIMATE_GROUND_PER_M*(1+10*Math.max(0,roughness-.01))+ESTIMATE_STRUCTURE_PER_M*structureShare;
  return {lengthM,cost:Math.round(lengthM*perM*definition.costMultiplier/100_000)*100_000,structureShare,roughness};
}

interface Context {state:Readonly<GameState>;terrain:Pick<Terrain,'sample'>;network:RailNetwork;needs:TownNeeds[];coverage:Map<Id<'town'>,Id<'station'>>;applicant:BankApplicant;townName:(id:Id<'town'>)=>string;station:(id:Id<'station'>|null|undefined)=>Station|undefined}
const TRACK_UPKEEP_SHARE=.00005;
const stationPoint=(state:Readonly<GameState>,station:Station)=>state.railway.nodes.find(node=>node.id===station.nodeId)!.position;

function funding(context:Context,plan:PlanSummary|null):Opportunity['funding'] {
  if(!plan)return 'unknown';const terms=bankTerms(context.state.campaignId);
  if(loanLimits(plan,context.applicant,terms).needed===0)return 'cash';
  return evaluateLoan(plan,context.applicant,defaultLoanRequest(plan,context.applicant,terms),terms).kind==='rejected'?'refused':'loan';
}
const summary=(cost:Money,monthlyProfit:Money,monthlyCost:Money):PlanSummary=>({cost,paidShare:0,monthlyProfit,monthlyCost,hasService:true,towns:2});
/** Payback first, then the size of the gain: a quick small win ranks above a slow large one. */
const scoreOf=(profit:Money|null,payback:number|null)=>profit===null?1:profit<=0?0:1_000_000/Math.max(1,payback??1)+profit/1_000_000;

/** Pairs of towns no track joins yet: a new line, with stations where they are missing. */
function connectTowns(context:Context):Opportunity[] {
  const {state,terrain,network,coverage}=context,halt=stationDefinitions['rural-halt'],result:Opportunity[]=[];
  for(let i=0;i<state.towns.length;i++)for(let j=i+1;j<state.towns.length;j++) {
    const a=state.towns[i]!,b=state.towns[j]!,stations=[a,b].map(town=>context.station(coverage.get(town.id))??state.stations.find(station=>station.townId===town.id));
    if(stations[0]&&stations[1]&&(stations[0].id===stations[1].id||network.findPath(stations[0].nodeId,stations[1].nodeId)))continue;
    const ends=[a,b].map((town,index)=>stations[index]?stationPoint(state,stations[index]!):town.position),line=estimateLine(terrain,ends[0]!,ends[1]!);
    const consist=recommendedConsist(state,Math.min(...stations.map(station=>stationDefinition(station?.classId??halt.id)?.platformLengthM??halt.platformLengthM)));if(!consist)continue;
    const missing=stations.filter(station=>!station).length,train=consistFigures(consist),cost=line.cost+missing*halt.purchaseCost+train.purchaseCost;
    const upkeepPerDay=Math.round(line.cost*TRACK_UPKEEP_SHARE)+train.maintenancePerDay+stations.reduce((sum,station)=>sum+(station&&coverage.get(station.townId??a.id)===station.id?0:halt.maintenancePerDay),0);
    const forecast=forecastRun(state,{origins:[a],destinations:[b],lengthM:line.lengthM,seconds:runSeconds([{lengthM:line.lengthM,speedLimitMps:trackClasses.local.speedLimitMps}],consist),consist,upkeepPerDay});
    if(forecast.profit<=0)continue;
    const payback=paybackMonths(cost,forecast.profit),unserved=[a,b].filter(town=>!context.needs.find(need=>need.townId===town.id)?.served);
    result.push({id:`connect-towns:${a.id}:${b.id}`,kind:'connect-towns',warning:false,monthlyProfit:forecast.profit,cost,estimated:true,paybackMonths:payback,
      reason:{key:unserved.length?'advisor.connect-towns.unserved':'advisor.connect-towns',params:{from:a.name,to:b.name,town:unserved.map(town=>town.name).join(', '),people:unserved.reduce((sum,town)=>sum+town.population,0),months:payback??0},money:{cost,profit:forecast.profit}},
      action:{type:'plan-line',townIds:[a.id,b.id],stationIds:stations.flatMap(station=>station?[station.id]:[]),needsStation:!stations[0]?a.id:!stations[1]?b.id:null},
      funding:funding(context,summary(cost,forecast.profit,forecast.cost)),score:scoreOf(forecast.profit,payback)});
  }
  return result;
}

const DAY_SECONDS=60;
/** How full a route's trains are on its busiest section, from the daily demand between all its stops. */
function routeLoad(context:Context,stops:readonly Station[],trains:readonly Consist[]):{lengthM:number;seconds:number;seatsPerDay:number;busiest:number;left:number;fare:Money}|null {
  const {state,network,coverage}=context,legs:number[]=[],sections:{lengthM:number;speedLimitMps:number}[]=[];
  for(let index=0;index<stops.length-1;index++){const path=network.findPath(stops[index]!.nodeId,stops[index+1]!.nodeId);if(!path)return null;let length=0;for(const leg of path){const lengthM=network.geometry.get(leg.edgeId)!.lengthM;length+=lengthM;sections.push({lengthM,speedLimitMps:state.railway.edges.find(edge=>edge.id===leg.edgeId)!.speedLimitMps});}legs.push(length);}
  const lengthM=legs.reduce((sum,leg)=>sum+leg,0),seconds=runSeconds(sections,trains[0]!)+(stops.length-2)*3,seatsPerDay=trains.reduce((sum,train)=>sum+consistFigures(train).seats,0)*DAY_SECONDS/(2*seconds);
  const townsAt=stops.map(station=>state.towns.filter(town=>coverage.get(town.id)===station.id)),daily=(a:readonly Town[],b:readonly Town[])=>a.reduce((sum,town)=>{const need=context.needs.find(item=>item.townId===town.id);return sum+b.reduce((part,other)=>part+(need?.passengers.find(item=>item.destinationTownId===other.id)?.perDay??0),0);},0);
  const forward=legs.map(()=>0),backward=legs.map(()=>0);let people=0,fares=0;
  for(let i=0;i<stops.length;i++)for(let j=i+1;j<stops.length;j++) {
    const out=daily(townsAt[i]!,townsAt[j]!),back=daily(townsAt[j]!,townsAt[i]!),distance=legs.slice(i,j).reduce((sum,leg)=>sum+leg,0);
    for(let k=i;k<j;k++){forward[k]!+=out;backward[k]!+=back;}
    people+=out+back;fares+=(out+back)*unitFare('passengers',distance,state.campaignId);
  }
  if(people===0)return null;
  const worst=(loads:number[])=>Math.max(0,...loads);
  return {lengthM,seconds,seatsPerDay,busiest:Math.max(worst(forward),worst(backward)),left:Math.max(0,worst(forward)-seatsPerDay)+Math.max(0,worst(backward)-seatsPerDay),fare:Math.round(fares/people)};
}

/** Routes where passengers stay behind: a coach on the train that runs there, or another train where none can grow. */
function strengthenLines(context:Context):Opportunity[] {
  const {state}=context,result:Opportunity[]=[],year=currentYear(state);
  const coach=[...availableVehicles(year,'wagon',state.campaignId)].filter(item=>(item.capacity.passengers??0)>0).sort((x,y)=>x.purchaseCost/x.capacity.passengers!-y.purchaseCost/y.capacity.passengers!||x.id.localeCompare(y.id))[0];
  for(const route of [...state.routes].sort((x,y)=>x.id.localeCompare(y.id))) {
    const trains=state.trains.filter(train=>train.routeId===route.id&&consistFigures(train).seats>0).sort((x,y)=>x.id.localeCompare(y.id)),stops=route.stops.map(id=>context.station(id));
    if(!coach||trains.length===0||route.mode!=='shuttle'||stops.some(station=>!station))continue;
    const load=routeLoad(context,stops as Station[],trains);if(!load||load.left<1)continue;
    const percent=Math.min(100,Math.round(100*load.busiest/load.seatsPerDay)),names={from:context.townName((stops[0]!.townId??'town:0') as Id<'town'>),to:context.townName((stops.at(-1)!.townId??'town:0') as Id<'town'>)},tripsPerMonth=FORECAST_DAYS*DAY_SECONDS/load.seconds;
    // Money from the passengers who stay behind today, as far as the added seats reach, counted cautiously.
    const gainOf=(seats:number,consist:Consist,share:number)=>{const figures=consistFigures(consist),carried=Math.min(load.left,2*seats*DAY_SECONDS/(2*load.seconds));
      return Math.round(.9*share*carried*FORECAST_DAYS*load.fare)-FORECAST_DAYS*figures.maintenancePerDay-Math.round(tripsPerMonth*load.lengthM/1000*figures.runningCostPerKm);};
    // The train with room on every platform of the route gets the coach.
    const platform=shortestPlatformM(stops as Station[]),target=trains.find(train=>consistFigures(train).lengthM+coach.lengthM<=platform);
    if(target) {
      const gain=gainOf(coach.capacity.passengers??0,{locomotiveId:coach.id,vehicleIds:[]},1);if(gain<=0)continue;const payback=paybackMonths(coach.purchaseCost,gain);
      result.push({id:`strengthen-line:coach:${target.id}`,kind:'strengthen-line',warning:false,monthlyProfit:gain,cost:coach.purchaseCost,estimated:false,paybackMonths:payback,
        reason:{key:'advisor.add-coach',params:{...names,load:percent,left:Math.round(load.left)},money:{profit:gain,cost:coach.purchaseCost}},action:{type:'extend-train',trainId:target.id,vehicleId:coach.id},
        funding:funding(context,summary(coach.purchaseCost,gain,FORECAST_DAYS*coach.maintenancePerDay)),score:scoreOf(gain,payback)});continue;
    }
    // Every platform is full. Another train takes what is left, but on a single track the trains wait for each other: half is counted.
    const extra=route.stops.length===2?recommendedConsist(state,platform):null;if(!extra)continue;
    const figures=consistFigures(extra),gain=gainOf(figures.seats,extra,.5);if(gain<=0)continue;const payback=paybackMonths(figures.purchaseCost,gain);
    result.push({id:`strengthen-line:train:${route.id}`,kind:'strengthen-line',warning:false,monthlyProfit:gain,cost:figures.purchaseCost,estimated:false,paybackMonths:payback,
      reason:{key:'advisor.add-train',params:{...names,load:percent,left:Math.round(load.left)},money:{profit:gain,cost:figures.purchaseCost}},action:{type:'buy-train',stationIds:[route.stops[0]!,route.stops[1]!]},funding:funding(context,summary(figures.purchaseCost,gain,FORECAST_DAYS*figures.maintenancePerDay)),score:scoreOf(gain,payback)});
  }
  return result;
}

const producersOf=(state:Readonly<GameState>,kind:CargoKind):Industry[]=>state.industries.filter(industry=>(industryDefinition(industry.definitionId)?.outputs[kind]??0)>0);
const cheapestWagon=(state:Readonly<GameState>,kind:CargoKind)=>[...availableVehicles(currentYear(state),'wagon',state.campaignId)].filter(item=>(item.capacity[kind]??0)>0).sort((x,y)=>x.purchaseCost-y.purchaseCost||x.id.localeCompare(y.id))[0];

/** Towns whose building sites wait for material that no cart brings them. */
function supplyTowns(context:Context):Opportunity[] {
  const {state}=context,result:Opportunity[]=[];
  for(const need of context.needs) {
    if(!need.served||need.material.waitingSites===0||need.material.localSupply)continue;
    const town=state.towns.find(item=>item.id===need.townId)!,wagon=cheapestWagon(state,need.material.kind),sources=producersOf(state,need.material.kind);if(!wagon||sources.length===0)continue;
    const industries=industryCoverage(state),source=sources.map(industry=>({industry,distance:Math.hypot(industry.position.x-town.position.x,industry.position.z-town.position.z),served:industries.has(industry.id)})).sort((x,y)=>Number(y.served)-Number(x.served)||x.distance-y.distance||x.industry.id.localeCompare(y.industry.id))[0]!;
    // A wagon load a day at the freight fare is the most a town's store takes; counted cautiously.
    const perDay=Math.min(wagon.capacity[need.material.kind]??0,need.material.neededBySites,need.material.accepts),profit=source.served?Math.round(.9*perDay*FORECAST_DAYS*unitFare(need.material.kind,source.distance,state.campaignId)*.5)-FORECAST_DAYS*wagon.maintenancePerDay:null;
    result.push({id:`supply-town:${town.id}`,kind:'supply-town',warning:false,monthlyProfit:profit!==null&&profit>0?profit:null,cost:wagon.purchaseCost,estimated:true,paybackMonths:profit!==null&&profit>0?paybackMonths(wagon.purchaseCost,profit):null,
      reason:{key:source.served?'advisor.supply-town':'advisor.supply-town.unconnected',params:{town:town.name,sites:need.material.waitingSites,cargo:need.material.kind,source:source.industry.definitionId},money:{cost:wagon.purchaseCost}},
      action:{type:'open-office'},funding:profit!==null&&profit>0?funding(context,summary(wagon.purchaseCost,profit,FORECAST_DAYS*wagon.maintenancePerDay)):'unknown',score:2+need.material.waitingSites});
  }
  return result;
}

/** Industries with something to sell, a buyer on the map and no station near them. */
function connectIndustries(context:Context):Opportunity[] {
  const {state,terrain}=context,covered=industryCoverage(state),result:Opportunity[]=[];
  if(state.stations.length===0)return result;
  for(const industry of state.industries) {
    if(covered.has(industry.id))continue;const recipe=industryDefinition(industry.definitionId);if(!recipe)continue;
    const [kind,units]=(Object.entries(recipe.outputs) as [CargoKind,number][])[0]??[];if(!kind||!units)continue;
    // A buyer: another industry that consumes it, or for building material and lumber a town.
    const buyers=[...state.industries.filter(other=>other.id!==industry.id&&(industryDefinition(other.definitionId)?.inputs[kind]??0)>0).map(other=>other.position),...(kind==='lumber'||kind==='materials'?state.towns.map(town=>town.position):[])];
    const buyer=buyers.map(position=>({position,distance:Math.hypot(position.x-industry.position.x,position.z-industry.position.z)})).sort((x,y)=>x.distance-y.distance)[0];if(!buyer)continue;
    const nearest=state.stations.map(station=>({station,point:stationPoint(state,station)})).map(item=>({...item,distance:Math.hypot(item.point.x-industry.position.x,item.point.z-industry.position.z)})).sort((x,y)=>x.distance-y.distance||x.station.id.localeCompare(y.station.id))[0]!;
    const wagon=cheapestWagon(state,kind),locomotive=[...availableVehicles(currentYear(state),'locomotive',state.campaignId)].filter(item=>item.traction!=='electric').sort((x,y)=>x.purchaseCost-y.purchaseCost||x.id.localeCompare(y.id))[0];if(!wagon||!locomotive)continue;
    const halt=stationDefinitions['rural-halt'],line=estimateLine(terrain,nearest.point,industry.position),consist:Consist={locomotiveId:locomotive.id,vehicleIds:[wagon.id,wagon.id]},train=consistFigures(consist);
    const perDay=units*ECONOMY_INTERVAL_TICKS/recipe.cycleTicks,seconds=runSeconds([{lengthM:buyer.distance*ESTIMATE_DETOUR,speedLimitMps:trackClasses.local.speedLimitMps}],consist),trips=FORECAST_DAYS*DAY_SECONDS/seconds;
    const carried=Math.min(perDay*FORECAST_DAYS,trips*(wagon.capacity[kind]??0)),income=Math.round(carried*unitFare(kind,buyer.distance,state.campaignId));
    const cost=line.cost+halt.purchaseCost+train.purchaseCost,monthlyCost=Math.round(trips*buyer.distance*ESTIMATE_DETOUR/1000*train.runningCostPerKm)+FORECAST_DAYS*(Math.round(line.cost*TRACK_UPKEEP_SHARE)+halt.maintenancePerDay+train.maintenancePerDay),profit=Math.round(.9*income)-monthlyCost;
    if(profit<=0)continue;const payback=paybackMonths(cost,profit);
    result.push({id:`connect-industry:${industry.id}`,kind:'connect-industry',warning:false,monthlyProfit:profit,cost,estimated:true,paybackMonths:payback,
      reason:{key:'advisor.connect-industry',params:{industry:industry.definitionId,units:Math.round(perDay),cargo:kind,months:payback??0},money:{cost,profit}},action:{type:'open-office'},funding:funding(context,summary(cost,profit,monthlyCost)),score:scoreOf(profit,payback)*.8});
  }
  return result;
}

/** Trains that have cost more than they earned after a fair start. */
function losingLines(context:Context):Opportunity[] {
  const {state}=context,result:Opportunity[]=[];
  for(const route of state.routes) {
    const trains=state.trains.filter(train=>train.routeId===route.id),services=trains.map(train=>state.operations.trainServices[train.id]).filter(service=>service!==undefined);
    if(trains.length===0||services.some(service=>service.ageDays<FORECAST_DAYS))continue;
    const loss=services.reduce((sum,service)=>sum+service.operatingCosts-service.revenue,0);if(loss<=0)continue;
    const days=Math.max(...services.map(service=>service.ageDays)),names=route.stops.map(id=>{const station=context.station(id);return station?.townId?context.townName(station.townId):id.replace(':',' ');});
    result.push({id:`losing-line:${route.id}`,kind:'losing-line',warning:true,monthlyProfit:-Math.round(loss*FORECAST_DAYS/days),cost:0,estimated:false,paybackMonths:null,
      reason:{key:'advisor.losing-line',params:{from:names[0]!,to:names.at(-1)!,days},money:{loss:Math.round(loss*FORECAST_DAYS/days)}},action:{type:'open-office'},funding:'unknown',score:5});
  }
  return result;
}

/** At most `limit` opportunities, best first; warnings lead. Deterministic for a given state and terrain. */
export function advise(state:Readonly<GameState>,terrain:Pick<Terrain,'sample'>,limit=5):Opportunity[] {
  const coverage=townCoverage(state),context:Context={state,terrain,network:new RailNetwork(state.railway),needs:townNeeds(state),coverage,applicant:bankApplicant(state),
    townName:id=>state.towns.find(town=>town.id===id)?.name??id,station:id=>state.stations.find(station=>station.id===id)};
  const all=[...losingLines(context),...strengthenLines(context),...connectTowns(context),...supplyTowns(context),...connectIndustries(context)];
  return all.sort((a,b)=>Number(b.warning)-Number(a.warning)||b.score-a.score||a.id.localeCompare(b.id)).slice(0,limit);
}

/** The adviser's view of the line a plan would join, for the bank's answer: the opportunity between those two stations' towns. */
export function adviceForStations(opportunities:readonly Opportunity[],state:Readonly<GameState>,stationIds:readonly Id<'station'>[]):Opportunity|null {
  const towns=stationIds.map(id=>state.stations.find(station=>station.id===id)?.townId).filter((id):id is Id<'town'>=>Boolean(id));
  return opportunities.find(item=>item.action.type==='plan-line'&&towns.length>=2&&towns.every(id=>(item.action as Extract<OpportunityAction,{type:'plan-line'}>).townIds.includes(id)))??null;
}
export const vehicleName=(id:string):string=>vehicleDefinition(id)?.name??id;
