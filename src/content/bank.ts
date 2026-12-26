import type {Money} from '../domain/model.js';
import {vehicleRegion} from './vehicles.js';

/** How cautiously the earnings forecast reads the demand model. Shared by every region. */
export const forecastRules=Object.freeze({
  /** A train averages this share of the lower of its own and the track's top speed between two stops. */
  cruiseShare:.95,
  /** Seconds per one-way run that do not depend on the distance: starting, braking and the halt. */
  turnaroundSeconds:28,
  /** Share of the modelled income the forecast counts on. Below 1 on purpose. */
  incomeCaution:.9,
  /** Waiting passengers and mail are kept for at most this many days. */
  queueDays:7
});

export type CreditGrade='A'|'B'|'C'|'D';

export interface BankTerms {
  /** Terms a player can choose: numbers of instalments, one every 30 days. */
  termsMonths:readonly number[];
  defaultTermMonths:number;
  /** The player pays at least this share of a project from their own money. */
  ownShare:number;
  /** Expected monthly income must be at least this many times the monthly instalment. */
  coverage:number;
  /** Months of operating costs that must stay in the cash box after building. */
  reserveMonths:number;
  /** All loans together may reach this share of the company's assets and cash. */
  debtToValue:number;
  /** Project loans that may run side by side. The founder loan does not count. */
  maxProjectLoans:number;
  /** A counter-offer for a smaller amount is only made from this share of the request. */
  counterFloor:number;
  /** Loans are whole multiples of this amount. */
  loanStep:Money;
  minLoan:Money;
  /** Instalments are rounded up to this unit. */
  instalmentStep:Money;
  /** Smallest early repayment, unless the rest of the loan is smaller. */
  minEarlyRepayment:Money;
  /** Yearly base rate in basis points from the given year on, ascending. */
  baseRatesBp:readonly {fromYear:number;rateBp:number}[];
  /** Surcharge by credit grade in basis points. Grade D gets no new loan. */
  surchargeBp:Readonly<Record<Exclude<CreditGrade,'D'>,number>>;
  /** Added to the rate on overdue amounts from the second missed instalment in a row. */
  penaltyBp:number;
  /** Missed instalments in a row before the rescue plan starts. */
  rescueAfterMissed:number;
  /** Share of last month's operating profit the bank takes during a rescue plan. */
  rescueProfitShare:number;
  /** A loan never grows beyond this multiple of the amount paid out. */
  debtCeiling:number;
  /** Months without a missed instalment before the grade recovers from C. */
  missMemoryMonths:number;
  /** Instalments paid on time, or profitable months, in a row for grade A. */
  goodStandingMonths:number;
  /** Full months between signing and the first instalment of an ordinary loan. */
  firstInstalmentMonths:number;
  creditLine:{
    /** The line is never smaller than this, so trains always keep running. */
    floor:Money;
    cap:Money;
    step:Money;
    /** Months of operating profit the line is sized from. */
    profitMonths:number;
    /** Surcharge on the base rate for money drawn from the line. */
    surchargeBp:number;
  };
  founderLoan:{rateBp:number;termMonths:number;graceMonths:number};
  /** Starting cash of the optional harder start, or null where it is not offered. */
  bankStartCash:Money|null;
}

/** Game values. The base rates follow Norwegian bond yields 1900 to 1990; from 1995 they are a balance value. */
const baseRatesBp=Object.freeze([{fromYear:0,rateBp:400},{fromYear:1915,rateBp:550},{fromYear:1940,rateBp:300},{fromYear:1960,rateBp:500},{fromYear:1980,rateBp:1100},{fromYear:1995,rateBp:600}]);
const shared={
  termsMonths:Object.freeze([12,24,36,60]),defaultTermMonths:36,ownShare:.3,coverage:1.3,reserveMonths:2,debtToValue:.75,maxProjectLoans:3,counterFloor:.4,
  baseRatesBp,surchargeBp:Object.freeze({A:150,B:200,C:350}),penaltyBp:200,rescueAfterMissed:3,rescueProfitShare:.5,debtCeiling:1.5,missMemoryMonths:12,goodStandingMonths:12,firstInstalmentMonths:1,
  founderLoan:Object.freeze({rateBp:200,termMonths:60,graceMonths:12}),
  loanStep:100_000,minLoan:1_000_000,instalmentStep:100,minEarlyRepayment:1_000_000
};
const line=Object.freeze({floor:2_500_000,cap:25_000_000,step:100_000,profitMonths:1,surchargeBp:400});
/** Minor units. Every region has its own entry so that a currency can be tuned without touching the rules. */
const regions:Readonly<Record<string,BankTerms>>=Object.freeze({
  norway:Object.freeze({...shared,creditLine:line,bankStartCash:30_000_000}),
  rhine:Object.freeze({...shared,creditLine:line,bankStartCash:null}),
  tyne:Object.freeze({...shared,creditLine:line,bankStartCash:null})
});
export const bankTerms=(campaignId:string):BankTerms=>regions[vehicleRegion(campaignId)]!;
export const baseRateBp=(terms:Pick<BankTerms,'baseRatesBp'>,year:number):number=>terms.baseRatesBp.reduce((rate,entry)=>year>=entry.fromYear?entry.rateBp:rate,terms.baseRatesBp[0]!.rateBp);
