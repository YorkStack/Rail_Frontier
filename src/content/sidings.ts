import type {StationDefinition} from '../domain/operations.js';

/** A private siding (Anschlussgleis) of a works: where its loading track lies and how long it is. */
export interface SidingSpec {
  /** Centre line of the loading track in metres in front of the works' origin, toward its rail side (+z). */
  readonly railSideM:number;
  /** Middle of the loading track along the front (x of the works). */
  readonly alongM:number;
  /** Where the front cannot be reached, the track may lie behind the works instead: metres behind the origin (-z)
   * and its middle along x. A mine or quarry has rock behind it and no such track. */
  readonly back?:{readonly railSideM:number;readonly alongM:number};
  /** The works railway is drawn at this site. */
  readonly worksRailway?:boolean;
}
/** Station class of a loading point. It has no catchment, no passengers and no platform building. */
export const WORKS_SIDING_CLASS='works-siding';
export const SIDING_RULES=Object.freeze({
  /** Length of every loading track: the longest train that may call. */
  loadingLengthM:140,
  /** Upkeep of the loading point per day, in minor currency units; the track has its own. */
  maintenancePerDay:1_500,
  /** Trains run this fast on the loading track. */
  loadingSpeedMps:25/3.6,
  /** A line or free rail end counts as near when it lies within this distance of the loading track. */
  searchM:900,
  /** The branch may be this long, loading track included. */
  maxLengthM:1_600,
  /** The loading track lies on ground that differs by at most this much along it, and falls no more than this. */
  maxReliefM:5,maxLoadingGrade:.012,
  /** A branch climbs at most this much from the line to the works, taken over the straight distance. */
  maxMeanGrade:.03,
  /** Branches the planner is asked for before the game gives up. */
  maxAttempts:6,
  /** Bends of the staked-out guide line, widest first. The local class takes 100 m. */
  guideRadiiM:Object.freeze([200,140] as const)
});
/** Heavy works that may be connected. Keys are industry definitions. */
export const sidingSpecs:Readonly<Record<string,SidingSpec>>=Object.freeze({
  // Along the fronts of furnace and rolling mill, which stand in line.
  steelworks:{railSideM:28,alongM:-41,back:{railSideM:-28.5,alongM:0},worksRailway:true},
  'coal-mine':{railSideM:31,alongM:0,back:{railSideM:-31,alongM:0},worksRailway:true},
  'iron-mine':{railSideM:23,alongM:0},
  brickworks:{railSideM:23,alongM:0,back:{railSideM:-22.5,alongM:0}},
  // Beyond the lumber stacks, which stand between the mill and the track.
  sawmill:{railSideM:24,alongM:-4,back:{railSideM:-19.5,alongM:0}},
  // Harbours: along the goods shed of the yard.
  'freight-port':{railSideM:10.5,alongM:0,back:{railSideM:-10,alongM:0}},
  'coal-terminal':{railSideM:10.5,alongM:0,back:{railSideM:-10,alongM:0}},
  // Registered for the day the simulation has them.
  'cement-works':{railSideM:21.5,alongM:0,worksRailway:true},
  quarry:{railSideM:25,alongM:0}
});
export const sidingSpec=(definitionId:string):SidingSpec|undefined=>sidingSpecs[definitionId];
export const worksSidingDefinition:StationDefinition=Object.freeze({id:WORKS_SIDING_CLASS,purchaseCost:0,maintenancePerDay:SIDING_RULES.maintenancePerDay,coverageRadiusM:0,storageCapacity:0,platformLengthM:SIDING_RULES.loadingLengthM});
