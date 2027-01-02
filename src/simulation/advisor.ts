import {lineDelay,passingLoopProposal} from './dispatch-stats.js';
import {ADVICE_THRESHOLDS,freightLeftBehind,goodsShedGain,platformWait,routeIncomePerDay,stationTrackBenefit,stationTrackGain,TICKS_PER_MONTH} from './station-advice.js';
import {FREIGHT_PER_STOP} from '../content/station-modules.js';
import {SIDING_RULES} from '../content/sidings.js';
import {sidingEligible,sidingProposal} from '../application/siding.js';
import {trainStation} from '../application/routes.js';
import {stationNearTown,stationTownOrdinal,trainNumber} from '../domain/names.js';
import {stationPlace} from './station-name.js';
import {sidingStation} from '../rail/station-layout.js';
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
import {industryCoverage,stationWithoutTrack,townCoverage} from './coverage.js';
import {consistFigures,FORECAST_DAYS,forecastFreight,forecastRun,industryOutputPerDay,paybackMonths,recommendedConsist,runSeconds,shortestPlatformM,type Consist} from './forecast.js';
import {forecastFreightService,freightTrouble,isFreightTrain,townMaterialPerDay,type FreightServiceForecast} from './freight-forecast.js';
import {freightKinds,industriesAtStation} from './transfer.js';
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
export type OpportunityKind='connect-towns'|'run-line'|'idle-train'|'strengthen-line'|'supply-town'|'run-freight'|'connect-industry'|'losing-line'
  |'build-loop'|'expand-station-track'|'add-freight-module'|'connect-siding'|'grow-industry'|'export-via-harbour'|'import-for-town';
/** What the interface should open, already filled in. */
export type OpportunityAction=
  | {type:'plan-line';townIds:Id<'town'>[];stationIds:Id<'station'>[];/** A town that still needs a station, first one first. */needsStation:Id<'town'>|null;/** A place away from any town that needs a station first, such as an industry. */stationAt:{x:number;z:number}|null}
  | {type:'buy-train';stationIds:[Id<'station'>,Id<'station'>];/** The freight wagon the train is for; null for the recommended passenger train. */wagonId:string|null;/** How many of them, where it is not the usual two. */wagons?:number}
  | {type:'extend-train';trainId:Id<'train'>;vehicleId:string}
  | {type:'open-office'}
  /** Opens the form that gives a waiting train its line. */
  | {type:'assign-train';trainId:Id<'train'>}
  /** Shows the proposed passing loop on the map with its price. */
  | {type:'build-loop';routeId:Id<'route'>}
  /** Shows the second platform track or the goods shed with its price. */
  | {type:'expand-station';stationId:Id<'station'>;option:'track'|'goods-shed'}
  /** Shows the proposed private siding of a works on the map with its price. */
  | {type:'connect-siding';industryId:Id<'industry'>};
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
/** Extra cost per metre when the whole straight line would need a bridge or tunnel. A few such places are driven
 * round, so the surcharge grows with the square of their share. Fitted to the suggested lines of all three regions. */
export const ESTIMATE_STRUCTURE_PER_M=100_000;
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
  const perM=ESTIMATE_GROUND_PER_M*(1+4*Math.max(0,roughness-.01))+ESTIMATE_STRUCTURE_PER_M*structureShare**2;
  return {lengthM,cost:Math.round(lengthM*perM*definition.costMultiplier/100_000)*100_000,structureShare,roughness};
}

/** How far the rough line estimate has been off against planned routes in the three regions: it reads one straight
 * line of terrain, a planned route follows the valley. Shown as a span, so that nobody counts on the middle. */
export const ESTIMATE_BAND=Object.freeze({low:.55,high:1.45});
/** The span of a rough estimate, each end rounded to two figures. */
export function estimateBand(cost:Money):{low:Money;high:Money} {
  const round=(value:number)=>{if(value<=0)return 0;const unit=10**Math.max(0,Math.floor(Math.log10(value))-1);return Math.round(value/unit)*unit;};
  return {low:round(cost*ESTIMATE_BAND.low),high:round(cost*ESTIMATE_BAND.high)};
}

interface Context {state:Readonly<GameState>;terrain:Pick<Terrain,'sample'>;network:RailNetwork;needs:TownNeeds[];coverage:Map<Id<'town'>,Id<'station'>>;applicant:BankApplicant;townName:(id:Id<'town'>)=>string;station:(id:Id<'station'>|null|undefined)=>Station|undefined}
const TRACK_UPKEEP_SHARE=.00005;
const stationPoint=(state:Readonly<GameState>,station:Station)=>state.railway.nodes.find(node=>node.id===station.nodeId)!.position;

function funding(context:Context,plan:PlanSummary|null):Opportunity['funding'] {
  if(!plan)return 'unknown';const terms=bankTerms(context.state.campaignId);
  if(loanLimits(plan,context.applicant,terms).needed===0)return 'cash';
  return evaluateLoan(plan,context.applicant,defaultLoanRequest(plan,context.applicant,terms),terms).kind==='rejected'?'refused':'loan';
}
/** The station a works loads at, for the sentence: a works can lie a walk away from the line the player sees. */
const worksStation=(context:Context,station:Station|undefined):{sourceStation?:string}=>{const town=station?.townId?context.townName(station.townId):'';return town&&station?.layout.kind!=='works-siding'?{sourceStation:town}:{};};
/** How the adviser names a stop in a sentence: the town, or the works the station stands at (`fromAt`, `toAt`, which the
 * text layer turns into the works' name), never a raw id (blind test 3: "train 1 (town:0–town:0)"). */
function stopName(context:Context,station:Station|undefined,key:'from'|'to'):Record<string,string|number> {
  const place=station?stationPlace(context.state,station.id):null;
  if(!place)return {[key]:station?stationNearTown(context.state,station.id)?.townName??'':''};
  if(place.kind==='town')return {[key]:place.ordinal>1?`${place.name} ${place.ordinal}`:place.name};
  if(place.kind==='near')return {[key]:place.townName};
  return {[key]:place.definitionId,[`${key}At`]:place.definitionId,[`${key}Nth`]:place.ordinal};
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
      action:{type:'plan-line',townIds:[a.id,b.id],stationIds:stations.flatMap(station=>station?[station.id]:[]),needsStation:!stations[0]?a.id:!stations[1]?b.id:null,stationAt:null},
      funding:funding(context,summary(cost,forecast.profit,forecast.cost)),score:scoreOf(forecast.profit,payback)});
  }
  return result;
}

/** The first trip is over once the train has earned something or has run the length of its line. */
const hasRun=(state:Readonly<GameState>,trainId:Id<'train'>,lengthM:number):boolean=>{const service=state.operations.trainServices[trainId];return service!==undefined&&(service.revenue>0||service.distanceM>=lengthM);};
/** "The train is full" is said once it has been there and back and out again: the first trips start with whoever
 * happened to stand on the platform, and a newcomer has just counted a fifth of the seats taken. */
const hasSettled=(state:Readonly<GameState>,trainId:Id<'train'>,lengthM:number):boolean=>(state.operations.trainServices[trainId]?.distanceM??0)>=lengthM*3;

/** Trains bought and never sent off: they cost upkeep every day and earn nothing. */
function idleTrains(context:Context):Opportunity[] {
  const {state}=context;
  return state.trains.filter(train=>train.routeId===null).sort((a,b)=>a.id.localeCompare(b.id)).map(train=>{
    const at=trainStation(state,train),town=context.station(at)?.townId,loss=FORECAST_DAYS*consistFigures(train).maintenancePerDay;
    return {id:`idle-train:${train.id}`,kind:'idle-train',warning:true,monthlyProfit:-loss,cost:0,estimated:false,paybackMonths:null,
      reason:{key:town?'advisor.idle-train':'advisor.idle-train.plain',params:{number:trainNumber(state,train.id),town:town?context.townName(town):''},money:{loss}},action:{type:'assign-train',trainId:train.id},funding:'unknown',score:6} satisfies Opportunity;
  });
}
const trainCarries=(train:Consist,kind:CargoKind)=>train.vehicleIds.some(id=>(vehicleDefinition(id)?.capacity[kind]??0)>0);

/** Track is laid between two towns and no train runs there: the line costs upkeep and earns nothing until it has one. */
function runLines(context:Context):Opportunity[] {
  const {state,network,coverage}=context,stops=new Set(state.stations.map(station=>station.nodeId)),result:Opportunity[]=[];
  const called=new Set(state.routes.filter(route=>state.trains.some(train=>train.routeId===route.id)).flatMap(route=>route.stops));
  const served=[...coverage].map(([townId,stationId])=>({town:state.towns.find(town=>town.id===townId)!,station:context.station(stationId)!}));
  for(const end of served) {
    if(called.has(end.station.id))continue;
    // Its neighbours along the track, not towns behind them. Two stations without a train are one line, told once.
    const best=served.flatMap(other=>{
      if(other.station.id===end.station.id||!called.has(other.station.id)&&other.station.id.localeCompare(end.station.id)<0)return [];
      const path=network.findPath(end.station.nodeId,other.station.nodeId);if(!path)return [];
      const edges=path.map(leg=>state.railway.edges.find(edge=>edge.id===leg.edgeId)!),ends=path.map((leg,index)=>leg.reverse?edges[index]!.from:edges[index]!.to);
      if(ends.slice(0,-1).some(node=>stops.has(node)))return [];
      const consist=recommendedConsist(state,shortestPlatformM([end.station,other.station]));if(!consist)return [];
      const sections=edges.map(edge=>({lengthM:network.geometry.get(edge.id)!.lengthM,speedLimitMps:edge.speedLimitMps})),lengthM=sections.reduce((sum,section)=>sum+section.lengthM,0),train=consistFigures(consist);
      const forecast=forecastRun(state,{origins:[end.town],destinations:[other.town],lengthM,seconds:runSeconds(sections,consist),consist,upkeepPerDay:train.maintenancePerDay});
      return [{other,cost:train.purchaseCost,forecast}];
    }).sort((a,b)=>b.forecast.profit-a.forecast.profit||a.other.station.id.localeCompare(b.other.station.id))[0];
    if(!best)continue;
    // A passenger train that waits at one of the ends is what the line needs; the adviser speaks of that train instead.
    if(state.trains.some(train=>train.routeId===null&&consistFigures(train).seats>0&&[end.station.id,best.other.station.id].includes(trainStation(state,train)!)))continue;
    const profit=best.forecast.profit>0?best.forecast.profit:null,payback=profit?paybackMonths(best.cost,profit):null;
    result.push({id:`run-line:${best.other.station.id}:${end.station.id}`,kind:'run-line',warning:false,monthlyProfit:profit,cost:best.cost,estimated:false,paybackMonths:payback,
      reason:{key:profit?'advisor.run-line':'advisor.run-line.plain',params:{from:best.other.town.name,to:end.town.name},money:{cost:best.cost,...(profit?{profit}:{})}},
      action:{type:'buy-train',stationIds:[best.other.station.id,end.station.id],wagonId:null},funding:profit?funding(context,summary(best.cost,profit,best.forecast.cost)):state.company.cash>=best.cost?'cash':'unknown',
      // What is already paid for comes before anything new.
      score:2_000_000+scoreOf(profit,payback)});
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
    // Before the first arrival nothing is known about how full the trains are.
    if(!trains.some(train=>hasSettled(state,train.id,load.lengthM)))continue;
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
      reason:{key:'advisor.add-train',params:{...names,load:percent,left:Math.round(load.left)},money:{profit:gain,cost:figures.purchaseCost}},action:{type:'buy-train',stationIds:[route.stops[0]!,route.stops[1]!],wagonId:null},funding:funding(context,summary(figures.purchaseCost,gain,FORECAST_DAYS*figures.maintenancePerDay)),score:scoreOf(gain,payback)});
  }
  return result;
}

const producersOf=(state:Readonly<GameState>,kind:CargoKind):Industry[]=>state.industries.filter(industry=>(industryDefinition(industry.definitionId)?.outputs[kind]??0)>0);
const cheapestWagon=(state:Readonly<GameState>,kind:CargoKind)=>[...availableVehicles(currentYear(state),'wagon',state.campaignId)].filter(item=>(item.capacity[kind]??0)>0).sort((x,y)=>x.purchaseCost-y.purchaseCost||x.id.localeCompare(y.id))[0];

const nearestStation=(state:Readonly<GameState>,position:{x:number;z:number},except:Id<'station'>|null=null)=>state.stations.filter(station=>station.id!==except).map(station=>({station,point:stationPoint(state,station)})).map(item=>({...item,distance:Math.hypot(item.point.x-position.x,item.point.z-position.z)})).sort((x,y)=>x.distance-y.distance||x.station.id.localeCompare(y.station.id))[0];
const cheapestEngine=(state:Readonly<GameState>)=>[...availableVehicles(currentYear(state),'locomotive',state.campaignId)].filter(item=>item.traction!=='electric').sort((x,y)=>x.purchaseCost-y.purchaseCost||x.id.localeCompare(y.id))[0];
/** What a freight service between a source and a buyer earns, with the wagons given and the costs they add. */
function freightBetween(context:Context,kind:CargoKind,sourcePerDay:number,sinkPerDay:number,lengthM:number,speedLimitMps:number,wagonId:string,wagons:number,wholeTrain:Consist|null) {
  const wagon=vehicleDefinition(wagonId)!,pulled:Consist=wholeTrain??{locomotiveId:wagonId,vehicleIds:Array<string>(wagons-1).fill(wagonId)},figures=consistFigures(pulled);
  const seconds=runSeconds([{lengthM,speedLimitMps}],wholeTrain??{locomotiveId:cheapestEngine(context.state)?.id??wagonId,vehicleIds:[wagonId]});
  return forecastFreight(context.state,{kind,lengthM,seconds,sourcePerDay,sinkPerDay,wagonSpace:wagons*(wagon.capacity[kind]??0),runningCostPerKm:figures.runningCostPerKm,upkeepPerDay:figures.maintenancePerDay});
}

/** A freight train is advised only when the simulation's own model says it earns its price back within this many months. */
export const FREIGHT_MAX_PAYBACK_MONTHS=84;
const worthIt=(cost:Money,profit:Money):boolean=>profit>0&&(paybackMonths(cost,profit)??Infinity)<=FREIGHT_MAX_PAYBACK_MONTHS;
/** The forecast of a whole freight train between stations that track already joins, on the rules of the simulation. */
const freightTrain=(context:Context,stops:Id<'station'>[],consist:Consist):FreightServiceForecast|null=>forecastFreightService(context.state,context.network,{stops,consist});
export {cheapestEngine as cheapestFreightEngine,cheapestWagon as cheapestWagonFor};

/** A freight train between a works and a buyer of its goods that track already joins. */
export interface FreightChance {from:Station;to:Station;industry:Industry;kind:CargoKind;wagonId:string;consist:Consist;forecast:FreightServiceForecast;flow:FreightServiceForecast['flows'][number];cost:Money}
/**
 * For every works with a station and every cargo it sells that no train loads there yet: the best freight train to a
 * buyer on the same track, sized by the simulation's own forecast. All of them, whether they pay or not; the adviser
 * keeps those that earn their price back, the railway office shows what the train at a player's own station would do.
 */
export function freightChances(state:Readonly<GameState>,network:RailNetwork):FreightChance[] {
  const engine=cheapestEngine(state),covered=industryCoverage(state),result:FreightChance[]=[];
  if(!engine)return result;
  for(const industry of [...state.industries].sort((a,b)=>a.id.localeCompare(b.id))) {
    const recipe=industryDefinition(industry.definitionId),from=sidingStation(state,industry.id)??state.stations.find(station=>station.id===covered.get(industry.id));if(!recipe||!from)continue;
    for(const kind of Object.keys(recipe.outputs) as CargoKind[]) {
      const wagon=cheapestWagon(state,kind);if(!wagon)continue;
      // A train that already carries this cargo from here is strengthened with wagons, not doubled on the same track.
      if(state.trains.some(train=>trainCarries(train,kind)&&state.routes.find(route=>route.id===train.routeId)?.stops.includes(from.id)))continue;
      const best=state.stations.filter(to=>to.id!==from.id&&network.findPath(from.nodeId,to.nodeId)).flatMap(to=>{
        // Where a train already calls at both ends of a long line, its wagons carry the freight (`freightWagons`): a
        // second train on the same single track would cost the first one more than the freight earns.
        const path=network.findPath(from.nodeId,to.nodeId)!,lengthM=path.reduce((sum,leg)=>sum+network.geometry.get(leg.edgeId)!.lengthM,0);
        if(lengthM>SECOND_TRAIN_LINE_M&&state.trains.some(train=>{const route=state.routes.find(item=>item.id===train.routeId);return route!==undefined&&route.stops.includes(from.id)&&route.stops.includes(to.id);}))return [];
        // As many wagons as pay: the train is as long as what the works sells per round trip, a stop loads and the platforms hold.
        const platform=shortestPlatformM([from,to]),sized=Array.from({length:MAX_FREIGHT_WAGONS},(_,index)=>index+1).filter(wagons=>engine.lengthM+wagons*wagon.lengthM<=platform).flatMap(wagons=>{
          const consist:Consist={locomotiveId:engine.id,vehicleIds:Array<string>(wagons).fill(wagon.id)},forecast=forecastFreightService(state,network,{stops:[from.id,to.id],consist}),flow=forecast?.flows.find(item=>item.kind===kind&&item.sourceId===industry.id&&item.unitsPerDay>0);
          return forecast&&flow?[{to,consist,forecast,flow}]:[];});
        // Two wagons are the usual train; another count has to earn more.
        const usual=sized.find(item=>item.consist.vehicleIds.length===2)??sized[0],better=usual&&[...sized].sort((a,b)=>b.forecast.profit-a.forecast.profit||a.consist.vehicleIds.length-b.consist.vehicleIds.length)[0]!;
        return usual?[better!.forecast.profit>usual.forecast.profit?better!:usual]:[];
      }).sort((a,b)=>b.forecast.profit-a.forecast.profit||a.to.id.localeCompare(b.to.id))[0];
      if(best)result.push({from,industry,kind,wagonId:wagon.id,...best,cost:consistFigures(best.consist).purchaseCost});
    }
  }
  return result;
}
/** What one more wagon adds to a train that runs, on the forecast of the train's own line: the figure every offer of a
 * wagon quotes, whoever makes it (blind test 3: two offers for the same timber with two different results). */
function wagonOnTrain(context:Context,train:GameState['trains'][number],wagonId:string):{profit:Money;cost:Money}|null {
  const route=context.state.routes.find(item=>item.id===train.routeId);if(!route)return null;
  const base=forecastFreightService(context.state,context.network,{stops:route.stops,consist:train},train.id),longer=forecastFreightService(context.state,context.network,{stops:route.stops,consist:{locomotiveId:train.locomotiveId,vehicleIds:[...train.vehicleIds,wagonId]}},train.id);
  return base&&longer?{profit:longer.profit-base.profit,cost:longer.cost-base.cost}:null;
}
/** Works and buyers that track already joins and no train serves well: a freight train between them, when it pays. */
function runFreight(context:Context):Opportunity[] {
  const {state,network}=context;
  if(state.learning?.status==='active')return [];
  return freightChances(state,network).filter(best=>worthIt(best.cost,best.forecast.profit)).map(best=>{
    const {from,industry,kind,cost}=best,payback=paybackMonths(cost,best.forecast.profit),buyer=best.flow.buyer;
    return {id:`run-freight:${from.id}:${best.to.id}:${kind}`,kind:'run-freight',warning:false,monthlyProfit:best.forecast.profit,cost,estimated:false,paybackMonths:payback,
      reason:{key:'advisor.run-freight',params:{cargo:kind,source:industry.definitionId,units:Math.round(best.flow.unitsPerDay*FORECAST_DAYS),...('townId' in buyer?{buyer:context.townName(buyer.townId)}:{buyer:buyer.definitionId,buyerWorks:buyer.definitionId})},money:{cost,profit:best.forecast.profit}},
      action:{type:'buy-train',stationIds:[from.id,best.to.id],wagonId:best.wagonId,...(best.consist.vehicleIds.length===2?{}:{wagons:best.consist.vehicleIds.length})},funding:funding(context,summary(cost,best.forecast.profit,best.forecast.cost)),score:scoreOf(best.forecast.profit,payback)*.9} satisfies Opportunity;
  });
}

/** On a single line longer than this a second train waits so long for the first that both lose more trips than the
 * freight earns: measured on the 12 to 14 km lines of Rhine and Tyne, where a freight train cut the passenger
 * trains' result by more than half. On Norway's first lines of 3 to 5 km the freight train of its own pays. */
export const SECOND_TRAIN_LINE_M=8_000;
/** A freight train is offered with at most this many wagons. */
export const MAX_FREIGHT_WAGONS=10;
/** Freight wagons on a train that already runs: it calls at a works and at the buyer anyway, so a wagon costs its
 * price and upkeep and no place on the single track. One wagon is offered per train, the one that adds most by the
 * simulation's own forecast; when it runs, the next is judged on what is still left to carry. */
function freightWagons(context:Context):Opportunity[] {
  const {state,network}=context,result:Opportunity[]=[];if(state.learning?.status==='active')return result;
  const types=[...availableVehicles(currentYear(state),'wagon',state.campaignId)].filter(item=>(item.capacity.passengers??0)===0&&freightKinds.some(kind=>(item.capacity[kind]??0)>0)).sort((x,y)=>x.id.localeCompare(y.id));
  for(const train of [...state.trains].sort((x,y)=>x.id.localeCompare(y.id))) {
    const route=state.routes.find(item=>item.id===train.routeId),stops=route?.stops.map(id=>context.station(id));if(!route||!stops||stops.some(station=>!station))continue;
    const base=forecastFreightService(state,network,{stops:route.stops,consist:train},train.id);if(!base||base.offered.length===0||!hasRun(state,train.id,base.lengthM))continue;
    const platform=shortestPlatformM(stops as Station[]),length=consistFigures(train).lengthM;
    const best=types.filter(wagon=>length+wagon.lengthM<=platform&&base.offered.some(kind=>(wagon.capacity[kind]??0)>0)).flatMap(wagon=>{
      const forecast=forecastFreightService(state,network,{stops:route.stops,consist:{locomotiveId:train.locomotiveId,vehicleIds:[...train.vehicleIds,wagon.id]}},train.id);if(!forecast)return [];
      // What the wagon adds: every flow that grows with it, largest first.
      const added=forecast.flows.map(flow=>({flow,units:flow.unitsPerDay-(base.flows.find(item=>item.kind===flow.kind&&item.from===flow.from&&item.to===flow.to)?.unitsPerDay??0)})).filter(item=>item.units*FORECAST_DAYS>=1).sort((x,y)=>y.units*y.flow.farePerUnit-x.units*x.flow.farePerUnit);
      const gain=forecast.profit-base.profit;return added.length&&worthIt(wagon.purchaseCost,gain)?[{wagon,gain,added,forecast}]:[];
    }).sort((x,y)=>y.gain-x.gain||x.wagon.id.localeCompare(y.wagon.id))[0];
    if(!best)continue;
    const [main,second]=best.added,payback=paybackMonths(best.wagon.purchaseCost,best.gain),names={...stopName(context,stops[0],'from'),...stopName(context,stops.at(-1),'to')},buyer=main!.flow.buyer;
    result.push({id:`freight-wagon:${train.id}:${best.wagon.id}`,kind:'run-freight',warning:false,monthlyProfit:best.gain,cost:best.wagon.purchaseCost,estimated:false,paybackMonths:payback,
      reason:{key:second?'advisor.freight-wagon.two':'advisor.freight-wagon',params:{...names,number:trainNumber(state,train.id),cargo:main!.flow.kind,source:main!.flow.sourceDefinitionId,...worksStation(context,context.station(main!.flow.from)),units:Math.round(main!.units*FORECAST_DAYS),...('townId' in buyer?{buyer:context.townName(buyer.townId)}:{buyer:buyer.definitionId,buyerWorks:buyer.definitionId}),
        ...(second?{cargo2:second.flow.kind,units2:Math.round(second.units*FORECAST_DAYS)}:{})},money:{cost:best.wagon.purchaseCost,profit:best.gain}},
      action:{type:'extend-train',trainId:train.id,vehicleId:best.wagon.id},funding:funding(context,summary(best.wagon.purchaseCost,best.gain,best.forecast.cost-base.cost)),score:scoreOf(best.gain,payback)*.9});
  }
  return result;
}

/** Towns whose building sites wait for material: a freight wagon on the train that passes the producer, a freight train, or the line that is missing. */
function supplyTowns(context:Context):Opportunity[] {
  const {state,network,terrain}=context,result:Opportunity[]=[],industries=industryCoverage(state);
  for(const need of context.needs) {
    if(!need.served||need.material.waitingSites===0||need.material.localSupply)continue;
    const town=state.towns.find(item=>item.id===need.townId)!,kind=need.material.kind,wagon=cheapestWagon(state,kind),target=context.station(need.stationId);if(!wagon||!target)continue;
    const sources=producersOf(state,kind).map(industry=>({industry,station:context.station(industries.get(industry.id)),perDay:industryOutputPerDay(industry,kind),distance:Math.hypot(industry.position.x-town.position.x,industry.position.z-town.position.z)}));
    const source=sources.sort((x,y)=>Number(Boolean(y.station))-Number(Boolean(x.station))||Number(y.perDay>0)-Number(x.perDay>0)||x.distance-y.distance||x.industry.id.localeCompare(y.industry.id))[0];if(!source)continue;
    const sinkPerDay=townMaterialPerDay(state,town.id),recipeOutput=(industryDefinition(source.industry.definitionId)?.outputs[kind]??0)*ECONOMY_INTERVAL_TICKS/(industryDefinition(source.industry.definitionId)?.cycleTicks??ECONOMY_INTERVAL_TICKS);
    const base={id:`supply-town:${town.id}`,kind:'supply-town' as const,warning:false,score:2+need.material.waitingSites},params={town:town.name,sites:need.material.waitingSites,cargo:kind,source:source.industry.definitionId,...worksStation(context,source.station)};
    const path=source.station&&source.station.id!==target.id?network.findPath(source.station.nodeId,target.nodeId):null;
    if(source.station&&path) {
      const onLine=(a:Id<'station'>,b:Id<'station'>,train:GameState['trains'][number])=>{const route=state.routes.find(item=>item.id===train.routeId);return route!==undefined&&route.stops.includes(a)&&route.stops.includes(b);};
      if(source.perDay<=0) {
        // The producer stands still for want of its own material: the tip is the train that brings it.
        const raw=(Object.keys(industryDefinition(source.industry.definitionId)?.inputs??{}) as CargoKind[])[0],rawWagon=raw&&cheapestWagon(state,raw);
        const supply=raw?producersOf(state,raw).map(industry=>({industry,station:context.station(industries.get(industry.id)),perDay:industryOutputPerDay(industry,raw)})).filter(item=>item.station&&item.station.id!==source.station!.id&&item.perDay>0&&network.findPath(item.station.nodeId,source.station!.nodeId)).sort((x,y)=>x.industry.id.localeCompare(y.industry.id))[0]:undefined;
        if(raw&&rawWagon&&supply?.station) {
          const start=supply.station,end=source.station,running=state.trains.filter(train=>onLine(start.id,end.id,train)).sort((x,y)=>x.id.localeCompare(y.id));
          // It is on its way already.
          if(running.some(train=>trainCarries(train,raw)))continue;
          const way=network.findPath(start.nodeId,end.nodeId)!,wayM=way.reduce((sum,leg)=>sum+network.geometry.get(leg.edgeId)!.lengthM,0),limit=Math.min(...way.map(leg=>state.railway.edges.find(edge=>edge.id===leg.edgeId)!.speedLimitMps));
          const host=running.find(train=>hasRun(state,train.id,wayM)&&consistFigures(train).lengthM+rawWagon.lengthM<=shortestPlatformM(state.routes.find(route=>route.id===train.routeId)!.stops.map(id=>context.station(id)!)));
          if(running.length&&!running.some(train=>hasRun(state,train.id,wayM)))continue;
          const engine=cheapestEngine(state),own:Consist|null=host||!engine?null:{locomotiveId:engine.id,vehicleIds:[rawWagon.id,rawWagon.id]};if(!host&&!own)continue;
          const need=(industryDefinition(source.industry.definitionId)!.inputs[raw]??0)*ECONOMY_INTERVAL_TICKS/industryDefinition(source.industry.definitionId)!.cycleTicks,forecast=own?freightTrain(context,[start.id,end.id],own):wagonOnTrain(context,host!,rawWagon.id)??freightBetween(context,raw,supply.perDay,need,wayM,limit,rawWagon.id,1,null),cost=host?rawWagon.purchaseCost:consistFigures(own!).purchaseCost,profit=forecast&&worthIt(cost,forecast.profit)?forecast.profit:null;
          // A purchase that does not pay is no advice.
          if(!forecast||profit===null)continue;
          result.push({...base,monthlyProfit:profit,cost,estimated:false,paybackMonths:profit?paybackMonths(cost,profit):null,reason:{key:host?'advisor.supply-town.feed':'advisor.supply-town.feed.train',params:{...params,raw,supplier:supply.industry.definitionId},money:{cost,profit:profit??0}},
            action:host?{type:'extend-train',trainId:host.id,vehicleId:rawWagon.id}:{type:'buy-train',stationIds:[start.id,end.id],wagonId:rawWagon.id},funding:profit?funding(context,summary(cost,profit,forecast.cost)):'unknown'});continue;
        }
      } else if(state.trains.some(train=>onLine(source.station!.id,target.id,train)&&trainCarries(train,kind)))continue;
      const lengthM=path.reduce((sum,leg)=>sum+network.geometry.get(leg.edgeId)!.lengthM,0),speed=Math.min(...path.map(leg=>state.railway.edges.find(edge=>edge.id===leg.edgeId)!.speedLimitMps));
      // A train that already calls at both stations only needs the wagon; the real coupling rules decide whether it fits.
      const train=[...state.trains].sort((x,y)=>x.id.localeCompare(y.id)).find(item=>{const route=state.routes.find(candidate=>candidate.id===item.routeId);return route!==undefined&&route.stops.includes(source.station!.id)&&route.stops.includes(target.id)&&consistFigures(item).lengthM+wagon.lengthM<=shortestPlatformM(route.stops.map(id=>context.station(id)!));});
      if(train&&!hasRun(state,train.id,lengthM))continue;
      const engine=cheapestEngine(state),own:Consist|null=train||!engine?null:{locomotiveId:engine.id,vehicleIds:[wagon.id,wagon.id]};if(!train&&!own)continue;
      const forecast=own?freightTrain(context,[source.station.id,target.id],own):wagonOnTrain(context,train!,wagon.id)??freightBetween(context,kind,source.perDay,sinkPerDay,lengthM,speed,wagon.id,1,null),cost=train?wagon.purchaseCost:consistFigures(own!).purchaseCost,profit=forecast&&worthIt(cost,forecast.profit)?forecast.profit:null;
      // The works stands still: that is said without a purchase. Anything to buy has to pay on the simulation's own model.
      if(!forecast||source.perDay>0&&profit===null)continue;
      result.push({...base,monthlyProfit:profit,cost:source.perDay>0?cost:0,estimated:false,paybackMonths:profit?paybackMonths(cost,profit):null,
        reason:{key:source.perDay>0?train?'advisor.supply-town':'advisor.supply-town.train':'advisor.supply-town.idle',params,money:{cost,profit:profit??0}},
        action:source.perDay<=0?{type:'open-office'}:train?{type:'extend-train',trainId:train.id,vehicleId:wagon.id}:{type:'buy-train',stationIds:[source.station.id,target.id],wagonId:wagon.id},
        funding:profit?funding(context,summary(cost,profit,forecast.cost)):'unknown'});continue;
    }
    // No track from the producer to the town yet: the tip is the line, with a station at the producer where one is missing.
    const bare=source.station??context.station(stationWithoutTrack(state,source.industry.position)),from=bare?stationPoint(state,bare):source.industry.position,line=estimateLine(terrain,from,stationPoint(state,target)),engine=cheapestEngine(state);if(!engine)continue;
    const consist:Consist={locomotiveId:engine.id,vehicleIds:[wagon.id,wagon.id]},halt=stationDefinitions['rural-halt'],cost=line.cost+(bare?0:halt.purchaseCost)+consistFigures(consist).purchaseCost;
    const forecast=freightBetween(context,kind,recipeOutput,sinkPerDay,line.lengthM,trackClasses.local.speedLimitMps,wagon.id,2,consist),upkeep=FORECAST_DAYS*(Math.round(line.cost*TRACK_UPKEEP_SHARE)+(bare?0:halt.maintenancePerDay)),profit=forecast.profit-upkeep>0?forecast.profit-upkeep:null;
    if(profit===null)continue;
    result.push({...base,monthlyProfit:profit,cost,estimated:true,paybackMonths:profit?paybackMonths(cost,profit):null,reason:{key:'advisor.supply-town.unconnected',params,money:{cost,profit:profit??0}},
      action:{type:'plan-line',townIds:[town.id],stationIds:bare?[bare.id,target.id]:[target.id],needsStation:null,stationAt:bare?null:{x:source.industry.position.x,z:source.industry.position.z}},
      funding:profit?funding(context,summary(cost,profit,forecast.cost+upkeep)):'unknown'});
  }
  return result;
}

/** Industries with something to sell, a buyer on the map and no station near them. */
function connectIndustries(context:Context):Opportunity[] {
  const {state,terrain}=context,covered=industryCoverage(state),result:Opportunity[]=[];
  if(state.stations.length===0)return result;
  for(const industry of state.industries) {
    if(covered.has(industry.id)||sidingStation(state,industry.id))continue;const recipe=industryDefinition(industry.definitionId);if(!recipe)continue;
    const [kind,units]=(Object.entries(recipe.outputs) as [CargoKind,number][])[0]??[];if(!kind||!units)continue;
    // A buyer: another industry that consumes it, or for building material a town that builds with it.
    const buyers=[...state.industries.filter(other=>other.id!==industry.id&&(industryDefinition(other.definitionId)?.inputs[kind]??0)>0).map(other=>({position:other.position,perDay:(industryDefinition(other.definitionId)!.inputs[kind]??0)*ECONOMY_INTERVAL_TICKS/industryDefinition(other.definitionId)!.cycleTicks})),
      ...context.needs.filter(need=>need.material.kind===kind).map(need=>({position:state.towns.find(town=>town.id===need.townId)!.position,perDay:townMaterialPerDay(state,need.townId)}))];
    const buyer=buyers.map(item=>({...item,distance:Math.hypot(item.position.x-industry.position.x,item.position.z-industry.position.z)})).sort((x,y)=>x.distance-y.distance)[0];if(!buyer)continue;
    // A station that covers the works but has no track yet needs only the line.
    const bare=context.station(stationWithoutTrack(state,industry.position)),nearest=nearestStation(state,industry.position,bare?.id),wagon=cheapestWagon(state,kind),engine=cheapestEngine(state);if(!nearest||!wagon||!engine)continue;
    const halt=stationDefinitions['rural-halt'],line=estimateLine(terrain,nearest.point,bare?stationPoint(state,bare):industry.position),consist:Consist={locomotiveId:engine.id,vehicleIds:[wagon.id,wagon.id]},perDay=units*ECONOMY_INTERVAL_TICKS/recipe.cycleTicks;
    const forecast=freightBetween(context,kind,perDay,buyer.perDay,buyer.distance*ESTIMATE_DETOUR,trackClasses.local.speedLimitMps,wagon.id,2,consist);
    const cost=line.cost+(bare?0:halt.purchaseCost)+consistFigures(consist).purchaseCost,upkeep=FORECAST_DAYS*(Math.round(line.cost*TRACK_UPKEEP_SHARE)+(bare?0:halt.maintenancePerDay)),profit=forecast.profit-upkeep;
    if(profit<=0)continue;const payback=paybackMonths(cost,profit);
    result.push({id:`connect-industry:${industry.id}`,kind:'connect-industry',warning:false,monthlyProfit:profit,cost,estimated:true,paybackMonths:payback,
      reason:{key:bare?'advisor.connect-industry.track':'advisor.connect-industry',params:{industry:industry.definitionId,units:Math.round(forecast.unitsPerDay),cargo:kind,months:payback??0},money:{cost,profit}},
      action:{type:'plan-line',townIds:[],stationIds:bare?[nearest.station.id,bare.id]:[nearest.station.id],needsStation:null,stationAt:bare?null:{x:industry.position.x,z:industry.position.z}},funding:funding(context,summary(cost,profit,forecast.cost+upkeep)),score:scoreOf(profit,payback)*.8});
  }
  return result;
}

/** A line is called a loss once it has lost more than this share of what it cost to run. */
export const LOSS_WORTH_TELLING=.05;
/** A freight train's first months: its first trip out is empty and freight is paid on delivery, so its books start in
 * the red. Until this age a train that the forecast of the card still calls profitable is not called a loss. */
export const FREIGHT_START_DAYS=180;
/** After this many days without a single fare a train is named, with the reason. */
export const EARNS_NOTHING_DAYS=60;
/** Why a passenger train has earned nothing, most basic reason first, and the remedy with it. */
function earnsNothing(context:Context,route:GameState['routes'][number],train:GameState['trains'][number]):Opportunity|null {
  const {state,network,coverage}=context,service=state.operations.trainServices[train.id];
  if(!service||service.ageDays<EARNS_NOTHING_DAYS||service.revenue>0||consistFigures(train).seats===0)return null;
  const stops=route.stops.map(id=>context.station(id)).filter((station):station is Station=>station!==undefined),name=(station:Station)=>{if(!station.townId)return stationNearTown(state,station.id)?.townName??station.id.replace(':',' ');const nth=stationTownOrdinal(state,station.id);return nth>1?`${context.townName(station.townId)} ${nth}`:context.townName(station.townId);};
  let lengthM=0;for(let index=0;index<stops.length-1;index++)lengthM+=network.findPath(stops[index]!.nodeId,stops[index+1]!.nodeId)?.reduce((sum,leg)=>sum+network.geometry.get(leg.edgeId)!.lengthM,0)??0;
  const covered=new Set(coverage.values()),empty=stops.filter(station=>!covered.has(station.id)),loss=Math.round(service.operatingCosts*FORECAST_DAYS/service.ageDays);
  const base={id:`earns-nothing:${train.id}`,kind:'losing-line' as const,warning:true,monthlyProfit:-loss,cost:0,estimated:false,paybackMonths:null,funding:'unknown' as const,score:5.5};
  const params={number:trainNumber(state,train.id),from:name(stops[0]!),to:name(stops.at(-1)!),days:service.ageDays};
  // It never reached the other end: something stands in its way.
  if(service.distanceM<lengthM) {
    const blocker=state.trains.find(other=>other.id!==train.id&&other.routeId===null&&stops.some(station=>trainStation(state,other)===station.id));
    if(blocker)return {...base,reason:{key:'advisor.earns-nothing.blocked-idle',params:{...params,other:trainNumber(state,blocker.id)},money:{loss}},action:{type:'assign-train',trainId:blocker.id}};
    return {...base,reason:{key:'advisor.earns-nothing.stuck',params,money:{loss}},action:{type:'build-loop',routeId:route.id}};
  }
  // A stop where nobody gets on: the place belongs to a nearer station, or there is none in reach.
  if(stops.length-empty.length<2&&empty[0]) {
    const stop=empty[0],town=state.towns.find(item=>item.id===stop.townId),holder=town?context.station(coverage.get(town.id)):undefined;
    const works=industriesAtStation(state,stop.id).find(industry=>Object.keys(industryDefinition(industry.definitionId)?.outputs??{}).length>0),chance=works?freightChances(state,network).find(item=>item.industry.id===works.id):undefined;
    const why=town&&holder&&holder.id!==stop.id?{key:'elsewhere',extra:{town:town.name}}:{key:'nobody',extra:{}};
    if(chance)return {...base,reason:{key:`advisor.earns-nothing.${why.key}.freight`,params:{...params,stop:name(stop),...why.extra,works:chance.industry.definitionId,cargo:chance.kind,buyer:'townId' in chance.flow.buyer?context.townName(chance.flow.buyer.townId):chance.flow.buyer.definitionId,...('townId' in chance.flow.buyer?{}:{buyerWorks:chance.flow.buyer.definitionId})},money:{loss}},action:{type:'buy-train',stationIds:[chance.from.id,chance.to.id],wagonId:chance.wagonId,...(chance.consist.vehicleIds.length===2?{}:{wagons:chance.consist.vehicleIds.length})}};
    return {...base,reason:{key:`advisor.earns-nothing.${why.key}`,params:{...params,stop:name(stop),...why.extra},money:{loss}},action:{type:'open-office'}};
  }
  return {...base,reason:{key:'advisor.earns-nothing',params,money:{loss}},action:{type:'open-office'}};
}

/** Trains that have cost more than they earned after a fair start. Freight trains are judged apart from the
 * passenger trains of the same line, and their loss gets its freight reason. */
function losingLines(context:Context):Opportunity[] {
  const {state}=context,result:Opportunity[]=[];
  for(const route of state.routes) {
    const all=state.trains.filter(train=>train.routeId===route.id),goods=all.filter(isFreightTrain),groups=goods.length&&goods.length<all.length?[all.filter(train=>!isFreightTrain(train)),goods]:[all];
    for(const trains of groups) {
      const services=trains.map(train=>state.operations.trainServices[train.id]).filter(service=>service!==undefined),freight=trains.length>0&&trains.every(isFreightTrain);
      if(trains.length===0||services.some(service=>service.ageDays<FORECAST_DAYS))continue;
      const loss=services.reduce((sum,service)=>sum+service.operatingCosts-service.revenue,0);if(loss<=0)continue;
      // A passenger train that has earned nothing at all in two months is told by its number, with the reason and what helps.
      const nothing=!freight&&trains.map(train=>earnsNothing(context,route,train)).find(item=>item!==null);
      if(nothing){result.push(nothing);continue;}
      // A few crowns under zero are no warning: the line carries itself, and the next tip says how it earns more.
      if(!freight&&loss<LOSS_WORTH_TELLING*services.reduce((sum,service)=>sum+service.operatingCosts,0))continue;
      const days=Math.max(...services.map(service=>service.ageDays)),works=(id:Id<'station'>|undefined)=>{const layout=context.station(id)?.layout;return layout?.kind==='works-siding'?state.industries.find(item=>item.id===layout.industryId)?.definitionId:undefined;},fromWorks=works(route.stops[0]),toWorks=works(route.stops.at(-1)),ends={...stopName(context,context.station(route.stops[0]),'from'),...stopName(context,context.station(route.stops.at(-1)),'to')};
      const trouble=freight?freightTrouble(state,context.network,route,trains[0]!):null,monthly=Math.round(loss*FORECAST_DAYS/days);
      // One forecast for the card and the adviser: the train was bought on it, and nothing but a thin start speaks against it yet.
      if(freight&&trains.length===1&&trouble?.reason==='thin'&&days<FREIGHT_START_DAYS&&(forecastFreightService(state,context.network,{stops:route.stops,consist:trains[0]!},trains[0]!.id)?.profit??0)>0)continue;
      const why:Record<string,string|number>=!trouble?{}:trouble.reason==='waiting'?{}:trouble.reason==='thin'?{units:trouble.unitsPerMonth,km:Math.round(trouble.lengthM/100)/10}:trouble.reason==='store-empty'?{cargo:trouble.cargo,works:trouble.works,units:trouble.unitsPerDay}
        :trouble.reason==='buyer-full'||trouble.reason==='buyer-lacks'?{cargo:trouble.cargo,...('townId' in trouble.buyer?{buyer:context.townName(trouble.buyer.townId)}:{buyer:trouble.buyer.definitionId,buyerWorks:trouble.buyer.definitionId}),...(trouble.reason==='buyer-lacks'?{lacks:trouble.lacks}:{})}:{...(trouble.cargo?{cargo:trouble.cargo}:{}),...(trouble.works?{works:trouble.works}:{})};
      result.push({id:`losing-line:${route.id}${groups.length>1&&freight?':freight':''}`,kind:'losing-line',warning:true,monthlyProfit:-monthly,cost:0,estimated:false,paybackMonths:null,
        reason:{key:trouble?`advisor.losing-freight.${trouble.reason}`:'advisor.losing-line',params:{...ends,days,...(fromWorks?{fromWorks}:{}),...(toWorks?{toWorks}:{}),...why},money:{loss:monthly}},action:trouble?.reason==='waiting'?{type:'build-loop',routeId:route.id}:{type:'open-office'},funding:'unknown',score:5});
    }
  }
  return result;
}

/** The quoting planners need the real terrain; with a height sampler alone these finders stay silent. */
const surveyed=<T>(work:()=>T):T|null=>{try{return work();}catch{return null;}};

/** With a loop on the line, another one is advised only while the last 10 days were not clearly better than the 10 before. */
export const LOOP_STILL_HELPING=.8;
/** Routes whose trains wait for each other: a passing loop in the longest stretch without one. */
function buildLoops(context:Context):Opportunity[] {
  const {state}=context,result:Opportunity[]=[];
  for(const delay of lineDelay(state)) {
    if(delay.trains<2||delay.heldTrainHours30d<12&&delay.trains<=delay.capacity)continue;
    // A loop is there and the waiting falls: it is left to work before another one is asked for.
    if(delay.loops>0&&delay.recentHours10d<delay.earlierHours10d*LOOP_STILL_HELPING)continue;
    const proposal=surveyed(()=>passingLoopProposal(state,context.terrain as Terrain,delay.routeId));if(!proposal||!('cost' in proposal))continue;
    const route=state.routes.find(item=>item.id===delay.routeId)!,stops=route.stops.map(id=>context.station(id)),names={...stopName(context,stops[0],'from'),...stopName(context,stops.at(-1),'to')};
    // Time the trains stood still is time they did not earn; counted cautiously and less the loop's upkeep.
    const share=Math.min(.5,delay.heldTrainHours30d*50/(TICKS_PER_MONTH*delay.trains)),upkeep=Math.round(proposal.cost*.00005)*FORECAST_DAYS,gain=Math.round(.9*routeIncomePerDay(state,new Set([route.id]))*FORECAST_DAYS*share)-upkeep,profit=gain>0?gain:null,payback=profit?paybackMonths(proposal.cost,profit):null;
    result.push({id:`build-loop:${route.id}`,kind:'build-loop',warning:false,monthlyProfit:profit,cost:proposal.cost,estimated:false,paybackMonths:payback,
      reason:{key:`advisor.build-loop${delay.loops>0?'.again':''}${profit?'':'.plain'}`,params:{...names,hours:delay.heldTrainHours30d,trains:delay.trains,waitShare:Math.min(100,Math.round(delay.heldTrainHours30d/(delay.trains*24*FORECAST_DAYS)*100)),recent:delay.recentHours10d,earlier:delay.earlierHours10d},money:{...(profit?{profit}:{}),cost:proposal.cost}},action:{type:'build-loop',routeId:route.id},
      funding:profit?funding(context,summary(proposal.cost,profit,upkeep)):state.company.cash>=proposal.cost?'cash':'unknown',score:profit?scoreOf(profit,payback):2});
  }
  return result;
}
/** Stations where trains wait for the platform, or leave freight behind. */
function expandStations(context:Context):Opportunity[] {
  const {state}=context,result:Opportunity[]=[],name=(station:Station)=>station.townId?context.townName(station.townId):station.id.replace(':',' ');
  for(const station of [...state.stations].sort((a,b)=>a.id.localeCompare(b.id))) {
    if(station.layout.kind!=='single-platform')continue;
    const waited=platformWait(state,station.id);
    if(waited>=ADVICE_THRESHOLDS.platformWaitTicks&&!station.layout.tracks?.length) {
      const fact=surveyed(()=>stationTrackBenefit(state,context.terrain as Terrain,station.id));
      if(fact?.option) {
        const {profit,paybackMonths:payback,upkeep}=stationTrackGain(state,fact);
        result.push({id:`expand-station-track:${station.id}`,kind:'expand-station-track',warning:false,monthlyProfit:profit,cost:fact.cost,estimated:false,paybackMonths:payback,
          reason:{key:profit?'advisor.expand-station-track':'advisor.expand-station-track.plain',params:{station:name(station),hours:Math.round(waited/50)},money:{...(profit?{profit}:{}),cost:fact.cost}},action:{type:'expand-station',stationId:station.id,option:'track'},
          funding:profit?funding(context,summary(fact.cost,profit,upkeep)):state.company.cash>=fact.cost?'cash':'unknown',score:profit?scoreOf(profit,payback):2});
      }
    }
    const freight=freightLeftBehind(state,station.id);
    if(freight.nextModule&&freight.units10d>=ADVICE_THRESHOLDS.freightLeftBehind) {
      const {profit,paybackMonths:payback,upkeep}=goodsShedGain(freight);
      result.push({id:`add-freight-module:${station.id}`,kind:'add-freight-module',warning:false,monthlyProfit:profit,cost:freight.cost,estimated:false,paybackMonths:payback,
        reason:{key:profit?'advisor.add-freight-module':'advisor.add-freight-module.plain',params:{station:name(station),units:freight.units10d,limit:freight.nextLimitPerStop},money:{...(profit?{profit}:{}),cost:freight.cost}},action:{type:'expand-station',stationId:station.id,option:'goods-shed'},
        funding:profit?funding(context,summary(freight.cost,profit,upkeep)):state.company.cash>=freight.cost?'cash':'unknown',score:profit?scoreOf(profit,payback):2});
    }
  }
  return result;
}
/** Heavy works that leave freight behind at their station, or stand beside the line without any station: a private
 * siding loads 240 units per stop at the works itself. */
function connectSidings(context:Context):Opportunity[] {
  const {state}=context,covered=industryCoverage(state),result:Opportunity[]=[];
  if(state.railway.edges.length===0||state.learning?.status==='active')return result;
  for(const industry of [...state.industries].sort((a,b)=>a.id.localeCompare(b.id))) {
    if(!sidingEligible(industry)||sidingStation(state,industry.id))continue;
    const recipe=industryDefinition(industry.definitionId),[kind,units]=(Object.entries(recipe?.outputs??{}) as [CargoKind,number][])[0]??[];if(!recipe||!kind||!units)continue;
    const stationId=covered.get(industry.id),freight=stationId?freightLeftBehind(state,stationId):null,stock=industry.inventory[kind]??0;
    // With a station: only when freight was left behind there and the works has more in store than a stop takes.
    if(freight&&(freight.units10d<ADVICE_THRESHOLDS.freightLeftBehind||stock<=freight.limitPerStop||freight.limitPerStop>=FREIGHT_PER_STOP.siding))continue;
    const proposal=surveyed(()=>sidingProposal(state,context.terrain as Terrain,industry.id));if(!proposal?.ok)continue;
    // Without a station: only where the rails lead on to a station the works trades with.
    if(!freight&&!proposal.reaches.length)continue;
    const perDay=units*ECONOMY_INTERVAL_TICKS/recipe.cycleTicks,upkeep=(SIDING_RULES.maintenancePerDay+Math.round(proposal.cost*TRACK_UPKEEP_SHARE))*FORECAST_DAYS;
    // What was left behind in ten days, taken over a month and never more than the works makes; or the whole output of a works nobody serves.
    const extra=freight?Math.min(freight.units10d*3,perDay*FORECAST_DAYS):perDay*FORECAST_DAYS,gain=Math.round(.9*extra*unitFare(kind,3_000,state.campaignId))-upkeep,profit=gain>0?gain:null,payback=profit?paybackMonths(proposal.cost,profit):null;
    const base=freight?.limitPerStop??0,key=freight?'advisor.connect-siding':'advisor.connect-siding.unserved';
    result.push({id:`connect-siding:${industry.id}`,kind:'connect-siding',warning:false,monthlyProfit:profit,cost:proposal.cost,estimated:false,paybackMonths:payback,
      reason:{key:profit?key:`${key}.plain`,params:{industry:industry.definitionId,times:base?Math.round(proposal.limitPerStop/base):0,limit:proposal.limitPerStop,base,units:freight?.units10d??Math.round(perDay)},money:{...(profit?{profit}:{}),cost:proposal.cost}},
      action:{type:'connect-siding',industryId:industry.id},funding:profit?funding(context,summary(proposal.cost,profit,upkeep)):state.company.cash>=proposal.cost?'cash':'unknown',score:profit?scoreOf(profit,payback):2});
  }
  return result;
}
/** The place an opportunity would open up. Two offers for one place, from different ends and with different
 * figures, read as a contradiction: only the better one is told. */
function placeOf(item:Opportunity,context:Context):string|null {
  const {action}=item;
  // One wagon for one train, or one freight train between two stations, is one offer even when two towns would gain from it.
  if(action.type==='extend-train')return `wagon:${action.trainId}:${(vehicleDefinition(action.vehicleId)?.capacity.passengers??0)>0?action.vehicleId:'freight'}`;
  if(action.type==='buy-train'&&action.wagonId)return `freight:${[...action.stationIds].sort().join(':')}`;
  if(action.type!=='plan-line')return null;
  if(action.stationAt)return `at:${Math.round(action.stationAt.x)}:${Math.round(action.stationAt.z)}`;
  if(item.kind!=='connect-towns')return null;
  const open=action.townIds.filter(id=>!context.needs.find(need=>need.townId===id)?.served);
  return open.length===1?`town:${open[0]}`:null;
}
/** At most `limit` opportunities, best first; warnings lead. Deterministic for a given state and terrain. */
export function advise(state:Readonly<GameState>,terrain:Pick<Terrain,'sample'>,limit=5):Opportunity[] {
  const coverage=townCoverage(state),context:Context={state,terrain,network:new RailNetwork(state.railway),needs:townNeeds(state),coverage,applicant:bankApplicant(state),
    townName:id=>state.towns.find(town=>town.id===id)?.name??id,station:id=>state.stations.find(station=>station.id===id)};
  const all=[...idleTrains(context),...losingLines(context),...runLines(context),...strengthenLines(context),...connectTowns(context),...supplyTowns(context),...runFreight(context),...freightWagons(context),...connectIndustries(context),...buildLoops(context),...expandStations(context),...connectSidings(context)];
  // A town's own tip for a freight wagon on a train says more than the general one for the same train.
  const townWagons=new Set(all.flatMap(item=>item.kind==='supply-town'&&item.action.type==='extend-train'?[item.action.trainId]:[]));
  for(let index=all.length-1;index>=0;index--){const item=all[index]!;if(item.id.startsWith('freight-wagon:')&&item.action.type==='extend-train'&&townWagons.has(item.action.trainId))all.splice(index,1);}
  // The same freight, two ways to carry it: a wagon on a train that calls at both stations anyway, or a train of its
  // own. Only the one that earns its price back sooner is offered (blind test 3: the train for 168,000 and +2,463 a
  // month was shown first, the wagon for 24,000 and +7,132 a year later).
  const isFreightWagon=(item:Opportunity)=>item.action.type==='extend-train'&&(vehicleDefinition(item.action.vehicleId)?.capacity.passengers??0)===0,sooner=(item:Opportunity)=>item.monthlyProfit!==null&&item.monthlyProfit>0?item.paybackMonths??Infinity:Infinity,beaten=new Set<Opportunity>();
  for(const wagon of all.filter(isFreightWagon)){const action=wagon.action as Extract<OpportunityAction,{type:'extend-train'}>,stops=state.routes.find(route=>route.id===state.trains.find(train=>train.id===action.trainId)?.routeId)?.stops??[];
    for(const own of all)if(!own.warning&&own.action.type==='buy-train'&&own.action.wagonId&&own.action.stationIds.every(id=>stops.includes(id)))beaten.add(sooner(wagon)<=sooner(own)?own:wagon);}
  for(let index=all.length-1;index>=0;index--)if(beaten.has(all[index]!))all.splice(index,1);
  // One line, one verdict: where a wagon more is the advice, "fewer wagons" is not said beside it.
  const strengthened=new Set(all.flatMap(item=>{if(item.kind!=='strengthen-line')return [];const action=item.action;return action.type==='extend-train'?[state.trains.find(train=>train.id===action.trainId)?.routeId??'']:[item.id.replace('strengthen-line:train:','')];}));
  for(let index=all.length-1;index>=0;index--){const item=all[index]!;if(item.reason.key==='advisor.losing-line'&&strengthened.has(item.id.replace('losing-line:','')))all.splice(index,1);}
  const places=new Set<string>();
  return all.sort((a,b)=>Number(b.warning)-Number(a.warning)||b.score-a.score||a.id.localeCompare(b.id)).filter(item=>{const place=placeOf(item,context);if(place===null)return true;if(places.has(place))return false;places.add(place);return true;}).slice(0,limit);
}

/** The adviser's view of the line a plan would join, for the bank's answer: the opportunity between those two stations' towns. */
export function adviceForStations(opportunities:readonly Opportunity[],state:Readonly<GameState>,stationIds:readonly Id<'station'>[]):Opportunity|null {
  const towns=stationIds.map(id=>state.stations.find(station=>station.id===id)?.townId).filter((id):id is Id<'town'>=>Boolean(id));
  return opportunities.find(item=>item.action.type==='plan-line'&&towns.length>=2&&towns.every(id=>(item.action as Extract<OpportunityAction,{type:'plan-line'}>).townIds.includes(id)))??null;
}
export const vehicleName=(id:string):string=>vehicleDefinition(id)?.name??id;
