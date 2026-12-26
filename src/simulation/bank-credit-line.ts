import {bankTerms} from '../content/bank.js';
import type {GameState,Money} from '../domain/model.js';
import {calendarOf,monthAt} from './calendar.js';
import {ECONOMY_INTERVAL_TICKS} from './clock.js';

/**
 * The bank counts in fixed periods of 30 economic days in every calendar. Income is earned per day, so
 * an instalment every 30 days takes the same share of it whether the company's year has 360 or 60 days.
 * In the 360-day calendar a period is exactly a calendar month.
 */
export const PERIOD_DAYS=30;
export const PERIOD_TICKS=PERIOD_DAYS*ECONOMY_INTERVAL_TICKS;
export const bankPeriod=(tick:number):number=>Math.floor(tick/PERIOD_TICKS);

type AccountsState=Pick<GameState,'tick'|'operations'|'daysPerYear'>;
/** Sum of the monthly accounts that lie in one 30-day period. */
export function periodTotal(state:AccountsState,period:number,pick:(month:GameState['operations']['monthlyAccounts'][number])=>number):number {
  const perPeriod=PERIOD_DAYS/calendarOf(state).daysPerMonth,from=period*perPeriod,accounts=state.operations.monthlyAccounts;let sum=0;
  for(let index=accounts.length-1;index>=0;index--){const account=accounts[index]!;if(account.month<from)break;if(account.month<from+perPeriod)sum+=pick(account);}
  return sum;
}
/** Average per 30 days over the last complete calendar months, 90 days at most. Months without an entry count as zero; null before the first month ends. */
export function recentPeriodAverage(state:AccountsState,pick:(month:GameState['operations']['monthlyAccounts'][number])=>number,periods=3):number|null {
  const perPeriod=PERIOD_DAYS/calendarOf(state).daysPerMonth,current=monthAt(state,state.tick),count=Math.min(periods*perPeriod,current);if(count<=0)return null;
  let sum=0;const accounts=state.operations.monthlyAccounts;
  for(let index=accounts.length-1;index>=0;index--){const account=accounts[index]!;if(account.month<current-count)break;if(account.month<current)sum+=pick(account);}
  return sum*perPeriod/count;
}
export const recentPeriodProfit=(state:AccountsState):number|null=>recentPeriodAverage(state,account=>account.revenue-account.operatingCost);

/**
 * The working-capital line: how far running costs may take the cash below zero.
 * It grows with the railway's recent operating profit of 30 days and never falls below the floor,
 * so trains keep running. Derived from the monthly accounts, so it needs no saved field.
 */
export function creditLineLimit(state:Pick<GameState,'campaignId'>&AccountsState):Money {
  const line=bankTerms(state.campaignId).creditLine,profit=recentPeriodProfit(state)??0;
  return Math.max(line.floor,Math.min(line.cap,Math.floor(profit*line.profitMonths/line.step)*line.step));
}
