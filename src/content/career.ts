import type {CommendationId,DifficultyId,Rank,RiskClass} from '../domain/career.js';
import type {Money} from '../domain/model.js';
import {vehicleRegion} from './vehicles.js';

/** Starting values only: every figure here is tuned against the bot career in tools/probe-career.ts. */
export interface DifficultyLevel {
  id:DifficultyId;
  /** Starting capital per region in minor units, or null for the region's ordinary capital. */
  startingCash:Readonly<Record<string,Money|null>>;
  /** The adviser keeps its buy buttons after the first train has earned. */
  adviserSells:boolean;
  /** Deposit plus penalty of a commission may reach this share of the liquid means on the day it is signed. On Rolling Line it is well above a wager's three tenths, because the stake is fixed when the offer is drawn and money spent on preparing for it must not close the door. */
  exposureLimit:number;
  /** A failed commission costs a penalty on top of the deposit. */
  penalties:boolean;
  /** What a commission puts at risk, as a multiple of the class figures in content/orders.ts. */
  stakes:number;
}
export const difficultyLevels:Readonly<Record<DifficultyId,DifficultyLevel>>=Object.freeze({
  level:Object.freeze({id:'level',startingCash:Object.freeze({norway:null,rhine:null,tyne:null}),adviserSells:true,exposureLimit:.2,penalties:false,stakes:.5}),
  rolling:Object.freeze({id:'rolling',startingCash:Object.freeze({norway:160_000_000,rhine:null,tyne:null}),adviserSells:false,exposureLimit:.5,penalties:true,stakes:1})
});
export const DEFAULT_DIFFICULTY:DifficultyId='rolling';
export const isDifficulty=(value:unknown):value is DifficultyId=>value==='level'||value==='rolling';

/** Regions in which a career can be founded in this slice. */
export const careerRegions:readonly string[]=Object.freeze(['norway']);
export const careerOffered=(campaignId:string):boolean=>careerRegions.includes(vehicleRegion(campaignId));

/**
 * P₀: operating profit per 30 days of the recommended train on the suggested first line (the opening that
 * tests/region-first-line.test.ts pins). Gates are multiples of it. Measured by tools/probe-career.ts.
 */
const firstLineProfit:Readonly<Record<string,Money>>=Object.freeze({norway:3_300_000,rhine:10_000_000,tyne:4_200_000});
export const firstLineProfit30=(campaignId:string):Money=>firstLineProfit[vehicleRegion(campaignId)]!;

export const RANKS:readonly Rank[]=Object.freeze([0,1,2,3]);
export const TOP_RANK:Rank=3;
export interface RankGate {
  /** Average operating profit per 30 days over the last three full periods, in multiples of P₀. */
  profit:number;
  experience:number;
  /** The board must have graded a year B or better, and the rank is conferred when the board meets. */
  sitting:boolean;
}
/** What it takes to reach each rank. R1 also needs an earning train, two towns joined and one full period in profit. */
export const rankGates:Readonly<Record<Exclude<Rank,0>,RankGate>>=Object.freeze({
  1:Object.freeze({profit:0,experience:1,sitting:false}),
  2:Object.freeze({profit:1.5,experience:3,sitting:false}),
  3:Object.freeze({profit:1.9,experience:7,sitting:true})
});
/** The profit the board holds a manager of the top rank of this slice against. */
export const TOP_RANK_PROFIT=4;

/** Days between board sittings: a graded year, and a meeting at half-time that can only confer a rank already earned. */
export const BOARD_YEAR_DAYS=360,BOARD_MEETING_DAYS=180,PERIOD_DAYS=30;

/** What a career locks, and the rank that opens it. Ranks above the top of this slice stay closed for now. */
export type UnlockId='town-station'|'goods-shed'|'regional'|'city-station'|'mainline'|'freight-terminal'|'major-terminal'|'electrification';
export const unlockRank:Readonly<Record<UnlockId,number>>=Object.freeze({'town-station':1,'goods-shed':1,regional:2,'city-station':3,mainline:4,'freight-terminal':4,'major-terminal':5,electrification:5});
/** Project loans that may run side by side at each rank. */
export const projectLoansAtRank:Readonly<Record<Rank,number>>=Object.freeze({0:1,1:2,2:2,3:3});

export const commendationIds:readonly CommendationId[]=Object.freeze(['first-year-black','yield-1','yield-2','loan-repaid','town-market','region-opened','first-goods-train','crossing-place','busy-single-line','below-estimate']);
export const commendationRules=Object.freeze({
  /** Yearly operating profit in multiples of the first line's yearly profit (12 P₀). */
  yield:Object.freeze([1,3] as const),
  goodsUnits:200,
  loopPasses:50,
  busy:Object.freeze({trains:4,days:90,/** Waiting for track per train in 30 days, in ticks: three economic days. */heldTicksPerTrain30d:3_600}),
  estimate:Object.freeze({lengthM:3_000,share:.8,days:360})
});

/** Experience a kept commission adds to the service record. */
export const commissionWeight:Readonly<Record<RiskClass,number>>=Object.freeze({B:1,C:2,W:3});
