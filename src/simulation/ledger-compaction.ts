import type {GameState,Transaction} from '../domain/model.js';
import {accountingMonth} from './accounting.js';
import {ECONOMY_INTERVAL_TICKS} from './clock.js';
import {RUNNING_COST_DESCRIPTION} from './finance.js';

export const MONTHLY_SUMMARY_ENTITY='company:summary';
/** Beyond this size only the current month keeps individual entries. */
export const DETAILED_LEDGER_ENTRIES=20_000;

/** Merge old operating entries while keeping every total, category and month unchanged.
 * Construction, vehicle, grant and loan pay-out receipts always stay: station architecture reads the original receipt.
 * Interest and loan repayments are merged per month within their own category, never with anything else. */
export function compactLedger(state:GameState):void {
  const {ledger}=state.company,learning=state.learning;
  // An active lesson with a nonzero baseline addresses entries by position.
  if(learning?.status==='active'&&learning.baseline.ledgerEntries>0)return;
  const month=accountingMonth(state,state.tick),today=Math.floor(state.tick/ECONOMY_INTERVAL_TICKS),detailedFrom=ledger.length>DETAILED_LEDGER_ENTRIES?month:month-1;
  const keyOf=(entry:Transaction):string|null=>{
    if(entry.category==='construction'||entry.category==='vehicle'||entry.category==='grant'||entry.category==='loan-draw')return null;
    const entryMonth=accountingMonth(state,entry.tick);if(entryMonth<detailedFrom)return `${entryMonth}|${entry.category}`;
    // Older saves hold one running-cost entry for nearly every tick.
    const day=Math.floor(entry.tick/ECONOMY_INTERVAL_TICKS);
    return entry.description===RUNNING_COST_DESCRIPTION&&day<today?`${day}|${entry.entityId}|running`:null;
  };
  const positions=new Map<string,number>(),result:Transaction[]=[];
  for(const entry of ledger) {
    const key=keyOf(entry),position=key===null?undefined:positions.get(key);
    if(position===undefined){if(key!==null)positions.set(key,result.length);result.push(entry);continue;}
    const merged=result[position]!,amount=merged.amount+entry.amount,monthly=accountingMonth(state,entry.tick)<detailedFrom;
    if(!Number.isSafeInteger(amount))throw new Error('Ledger summary exceeds finance range');
    result[position]={...merged,amount,...(monthly?{entityId:MONTHLY_SUMMARY_ENTITY,description:'Monthly summary'}:{})};
  }
  if(result.length===ledger.length)return;
  state.company.ledger=result.map(entry=>Object.freeze(entry));
  if(learning)learning.baseline.ledgerEntries=Math.min(learning.baseline.ledgerEntries,result.length);
}
