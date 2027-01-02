import type {CargoKind,Id,Money} from './model.js';

/** Career mode: difficulty level, rank, service record, the board, and the order book. Free play carries neither block. */
export type DifficultyId='level'|'rolling';
export type Rank=0|1|2|3;
export type BoardGrade='A'|'B'|'C'|'D';
export type CommendationId='first-year-black'|'yield-1'|'yield-2'|'loan-repaid'|'town-market'|'region-opened'|'first-goods-train'|'crossing-place'|'busy-single-line'|'below-estimate';
/** One line of the service record. Experience is the sum of the weights. */
export interface ServiceEntry {kind:'commendation'|'commission';id:string;day:number;weight:number}
/** Running totals at the end of a 30-day period; differences between marks give every windowed figure. */
export interface CareerMark {day:number;revenue:Money;operatingCost:Money;interest:Money;heldTicks:number;trainTicks:number}
export type BoardTarget={kind:'profit';value:Money}|{kind:'commissions';value:number}|{kind:'waiting';value:number};
export interface BoardSitting {day:number;grade:BoardGrade;/** Average operating profit per 30 days over the year, and the gate it was held against. */profit30:Money;gate:Money;kept:number;failed:number;/** Share of train time spent waiting for track, in percent. */waitingPercent:number;target:BoardTarget}
/** A line between two stations as one building order made it, with the adviser's estimate at that moment. */
export interface LineRecord {day:number;stationIds:[Id<'station'>,Id<'station'>];cost:Money;estimate:Money;lengthM:number;judged:boolean}
export interface CareerState {
  version:1;difficulty:DifficultyId;rank:Rank;
  /** The day each rank above the first was granted, in order. */
  promotions:number[];
  /** A certificate the player has not yet put away. */
  certificate:Rank|null;
  record:ServiceEntry[];
  marks:CareerMark[];
  heldTicks:number;trainTicks:number;
  /** Freight units delivered by trains without coaches. */
  goodsUnits:number;
  /** Times a train waited in a passing loop and went on. */
  loopPasses:number;loopWaiting:Id<'train'>[];
  /** Days in a row a route carried four trains with little waiting. */
  busyDays:Record<Id<'route'>,number>;
  lines:LineRecord[];
  sittings:BoardSitting[];
}

export type RiskClass='B'|'C'|'W';
export type RiskBand='low'|'medium'|'high';
export type OrderObjective=
  /** Units of one cargo delivered at a town's station, loaded after acceptance. */
  | {type:'deliver';cargo:CargoKind;townId:Id<'town'>;quantity:number}
  /** The town has a station on the rails and the given number of travellers arrived there. */
  | {type:'connect';townId:Id<'town'>;quantity:number}
  /** A line between two towns, no steeper than the limit and no dearer than the ceiling; the reward is a share of its cost. */
  | {type:'line';fromTownId:Id<'town'>;toTownId:Id<'town'>;maxGradePermille:number;costCeiling:Money;subsidyPercent:number};
export interface OrderOffer {
  templateId:string;round:number;index:number;riskClass:RiskClass;objective:OrderObjective;durationDays:number;
  /** Frozen when the offer is drawn. For a line the reward is the ceiling of the subsidy. */
  deposit:Money;reward:Money;penalty:Money;
  /** What the company does today on the same measure over the same number of days, and what the region can yield. */
  baseline:number;reach:number;band:RiskBand;expiresDay:number;
}
export interface Commission extends OrderOffer {
  acceptedDay:number;acceptedTick:number;deadlineDay:number;progress:number;
  status:'running'|'kept'|'failed'|'abandoned';closedDay:number|null;
  /** Entity ids from this number on were made after acceptance. */
  entityBaseline:number;
  /** Money paid out so far, and the part of a building reward kept back until the line has carried traffic. */
  paid:Money;holdback:{amount:Money;releaseDay:number;traffic:number;needed:number}|null;
}
export interface OrdersState {
  version:1;seed:number;
  /** The last round drawn; round n falls on day 60 n. */
  round:number;offers:OrderOffer[];acceptedRound:number|null;
  active:Commission|null;history:Commission[];
  /** Round in which a template was last offered. */
  offered:Record<string,number>;
  /** Units delivered per cargo and town in 30-day periods; index 0 is `deliveriesPeriod`. */
  deliveries:Record<string,number[]>;deliveriesPeriod:number;
}
