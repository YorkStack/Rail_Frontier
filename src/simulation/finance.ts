import { ECONOMY_INTERVAL_TICKS } from './clock.js';
import { allocateId, type GameState, type Id, type Money, type Transaction } from '../domain/model.js';
import { creditLineLimit } from './bank-credit-line.js';

export const RUNNING_COST_DESCRIPTION='Train running cost';
export type TransactionCategory=Transaction['category'];

/** The smallest working-capital line: upkeep and running costs may take cash at least this far below zero; purchases never may. */
export const OVERDRAFT_LIMIT:Money=2_500_000;

export interface FinanceStatus {overdrawn:boolean;overdraft:Money;overdraftLimit:Money;limitReached:boolean}
/** Derived from cash, so it needs no saved field. */
export function financeStatus(state:Pick<GameState,'company'|'campaignId'|'tick'|'operations'|'daysPerYear'>):FinanceStatus {
  const overdraft=Math.max(0,-state.company.cash),overdraftLimit=creditLineLimit(state);
  return {overdrawn:overdraft>0,overdraft,overdraftLimit,limitReached:overdraft>=overdraftLimit};
}

export interface TransactionPost {
  category:TransactionCategory;
  amount:Money;
  entityId:string;
  description:string;
}

function requireMoney(value:number,label:string):void {
  if(!Number.isSafeInteger(value)||value===0)throw new Error(`${label} must be a non-zero safe integer`);
}

function requirePositiveMoney(value:number,label:string):void {
  if(!Number.isSafeInteger(value)||value<=0)throw new Error(`${label} must be a positive safe integer`);
}

/** Post one transaction while preserving cash = openingCash + ledger sum. */
export function postTransaction(state:GameState,post:TransactionPost):Id<'transaction'> {
  requireMoney(post.amount,'Transaction amount');
  if(post.entityId.length===0||post.description.length===0)throw new Error('Transaction metadata is required');
  const income=post.category==='passenger'||post.category==='mail'||post.category==='freight'||post.category==='grant'||post.category==='loan-draw';
  if(income!==post.amount>0)throw new Error('Transaction amount has the wrong sign for its category');
  if(reconcileCash(state)!==state.company.cash)throw new Error('Ledger does not reconcile');
  const cash=state.company.cash+post.amount;
  if(!Number.isSafeInteger(cash))throw new Error('Transaction exceeds finance range');
  // Only running costs and interest on the credit line itself may use the line.
  if(post.amount<0&&cash<(post.category==='maintenance'||post.category==='interest'||post.category==='incident'?-creditLineLimit(state):0))throw new Error('Insufficient funds');
  const id=allocateId(state,'transaction');
  state.company.ledger.push(Object.freeze({id,tick:state.tick,...post}));
  state.company.cash=cash;
  return id;
}

export function postExpense(state:GameState,category:'construction'|'vehicle'|'maintenance'|'overhaul'|'renewal'|'incident',amount:Money,entityId:string,description:string):Id<'transaction'> {
  requirePositiveMoney(amount,'Expense');
  return postTransaction(state,{category,amount:-amount,entityId,description});
}

/** Post as much of an operating cost as the overdraft allows. The rest is waived, so trains can keep earning. */
export function postOperatingCost(state:GameState,amount:Money,entityId:string,description:string):Money {
  requirePositiveMoney(amount,'Expense');
  const payable=Math.min(amount,Math.max(0,state.company.cash+creditLineLimit(state)));
  if(payable>0)postExpense(state,'maintenance',payable,entityId,description);
  return payable;
}

/** Post as much of an incident's cost as the working-capital line allows, like upkeep: an event never takes what is not there. */
export function postIncidentCost(state:GameState,amount:Money,entityId:string,description:string):Money {
  if(amount<=0)return 0;
  const payable=Math.min(Math.round(amount),Math.max(0,state.company.cash+creditLineLimit(state)));
  if(payable>0)postExpense(state,'incident',payable,entityId,description);
  return payable;
}

export function postIncome(state:GameState,category:'passenger'|'mail'|'freight',amount:Money,entityId:string,description:string):Id<'transaction'> {
  requirePositiveMoney(amount,'Income');
  return postTransaction(state,{category,amount,entityId,description});
}

/** Financing is neither revenue nor capital expenditure, so reports leave it out. */
export function postGrant(state:GameState,amount:Money,entityId:string,description:string):Id<'transaction'> {
  requirePositiveMoney(amount,'Grant');
  return postTransaction(state,{category:'grant',amount,entityId,description});
}

export function reconcileCash(state:Pick<GameState,'company'>):Money {
  let cash=state.company.openingCash;
  for(const transaction of state.company.ledger) {
    if(!Number.isSafeInteger(transaction.amount))throw new Error('Ledger contains invalid money');
    cash+=transaction.amount;
    if(!Number.isSafeInteger(cash))throw new Error('Ledger exceeds finance range');
  }
  return cash;
}

/** Charge immediately, but keep one ledger entry per train and economic day. */
function postRunningCost(state:GameState,trainId:Id<'train'>,amount:Money):Money {
  const {company}=state,day=Math.floor(state.tick/ECONOMY_INTERVAL_TICKS);
  for(let index=company.ledger.length-1;index>=0;index--) {
    const entry=company.ledger[index]!;if(Math.floor(entry.tick/ECONOMY_INTERVAL_TICKS)<day)break;
    if(entry.entityId!==trainId||entry.description!==RUNNING_COST_DESCRIPTION)continue;
    if(reconcileCash(state)!==company.cash)throw new Error('Ledger does not reconcile');
    const payable=Math.min(amount,Math.max(0,company.cash+creditLineLimit(state))),total=entry.amount-payable,cash=company.cash-payable;
    if(!Number.isSafeInteger(total)||!Number.isSafeInteger(cash))throw new Error('Transaction exceeds finance range');
    // Replace rather than edit the entry: published snapshots share it.
    if(payable>0){company.ledger[index]=Object.freeze({...entry,amount:total});company.cash=cash;}
    return payable;
  }
  return postOperatingCost(state,amount,trainId,RUNNING_COST_DESCRIPTION);
}

/** Convert fractional per-kilometre operating cost into exact ledger postings. */
export function accrueRunningCost(state:GameState,trainId:Id<'train'>,distanceM:number,costPerKm:Money):Money {
  if(!Number.isFinite(distanceM)||distanceM<0)throw new Error('Running distance must be finite and non-negative');
  if(!Number.isSafeInteger(costPerKm)||costPerKm<0)throw new Error('Running cost must be a non-negative safe integer');
  const service=state.operations.trainServices[trainId];
  if(!service||!state.trains.some(train=>train.id===trainId))throw new Error('Unknown train service');
  const total=service.costRemainder+distanceM/1000*costPerKm;
  if(!Number.isFinite(total)||total>Number.MAX_SAFE_INTEGER)throw new Error('Running cost exceeds finance range');
  const whole=Math.floor(total),remainder=total-whole;
  const nextDistance=service.distanceM+distanceM,nextOperating=service.operatingCosts+whole;
  if(!Number.isFinite(nextDistance)||!Number.isSafeInteger(nextOperating)||remainder<0||remainder>=1)throw new Error('Invalid running cost accumulation');
  const paid=whole>0?postRunningCost(state,trainId,whole):0;
  service.distanceM=nextDistance;
  service.operatingCosts+=paid;
  service.costRemainder=remainder;
  return paid;
}
