import {bankTerms} from '../content/bank.js';
import type {GameState,Money} from '../domain/model.js';
import {calendarOf,monthAt} from './calendar.js';
import {ECONOMY_INTERVAL_TICKS} from './clock.js';

/** Days of the month the bank's rules are written for. A company with a shorter calendar month pays and earns proportionally less per month. */
export const STANDARD_MONTH_DAYS=30;
type Calendar=Pick<GameState,'daysPerYear'>;
/**
 * The one place that turns the bank's rules into this company's calendar. `periods(n)` is how many
 * calendar months n standard months are; `share` is the part of a standard month one calendar month is.
 * With it a loan costs the same share of income per day in every calendar.
 */
export function bankCalendar(state:Calendar):{daysPerMonth:number;monthTicks:number;share:number;periods:(standardMonths:number)=>number} {
  const {daysPerMonth}=calendarOf(state);
  return {daysPerMonth,monthTicks:daysPerMonth*ECONOMY_INTERVAL_TICKS,share:daysPerMonth/STANDARD_MONTH_DAYS,periods:months=>Math.round(months*STANDARD_MONTH_DAYS/daysPerMonth)};
}

type AccountsState=Pick<GameState,'tick'|'operations'|'daysPerYear'>;
/** Average per calendar month over the last complete months (three standard months at most). Months without an entry count as zero; null before the first month ends. */
export function recentMonthlyAverage(state:AccountsState,pick:(month:GameState['operations']['monthlyAccounts'][number])=>number,standardMonths=3):number|null {
  const current=monthAt(state,state.tick),count=Math.min(bankCalendar(state).periods(standardMonths),current);if(count<=0)return null;
  let sum=0;const accounts=state.operations.monthlyAccounts;
  for(let index=accounts.length-1;index>=0;index--){const account=accounts[index]!;if(account.month<current-count)break;if(account.month<current)sum+=pick(account);}
  return sum/count;
}
export const recentMonthlyProfit=(state:AccountsState):number|null=>recentMonthlyAverage(state,account=>account.revenue-account.operatingCost);

/**
 * The working-capital line: how far running costs may take the cash below zero.
 * It grows with the railway's recent operating profit of a standard month and never falls below the
 * floor, so trains keep running. Derived from the monthly accounts, so it needs no saved field.
 */
export function creditLineLimit(state:Pick<GameState,'campaignId'>&AccountsState):Money {
  const line=bankTerms(state.campaignId).creditLine,profit=(recentMonthlyProfit(state)??0)/bankCalendar(state).share;
  return Math.max(line.floor,Math.min(line.cap,Math.floor(profit*line.profitMonths/line.step)*line.step));
}
