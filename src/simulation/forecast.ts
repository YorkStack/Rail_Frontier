import {forecastRules} from '../content/bank.js';
import {stationDefinition} from '../content/stations.js';
import {unitFare} from '../content/tariffs.js';
import {availableVehicles,vehicleDefinition} from '../content/vehicles.js';
import type {GameState,Id,Money,Station} from '../domain/model.js';
import {dailyMailDemand} from '../domain/operations.js';
import type {RailNetwork} from '../rail/graph.js';
import {currentYear} from './calendar.js';
import {ECONOMY_INTERVAL_TICKS,FIXED_DT} from './clock.js';
import {townCoverage} from './coverage.js';
import {dailyPassengerAllocations} from './demand.js';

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
  /** Lets a caller that already knows which station serves which town skip the coverage rule (a line that is not built yet). */
  coverage?:ReadonlyMap<Id<'town'>,Id<'station'>>;
  /** Run length and speed limit for a line that is not built yet; otherwise the rail network gives them. */
  run?:{lengthM:number;speedLimitMps:number};
}

/** Expected monthly result of one train shuttling between two stations.
 * It reads the same daily demand, fares, running costs and upkeep the simulation charges and has no
 * random part. Returns null when no track joins the two stations and no planned run is given. */
export function forecastShuttle(state:Readonly<GameState>,network:Pick<RailNetwork,'findPath'|'geometry'>|null,input:ShuttleInput):ShuttleForecast|null {
  const from=state.stations.find(station=>station.id===input.from),to=state.stations.find(station=>station.id===input.to);
  if(!from||!to||from.id===to.id)return null;
  const train=consistFigures(input.consist);let lengthM=0,runSeconds=forecastRules.turnaroundSeconds;
  if(input.run){lengthM=input.run.lengthM;runSeconds+=lengthM/(forecastRules.cruiseShare*Math.min(train.maxSpeedMps,input.run.speedLimitMps));}
  else {
    const path=network?.findPath(from.nodeId,to.nodeId);if(!path||path.length===0)return null;
    for(const leg of path) {
      const length=network!.geometry.get(leg.edgeId)!.lengthM,limit=state.railway.edges.find(edge=>edge.id===leg.edgeId)!.speedLimitMps;
      lengthM+=length;runSeconds+=length/(forecastRules.cruiseShare*Math.min(train.maxSpeedMps,limit));
    }
  }
  if(!(lengthM>0))return null;
  // Forecasts are stated per 30 days in every calendar, like the bank's instalments.
  const monthDays=FORECAST_DAYS,tripsPerMonth=monthDays*DAY_SECONDS/runSeconds,gapDays=Math.min(forecastRules.queueDays,2*runSeconds/DAY_SECONDS),runsPerDay=DAY_SECONDS/(2*runSeconds);
  const coverage=input.coverage??townCoverage(state),townsAt=(station:Station)=>state.towns.filter(town=>coverage.get(town.id)===station.id),origins=townsAt(from),destinations=townsAt(to);
  const daily=(a:typeof origins,b:typeof origins)=>a.reduce((sum,origin)=>{const allocation=dailyPassengerAllocations(origin,[...state.towns]);return sum+b.reduce((part,town)=>part+(allocation.get(town.id)??0),0);},0);
  const dailyMail=(a:typeof origins,b:typeof origins)=>b.length===0?0:a.reduce((sum,town)=>sum+dailyMailDemand(town.population),0);
  // Trains already running between the two stops take their share first.
  let takenSeats=0,takenMail=0;
  for(const other of state.trains){const route=state.routes.find(item=>item.id===other.routeId);if(!route||!route.stops.includes(from.id)||!route.stops.includes(to.id))continue;const figures=consistFigures(other);takenSeats+=figures.seats*runsPerDay;takenMail+=figures.mail*runsPerDay;}
  const left=(demand:number,capacity:number)=>Math.max(0,demand-capacity),load=(demand:number,capacity:number,space:number)=>Math.min(space,left(demand,capacity)*gapDays);
  const out=daily(origins,destinations),back=daily(destinations,origins);
  const passengersPerTrip=(load(out,takenSeats,train.seats)+load(back,takenSeats,train.seats))/2;
  const mailPerTrip=(load(dailyMail(origins,destinations),takenMail,train.mail)+load(dailyMail(destinations,origins),takenMail,train.mail))/2;
  const income=Math.round(tripsPerMonth*(passengersPerTrip*unitFare('passengers',lengthM,state.campaignId)+mailPerTrip*unitFare('mail',lengthM,state.campaignId)));
  const runningCost=Math.round(tripsPerMonth*lengthM/1000*train.runningCostPerKm),upkeep=monthDays*input.upkeepPerDay,cost=runningCost+upkeep;
  const dailyPassengers=left(out,takenSeats)+left(back,takenSeats),dailyLeftBehind=left(out,takenSeats+train.seats*runsPerDay)+left(back,takenSeats+train.seats*runsPerDay);
  return {lengthM,runSeconds,tripsPerMonth,passengersPerTrip,mailPerTrip,dailyPassengers,dailyLeftBehind,income,runningCost,upkeep,cost,profit:Math.round(forecastRules.incomeCaution*income)-cost,towns:new Set([...origins,...destinations].map(town=>town.id)).size};
}

/** Months until the cautious monthly result has earned back the price; null when it never does. */
export const paybackMonths=(price:Money,monthlyProfit:Money):number|null=>monthlyProfit>0?Math.ceil(price/monthlyProfit):null;

/** Shortest platform of the given stations, the length a train for all of them may have. */
export const shortestPlatformM=(stations:readonly Pick<Station,'classId'>[]):number=>Math.min(...stations.map(station=>stationDefinition(station.classId)?.platformLengthM??0));
