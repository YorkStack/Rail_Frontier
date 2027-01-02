import {forecastRules} from '../content/bank.js';
import {stationDefinition} from '../content/stations.js';
import {unitFare} from '../content/tariffs.js';
import {availableVehicles,vehicleDefinition} from '../content/vehicles.js';
import {industryDefinition} from '../content/industries.js';
import type {CargoKind,GameState,Id,Industry,Money,Station,Town} from '../domain/model.js';
import {dailyMailDemand} from '../domain/operations.js';
import type {RailNetwork} from '../rail/graph.js';
import {currentYear} from './calendar.js';
import {ECONOMY_INTERVAL_TICKS,FIXED_DT} from './clock.js';
import {townCoverage} from './coverage.js';
import {dailyPassengerAllocations} from './demand.js';
import {townDemandFactor} from './modifiers.js';
import {edgeSpeedMps,trainLimits} from './wear.js';

const DAY_SECONDS=ECONOMY_INTERVAL_TICKS*FIXED_DT;
/** Every forecast is for this many economic days: a month of the 360-day calendar. */
export const FORECAST_DAYS=30;

export interface Consist {locomotiveId:string;vehicleIds:string[]}
export interface ConsistFigures {seats:number;mail:number;maxSpeedMps:number;runningCostPerKm:Money;maintenancePerDay:Money;purchaseCost:Money;lengthM:number}

export function consistFigures(consist:Consist):ConsistFigures {
  const definitions=[consist.locomotiveId,...consist.vehicleIds].map(id=>{const definition=vehicleDefinition(id);if(!definition)throw new Error(`Unknown vehicle: ${id}`);return definition;});
  const sum=(pick:(definition:typeof definitions[number])=>number)=>definitions.reduce((total,definition)=>total+pick(definition),0);
  return {seats:sum(item=>item.capacity.passengers??0),mail:sum(item=>item.capacity.mail??0),maxSpeedMps:Math.min(...definitions.map(item=>item.maxSpeedMps)),runningCostPerKm:sum(item=>item.runningCostPerKm),maintenancePerDay:sum(item=>item.maintenancePerDay),purchaseCost:sum(item=>item.purchaseCost),lengthM:sum(item=>item.lengthM)};
}

/** The standard passenger train the office recommends: the cheapest locomotive that needs no overhead line
 * and up to `coaches` of the coach with the lowest price per seat, shortened until it fits the platform. */
export function recommendedConsist(state:Pick<GameState,'tick'|'startingYear'|'campaignId'>,platformLengthM:number,coaches=2):Consist|null {
  const year=currentYear(state);
  const locomotive=[...availableVehicles(year,'locomotive',state.campaignId)].filter(item=>item.traction!=='electric').sort((a,b)=>a.purchaseCost-b.purchaseCost||a.id.localeCompare(b.id))[0];
  const coach=[...availableVehicles(year,'wagon',state.campaignId)].filter(item=>(item.capacity.passengers??0)>0).sort((a,b)=>a.purchaseCost/a.capacity.passengers!-b.purchaseCost/b.capacity.passengers!||a.id.localeCompare(b.id))[0];
  if(!locomotive||!coach)return null;
  for(let count=coaches;count>=1;count--)if(locomotive.lengthM+coach.lengthM*count<=platformLengthM)return {locomotiveId:locomotive.id,vehicleIds:Array<string>(count).fill(coach.id)};
  return null;
}

export interface ShuttleForecast {
  /** Metres and seconds of one run between the two stops. */
  lengthM:number;runSeconds:number;
  tripsPerMonth:number;
  /** Average load of one run, both directions taken together. */
  passengersPerTrip:number;mailPerTrip:number;
  /** Passengers a day, both directions together, that no train on this pair has room for, before and with this train. */
  dailyPassengers:number;dailyLeftBehind:number;
  /** Modelled monthly income before the caution factor. */
  income:Money;
  runningCost:Money;upkeep:Money;
  /** Running cost plus upkeep. */
  cost:Money;
  /** Cautious monthly result: part of the income minus all costs. */
  profit:Money;
  /** Towns the two stops serve; fewer than two means nobody has a reason to travel. */
  towns:number;
}

export interface ShuttleInput {
  from:Id<'station'>;to:Id<'station'>;consist:Consist;
  /** Daily upkeep this service adds: its train and whatever track and stations are new with it. */
  upkeepPerDay:Money;
}
export interface RunInput {
  /** Towns at each end of the run. */
  origins:readonly Town[];destinations:readonly Town[];
  lengthM:number;
  /** Seconds one run takes; see `runSeconds`. */
  seconds:number;
  consist:Consist;upkeepPerDay:Money;
  /** Seats and mail space per day and direction that trains already running between the two ends offer. */
  takenSeats?:number;takenMail?:number;
  /** Factor on running cost for a worn train; 1 when absent. */
  costFactor?:number;
}
/** Seconds for one run over sections of the given length and speed limit, with this train. */
export function runSeconds(sections:readonly {lengthM:number;speedLimitMps:number}[],consist:Consist,/** Top speed a worn or restricted train still reaches. */topSpeedMps=Infinity):number {
  const top=Math.min(consistFigures(consist).maxSpeedMps,topSpeedMps);
  return sections.reduce<number>((sum,section)=>sum+section.lengthM/(forecastRules.cruiseShare*Math.min(top,section.speedLimitMps)),forecastRules.turnaroundSeconds);
}

/**
 * Expected result per 30 days of one train shuttling between two groups of towns. This is the one
 * place that turns the demand model, the fares and the costs into a forecast: the planner's line, the
 * bank and the adviser all call it. It has no random part.
 */
export function forecastRun(state:Readonly<GameState>,input:RunInput):ShuttleForecast {
  const train=consistFigures(input.consist),{lengthM,origins,destinations}=input,seconds=input.seconds,takenSeats=input.takenSeats??0,takenMail=input.takenMail??0;
  // Forecasts are stated per 30 days in every calendar, like the bank's instalments.
  const tripsPerMonth=FORECAST_DAYS*DAY_SECONDS/seconds,gapDays=Math.min(forecastRules.queueDays,2*seconds/DAY_SECONDS),runsPerDay=DAY_SECONDS/(2*seconds);
  // Timed demand factors (an exhibition, a town that was let down) count here as they do in the daily demand.
  const daily=(a:readonly Town[],b:readonly Town[])=>a.reduce((sum,origin)=>{const allocation=dailyPassengerAllocations(origin,[...state.towns]),from=townDemandFactor(state,origin.id);return sum+b.reduce((part,town)=>part+(allocation.get(town.id)??0)*from*townDemandFactor(state,town.id),0);},0);
  const dailyMail=(a:readonly Town[],b:readonly Town[])=>b.length===0?0:a.reduce((sum,town)=>sum+dailyMailDemand(town.population),0);
  const left=(demand:number,capacity:number)=>Math.max(0,demand-capacity),load=(demand:number,capacity:number,space:number)=>Math.min(space,left(demand,capacity)*gapDays);
  const out=daily(origins,destinations),back=daily(destinations,origins);
  const passengersPerTrip=(load(out,takenSeats,train.seats)+load(back,takenSeats,train.seats))/2;
  const mailPerTrip=(load(dailyMail(origins,destinations),takenMail,train.mail)+load(dailyMail(destinations,origins),takenMail,train.mail))/2;
  const income=Math.round(tripsPerMonth*(passengersPerTrip*unitFare('passengers',lengthM,state.campaignId)+mailPerTrip*unitFare('mail',lengthM,state.campaignId)));
  const runningCost=Math.round(tripsPerMonth*lengthM/1000*train.runningCostPerKm*(input.costFactor??1)),upkeep=FORECAST_DAYS*input.upkeepPerDay,cost=runningCost+upkeep;
  const dailyPassengers=left(out,takenSeats)+left(back,takenSeats),dailyLeftBehind=left(out,takenSeats+train.seats*runsPerDay)+left(back,takenSeats+train.seats*runsPerDay);
  return {lengthM,runSeconds:seconds,tripsPerMonth,passengersPerTrip,mailPerTrip,dailyPassengers,dailyLeftBehind,income,runningCost,upkeep,cost,profit:Math.round(forecastRules.incomeCaution*income)-cost,towns:new Set([...origins,...destinations].map(town=>town.id)).size};
}

/** Seats and mail space per day and direction of the trains that already run between two stations, given one run's seconds. */
export function servedCapacity(state:Readonly<GameState>,from:Id<'station'>,to:Id<'station'>,seconds:number,except:Id<'train'>|null=null):{seats:number;mail:number;trains:number} {
  let seats=0,mail=0,trains=0;const runsPerDay=DAY_SECONDS/(2*seconds);
  for(const other of state.trains){if(other.id===except)continue;const route=state.routes.find(item=>item.id===other.routeId);if(!route||!route.stops.includes(from)||!route.stops.includes(to))continue;const figures=consistFigures(other);seats+=figures.seats*runsPerDay;mail+=figures.mail*runsPerDay;trains++;}
  return {seats,mail,trains};
}

/** Forecast for one more train between two stations that track already joins; null when it does not.
 * A planned line is forecast on a trial copy of the state that contains it. `except` leaves one running train out, to ask what that train itself earns. */
export function forecastShuttle(state:Readonly<GameState>,network:Pick<RailNetwork,'findPath'|'geometry'>,input:ShuttleInput,except:Id<'train'>|null=null):ShuttleForecast|null {
  const from=state.stations.find(station=>station.id===input.from),to=state.stations.find(station=>station.id===input.to);
  if(!from||!to||from.id===to.id)return null;
  const path=network.findPath(from.nodeId,to.nodeId);if(!path||path.length===0)return null;
  const sections=path.map(leg=>({lengthM:network.geometry.get(leg.edgeId)!.lengthM,speedLimitMps:edgeSpeedMps(state,state.railway.edges.find(edge=>edge.id===leg.edgeId)!)}));
  // Worn track, speed orders and work on the line slow the run; asked about a running train, its own condition counts too.
  const worn=except?trainLimits(state,except):null,seconds=runSeconds(sections,input.consist,worn?Math.min(consistFigures(input.consist).maxSpeedMps*worn.speed,worn.speedCapMps):Infinity);
  const coverage=townCoverage(state),townsAt=(station:Station)=>state.towns.filter(town=>coverage.get(town.id)===station.id),taken=servedCapacity(state,from.id,to.id,seconds,except);
  return forecastRun(state,{origins:townsAt(from),destinations:townsAt(to),lengthM:sections.reduce((sum,section)=>sum+section.lengthM,0),seconds,consist:input.consist,upkeepPerDay:input.upkeepPerDay,takenSeats:taken.seats,takenMail:taken.mail,costFactor:worn?.cost??1});
}

export interface FreightInput {
  kind:CargoKind;lengthM:number;
  /** Seconds of one run; a wagon is loaded one way and returns empty. */
  seconds:number;
  /** Units the source makes and the buyer takes per day, and the space of the wagons for this cargo. */
  sourcePerDay:number;sinkPerDay:number;wagonSpace:number;
  /** Running cost per kilometre and daily upkeep the freight adds: its wagons, or a whole freight train. */
  runningCostPerKm:Money;upkeepPerDay:Money;
}
export interface FreightForecast {unitsPerDay:number;income:Money;cost:Money;profit:Money}
/** Expected result per 30 days of carrying one cargo from its source to its buyer, with the same fares, costs and caution as passengers. */
export function forecastFreight(state:Pick<GameState,'campaignId'>,input:FreightInput):FreightForecast {
  const loadedRunsPerDay=DAY_SECONDS/(2*input.seconds),unitsPerDay=Math.max(0,Math.min(input.sourcePerDay,input.sinkPerDay,input.wagonSpace*loadedRunsPerDay));
  const income=Math.round(unitsPerDay*FORECAST_DAYS*unitFare(input.kind,input.lengthM,state.campaignId)),cost=Math.round(FORECAST_DAYS*DAY_SECONDS/input.seconds*input.lengthM/1000*input.runningCostPerKm)+FORECAST_DAYS*input.upkeepPerDay;
  return {unitsPerDay,income,cost,profit:Math.round(forecastRules.incomeCaution*income)-cost};
}
/** Units a day an industry can sell: its recipe's output, or nothing while a needed input is missing. */
export function industryOutputPerDay(industry:Pick<Industry,'definitionId'|'inventory'>,kind:CargoKind):number {
  const recipe=industryDefinition(industry.definitionId);if(!recipe||!recipe.outputs[kind])return 0;
  if(Object.entries(recipe.inputs).some(([input,units])=>(industry.inventory[input as CargoKind]??0)<(units??0)))return 0;
  return recipe.outputs[kind]!*ECONOMY_INTERVAL_TICKS/recipe.cycleTicks;
}

/** Months until the cautious monthly result has earned back the price; null when it never does. */
export const paybackMonths=(price:Money,monthlyProfit:Money):number|null=>monthlyProfit>0?Math.ceil(price/monthlyProfit):null;

/** Shortest platform of the given stations, the length a train for all of them may have. */
export const shortestPlatformM=(stations:readonly Pick<Station,'classId'>[]):number=>Math.min(...stations.map(station=>stationDefinition(station.classId)?.platformLengthM??0));
