import {test} from 'node:test';
import {migratedTo19,withoutSchema19} from './legacy-save.js';
import assert from 'node:assert/strict';
import {planSummary} from '../src/application/bank.js';
import {planFigures} from '../src/application/bank-plan.js';
import {bankTerms} from '../src/content/bank.js';
import {europeCampaigns} from '../src/content/europe.js';
import {createNorwayGameState} from '../src/content/industries.js';
import {createInitialState} from '../src/content/norway.js';
import type {GameState,Loan} from '../src/domain/model.js';
import {deserialize,serialize} from '../src/persistence/save.js';
import {companyReport,rebuildMonthlyAccounts} from '../src/simulation/accounting.js';
import {advanceBank,annuityInstalment,bankApplicant,creditRating,defaultLoanRequest,drawLoan,evaluateLoan,founderLoanTerms,loanLimits,loanMonthsLeft,loanOffer,loanOwed,monthlyInterest,nextInstalment,repaymentSchedule,repayLoanEarly,withRouteHint,type BankApplicant,type LoanDecision,type PlanSummary} from '../src/simulation/bank.js';
import {creditLineLimit} from '../src/simulation/bank-credit-line.js';
import {chooseCalendar} from '../src/simulation/calendar.js';
import {financeStatus,postIncome,postOperatingCost,reconcileCash} from '../src/simulation/finance.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {groundSwitch} from '../src/ui/route-comparison.js';
import {DAY,MONTH,gameWithCash,plannedOpening,runDays} from './bank-fixture.js';
import {planLikeInterface,shiftedSketch} from './opening-fixture.js';

const terms=bankTerms('norwegian-fjords');
const who=(over:Partial<BankApplicant>={}):BankApplicant=>({cash:25_000_000,grossValue:30_000_000,openDebt:0,debtService:0,monthlyProfit:0,monthlyOperatingCost:0,projectLoans:0,grade:'B',rateBp:600,blocked:null,...over});
/** The design's first Norwegian line: 754,331 in all, of which two halts (50,000) are paid; forecast 34,541 a month. */
const firstLine:PlanSummary={cost:70_433_112,paidShare:5_000_000,monthlyProfit:3_454_113,monthlyCost:1_217_791,hasService:true,towns:2};
const offerOf=(decision:LoanDecision)=>{assert.notEqual(decision.kind,'rejected',JSON.stringify(decision));return (decision as Extract<LoanDecision,{kind:'offer'|'counter'}>).offer;};
const sumLedger=(state:Readonly<GameState>,category:string)=>state.company.ledger.filter(entry=>entry.category===category).reduce((sum,entry)=>sum+entry.amount,0);

test('amortisation is exact to the cent: 528,000 over 36 months at 6 % costs 16,063 a month and ends at zero',()=>{
  assert.equal(annuityInstalment(52_800_000,600,36,100),1_606_300);assert.equal(monthlyInterest(52_800_000,600),264_000);
  const schedule=repaymentSchedule(52_800_000,600,1_606_300);
  assert.equal(schedule.length,36);assert.equal(schedule.at(-1)!.balance,0);assert.ok(schedule.at(-1)!.payment<=1_606_300&&schedule.at(-1)!.payment>1_500_000);
  assert.equal(schedule.reduce((sum,row)=>sum+row.principal,0),52_800_000);
  for(const row of schedule){assert.ok(Number.isSafeInteger(row.payment)&&Number.isSafeInteger(row.balance));assert.equal(row.payment,row.interest+row.principal);assert.ok(row.principal>0);}
  const offer=loanOffer(52_800_000,36,600,3_454_113,terms);
  assert.equal(offer.totalRepaid,schedule.reduce((sum,row)=>sum+row.payment,0));assert.equal(offer.totalInterest,offer.totalRepaid-52_800_000);
  // The design quotes 50,260 of interest; whole-cent rounding month by month gives 50,259.27.
  assert.equal(offer.totalInterest,5_025_927);assert.equal(offer.lastInstalment,1_605_427);
  // Other terms and rates stay exact as well, also for awkward amounts.
  for(const [amount,rate,months] of [[1_000_000,550,12],[262_700_000,550,60],[99_900_000,1_450,24],[16_300_000,600,60]] as const){const rows=repaymentSchedule(amount,rate,annuityInstalment(amount,rate,months,100));assert.equal(rows.at(-1)!.balance,0);assert.ok(rows.length<=months&&rows.length>=months-1);}
  assert.throws(()=>annuityInstalment(0,600,36));assert.throws(()=>monthlyInterest(Number.MAX_SAFE_INTEGER,600));
});

test('worked example, Norway first line with 300,000 of starting cash: approved',t=>{
  const limits=loanLimits(firstLine,who(),terms);
  // Own share 30 % of 754,331; over 12 months the income carries only about 309,000.
  assert.equal(limits.byOwnShare,52_800_000);assert.equal(limits.bySafety[12],30_800_000);assert.equal(limits.max[36],52_800_000);
  // The player needs the price plus two months of running costs: about 24,000 stay as a reserve.
  assert.equal(limits.reserve,2_435_582);assert.equal(limits.needed,47_900_000);
  const asked=defaultLoanRequest(firstLine,who(),terms);assert.deepEqual(asked,{amount:47_900_000,termMonths:36});
  const decision=evaluateLoan(firstLine,who(),{amount:52_800_000,termMonths:36},terms);assert.equal(decision.kind,'offer');
  const offer=offerOf(decision);assert.equal(offer.instalment,1_606_300);assert.equal(offer.rateBp,600);assert.ok(Math.abs(offer.coverage-2.15)<.01);assert.equal(offer.rest,3_454_113-1_606_300);
  // Twelve months is too short for that amount: the bank proposes the next term that works.
  const short=evaluateLoan(firstLine,who(),{amount:52_800_000,termMonths:12},terms);assert.equal(short.kind,'counter');assert.equal(short.kind==='counter'&&short.change,'term');assert.equal(offerOf(short).termMonths,24);
  t.diagnostic(JSON.stringify({asked,offer:offerOf(evaluateLoan(firstLine,who(),asked,terms))}));
});

test('worked example, second line to Fjellhavn: the first line makes it possible, over 60 months',t=>{
  const second:PlanSummary={cost:378_427_400,paidShare:0,monthlyProfit:2_763_300,monthlyCost:1_500_000,hasService:true,towns:2};
  const owner=who({cash:130_000_000,grossValue:205_433_112,monthlyProfit:3_760_000,monthlyOperatingCost:1_217_791,grade:'A',rateBp:550});
  const limits=loanLimits(second,owner,terms);t.diagnostic(JSON.stringify(limits));
  // The design's table: 1,661,000 over 36 months and 2,627,000 over 60, both at an instalment near 50,179.
  assert.ok(Math.abs(limits.bySafety[36]!-166_100_000)<=200_000);assert.ok(Math.abs(limits.bySafety[60]!-262_700_000)<=200_000);assert.equal(limits.maxInstalment,5_017_923);
  const decision=evaluateLoan(second,owner,{amount:260_000_000,termMonths:36},terms);
  assert.equal(decision.kind,'counter');assert.equal(decision.kind==='counter'&&decision.change,'term');
  const offer=offerOf(decision);assert.deepEqual([offer.amount,offer.termMonths,offer.instalment],[260_000_000,60,4_966_400]);
  // Without the first line's profit, and at the starting grade, the same plan gets about 1.1 million at most.
  const alone=loanLimits(second,who({cash:120_000_000,grossValue:195_433_112}),terms);assert.ok(Math.abs(alone.max[60]!-110_000_000)<1_000_000,String(alone.max[60]));
});

test('worked example, the tunnel plan: rejected, and the ground route from the planner list is named',()=>{
  const tunnel:PlanSummary={cost:918_000_000,paidShare:5_000_000,monthlyProfit:2_190_000,monthlyCost:2_480_000,hasService:true,towns:2};
  const decision=evaluateLoan(tunnel,who(),defaultLoanRequest(tunnel,who(),terms),terms);
  assert.equal(decision.kind,'rejected');assert.ok(decision.kind==='rejected'&&decision.reason==='income');
  // The income carries 871,000 over the longest term (the design rounds its inputs and says 873,000).
  assert.equal(decision.limits.max[60],87_100_000);
  const hinted=withRouteHint(decision,[{id:'ground',plan:firstLine,structure:'tunnel'}],who(),terms);
  assert.deepEqual(hinted.kind==='rejected'&&hinted.hint,{kind:'route',id:'ground',cost:75_433_112,structure:'tunnel',affordable:false});
  // Every rejection names a change, and making that change leads to an offer.
  assert.equal(evaluateLoan(firstLine,who(),defaultLoanRequest(firstLine,who(),terms),terms).kind,'offer');
  // A route that would not be financed either is not suggested.
  assert.equal((withRouteHint(decision,[{id:'other',plan:{...tunnel,cost:900_000_000},structure:null}],who(),terms) as Extract<LoanDecision,{kind:'rejected'}>).hint.kind,'earn-more');
});

test('every rule has its own plain rejection and a way out',()=>{
  const ask=(plan:PlanSummary,applicant:BankApplicant)=>evaluateLoan(plan,applicant,defaultLoanRequest(plan,applicant,terms),terms) as Extract<LoanDecision,{kind:'rejected'}>;
  // Too little own money: the bank lends at most 70 % of a project.
  const poor=ask(firstLine,who({cash:10_000_000,grossValue:40_000_000}));assert.equal(poor.reason,'own-share');
  assert.deepEqual(poor.hint,{kind:'own-money',required:70_433_112+2_435_582-52_800_000,missing:70_433_112+2_435_582-52_800_000-10_000_000});
  assert.equal(evaluateLoan(firstLine,who({cash:poor.hint.kind==='own-money'?poor.hint.required:0}),{amount:52_800_000,termMonths:36},terms).kind,'offer');
  // All loans together stay below 75 % of what the company owns.
  const indebted=ask(firstLine,who({openDebt:20_000_000,grossValue:30_000_000}));assert.equal(indebted.reason,'debts');assert.equal(indebted.hint.kind,'repay-first');assert.equal(ask(firstLine,who({cash:6_000_000,grossValue:11_000_000})).hint.kind,'own-money');assert.equal(indebted.limits.byValue,10_000_000);
  assert.equal(ask(firstLine,who({projectLoans:3})).reason,'too-many');
  assert.equal(ask(firstLine,who({blocked:'arrears'})).reason,'arrears');assert.equal(ask(firstLine,who({blocked:'rescue',grade:'D',rateBp:null})).reason,'rescue');
  assert.deepEqual([ask({...firstLine,hasService:false,towns:0,monthlyProfit:-80_000},who()).reason,ask({...firstLine,hasService:false,towns:0,monthlyProfit:-80_000},who()).hint.kind],['no-service','join-stations']);
  assert.equal(ask({...firstLine,monthlyProfit:-5,towns:1},who()).hint.kind,'second-town');
  // Existing instalments count against the income.
  assert.equal(ask(firstLine,who({debtService:3_400_000})).reason,'income');
  // A smaller amount is offered when it still pays for the plan; a request below what the plan needs is raised.
  const rich=who({cash:60_000_000,grossValue:65_000_000}),smaller=evaluateLoan(firstLine,rich,{amount:52_800_000,termMonths:12},terms);
  assert.deepEqual([smaller.kind,smaller.kind==='counter'&&smaller.change,offerOf(smaller).termMonths],['counter','term',24]);
  const raised=evaluateLoan(firstLine,who(),{amount:20_000_000,termMonths:36},terms);assert.deepEqual([raised.kind,offerOf(raised).amount],['counter',47_900_000]);
  const capped=evaluateLoan({...firstLine,monthlyProfit:1_200_000},rich,{amount:52_800_000,termMonths:60},terms);assert.deepEqual([capped.kind,capped.kind==='counter'&&capped.change],['counter','amount']);assert.ok(offerOf(capped).amount<52_800_000);
  assert.throws(()=>evaluateLoan(firstLine,who(),{amount:52_800_000,termMonths:18},terms));assert.throws(()=>evaluateLoan(firstLine,who(),{amount:52_812_345,termMonths:36},terms));
  // A better grade is cheaper.
  assert.ok(offerOf(evaluateLoan(firstLine,who({grade:'A',rateBp:550}),{amount:52_800_000,termMonths:36},terms)).instalment<1_606_300);
});

const lowCash=(()=>{let cached:ReturnType<typeof build>|null=null;
  function build(){const world=plannedOpening('norway'),start=gameWithCash(world.game.snapshot(),25_000_000),plan=world.plan(world.choice);return {world,plan,...start};}
  return ()=>build();})();

test('the low-cash start: the first line is financed, built in the same command and repaid month by month',t=>{
  const {game,plan,context,dispatch}=lowCash(),before=game.snapshot();
  const figures=planFigures(before,plan,context),summary=planSummary(figures),applicant=bankApplicant(before);
  assert.deepEqual({cash:applicant.cash,grade:applicant.grade,rateBp:applicant.rateBp,debt:applicant.openDebt},{cash:25_000_000,grade:'B',rateBp:600,debt:0});
  assert.equal(before.company.cash<figures.cost,true,'the line cannot be paid from cash');
  const request=defaultLoanRequest(summary,applicant,terms),decision=evaluateLoan(summary,applicant,request,terms),offer=offerOf(decision);
  assert.equal(decision.kind,'offer');t.diagnostic(`request ${request.amount/100} over ${request.termMonths}: instalment ${offer.instalment/100}, interest ${offer.totalInterest/100}, coverage ${offer.coverage.toFixed(2)}`);
  const command={type:'acceptLoan' as const,plan,amount:offer.amount,termMonths:offer.termMonths,expectedInstalment:offer.instalment};
  // A changed offer is refused and nothing happens.
  const stale=dispatch({...command,expectedInstalment:offer.instalment-100});assert.deepEqual(stale,{ok:false,reason:'The bank offer has changed'});assert.deepEqual(game.snapshot(),before);
  assert.equal(dispatch({...command,amount:900_000_000}).ok,false);assert.deepEqual(game.snapshot(),before);
  const sequence=before.operations.lastCommandSequence+1,accepted=game.dispatch({sequence,command});assert.equal(accepted.ok,true,JSON.stringify(accepted));
  const built=game.snapshot(),loan=built.company.bank.loans[0]!;
  assert.equal(accepted.ok&&accepted.createdIds.at(-1),loan.id);assert.equal(built.company.cash,25_000_000+offer.amount-figures.buildCost);assert.equal(reconcileCash(built),built.company.cash);
  assert.deepEqual([loan.kind,loan.principal,loan.balance,loan.instalment,loan.termMonths,loan.firstDueMonth,loan.stationIds],['project',offer.amount,offer.amount,offer.instalment,36,1,figures.stationIds]);
  // Replaying the same envelope pays out nothing more.
  assert.equal(game.dispatch({sequence,command}).ok,false);assert.deepEqual(game.snapshot(),built);
  // The money for the recommended train stayed in the cash box, with the reserve.
  const quick=quickServicePlan(built) as QuickServiceOffer;assert.equal(quick.kind,'ready');assert.equal(runQuickService(quick,dispatch).ok,true);
  const running=game.snapshot();assert.ok(running.company.cash>=decision.limits.reserve);
  const report=companyReport(running);assert.equal(report.debt,offer.amount);assert.equal(report.companyValue,running.company.cash+report.ownedAssetValue-offer.amount);
  // Three months of play: two instalments, interest and principal in their own categories.
  const state=runDays(structuredClone(running) as GameState,61),half=structuredClone(state),paid=state.company.bank.loans[0]!;
  assert.equal(paid.monthsPaid,2);assert.equal(-sumLedger(state,'interest')-sumLedger(state,'loan-repayment'),2*offer.instalment);
  assert.equal(paid.balance,offer.amount+sumLedger(state,'loan-repayment'));assert.equal(-sumLedger(state,'interest'),monthlyInterest(offer.amount,600)+monthlyInterest(offer.amount-(offer.instalment-monthlyInterest(offer.amount,600)),600));
  assert.equal(reconcileCash(state),state.company.cash);assert.equal(companyReport(state).interestCost,-sumLedger(state,'interest'));
  assert.equal(loanMonthsLeft(paid),34);assert.equal(nextInstalment(paid),offer.instalment);
  // Operating profit and the monthly accounts know nothing of the loan.
  assert.equal(companyReport(state).operatingProfit,sumLedger(state,'passenger')+sumLedger(state,'mail')+sumLedger(state,'freight')+sumLedger(state,'maintenance'));
  assert.equal(state.operations.monthlyAccounts.reduce((sum,month)=>sum+month.capitalCost,0),-sumLedger(state,'construction')-sumLedger(state,'vehicle'));
  // Save and load in the middle of the term continue identically.
  const loaded=deserialize(serialize(half));runDays(state,45);runDays(loaded,45);assert.deepEqual(loaded,state);assert.equal(state.company.bank.loans[0]!.monthsPaid,3);
});

test('a loan that was accepted keeps the ledger bounded and consistent over 720 days and ends at exactly zero',t=>{
  const {game,plan,context,dispatch}=lowCash(),figures=planFigures(game.snapshot(),plan,context),offer=offerOf(evaluateLoan(planSummary(figures),bankApplicant(game.snapshot()),{amount:47_900_000,termMonths:12},terms));
  assert.equal(offer.termMonths,24,'twelve months is too short; the counter-offer is 24');
  assert.equal(dispatch({type:'acceptLoan',plan,amount:offer.amount,termMonths:offer.termMonths,expectedInstalment:offer.instalment}).ok,true);
  assert.equal(runQuickService(quickServicePlan(game.snapshot()) as QuickServiceOffer,dispatch).ok,true);
  const state=structuredClone(game.snapshot()) as GameState;let longest=0,lowest=Infinity;
  runDays(state,23*30+1,createSimulationSystems(),current=>{if(current.tick%DAY===0){longest=Math.max(longest,current.company.ledger.length);lowest=Math.min(lowest,current.company.cash);assert.equal(reconcileCash(current),current.company.cash);}});
  t.diagnostic(`${longest} ledger entries at most, lowest cash ${lowest/100}, final cash ${state.company.cash/100}`);
  assert.ok(longest<1_500,`${longest} entries`);assert.equal(state.company.bank.loans.length,1);
  const last=runDays(state,30);assert.equal(last.company.bank.loans.length,0);assert.equal(last.company.bank.loansRepaid,1);
  assert.equal(-sumLedger(last,'loan-repayment'),offer.amount);assert.equal(-sumLedger(last,'interest'),offer.totalInterest);assert.equal(sumLedger(last,'loan-draw'),offer.amount);
  assert.deepEqual(creditRating(last),{grade:'A',reason:'repaid'});assert.equal(companyReport(last).debt,0);assert.deepEqual(deserialize(serialize(last)),last);
  // The pay-out receipt survives compaction untouched.
  assert.equal(last.company.ledger.filter(entry=>entry.category==='loan-draw').length,1);
});

/** A company with a loan and nothing that earns: two halts, no line. */
function idleDebtor(amount=30_000_000,cash=0):GameState {
  const state=createNorwayGameState();state.company.cash=cash;state.company.openingCash=cash;
  drawLoan(state,{kind:'project',amount,rateBp:600,termMonths:36,instalment:annuityInstalment(amount,600,36,100),graceMonths:1,stationIds:[]});
  // The borrowed money is spent.
  postOperatingCost(state,amount,'company:1','Spent');return state;
}
const month=(state:GameState,income=0)=>{if(income>0)postIncome(state,'passenger',income,'train:1','Fares');state.tick=(Math.floor(state.tick/MONTH)+1)*MONTH;advanceBank(state);rebuildMonthlyAccounts(state);return state.company.bank.loans[0];};

test('missed instalments: a month of patience, then penalty interest, then a rescue plan, and a way back',()=>{
  const state=idleDebtor(),instalment=state.company.bank.loans[0]!.instalment;
  assert.equal(state.company.cash,0);assert.deepEqual(creditRating(state),{grade:'B',reason:'new'});
  // First miss: the amount moves to the next month without a fee.
  let loan=month(state)!;assert.deepEqual([loan.missedInRow,loan.rescue,loan.arrears,loan.interestDue],[1,false,instalment,150_000]);
  assert.deepEqual(creditRating(state),{grade:'C',reason:'missed'});assert.equal(bankApplicant(state).blocked,null);assert.equal(state.company.bank.lastMissedMonth,1);
  // Second in a row: no new loans, and from now on the overdue amount costs two points more.
  loan=month(state)!;assert.deepEqual([loan.missedInRow,loan.rescue,loan.arrears,loan.interestDue],[2,false,2*instalment,300_000]);assert.equal(bankApplicant(state).blocked,'arrears');
  // Third: the rescue plan starts by itself. Penalty: 2 % a year on 2 instalments for one month.
  loan=month(state)!;assert.deepEqual([loan.missedInRow,loan.rescue],[3,true]);assert.equal(loan.interestDue,450_000+monthlyInterest(2*instalment,200));assert.equal(loan.arrears,3*instalment);
  assert.deepEqual(creditRating(state),{grade:'D',reason:'rescue'});assert.equal(bankApplicant(state).rateBp,null);
  assert.equal(state.company.cash,0);assert.equal(sumLedger(state,'interest'),0,'nothing was taken from the credit line');
  // Without profit the bank takes nothing and the debt grows by plain contract interest only.
  const owed=loanOwed(loan);loan=month(state)!;assert.equal(loanOwed(loan),owed+150_000);assert.equal(loan.rescue,true);
  // With profit it takes half of last month's, interest first.
  const before=loanOwed(loan),arrears=loan.arrears;loan=month(state,2_000_000)!;
  assert.equal(state.company.cash,1_000_000);assert.equal(loanOwed(loan),before+150_000-1_000_000);assert.equal(loan.arrears,arrears+150_000-1_000_000);assert.equal(-sumLedger(state,'interest')-sumLedger(state,'loan-repayment'),1_000_000);assert.equal(loan.interestDue,0);
  // A good month clears the arrears: the normal contract continues, grade C for a year.
  loan=month(state,20_000_000)!;assert.deepEqual([loan.rescue,loan.arrears,loan.missedInRow,loan.interestDue],[false,0,0,0]);assert.deepEqual(creditRating(state),{grade:'C',reason:'missed'});
  assert.ok(loan.balance<30_000_000);assert.equal(reconcileCash(state),state.company.cash);
  loan=month(state)!;assert.equal(loan.monthsPaid,1);assert.equal(loan.missedInRow,0);
  for(let i=0;i<12;i++)month(state,2_000_000);assert.deepEqual(creditRating(state),{grade:'A',reason:'on-time'});
  assert.doesNotThrow(()=>deserialize(serialize(state)));
});

test('a line that never earns: the debt stops at 1.5 times the loan, trains keep running, nothing is seized',()=>{
  const state=idleDebtor();for(let i=0;i<300;i++)month(state);
  const loan=state.company.bank.loans[0]!;assert.equal(loanOwed(loan),45_000_000);assert.equal(loan.balance,30_000_000);assert.equal(loan.rescue,true);
  assert.equal(state.company.cash,0);assert.equal(state.stations.length,0);assert.doesNotThrow(()=>deserialize(serialize(state)));
  // Catching up is always possible: paying what is overdue ends the rescue plan.
  postIncome(state,'passenger',50_000_000,'train:1','Fares');repayLoanEarly(state,loan.id,loan.arrears);
  const after=state.company.bank.loans[0]!;assert.deepEqual([after.rescue,after.arrears,after.missedInRow],[false,0,0]);assert.equal(bankApplicant(state).blocked,null);
});

test('a missed month with enough for the regular instalment keeps the contract on time',()=>{
  const state=idleDebtor(),instalment=state.company.bank.loans[0]!.instalment;month(state);
  let loan=month(state,instalment+5)!;assert.deepEqual([loan.missedInRow,loan.monthsPaid,loan.arrears],[0,1,instalment]);
  loan=month(state,2*instalment)!;assert.deepEqual([loan.missedInRow,loan.monthsPaid,loan.arrears],[0,2,0]);
});

test('early repayment: exact payoff amount, a minimum for parts, the instalment stays and the term shortens',()=>{
  const state=idleDebtor(30_000_000,40_000_000),loan=state.company.bank.loans[0]!,game=gameWithCash(state,state.company.cash);
  assert.equal(loanMonthsLeft(loan),36);
  assert.deepEqual(game.dispatch({type:'repayLoan',loanId:loan.id,amount:500_000}),{ok:false,reason:'Repayment is below the minimum'});
  assert.deepEqual(game.dispatch({type:'repayLoan',loanId:loan.id,amount:30_000_001}),{ok:false,reason:'Invalid repayment amount'});
  assert.deepEqual(game.dispatch({type:'repayLoan',loanId:'loan:999',amount:1_000_000}),{ok:false,reason:'Unknown loan: loan:999'});
  const sequence=game.game.snapshot().operations.lastCommandSequence+1,part={type:'repayLoan' as const,loanId:loan.id,amount:10_000_000};
  assert.equal(game.game.dispatch({sequence,command:part}).ok,true);assert.equal(game.game.dispatch({sequence,command:part}).ok,false,'a replay pays once');
  const partly=game.game.snapshot().company.bank.loans[0]!;assert.deepEqual([partly.balance,partly.instalment],[20_000_000,loan.instalment]);assert.equal(loanMonthsLeft(partly),24);
  assert.equal(game.game.snapshot().company.cash,30_000_000);
  assert.equal(game.dispatch({type:'repayLoan',loanId:loan.id,amount:loanOwed(partly)}).ok,true);
  const done=game.game.snapshot();assert.equal(done.company.bank.loans.length,0);assert.equal(done.company.bank.loansRepaid,1);assert.equal(done.company.cash,10_000_000);assert.equal(reconcileCash(done),done.company.cash);
  assert.equal(creditRating(done).grade,'A');
  // Not more than the cash at hand.
  const broke=idleDebtor(),brokeGame=gameWithCash(broke,0);assert.deepEqual(brokeGame.dispatch({type:'repayLoan',loanId:broke.company.bank.loans[0]!.id,amount:1_000_000}),{ok:false,reason:'Insufficient funds'});
});

test('the credit line grows with the railway, never falls below the floor, and costs interest only while used',()=>{
  const state=createNorwayGameState();assert.equal(creditLineLimit(state),2_500_000);assert.equal(financeStatus(state).overdraftLimit,2_500_000);
  state.tick=4*MONTH;state.operations.monthlyAccounts=[1,2,3].map(index=>({month:index,revenue:9_000_000,operatingCost:1_500_000,capitalCost:0}));
  assert.equal(creditLineLimit(state),7_500_000);
  state.operations.monthlyAccounts=[{month:3,revenue:400_000_000,operatingCost:0,capitalCost:0}];assert.equal(creditLineLimit(state),25_000_000,'capped');
  state.operations.monthlyAccounts=[{month:3,revenue:0,operatingCost:9_000_000,capitalCost:0}];assert.equal(creditLineLimit(state),2_500_000,'a loss never closes the line');
  // Interest: 4 % base plus 4 points a year on the used amount, charged by the day.
  const used=createNorwayGameState();used.company.cash=0;used.company.openingCash=0;used.tick=DAY;advanceBank(used);assert.equal(used.company.ledger.length,0);
  postOperatingCost(used,1_800_000,'company:1','Upkeep');advanceBank(used);
  assert.deepEqual(used.company.ledger.at(-1),{id:used.company.ledger.at(-1)!.id,tick:DAY,category:'interest',amount:-400,entityId:'company:1',description:'Credit line interest'});
  // At the limit nothing more is posted: costs beyond the line are waived as before.
  postOperatingCost(used,5_000_000,'company:1','Upkeep');assert.equal(used.company.cash,-2_500_000);const entries=used.company.ledger.length;advanceBank(used);assert.equal(used.company.ledger.length,entries);
  assert.equal(reconcileCash(used),used.company.cash);assert.equal(companyReport(used).interestCost,400);
});

test('schema 13 saves gain an empty bank: no loans, the neutral grade, the same credit line',()=>{
  const state=createNorwayGameState();state.company.cash-=900;state.company.openingCash-=900;
  const old=withoutSchema19(JSON.parse(serialize(state)));delete old.state.company.bank;delete old.state.operations.network;delete old.state.operations.lineStats;delete old.state.operations.stationStats;delete old.state.operations.advice;old.schemaVersion=13;old.gameVersion='0.13.0';const json=JSON.stringify(old),loaded=deserialize(json);
  assert.deepEqual(loaded,migratedTo19(state));assert.equal(JSON.stringify(old),json);assert.deepEqual(loaded.company.bank,{loans:[],loansRepaid:0,lastMissedMonth:null,onTimeStreak:0,founderLoanUsed:false});
  assert.equal(creditRating(loaded).grade,'B');assert.equal(financeStatus(loaded).overdraftLimit,2_500_000);
  // Schema 13 itself still refuses the new ledger categories and a bank record.
  const withBank=withoutSchema19(JSON.parse(serialize(state)));withBank.schemaVersion=13;withBank.gameVersion='0.13.0';assert.throws(()=>deserialize(JSON.stringify(withBank)));
});

test('strict validation rejects loans that do not add up',()=>{
  const broken=(edit:(loan:Loan,doc:{state:GameState})=>void)=>{const doc=JSON.parse(serialize(idleDebtor()));edit(doc.state.company.bank.loans[0],doc);return JSON.stringify(doc);};
  assert.doesNotThrow(()=>deserialize(broken(()=>{})));
  assert.throws(()=>deserialize(broken(loan=>{loan.principal+=100;})),/pay-out receipt/);
  assert.throws(()=>deserialize(broken(loan=>{loan.balance=loan.principal+1;})),/Invalid loan balance/);
  assert.throws(()=>deserialize(broken(loan=>{loan.arrears=loan.balance+1;})),/Invalid loan balance/);
  assert.throws(()=>deserialize(broken(loan=>{loan.interestDue=loan.principal;})),/Invalid loan balance/);
  assert.throws(()=>deserialize(broken(loan=>{loan.stationIds=['station:999'];})),/Dangling/);
  assert.throws(()=>deserialize(broken(loan=>{loan.kind='founder';})),/founder/);
  assert.throws(()=>deserialize(broken((loan,doc)=>{doc.state.company.bank.loans.push({...loan});})),/Duplicate ID/);
  assert.throws(()=>deserialize(broken(loan=>{(loan as unknown as Record<string,unknown>).note='x';})));
  assert.throws(()=>deserialize(broken((_,doc)=>{doc.state.company.bank.lastMissedMonth=5;})),/Invalid bank record/);
  assert.throws(()=>deserialize(broken((loan,doc)=>{doc.state.company.bank.loans=Array.from({length:17},()=>loan);})),/loan limit/);
});

test('the founder loan is soft: a year without instalments, 2 %, five years',()=>{
  const state=createNorwayGameState();state.company.cash=0;state.company.openingCash=0;
  const loanTerms=founderLoanTerms(state,50_000_000);assert.deepEqual([loanTerms.rateBp,loanTerms.termMonths,loanTerms.graceMonths,loanTerms.instalment],[200,60,12,876_400]);
  drawLoan(state,loanTerms);state.company.bank.founderLoanUsed=true;
  for(let i=0;i<11;i++)month(state);assert.deepEqual([state.company.bank.loans[0]!.missedInRow,loanOwed(state.company.bank.loans[0]!),state.company.cash],[0,50_000_000,50_000_000]);
  month(state);assert.equal(state.company.bank.loans[0]!.monthsPaid,1);assert.equal(bankApplicant(state).projectLoans,0,'it does not use up a project loan');
});

test('with the 60-day year the bank still counts in 30-day periods: same terms, same instalment, same dates',()=>{
  const short=chooseCalendar(createNorwayGameState(),60),long=createNorwayGameState();
  for(const state of [short,long]){state.company.cash=25_000_000;state.company.openingCash=25_000_000;}
  assert.deepEqual(bankApplicant(short),bankApplicant(long));assert.deepEqual(evaluateLoan(firstLine,bankApplicant(short),{amount:52_800_000,termMonths:36},terms),evaluateLoan(firstLine,bankApplicant(long),{amount:52_800_000,termMonths:36},terms));
  // 90 days of the same daily business give the same profit per period in both calendars.
  for(const [state,days] of [[short,5],[long,30]] as const){state.tick=120*DAY;state.operations.monthlyAccounts=Array.from({length:120/days},(_,month)=>({month,revenue:days*100_000,operatingCost:days*20_000,capitalCost:0}));}
  assert.equal(bankApplicant(short).monthlyProfit,2_400_000);assert.equal(bankApplicant(long).monthlyProfit,2_400_000);assert.equal(creditLineLimit(short),creditLineLimit(long));
  for(const state of [short,long]){state.tick=5*DAY;drawLoan(state,{kind:'project',amount:30_000_000,rateBp:600,termMonths:36,instalment:912_700,graceMonths:1,stationIds:[]});}
  assert.equal(short.company.bank.loans[0]!.firstDueMonth,2);
  // No instalment at the short calendar's month ends, one every 30 days.
  for(let day=10;day<=120;day+=5){short.tick=day*DAY;advanceBank(short);assert.equal(short.company.bank.loans[0]!.monthsPaid,day>=120?3:day>=90?2:day>=60?1:0,`day ${day}`);}
  for(let day=30;day<=120;day+=30){long.tick=day*DAY;advanceBank(long);}
  assert.deepEqual(short.company.bank,long.company.bank);assert.equal(short.company.cash,long.company.cash);assert.doesNotThrow(()=>deserialize(serialize(short)));
});

test('Rhine and Tyne: the same rules with their own fares; both openings can be financed in part',t=>{
  for(const region of ['rhine','tyne'] as const){
    const world=plannedOpening(region),state=world.game.snapshot(),figures=world.figures(),summary=planSummary(figures),applicant=bankApplicant(state),regional=bankTerms(state.campaignId);
    const request=defaultLoanRequest(summary,applicant,regional),decision=evaluateLoan(summary,applicant,request,regional);
    t.diagnostic(`${region}: cost ${figures.projectCost/100}, forecast ${figures.monthlyProfit/100}, payback ${figures.paybackMonths}, asked ${request.amount/100}, ${decision.kind}${decision.kind==='rejected'?` (${decision.reason})`:` ${decision.offer.amount/100} over ${decision.offer.termMonths} at ${decision.offer.instalment/100}`}, at most ${decision.limits.max[60]!/100}`);
    assert.equal(decision.limits.needed,0,'the normal start pays the opening from cash');assert.equal(request.amount,decision.limits.byOwnShare);
    // The bank's usual 70 % is more than these lines carry: it answers with the amount their income covers.
    assert.equal(decision.kind,'counter');assert.ok(decision.kind==='counter'&&decision.change==='amount'&&decision.offer.amount===decision.limits.max[decision.offer.termMonths]);
    assert.ok(decision.kind==='counter'&&decision.offer.coverage>=regional.coverage);assert.equal(regional.bankStartCash,null);
  }
  assert.equal(bankTerms(europeCampaigns.rhine.id).creditLine.floor,2_500_000);assert.equal(bankApplicant(createInitialState(europeCampaigns.tyne)).rateBp,600);
});

test('a tunnel the player drew: the bank refuses it for the low-cash company and points to the ground route in the list',()=>{
  const {world,game,context}=lowCash(),sketch=shiftedSketch(world,-250),planned=planLikeInterface(world,sketch),structure=planned.alternatives.find(item=>item.basis!.kind!=='ground');
  if(!structure)return;
  const state=game.snapshot(),applicant=bankApplicant(state),summaryOf=(choice:typeof structure)=>planSummary(planFigures(state,world.plan(choice),context)),plan=summaryOf(structure);
  const decision=evaluateLoan(plan,applicant,defaultLoanRequest(plan,applicant,terms),terms),ground=groundSwitch(structure,planned.alternatives)!;
  assert.ok(ground);assert.equal(decision.kind,'rejected');
  const hinted=withRouteHint(decision,[{id:ground.id,plan:summaryOf(ground),structure:structure.basis!.kind as 'tunnel'}],applicant,terms);
  assert.ok(hinted.kind==='rejected'&&hinted.hint.kind==='route'&&hinted.hint.id===ground.id&&!hinted.hint.affordable);
});
