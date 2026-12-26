import {bankTerms,baseRateBp,type BankTerms,type CreditGrade} from '../content/bank.js';
import {stationDefinition} from '../content/stations.js';
import {vehicleDefinition} from '../content/vehicles.js';
import {allocateId,type GameState,type Id,type Loan,type Money} from '../domain/model.js';
import {stationHasExternalConnection} from '../rail/station-layout.js';
import {accountingMonth,companyDebt,ownedAssets} from './accounting.js';
import {bankCalendar,creditLineLimit,recentMonthlyAverage,recentMonthlyProfit,STANDARD_MONTH_DAYS} from './bank-credit-line.js';
import {currentYear} from './calendar.js';
import {postTransaction} from './finance.js';

const floorTo=(value:number,step:number)=>Math.floor(value/step)*step,ceilTo=(value:number,step:number)=>Math.ceil(value/step)*step;
type RatedState=Pick<GameState,'company'|'tick'|'campaignId'|'operations'|'daysPerYear'>;

// ---- amortisation -------------------------------------------------------------------------------

/** Interest of one calendar month on a balance, rounded down to a whole minor unit. Integers only.
 * The rate is per 360 days, so a month of `daysPerMonth` days costs that many 360ths of it. */
export function monthlyInterest(balance:Money,rateBp:number,daysPerMonth=STANDARD_MONTH_DAYS):Money {
  const product=balance*rateBp,divisor=3_600_000/daysPerMonth;
  if(!Number.isSafeInteger(product)||!Number.isInteger(divisor))throw new Error('Interest exceeds finance range');
  return Math.floor(product/divisor);
}
const annuityFactor=(rateBp:number,months:number,daysPerMonth:number)=>{const i=rateBp*daysPerMonth/3_600_000;return (1-Math.pow(1+i,-months))/i;};
/** Level instalment per calendar month that repays the amount within the term, rounded up. Floating point is used once, here; the result is stored. */
export function annuityInstalment(amount:Money,rateBp:number,months:number,step=1,daysPerMonth=STANDARD_MONTH_DAYS):Money {
  if(!Number.isSafeInteger(amount)||amount<=0||!Number.isInteger(months)||months<1||!Number.isInteger(rateBp)||rateBp<=0)throw new Error('Invalid loan terms');
  return Math.ceil(amount/annuityFactor(rateBp,months,daysPerMonth)/step-1e-9)*step;
}
export interface ScheduleRow {month:number;payment:Money;interest:Money;principal:Money;balance:Money}
/** The repayment plan month by month. The last instalment is whatever is still owed, so the balance ends at exactly zero. */
export function repaymentSchedule(balance:Money,rateBp:number,instalment:Money,interestDue:Money=0,daysPerMonth=STANDARD_MONTH_DAYS):ScheduleRow[] {
  const rows:ScheduleRow[]=[];
  for(let month=1;balance+interestDue>0&&month<=2400;month++) {
    interestDue+=monthlyInterest(balance,rateBp,daysPerMonth);
    const payment=Math.min(instalment,balance+interestDue),interest=Math.min(payment,interestDue),principal=payment-interest;
    if(principal<=0&&payment<balance+interestDue)throw new Error('Instalment does not cover the interest');
    interestDue-=interest;balance-=principal;rows.push({month,payment,interest,principal,balance});
  }
  return rows;
}

// ---- the applicant ------------------------------------------------------------------------------

export type RatingReason='rescue'|'missed'|'repaid'|'on-time'|'profitable'|'new';
export interface CreditRating {grade:CreditGrade;reason:RatingReason}
/** The company's standing with the bank. Paying on time, repaying a loan or a year of profit lifts it; a missed instalment lowers it for a year. */
export function creditRating(state:RatedState):CreditRating {
  const terms=bankTerms(state.campaignId),bank=state.company.bank,month=accountingMonth(state,state.tick),{periods}=bankCalendar(state),good=periods(terms.goodStandingMonths);
  if(bank.loans.some(loan=>loan.rescue))return {grade:'D',reason:'rescue'};
  if(bank.loans.some(loan=>loan.arrears>0)||bank.lastMissedMonth!==null&&month-bank.lastMissedMonth<periods(terms.missMemoryMonths))return {grade:'C',reason:'missed'};
  if(bank.loansRepaid>0)return {grade:'A',reason:'repaid'};
  if(bank.onTimeStreak>=good)return {grade:'A',reason:'on-time'};
  // A profitable year, judged in standard months so that a single quiet short month does not spoil it.
  const accounts=state.operations.monthlyAccounts,step=periods(1);
  const profitable=month>=good&&Array.from({length:terms.goodStandingMonths},(_,index)=>month-good+index*step).every(start=>accounts.filter(account=>account.month>=start&&account.month<start+step).reduce((sum,account)=>sum+account.revenue-account.operatingCost,0)>0);
  return profitable?{grade:'A',reason:'profitable'}:{grade:'B',reason:'new'};
}
/** Rate per 360 days, in basis points, that a new loan would get today; null while the bank lends nothing. */
export function loanRateBp(state:RatedState&Pick<GameState,'startingYear'>):number|null {
  const terms=bankTerms(state.campaignId),grade=creditRating(state).grade;
  return grade==='D'?null:baseRateBp(terms,currentYear(state))+terms.surchargeBp[grade];
}
export const creditLineRateBp=(state:Pick<GameState,'tick'|'campaignId'|'startingYear'|'daysPerYear'>):number=>{const terms=bankTerms(state.campaignId);return baseRateBp(terms,currentYear(state))+terms.creditLine.surchargeBp;};
/** The rate as a player reads it: percent per calendar year of this company. */
export const yearlyRatePercent=(state:Pick<GameState,'daysPerYear'>,rateBp:number):number=>rateBp*bankCalendar(state).share/100;

/** Daily upkeep of everything that is in service: track, connected stations and trains. */
export function runningUpkeepPerDay(state:Readonly<GameState>):Money {
  const track=Object.values(state.operations.infrastructure).reduce((sum,item)=>sum+item.maintenancePerDay+item.electrificationMaintenancePerDay,0);
  const stations=state.stations.filter(station=>stationHasExternalConnection(state,station)).reduce((sum,station)=>sum+(stationDefinition(station.classId)?.maintenancePerDay??0),0);
  const trains=state.trains.reduce((sum,train)=>sum+[train.locomotiveId,...train.vehicleIds].reduce((part,id)=>part+(vehicleDefinition(id)?.maintenancePerDay??0),0),0);
  return track+stations+trains;
}

/** What the bank knows about the company when it decides. Monthly figures are per calendar month. */
export interface BankApplicant {
  cash:Money;
  /** Cash plus owned assets, before debt: the collateral. */
  grossValue:Money;
  openDebt:Money;
  /** Instalments already due every month. */
  debtService:Money;
  /** Average operating profit of the last complete months (three standard months at most), or 0 before the first one ends. */
  monthlyProfit:Money;
  monthlyOperatingCost:Money;
  projectLoans:number;
  grade:CreditGrade;
  /** Rate per 360 days for a new loan, null in grade D. */
  rateBp:number|null;
  blocked:'rescue'|'arrears'|null;
  /** Days of this company's calendar month: 30, or 5 with the short year. */
  daysPerMonth:number;
}
export function bankApplicant(state:Readonly<GameState>):BankApplicant {
  const bank=state.company.bank,cash=Math.max(0,state.company.cash),rating=creditRating(state),calendar=bankCalendar(state),terms=bankTerms(state.campaignId);
  return {
    cash,grossValue:cash+ownedAssets(state).ownedAssetValue,openDebt:companyDebt(state),debtService:bank.loans.reduce((sum,loan)=>sum+loan.instalment,0),
    monthlyProfit:Math.round(recentMonthlyProfit(state)??0),monthlyOperatingCost:Math.round(recentMonthlyAverage(state,account=>account.operatingCost)??calendar.daysPerMonth*runningUpkeepPerDay(state)),
    projectLoans:bank.loans.filter(loan=>loan.kind==='project').length,grade:rating.grade,rateBp:loanRateBp(state),
    blocked:bank.loans.some(loan=>loan.rescue)?'rescue':bank.loans.some(loan=>loan.missedInRow>=calendar.periods(terms.rescueAfterMissed-1))?'arrears':null,daysPerMonth:calendar.daysPerMonth
  };
}

// ---- the decision -------------------------------------------------------------------------------

/** The plan as the bank reads it; see `planFigures` for where the numbers come from. */
export interface PlanSummary {
  /** Still to be paid. */
  cost:Money;
  /** Already paid parts of the same project. */
  paidShare:Money;
  /** Cautious result of the plan on its own, per calendar month. */
  monthlyProfit:Money;
  /** Running cost and upkeep of the plan, per calendar month. */
  monthlyCost:Money;
  /** False when the plan joins no two stations, so no train can earn on it. */
  hasService:boolean;
  /** Towns the planned service reaches. */
  towns:number;
}
export interface LoanRequest {amount:Money;termMonths:number}
export interface LoanOffer {
  amount:Money;termMonths:number;rateBp:number;instalment:Money;
  /** Months until the loan is repaid, and the smaller last instalment. */
  months:number;lastInstalment:Money;
  totalInterest:Money;totalRepaid:Money;
  /** Expected monthly income of plan and company after existing instalments, and what is left after this one. */
  income:Money;rest:Money;
  /** `income` divided by the instalment. */
  coverage:number;
}
export type RejectionReason='rescue'|'arrears'|'too-many'|'no-service'|'income'|'own-share'|'debts';
export type LoanHint=
  | {kind:'catch-up'}|{kind:'repay-first'}|{kind:'join-stations'}|{kind:'second-town'}|{kind:'earn-more'}
  | {kind:'own-money';required:Money;missing:Money}
  /** Another route from the planner's list would work; `affordable` when the player can pay it without a loan. */
  | {kind:'route';id:string;cost:Money;structure:'tunnel'|'bridge'|'mixed'|null;affordable:boolean};
export interface LoanLimits {
  /** Terms on offer, in calendar months. */
  terms:number[];
  /** Smallest loan that pays for the plan and leaves the reserve; 0 when the player's cash is enough. */
  needed:Money;
  /** Cash that must stay after building. */
  reserve:Money;
  byOwnShare:Money;byValue:Money;
  /** Largest loan the income carries, and the largest loan overall, for each term on offer. */
  bySafety:Record<number,Money>;max:Record<number,Money>;
  /** Income the bank counts on per month, and the largest instalment it allows. */
  income:Money;maxInstalment:Money;
}
export type LoanDecision=
  | {kind:'offer';offer:LoanOffer;limits:LoanLimits}
  | {kind:'counter';change:'term'|'amount';offer:LoanOffer;requested:LoanRequest;limits:LoanLimits}
  | {kind:'rejected';reason:RejectionReason;hint:LoanHint;limits:LoanLimits};

export function loanOffer(amount:Money,termMonths:number,rateBp:number,income:Money,terms:Pick<BankTerms,'instalmentStep'>,daysPerMonth=STANDARD_MONTH_DAYS):LoanOffer {
  const instalment=annuityInstalment(amount,rateBp,termMonths,terms.instalmentStep,daysPerMonth),schedule=repaymentSchedule(amount,rateBp,instalment,0,daysPerMonth),totalRepaid=schedule.reduce((sum,row)=>sum+row.payment,0);
  return {amount,termMonths,rateBp,instalment,months:schedule.length,lastInstalment:schedule.at(-1)!.payment,totalInterest:totalRepaid-amount,totalRepaid,income,rest:income-instalment,coverage:income/instalment};
}

export function loanLimits(plan:PlanSummary,applicant:BankApplicant,terms:BankTerms):LoanLimits {
  const perStandardMonth=STANDARD_MONTH_DAYS/applicant.daysPerMonth,offered=terms.termsMonths.map(months=>Math.round(months*perStandardMonth));
  const reserve=Math.round(terms.reserveMonths*perStandardMonth*(applicant.monthlyOperatingCost+plan.monthlyCost)),shortfall=plan.cost+reserve-applicant.cash;
  const needed=shortfall<=0?0:Math.max(terms.minLoan,ceilTo(shortfall,terms.loanStep));
  const byOwnShare=Math.max(0,floorTo((plan.cost+plan.paidShare)*(1-terms.ownShare),terms.loanStep));
  // Collateral is counted after the project is built: every unit lent becomes cash and then an asset.
  const byValue=Math.max(0,floorTo((terms.debtToValue*applicant.grossValue-applicant.openDebt)/(1-terms.debtToValue),terms.loanStep));
  const income=plan.monthlyProfit+applicant.monthlyProfit-applicant.debtService,maxInstalment=Math.max(0,Math.floor(income/terms.coverage)),rateBp=applicant.rateBp;
  const bySafety:Record<number,Money>={},max:Record<number,Money>={};
  for(const months of offered) {
    let amount=rateBp===null||maxInstalment<=0?0:Math.max(0,floorTo(maxInstalment*annuityFactor(rateBp,months,applicant.daysPerMonth),terms.loanStep));
    while(rateBp!==null&&amount>0&&annuityInstalment(amount,rateBp,months,terms.instalmentStep,applicant.daysPerMonth)>maxInstalment)amount-=terms.loanStep;
    bySafety[months]=amount;max[months]=Math.min(amount,byOwnShare,byValue);if(max[months]!<terms.minLoan)max[months]=0;
  }
  return {terms:offered,needed,reserve,byOwnShare,byValue,bySafety,max,income,maxInstalment};
}

/** The request the bank assumes when the player just asks: what is missing, or its usual share of a project the player could pay alone. */
export function defaultLoanRequest(plan:PlanSummary,applicant:BankApplicant,terms:BankTerms):LoanRequest {
  const limits=loanLimits(plan,applicant,terms),usual=Math.max(terms.minLoan,Math.min(limits.byOwnShare,ceilTo(plan.cost,terms.loanStep)));
  return {amount:limits.needed>0?limits.needed:usual,termMonths:limits.terms[terms.termsMonths.indexOf(terms.defaultTermMonths)]!};
}

/**
 * The bank's answer to a request for one plan. Pure and deterministic: the same plan, company and
 * request always give the same answer, so the command that pays the loan out can repeat the check.
 */
export function evaluateLoan(plan:PlanSummary,applicant:BankApplicant,request:LoanRequest,terms:BankTerms):LoanDecision {
  const limits=loanLimits(plan,applicant,terms),longest=limits.terms.at(-1)!,{income}=limits;
  const reject=(reason:RejectionReason,hint:LoanHint):LoanDecision=>({kind:'rejected',reason,hint,limits});
  if(!limits.terms.includes(request.termMonths)||!Number.isSafeInteger(request.amount)||request.amount<terms.minLoan||request.amount%terms.loanStep!==0)throw new Error('Invalid loan request');
  if(applicant.blocked==='rescue'||applicant.rateBp===null)return reject('rescue',{kind:'catch-up'});
  if(applicant.blocked==='arrears')return reject('arrears',{kind:'catch-up'});
  if(applicant.projectLoans>=terms.maxProjectLoans)return reject('too-many',{kind:'repay-first'});
  if(!plan.hasService)return reject('no-service',{kind:'join-stations'});
  const rateBp=applicant.rateBp,offer=(amount:Money,months:number)=>loanOffer(amount,months,rateBp,income,terms,applicant.daysPerMonth);
  // A request that would not pay for the plan is raised to what the plan needs.
  const want=Math.max(request.amount,limits.needed),raised=want!==request.amount;
  if(want<=limits.max[request.termMonths]!)return raised?{kind:'counter',change:'amount',offer:offer(want,request.termMonths),requested:request,limits}:{kind:'offer',offer:offer(want,request.termMonths),limits};
  const longer=limits.terms.filter(months=>months>request.termMonths);
  for(const months of longer)if(want<=limits.max[months]!)return {kind:'counter',change:raised?'amount':'term',offer:offer(want,months),requested:request,limits};
  // A smaller amount only helps when it still pays for the plan.
  for(const months of [request.termMonths,...longer]) {
    const amount=Math.min(want,limits.max[months]!);
    if(amount>=terms.minLoan&&amount>=limits.needed&&amount>=want*terms.counterFloor)return {kind:'counter',change:'amount',offer:offer(amount,months),requested:request,limits};
  }
  const weak:LoanHint=plan.towns<2?{kind:'second-town'}:{kind:'earn-more'};
  if(plan.monthlyProfit<=0)return reject('income',weak);
  const best=limits.max[longest]!,safety=limits.bySafety[longest]!;
  if(safety<=Math.min(limits.byOwnShare,limits.byValue))return reject('income',weak);
  if(limits.byValue<limits.byOwnShare)return reject('debts',{kind:'repay-first'});
  const required=plan.cost+limits.reserve-best;
  return reject('own-share',{kind:'own-money',required,missing:Math.max(0,required-applicant.cash)});
}

export interface RouteAlternative {id:string;plan:PlanSummary;structure:'tunnel'|'bridge'|'mixed'|null}
/** A rejection that another route from the planner's list would avoid names that route instead of its general advice. */
export function withRouteHint(decision:LoanDecision,alternatives:readonly RouteAlternative[],applicant:BankApplicant,terms:BankTerms):LoanDecision {
  if(decision.kind!=='rejected'||decision.reason==='rescue'||decision.reason==='arrears'||decision.reason==='too-many')return decision;
  for(const alternative of alternatives) {
    const affordable=loanLimits(alternative.plan,applicant,terms).needed===0;
    // The player can pay it alone, or the bank would lend what is missing.
    const works=alternative.plan.hasService&&alternative.plan.monthlyProfit>0&&(affordable||evaluateLoan(alternative.plan,applicant,defaultLoanRequest(alternative.plan,applicant,terms),terms).kind!=='rejected');
    if(works)return {...decision,hint:{kind:'route',id:alternative.id,cost:alternative.plan.cost+alternative.plan.paidShare,structure:alternative.structure,affordable}};
  }
  return decision;
}

// ---- running loans ------------------------------------------------------------------------------

export interface LoanTerms {kind:Loan['kind'];amount:Money;rateBp:number;termMonths:number;instalment:Money;
  /** Standard months (30 days) before the first instalment. */
  graceMonths:number;stationIds:Id<'station'>[]}
/** Pay a loan out. The first instalment falls on the first month start after the grace time. */
export function drawLoan(state:GameState,terms:LoanTerms):Id<'loan'> {
  const calendar=bankCalendar(state);
  if(!Number.isSafeInteger(terms.amount)||terms.amount<=0||!Number.isSafeInteger(terms.instalment)||terms.instalment<=monthlyInterest(terms.amount,terms.rateBp,calendar.daysPerMonth))throw new Error('Invalid loan terms');
  const id=allocateId(state,'loan');
  postTransaction(state,{category:'loan-draw',amount:terms.amount,entityId:id,description:terms.kind==='founder'?'Founder loan paid out':'Loan paid out'});
  state.company.bank.loans.push({id,kind:terms.kind,principal:terms.amount,balance:terms.amount,interestDue:0,arrears:0,rateBp:terms.rateBp,termMonths:terms.termMonths,instalment:terms.instalment,startTick:state.tick,
    firstDueMonth:Math.ceil(state.tick/calendar.monthTicks)+calendar.periods(terms.graceMonths),monthsPaid:0,missedInRow:0,rescue:false,stationIds:[...terms.stationIds]});
  return id;
}

export const loanOwed=(loan:Pick<Loan,'balance'|'interestDue'>):Money=>loan.balance+loan.interestDue;
/** Months until the loan is repaid if every instalment from now on is paid. */
export const loanMonthsLeft=(state:Pick<GameState,'daysPerYear'>,loan:Loan):number=>repaymentSchedule(loan.balance,loan.rateBp,loan.instalment,loan.interestDue,bankCalendar(state).daysPerMonth).length;
/** What the next due date will ask for: the instalment (or the smaller rest) plus anything overdue. */
export function nextInstalment(state:Pick<GameState,'daysPerYear'>,loan:Loan):Money {
  const owed=loanOwed(loan)+monthlyInterest(loan.balance,loan.rateBp,bankCalendar(state).daysPerMonth);
  return Math.min(owed,loan.arrears+Math.min(loan.instalment,owed));
}

/** Money to the bank: interest first, then principal, each in its own ledger category. */
function payLoan(state:GameState,loan:Loan,amount:Money):void {
  if(!Number.isSafeInteger(amount)||amount<0||amount>loanOwed(loan)||amount>Math.max(0,state.company.cash))throw new Error('Invalid loan payment');
  if(amount===0)return;
  const interest=Math.min(amount,loan.interestDue),principal=amount-interest;
  if(interest>0)postTransaction(state,{category:'interest',amount:-interest,entityId:loan.id,description:'Loan interest'});
  if(principal>0)postTransaction(state,{category:'loan-repayment',amount:-principal,entityId:loan.id,description:'Loan repayment'});
  loan.interestDue-=interest;loan.balance-=principal;loan.arrears=Math.max(0,loan.arrears-amount);
}
function settle(state:GameState,loan:Loan):void {
  if(loan.arrears===0&&loan.rescue){loan.rescue=false;loan.missedInRow=0;}
  if(loanOwed(loan)>0)return;
  const bank=state.company.bank;bank.loans=bank.loans.filter(item=>item.id!==loan.id);bank.loansRepaid++;
}

/** Operating profit of one accounting month, read from the ledger itself. */
export function monthOperatingProfit(state:Pick<GameState,'company'|'daysPerYear'>,month:number):Money {
  let profit=0;const {ledger}=state.company;
  for(let index=ledger.length-1;index>=0;index--) {
    const entry=ledger[index]!,entryMonth=accountingMonth(state,entry.tick);if(entryMonth<month)break;
    if(entryMonth===month&&(entry.category==='passenger'||entry.category==='mail'||entry.category==='freight'||entry.category==='maintenance'))profit+=entry.amount;
  }
  return profit;
}

/**
 * The bank's part of a day boundary, after daily upkeep. Every day: interest on the used credit line.
 * On the first day of a month: one instalment per loan, from cash only and never from the credit line.
 * A missed instalment waits without a fee; from the second standard month in a row the overdue amount
 * costs penalty interest; after the third a rescue plan starts, in which the bank takes part of last
 * month's operating profit until the company has caught up. Nothing here ever stops a train.
 */
export function advanceBank(state:GameState):void {
  const terms=bankTerms(state.campaignId),bank=state.company.bank,calendar=bankCalendar(state),used=Math.max(0,-state.company.cash);
  if(used>0) {
    const product=used*creditLineRateBp(state);if(!Number.isSafeInteger(product))throw new Error('Interest exceeds finance range');
    const interest=Math.min(Math.floor(product/3_600_000),Math.max(0,state.company.cash+creditLineLimit(state)));
    if(interest>0)postTransaction(state,{category:'interest',amount:-interest,entityId:state.company.id,description:'Credit line interest'});
  }
  if(state.tick%calendar.monthTicks!==0||bank.loans.length===0)return;
  const month=accountingMonth(state,state.tick);let due=false,missed=false,rescueBudget=Math.max(0,Math.floor(monthOperatingProfit(state,month-1)*terms.rescueProfitShare));
  for(const loan of [...bank.loans]) {
    if(month<loan.firstDueMonth)continue;
    const ceiling=Math.floor(loan.principal*terms.debtCeiling),penalty=!loan.rescue&&loan.missedInRow>=calendar.periods(terms.rescueAfterMissed-1)?monthlyInterest(loan.arrears,terms.penaltyBp,calendar.daysPerMonth):0;
    const interest=Math.min(monthlyInterest(loan.balance,loan.rateBp,calendar.daysPerMonth)+penalty,Math.max(0,ceiling-loanOwed(loan)));
    loan.interestDue+=interest;
    const owed=loanOwed(loan),cash=Math.max(0,state.company.cash),scheduled=Math.min(loan.instalment,owed);
    if(loan.rescue) {
      // The schedule rests; only this month's interest joins what is overdue.
      loan.arrears=Math.min(owed,loan.arrears+interest);
      const payment=Math.min(loan.arrears,rescueBudget,cash);rescueBudget-=payment;payLoan(state,loan,payment);settle(state,loan);continue;
    }
    due=true;
    const total=Math.min(owed,loan.arrears+scheduled);loan.arrears=total;
    if(cash>=total){payLoan(state,loan,total);loan.monthsPaid++;loan.missedInRow=0;}
    else if(total>scheduled&&cash>=scheduled){payLoan(state,loan,scheduled);loan.monthsPaid++;loan.missedInRow=0;}
    else {loan.missedInRow++;missed=true;bank.lastMissedMonth=month;if(loan.missedInRow>=calendar.periods(terms.rescueAfterMissed))loan.rescue=true;}
    settle(state,loan);
  }
  if(missed)bank.onTimeStreak=0;else if(due)bank.onTimeStreak++;
}

/** Early repayment without a fee: the whole rest, or a part of at least the regional minimum. The instalment stays, the term shortens. */
export function repayLoanEarly(state:GameState,loanId:Id<'loan'>,amount:Money):void {
  const loan=state.company.bank.loans.find(item=>item.id===loanId),terms=bankTerms(state.campaignId);if(!loan)throw new Error(`Unknown loan: ${loanId}`);
  const owed=loanOwed(loan);
  if(!Number.isSafeInteger(amount)||amount<=0||amount>owed)throw new Error('Invalid repayment amount');
  if(amount<Math.min(owed,terms.minEarlyRepayment))throw new Error('Repayment is below the minimum');
  if(state.company.cash<amount)throw new Error('Insufficient funds');
  payLoan(state,loan,amount);if(loan.arrears===0)loan.missedInRow=0;settle(state,loan);
}

/** Founder loan terms for the one-time starter aid: a low fixed rate and a long pause before the first instalment. */
export function founderLoanTerms(state:Pick<GameState,'campaignId'|'daysPerYear'>,amount:Money):LoanTerms {
  const terms=bankTerms(state.campaignId),calendar=bankCalendar(state),{rateBp,graceMonths}=terms.founderLoan,termMonths=calendar.periods(terms.founderLoan.termMonths);
  return {kind:'founder',amount,rateBp,termMonths,graceMonths,instalment:annuityInstalment(amount,rateBp,termMonths,terms.instalmentStep,calendar.daysPerMonth),stationIds:[]};
}
