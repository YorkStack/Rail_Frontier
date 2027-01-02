import type { CargoKind,CubicCurve,Id,Money,Town,Vec3 } from './model.js';
import {emptyEvents,emptyWear,type EventsState,type WearState} from './events.js';
/** Persistent content and operating contracts shared by simulation, saves and UI. */
export interface VehicleDefinition {
  id:string;name:string;kind:'locomotive'|'wagon';traction:'steam'|'diesel'|'electric'|'none';availableYear:number;
  purchaseCost:Money;massKg:number;powerW:number;tractiveForceN:number;maxSpeedMps:number;
  lengthM:number;capacity:Partial<Record<CargoKind,number>>;runningCostPerKm:Money;maintenancePerDay:Money;
}
export interface StationDefinition {id:string;purchaseCost:Money;maintenancePerDay:Money;coverageRadiusM:number;storageCapacity:number;platformLengthM:number}
export interface IndustryRecipe {id:string;inputs:Partial<Record<CargoKind,number>>;outputs:Partial<Record<CargoKind,number>>;cycleTicks:number;storageCapacity:number}
export interface TownEconomyState {
  lumberDemand:number;lumberDelivered:number;lumberReceivedToday:number;mailWaiting:number;
  economicActivity:number;connectedDays:number;growthRemainder:number;lastPopulationChange:number;
}
export type TownPhase=1|2|3|4;
/** stage 0 foundation, 1 shell, 2 roof. An unsupplied stage 0 at 0 quarter-days is a staked plot. */
export interface ConstructionSite {ordinal:number;slot:number;stage:0|1|2;quarterDays:number;supplied:boolean;year:number;replaces:boolean}
/** `generation` counts replacements of one ordinal; 0 is the first building on the plot. */
export interface TownBuilding {ordinal:number;slot:number;year:number;generation:number}
export interface TownDevelopment {
  growthPoints:number;materialStock:number;materialReceived:number;satisfaction:number;boardedToday:number;
  phase:TownPhase;sites:ConstructionSite[];
  /** Only buildings finished during the game; the starting town is implied by its region. */
  buildings:TownBuilding[];
}
export type EarthworkKind='cut'|'fill'|'formation';
export interface EarthworkSection {
  startM:number;endM:number;kind:EarthworkKind;maxDepthM:number;crossSectionAreaM2:number;volumeM3:number;
}
export type TerrainOperation=
  | {id:string;kind:'station-pad';version:1;sequence:number;stationId:Id<'station'>;center:Vec3;orientationRad:number;lengthM:number;widthM:number;targetElevationM:number;bounds:{minX:number;minZ:number;maxX:number;maxZ:number}}
  /** A bench graded into a slope for a works of the map: level inside the turned rectangle, a cutting face above it and an
   * embankment below it. Created with the world of a new company, never by the player, and free. See world/works-ground.ts. */
  | {id:string;kind:'works-bench';version:1;sequence:number;industryId:Id<'industry'>;/** Which building of the site stands here: 0 the main one. */part:number;center:Vec3;orientationRad:number;halfXM:number;halfZM:number;targetElevationM:number;cutM3:number;fillM3:number;bounds:{minX:number;minZ:number;maxX:number;maxZ:number}}
  | {id:string;kind:'alignment';version:1|2;sequence:number;sourceId:string;curve:CubicCurve;formationWidthM:number;shoulderWidthM:number;sections:EarthworkSection[];bounds:{minX:number;minZ:number;maxX:number;maxZ:number}};
export interface TerrainEngineeringState {revision:number;patchGeneratorVersion:1;operations:TerrainOperation[]}
/** Why a train stands still although it has a route. `stationId`/`loopKey` say where it waits. */
/** `closure`: the track ahead is shut by an event or by renewal work. */
export interface TrainHold {reason:'line'|'platform'|'loop'|'closure';stationId:Id<'station'>|null;loopKey:string|null;otherTrainId:Id<'train'>|null}
export type TurnoutTemplateId='T190'|'T300';
export interface TurnoutRecord {template:TurnoutTemplateId;hand:'left'|'right';builtYear:number;constructionCost:Money}
/** A passing loop between two turnouts. Its two tracks are the edge chains from nodeA to nodeB. */
export interface PassingLoop {key:string;nodeA:Id<'node'>;nodeB:Id<'node'>;usableLengthM:number;clearM:number;townId:Id<'town'>|null;direction:'n'|'ne'|'e'|'se'|'s'|'sw'|'w'|'nw'}
/** A managed level crossing of a town street over ground-level track. Trains have priority; no road traffic is simulated. */
export interface LevelCrossing {key:string;position:Vec3;roadHeadingRad:number;townId:Id<'town'>|null;builtYear:number;constructionCost:Money}
export interface NetworkState {version:1;turnouts:Record<Id<'node'>,TurnoutRecord>;loops:PassingLoop[];crossings:LevelCrossing[]}
export const emptyNetwork=():NetworkState=>({version:1,turnouts:{},loops:[],crossings:[]});
export const STATION_STATS_SHORT_DAYS=10,STATION_STATS_LONG_DAYS=30;
/** Daily counts per station, index 0 is `day`: ticks trains waited for a platform here, freight
 * units a train had room for but could not load within the stop, and freight units handled. */
export interface StationStats {day:number;platformWaitTicks:number[];freightLeftBehind:number[];freightHandled:number[]}
export const emptyStationStats=(day:number):StationStats=>({day,platformWaitTicks:Array.from({length:STATION_STATS_SHORT_DAYS},()=>0),freightLeftBehind:Array.from({length:STATION_STATS_SHORT_DAYS},()=>0),freightHandled:Array.from({length:STATION_STATS_LONG_DAYS},()=>0)});
/** The station's counters, moved on to `day`. */
export function stationStatsFor(operations:Pick<OperationsState,'stationStats'>,stationId:Id<'station'>,day:number):StationStats {
  const stats=operations.stationStats[stationId]??=emptyStationStats(day);
  if(stats.day!==day){const shift=Math.max(0,day-stats.day),roll=(values:number[])=>[...Array.from({length:Math.min(values.length,shift)},()=>0),...values].slice(0,values.length);stats.platformWaitTicks=roll(stats.platformWaitTicks);stats.freightLeftBehind=roll(stats.freightLeftBehind);stats.freightHandled=roll(stats.freightHandled);stats.day=day;}
  return stats;
}
export const LINE_STATS_DAYS=30;
export interface OperationsState {
  demand:{originTownId:Id<'town'>;destinationTownId:Id<'town'>;quantity:number;generatedTick:number}[];
  trainServices:Record<Id<'train'>,{nextStopIndex:number;direction:1|-1;ageDays:number;condition:number;distanceM:number;revenue:Money;operatingCosts:Money;costRemainder:number;hold?:TrainHold|null|undefined;waitingSinceTick?:number|null|undefined;passUntilLeg?:number|null|undefined;
    /** Wagons ordered while the train was moving, in order. They are coupled and paid at its next stop. */
    orderedVehicleIds?:string[]|undefined;
    /** The wagons as a set, 1 new to 0 worn out; absent reads as 1. `condition` above is the locomotive. */
    stockCondition?:number|undefined;
    /** Absent while the train is in service. A train out of service does not move; in the works or in reserve it
     * also holds no track. `outUntilDay` is the first day it runs again (absent: until an event or a command ends it). */
    status?:'failed'|'overhaul'|'reserve'|undefined;outUntilDay?:number|undefined;
    /** An overhaul on order: the train goes in at its next stop. */
    overhaulOrdered?:'works'|'contract'|undefined;
    /** The ordered overhaul is the general one with new tubes that renews the boiler certificate. */
    boilerOverhaul?:true|undefined;
    /** Steam only: the day the boiler certificate runs out, and whether it runs on an extension at reduced pressure. */
    certifiedUntilDay?:number|undefined;boilerExtended?:true|undefined;
    sparkArrester?:true|undefined;
    /** Wear-weighted metres run since the last day boundary, for the locomotive and for the wagons. */
    wearM?:number|undefined;stockWearM?:number|undefined;
    /** The train's last run crossed a gap where passengers were taken round: fares on arrival are multiplied by this. */
    fareShare?:number|undefined}>;
  reservations:{edgeId:Id<'edge'>;trainId:Id<'train'>}[];
  infrastructure:Record<Id<'edge'>,{spans:{startM:number;endM:number;kind:'ground'|'bridge'|'tunnel'|'station'}[];constructionCost:Money;maintenancePerDay:Money;electrified:boolean;electrificationCost:Money;electrificationMaintenancePerDay:Money}>;
  terrain:TerrainEngineeringState;
  industryCycleTicks:Record<Id<'industry'>,number>;
  townEconomy:Record<Id<'town'>,TownEconomyState>;
  townDevelopment:Record<Id<'town'>,TownDevelopment>;
  delivered:Record<'passengers'|'mail'|'timber'|'lumber',number>&Partial<Record<CargoKind,number|undefined>>;
  completedObjectives:string[];
  monthlyAccounts:{month:number;revenue:Money;operatingCost:Money;capitalCost:Money}[];
  network:NetworkState;
  /** Ticks a route's trains stood still waiting for track, in daily buckets; index 0 is `day`. For the adviser. */
  lineStats:Record<Id<'route'>,{day:number;heldTicks:number[]}>;
  stationStats:Record<Id<'station'>,StationStats>;
  /** Suggestion cards the player sent away, by key, with the day they may return. */
  advice:{dismissedUntilDay:Record<string,number>};
  /** Condition of track, structures and turnouts, hazards of the ground, and the railway works. */
  wear:WearState;
  /** Difficulty, event records, timed modifiers, contracts, calendar, chronicle and the director's memory. */
  events:EventsState;
  lastCommandSequence:number;
}
/** Building material a town can hold, in units. Its order (`lumberDemand`) is the free space. */
export const TOWN_MATERIAL_STORE=120;
export const dailyMailDemand=(population:number):number=>Math.max(1,Math.floor(population*.01));
export const initialTownEconomy=(towns:readonly Pick<Town,'id'|'population'>[]):OperationsState['townEconomy']=>Object.fromEntries(towns.map(town=>[town.id,{lumberDemand:TOWN_MATERIAL_STORE,lumberDelivered:0,lumberReceivedToday:0,mailWaiting:dailyMailDemand(town.population)*7,economicActivity:35,connectedDays:0,growthRemainder:0,lastPopulationChange:0}])) as OperationsState['townEconomy'];
/** Residents needed for phases 2 (village), 3 (small town) and 4 (town). */
export const TOWN_PHASE_RESIDENTS=Object.freeze([1_500,3_000,6_000] as const);
export const townPhaseFor=(population:number):TownPhase=>(1+TOWN_PHASE_RESIDENTS.filter(residents=>population>=residents).length) as TownPhase;
export const initialTownDevelopment=(towns:readonly Pick<Town,'id'|'population'>[]):OperationsState['townDevelopment']=>Object.fromEntries(towns.map(town=>[town.id,{growthPoints:0,materialStock:0,materialReceived:0,satisfaction:0,boardedToday:0,phase:townPhaseFor(town.population),sites:[],buildings:[]}])) as OperationsState['townDevelopment'];
export const emptyOperations=(towns:readonly Pick<Town,'id'|'population'>[]=[]):OperationsState=>({demand:[],trainServices:{},reservations:[],infrastructure:{},terrain:{revision:0,patchGeneratorVersion:1,operations:[]},industryCycleTicks:{},townEconomy:initialTownEconomy(towns),townDevelopment:initialTownDevelopment(towns),delivered:{passengers:0,mail:0,timber:0,lumber:0},completedObjectives:[],monthlyAccounts:[],network:emptyNetwork(),lineStats:{},stationStats:{},advice:{dismissedUntilDay:{}},wear:emptyWear(),events:emptyEvents(),lastCommandSequence:0});
