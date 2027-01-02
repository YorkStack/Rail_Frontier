import {planSummary} from '../application/bank.js';
import {planFigures,type PlanBuild,type PlanFigures,type PurchasePlan} from '../application/bank-plan.js';
import type {CommandContext} from '../application/commands.js';
import type {CommandResult,GameCommand} from '../application/ports.js';
import {bankTerms} from '../content/bank.js';
import {vehicleDefinition} from '../content/vehicles.js';
import type {GameState,Id,Loan} from '../domain/model.js';
import {number,translate,translateSource} from '../i18n/index.js';
import {bankApplicant,creditLineRateBp,creditRating,defaultLoanRequest,evaluateLoan,loanMonthsLeft,loanOwed,nextInstalment,repaymentSchedule,withRouteHint,type LoanDecision,type LoanOffer,type LoanRequest} from '../simulation/bank.js';
import {PERIOD_TICKS,bankPeriod} from '../simulation/bank-credit-line.js';
import {ECONOMY_INTERVAL_TICKS} from '../simulation/clock.js';
import {financeStatus} from '../simulation/finance.js';
import {starterAidStatus} from '../simulation/starter-aid.js';
import {bankNotices,bankSnapshot,type BankSnapshot} from './bank-notices.js';
import {adviceForStations,type Opportunity} from '../simulation/advisor.js';
import {disclosure,opportunityText,type AdvisorWords} from './bank-advisor-text.js';
import type {QuickServiceOffer} from './quick-service.js';
import './bank.css';

/** What the bank's interface needs from the shell. The shell keeps owning the tools, the state and the camera. */
export interface BankFlowHost {
  state():Readonly<GameState>;session():object;
  dispatch(command:GameCommand):CommandResult;
  toast(message:string):void;money(amount:number):string;
  bankContext():CommandContext;
  /** The build command of the line in the track tool when it is finished and certified, whatever it costs. */
  trackPlan():PlanBuild|null;
  /** The ground route of the planner's list when the selected route carries an avoidable tunnel or bridge. */
  groundRoute():{id:string;build:PlanBuild;structure:'tunnel'|'bridge'|'mixed'|null}|null;
  chooseRoute(id:string):void;
  trackBuilt(cost:number):void;
  stationName(id:string):string;
  refreshCash():void;refreshTools():void;
  /** The train the office card offers right now, and a way to start it with another purchase step. */
  trainOffer():QuickServiceOffer|null;
  /** The adviser's own monthly figure for the offered train, when the offer came from its advice. */
  advisedProfit?():number|null;
  startService(offer:QuickServiceOffer,dispatch:(command:GameCommand)=>CommandResult):boolean;
  /** The adviser's current list; the bank quotes its view of the planned line. */
  advice():readonly Opportunity[];
}

const el=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!;
const put=(node:Element,text:string)=>{if(node.textContent!==text)node.textContent=text;};
const show=(node:HTMLElement,visible:boolean)=>{if(node.hidden===visible)node.hidden=!visible;};
function make<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},...children:(Node|string)[]):HTMLElementTagNameMap[K] {
  const node=document.createElement(tag);for(const [name,value] of Object.entries(attributes))node.setAttribute(name,value);node.append(...children);return node;
}

type Priced={ok:true;figures:PlanFigures}|{ok:false;reason:string};
interface Application {kind:'track'|'train';key:string;plan:PurchasePlan;figures:PlanFigures;request:LoanRequest|null;offer:QuickServiceOffer|null}

export function createBankFlow(host:BankFlowHost) {
  const t=translate,money=(amount:number)=>host.money(amount);
  /** The bank stays out of the guided introduction entirely. */
  const open=()=>host.state().learning?.status!=='active';
  // With the 360-day year an instalment period is a calendar month; with the short year the texts say "every 30 days".
  const monthly=()=>host.state().daysPerYear===360,per=()=>t(monthly()?'bank.per.month':'bank.per.days');
  const rateText=(rateBp:number)=>monthly()?t('bank.fact.rate.value',{rate:`${number(rateBp/100,{maximumFractionDigits:2})} %`}):t('bank.fact.rate.days',{rate:`${number(rateBp/1200,{maximumFractionDigits:2})} %`});
  const months=(count:number)=>t(monthly()?'bank.term.months':'bank.term.periods',{count});
  const payback=(count:number)=>monthly()?count>36?t('bank.payback.years',{years:Math.round(count/12)}):t('bank.payback',{count}):t('bank.term.days',{count:count*30});
  /** The words the adviser shares with the bank, so both speak of the same period. */
  const words=():AdvisorWords=>({per:per(),term:payback});
  const lineName=(ids:readonly Id<'station'>[])=>ids.length>=2?ids.map(id=>host.stationName(id)).join(' ↔ '):'';

  // ---- pricing a plan, once per plan ------------------------------------------------------------
  const cache=new Map<string,Priced>();
  function price(key:string,plan:PurchasePlan):Priced {
    const known=cache.get(key);if(known)return known;
    let result:Priced;try{result={ok:true,figures:planFigures(host.state(),plan,host.bankContext())};}catch(error){result={ok:false,reason:error instanceof Error?error.message:String(error)};}
    if(cache.size>24)cache.clear();cache.set(key,result);return result;
  }
  const buildKey=(build:PlanBuild)=>{const curves=build.type==='buildAlignment'?build.curves:[build.curve],a=curves[0]!.p0,b=curves.at(-1)!.p3;return `track|${build.expectedRevision}|${build.quotedCost}|${build.trackClassId}|${curves.length}|${a.x.toFixed(1)},${a.z.toFixed(1)}|${b.x.toFixed(1)},${b.z.toFixed(1)}|${host.state().stations.length}`;};
  const trainPlan=(offer:QuickServiceOffer):PurchasePlan=>({build:null,train:{locomotiveId:offer.locomotiveId,vehicleIds:Array<string>(offer.wagonCount).fill(offer.wagonId),stationId:offer.from,stops:[offer.from,offer.to]}});
  const trainKey=(offer:QuickServiceOffer)=>{const state=host.state();return `train|${state.railway.revision}|${offer.from}|${offer.to}|${offer.locomotiveId}|${offer.wagonId}|${offer.wagonCount}|${state.trains.length}|${state.routes.length}`;};
  function trackApplication():Application|null {
    const build=host.trackPlan();if(!build)return null;const key=buildKey(build),plan={build,train:null},priced=price(key,plan);
    return priced.ok?{kind:'track',key,plan,figures:priced.figures,request:null,offer:null}:null;
  }
  function trainApplication():Application|null {
    const offer=host.trainOffer();if(!offer||offer.trainId||offer.blocked&&offer.blocked.reason!=='cash')return null;
    const key=trainKey(offer),plan=trainPlan(offer),priced=price(key,plan);
    return priced.ok?{kind:'train',key,plan,figures:priced.figures,request:null,offer}:null;
  }
  function decide(application:Application):LoanDecision {
    const state=host.state(),terms=bankTerms(state.campaignId),summary=planSummary(application.figures),applicant=bankApplicant(state);
    const decision=evaluateLoan(summary,applicant,application.request??defaultLoanRequest(summary,applicant,terms),terms);
    if(decision.kind!=='rejected'||application.kind!=='track')return decision;
    const ground=host.groundRoute(),priced=ground?price(buildKey(ground.build),{build:ground.build,train:null}):null;
    return ground&&priced?.ok?withRouteHint(decision,[{id:ground.id,plan:planSummary(priced.figures),structure:ground.structure}],applicant,terms):decision;
  }

  // ---- forecast beside the price ------------------------------------------------------------------
  const forecastText=(figures:PlanFigures):string=>{
    if(figures.goods){const values={amount:money(Math.abs(figures.monthlyProfit)),per:per(),cargo:t(`advisor.cargo.${figures.goods.cargo}`),units:figures.goods.unitsPerMonth};
      return figures.monthlyProfit<=0?t('bank.forecast.goods.loss',values):(figures.paybackMonths??Infinity)>600?t('bank.forecast.goods.slow',values):t('bank.forecast.goods',{...values,term:monthly()&&figures.paybackMonths!>36?t('bank.term.years',{count:Math.round(figures.paybackMonths!/12)}):monthly()?t('bank.payback',{count:figures.paybackMonths!}):t('bank.term.days',{count:figures.paybackMonths!*30})});}
    if(!figures.forecast)return t('bank.forecast.none',{amount:money(figures.monthlyCost),per:per()});
    if(figures.monthlyProfit<=0)return t('bank.forecast.loss',{amount:money(-figures.monthlyProfit),per:per()});
    const payback=figures.paybackMonths!,amount=money(figures.monthlyProfit);
    return payback>600?t('bank.forecast.slow',{amount,per:per()}):payback>36&&monthly()?t('bank.forecast.years',{amount,per:per(),years:Math.round(payback/12)}):t('bank.forecast',{amount,per:per(),term:monthly()?t('bank.payback',{count:payback}):t('bank.term.days',{count:payback*30})});
  };
  const forecastNote=(figures:PlanFigures)=>figures.consist?t('bank.forecast.note',{train:translateSource(vehicleDefinition(figures.consist.locomotiveId)?.name??''),count:figures.consist.vehicleIds.length}):'';
  const routeForecast=make('p',{id:'route-forecast','data-no-translate':'',hidden:''});el('#planner .route-purchase-bar .quote-grid').after(routeForecast);
  const quickForecast=make('p',{id:'quick-service-forecast','data-no-translate':'',hidden:''});
  const askTrack=make('button',{id:'ask-bank',type:'button',class:'bank-ask','data-no-translate':'',hidden:''});el('#commit-track').after(askTrack);
  const askTrain=make('button',{id:'ask-bank-train',type:'button',class:'bank-ask','data-no-translate':'',hidden:''});
  function mountQuick():void {if(quickForecast.isConnected)return;const price=document.querySelector('#quick-service-price'),action=document.querySelector('#quick-service-action');if(!price||!action)return;price.after(quickForecast);action.after(askTrain);}
  /** True when the open tool's purchase is short of cash and the bank would lend: the founder loan then stays in reserve. */
  const lends=new Map<string,boolean>();
  function renderAsk():void {
    mountQuick();
    const state=host.state(),plannerOpen=!el('#planner').hidden,track=plannerOpen?trackApplication():null;
    show(routeForecast,track!==null);if(track){put(routeForecast,forecastText(track.figures));routeForecast.title=forecastNote(track.figures);routeForecast.classList.toggle('weak',track.figures.monthlyProfit<=0);}
    const trackShort=track!==null&&state.company.cash<track.figures.buildCost,trackDecision=track&&open()&&trackShort?decide(track):null;
    lends.set('track',trackDecision!==null&&trackDecision.kind!=='rejected');
    show(askTrack,track!==null&&open());
    if(track&&open()){put(askTrack,t(trackShort?'bank.ask.build':'bank.ask'));askTrack.classList.toggle('gold',trackShort);}
    const officeOpen=!el('#operations-panel').hidden,offer=officeOpen?host.trainOffer():null,train=offer?trainApplication():null;
    show(quickForecast,train!==null&&quickForecast.isConnected);
    if(train) {
      // A second train on a single track: the adviser's cautious figure is the one to count on, and the card says what the larger one means.
      const told=host.advisedProfit?.()??null,cautious=told!==null&&told<train.figures.monthlyProfit;
      // A train that is full earns the same on a short line as on a long one: fewer trips, dearer tickets. Said, so that three equal figures are not taken for a broken forecast.
      const left=Math.round(train.figures.forecast?.dailyLeftBehind??0),full=train.figures.monthlyProfit>0&&left>=1?' '+t('bank.forecast.full',{left}):'';
      const said=cautious?t('bank.forecast.shared',{amount:money(told),alone:money(train.figures.monthlyProfit),per:per()}):forecastText(train.figures);
      put(quickForecast,said+(full&&!/[.!?]$/.test(said)?'.':'')+full);quickForecast.classList.toggle('weak',train.figures.monthlyProfit<=0);
    }
    const trainShort=train!==null&&offer?.blocked?.reason==='cash',trainDecision=train&&open()&&trainShort?decide(train):null;
    lends.set('office',trainDecision!==null&&trainDecision.kind!=='rejected');
    show(askTrain,trainShort&&open());if(trainShort&&open()){put(askTrain,t('bank.ask.train'));askTrain.classList.add('gold');}
  }

  // ---- the bank's answer ----------------------------------------------------------------------------
  const card=make('dialog',{id:'bank-card','aria-labelledby':'bank-card-title','data-no-translate':''},
    make('p',{class:'bank-eyebrow'}),make('h2',{id:'bank-card-title'}),make('p',{id:'bank-verdict',role:'status'}),
    make('dl',{id:'bank-facts'}),
    make('div',{id:'bank-controls'},make('div',{id:'bank-terms',role:'group'}),make('div',{id:'bank-amount',role:'group'},make('button',{type:'button',id:'bank-less'},'−'),make('output',{id:'bank-amount-value'}),make('button',{type:'button',id:'bank-more'},'+'))),
    make('p',{id:'bank-safety'}),
    make('details',{id:'bank-why'},make('summary'),make('ul',{id:'bank-rules'}),make('table',{id:'bank-schedule'})),
    make('p',{id:'bank-status',role:'alert'}),
    make('div',{class:'bank-actions'},make('button',{type:'button',id:'bank-accept',class:'gold'}),make('button',{type:'button',id:'bank-second'}),make('button',{type:'button',id:'bank-close'})));
  el('#app').append(card);
  let application:Application|null=null,shown:LoanDecision|null=null;
  const fact=(label:string,value:string)=>{const row=make('div');row.append(make('dt',{},label),make('dd',{},value));return row;};
  const facts=(offer:LoanOffer,application:Application)=>{const own=application.figures.projectCost-offer.amount;
    return [fact(t('bank.fact.amount'),money(offer.amount)),fact(t(monthly()?'bank.fact.instalment.month':'bank.fact.instalment.days'),money(offer.instalment)),fact(t('bank.fact.term'),months(offer.termMonths)),fact(t('bank.fact.rate'),rateText(offer.rateBp)),fact(t('bank.fact.interest'),money(offer.totalInterest)),fact(t('bank.fact.own'),money(Math.max(0,own)))];};
  const hintText=(decision:Extract<LoanDecision,{kind:'rejected'}>):string=>{const hint=decision.hint;
    if(hint.kind==='route')return t(`bank.hint.route.${hint.structure??'mixed'}.${hint.affordable?'own':'loan'}`,{cost:money(hint.cost)});
    if(hint.kind==='own-money')return t('bank.hint.own-money',{amount:money(hint.required),missing:money(hint.missing)});
    return t(`bank.hint.${hint.kind}`);};
  const reasonText=(decision:Extract<LoanDecision,{kind:'rejected'}>,figures:PlanFigures):string=>{
    const most=Math.max(...Object.values(decision.limits.max)),values={cost:money(figures.projectCost),income:money(Math.max(0,figures.monthlyProfit)),most:money(most),loss:money(Math.max(0,-figures.monthlyProfit)),upkeep:money(figures.monthlyCost),per:per()};
    return t(decision.reason==='income'?figures.monthlyProfit<=0?'bank.reject.income.loss':most>0?'bank.reject.income.some':'bank.reject.income':`bank.reject.${decision.reason}`,values);};
  function renderCard():void {
    if(!card.open||!application)return;
    // The plan must still be the one in the open tool; otherwise the answer would be about something else.
    const current=application.kind==='track'?trackApplication():trainApplication();
    if(!current||!open()){closeCard();return;}
    // The same train between the same stations is still the same question when the railway changed underneath it:
    // a level crossing is built by itself a moment after a line. The card stays and takes the new figures.
    if(current.key!==application.key){if(application.kind!=='train'||JSON.stringify(current.plan)!==JSON.stringify(application.plan)){closeCard();return;}application={...current,request:application.request};}
    const state=host.state(),terms=bankTerms(state.campaignId),decision=decide(application),figures=application.figures,rating=creditRating(state);shown=decision;
    card.dataset.kind=decision.kind;
    put(card.querySelector('.bank-eyebrow')!,t('bank.card.eyebrow',{grade:t(`bank.grade.${rating.grade}`)}));
    put(el('#bank-card-title'),application.kind==='track'?figures.stationIds.length?t('bank.card.title.line',{line:lineName(figures.stationIds)}):t('bank.card.title.track'):t('bank.card.title.train',{line:lineName(figures.stationIds)}));
    const accept=el<HTMLButtonElement>('#bank-accept'),second=el<HTMLButtonElement>('#bank-second'),close=el<HTMLButtonElement>('#bank-close');
    const lending=decision.kind!=='rejected';show(el('#bank-facts'),lending);show(el('#bank-controls'),lending);show(el('#bank-safety'),lending);show(el('#bank-why'),true);
    const rules=el('#bank-rules'),limits=decision.limits,longest=limits.terms.at(-1)!;put(el('#bank-why summary'),t('bank.why'));
    rules.replaceChildren(...[
      t('bank.rule.forecast',{income:money(figures.monthlyProfit),per:per(),note:forecastNote(figures)}),
      t('bank.rule.coverage',{income:money(Math.max(0,limits.income)),per:per(),instalment:money(limits.maxInstalment)}),
      t('bank.rule.own',{share:Math.round(terms.ownShare*100),most:money(limits.byOwnShare),cost:money(figures.projectCost)}),
      t('bank.rule.reserve',{reserve:money(limits.reserve)}),
      t('bank.rule.value',{most:money(limits.byValue)}),
      t('bank.rule.longest',{term:months(longest),most:money(limits.max[longest]!)}),
      t('bank.rule.growth')
    ].map(text=>make('li',{},text)));
    const tip=application.kind==='track'?adviceForStations(host.advice(),state,figures.stationIds):null;if(tip)rules.prepend(make('li',{class:'bank-advice'},t('bank.rule.advisor',{reason:opportunityText(tip,money,words())})));
    const schedule=el('#bank-schedule');show(schedule,lending);
    if(decision.kind==='rejected') {
      put(el('#bank-verdict'),`${reasonText(decision,figures)} ${hintText(decision)}`);
      const route=decision.hint.kind==='route'?decision.hint:null,aid=starterAidStatus(state);
      show(accept,route!==null||aid.available);
      if(route){put(accept,t('bank.action.route'));accept.dataset.action='route';show(second,false);}
      else if(aid.available){put(accept,t('bank.founder.action',{amount:money(aid.amount)}));accept.dataset.action='founder';show(second,false);}
      put(close,t('bank.action.close'));put(el('#bank-status'),aid.available&&!route?t('bank.founder.offer',{amount:money(aid.amount)}):'');return;
    }
    const offer=decision.offer;
    put(el('#bank-verdict'),decision.kind==='offer'?t('bank.verdict.offer',{amount:money(offer.amount),count:offer.months,instalment:money(offer.instalment),per:per()}):
      decision.change==='term'?t('bank.verdict.counter.term',{count:decision.requested.termMonths,longer:offer.termMonths,instalment:money(offer.instalment),per:per()}):
      offer.amount>decision.requested.amount?t('bank.verdict.counter.raised',{amount:money(offer.amount)}):t('bank.verdict.counter.amount',{amount:money(offer.amount),count:offer.termMonths}));
    el('#bank-facts').replaceChildren(...facts(offer,application));
    put(el('#bank-safety'),t('bank.safety',{income:money(offer.income),per:per(),rest:money(offer.rest)})+(application.kind==='track'&&figures.trainCost>0?' '+t('bank.safety.train',{amount:money(figures.trainCost)}):''));
    const termBox=el('#bank-terms');termBox.setAttribute('aria-label',t('bank.fact.term'));
    termBox.replaceChildren(...limits.terms.map(term=>{const button=make('button',{type:'button','aria-pressed':String(term===offer.termMonths)},months(term));button.disabled=limits.max[term]!<Math.max(limits.needed,terms.minLoan);button.onclick=()=>{application!.request={amount:offer.amount,termMonths:term};renderCard();el('#bank-terms button[aria-pressed=true]')?.focus();};return button;}));
    const step=10*terms.loanStep,least=Math.max(limits.needed,terms.minLoan),most=limits.max[offer.termMonths]!;
    const less=el<HTMLButtonElement>('#bank-less'),more=el<HTMLButtonElement>('#bank-more');less.disabled=offer.amount<=least;more.disabled=offer.amount>=most;
    less.setAttribute('aria-label',t('bank.amount.less'));more.setAttribute('aria-label',t('bank.amount.more'));el('#bank-amount').setAttribute('aria-label',t('bank.fact.amount'));
    put(el('#bank-amount-value'),money(offer.amount));
    less.onclick=()=>{application!.request={amount:Math.max(least,offer.amount-step),termMonths:offer.termMonths};renderCard();};
    more.onclick=()=>{application!.request={amount:Math.min(most,offer.amount+step),termMonths:offer.termMonths};renderCard();};
    const rows=repaymentSchedule(offer.amount,offer.rateBp,offer.instalment),picked=rows.length>5?[...rows.slice(0,3),null,rows.at(-1)!]:rows;
    schedule.replaceChildren(make('caption',{},t('bank.schedule')),make('thead',{},make('tr',{},...['bank.schedule.month','bank.schedule.payment','bank.schedule.interest','bank.schedule.rest'].map(key=>make('th',{scope:'col'},t(key))))),
      make('tbody',{},...picked.map(row=>row?make('tr',{},make('th',{scope:'row'},String(row.month)),make('td',{},money(row.payment)),make('td',{},money(row.interest)),make('td',{},money(row.balance))):make('tr',{class:'gap'},make('td',{colspan:'4'},'…')))));
    show(accept,true);accept.dataset.action='accept';put(accept,t(`bank.action.${decision.kind==='counter'?'counter':'accept'}${application.kind==='track'?'':'.train'}`));show(second,false);put(close,t('bank.action.cancel'));
  }
  function closeCard():void {application=null;shown=null;if(card.open)card.close();}
  function ask(next:Application|null):void {
    if(!next||!open())return;application=next;put(el('#bank-status'),'');el<HTMLDetailsElement>('#bank-why').open=false;
    if(!card.open)card.showModal();renderCard();
    (card.querySelector<HTMLButtonElement>('#bank-accept:not([hidden])')??el('#bank-close')).focus();
  }
  askTrack.onclick=()=>ask(trackApplication());askTrain.onclick=()=>ask(trainApplication());
  el('#bank-close').onclick=()=>closeCard();card.addEventListener('close',()=>{application=null;shown=null;});
  el<HTMLButtonElement>('#bank-accept').onclick=()=>{
    const current=application,decision=shown,action=el('#bank-accept').dataset.action;if(!current||!decision)return;
    if(action==='route'&&decision.kind==='rejected'&&decision.hint.kind==='route'){const id=decision.hint.id;closeCard();host.chooseRoute(id);sync();return;}
    if(action==='founder'){const amount=starterAidStatus(host.state()).amount,result=host.dispatch({type:'claimStarterAid'});closeCard();host.toast(result.ok?t('bank.founder.claimed',{amount:money(amount)}):translateSource(result.reason));host.refreshTools();sync();return;}
    if(decision.kind==='rejected')return;
    const offer=decision.offer,command:GameCommand={type:'acceptLoan',plan:current.plan,amount:offer.amount,termMonths:offer.termMonths,expectedInstalment:offer.instalment};
    const said=t('bank.signed',{amount:money(offer.amount),count:offer.months,instalment:money(offer.instalment),per:per()});
    if(current.kind==='train'&&current.offer) {
      // The office starts the service as usual; only its purchase step is paid by the loan.
      let failure='';const started=host.startService({...current.offer,kind:'ready',blocked:null},step=>{if(step.type!=='purchaseTrain')return host.dispatch(step);const result=host.dispatch(command);if(!result.ok)failure=result.reason;return result;});
      if(!started&&failure){put(el('#bank-status'),t('bank.changed'));cache.clear();renderCard();return;}
      closeCard();if(started)host.toast(said);sync();return;
    }
    const result=host.dispatch(command);
    if(!result.ok){put(el('#bank-status'),result.reason==='The bank offer has changed'?t('bank.changed'):translateSource(result.reason));cache.clear();renderCard();return;}
    const cost=current.figures.buildCost,train=current.figures.trainCost;closeCard();host.trackBuilt(cost);host.toast(train>0?`${said} ${t('bank.signed.train',{amount:money(train)})}`:said);host.refreshTools();sync();
  };

  // ---- running loans in the office -------------------------------------------------------------------
  const office=make('div',{id:'bank-office',class:'office-section','data-no-translate':''},make('p',{class:'office-heading'}),make('p',{id:'bank-rating'}),make('p',{id:'bank-line'}),make('div',{id:'bank-loans'}),make('p',{id:'bank-month'}),
    disclosure('bank-help',make('p')));
  el('#company-report').closest('.office-section')!.before(office);
  let repayFor:Id<'loan'>|null=null,officeKey='';
  const loanTitle=(loan:Loan)=>loan.kind==='founder'?t('bank.loan.founder'):loan.stationIds.length>=2?lineName(loan.stationIds):t('bank.loan.plain');
  function renderOffice():void {
    if(el('#operations-panel').hidden)return;
    const state=host.state(),bank=state.company.bank,terms=bankTerms(state.campaignId);show(office,open());if(!open())return;
    const rating=creditRating(state),finance=financeStatus(state),monthStart=bankPeriod(state.tick),daysTo=(month:number)=>Math.max(1,Math.ceil((month*PERIOD_TICKS-state.tick)/ECONOMY_INTERVAL_TICKS));
    const key=JSON.stringify([bank,state.company.cash,finance.overdraftLimit,monthStart,repayFor,document.documentElement.lang,Math.floor(state.tick/ECONOMY_INTERVAL_TICKS)]);if(key===officeKey)return;officeKey=key;
    put(office.querySelector('.office-heading')!,t('bank.office.heading'));
    put(el('#bank-rating'),t('bank.rating',{grade:t(`bank.grade.${rating.grade}`),reason:t(`bank.rating.${rating.reason}`)}));
    put(el('#bank-line'),finance.overdrawn?t('bank.line.used',{used:money(finance.overdraft),limit:money(finance.overdraftLimit),rate:rateText(creditLineRateBp(state)).replace(/,[^,]*$/,'')}):t('bank.line.free',{limit:money(finance.overdraftLimit),rate:rateText(creditLineRateBp(state)).replace(/,[^,]*$/,'')}));
    el('#bank-line').classList.toggle('used',finance.overdrawn);
    const list=el('#bank-loans');
    list.replaceChildren(...(bank.loans.length?bank.loans.map(loan=>{
      const owed=loanOwed(loan),waiting=monthStart<loan.firstDueMonth-1,nextMonth=Math.max(monthStart+1,loan.firstDueMonth),stage=loan.rescue?'rescue':loan.arrears>0?'late':waiting?'grace':'ok';
      const row=make('article',{class:'bank-loan','data-loan':loan.id,'data-stage':stage},make('h4',{},loanTitle(loan)),
        make('dl',{},fact(t('bank.loan.owed'),money(owed)),fact(t('bank.loan.next'),loan.rescue?t('bank.loan.next.rescue'):t('bank.loan.next.value',{amount:money(nextInstalment(loan)),count:daysTo(nextMonth)})),fact(t('bank.loan.left'),t('bank.loan.left.value',{count:loanMonthsLeft(loan)})),fact(t('bank.fact.rate'),rateText(loan.rateBp).replace(/,[^,]*$/,''))),
        make('p',{class:'bank-loan-stage'},t(`bank.loan.stage.${stage}`,{amount:money(loan.arrears)})));
      const cash=state.company.cash,part=terms.minEarlyRepayment,canAll=cash>=owed,canPart=owed>part&&cash>=part;
      if(repayFor===loan.id) {
        const all=make('button',{type:'button',class:'gold','data-repay':'all'},t('bank.repay.all',{amount:money(owed)})),some=make('button',{type:'button','data-repay':'part'},t('bank.repay.part',{amount:money(part)})),back=make('button',{type:'button','data-repay':'cancel'},t('bank.action.cancel'));
        all.disabled=!canAll;some.disabled=!canPart;show(some,owed>part);
        const pay=(amount:number)=>{const result=host.dispatch({type:'repayLoan',loanId:loan.id,amount});host.toast(result.ok?t(amount===owed?'bank.repaid':'bank.repay.done',{amount:money(amount)}):translateSource(result.reason));repayFor=amount===owed||!result.ok?null:loan.id;before=bankSnapshot(host.state());host.refreshCash();officeKey='';sync();};
        all.onclick=()=>pay(owed);some.onclick=()=>pay(part);back.onclick=()=>{repayFor=null;officeKey='';renderOffice();list.querySelector<HTMLButtonElement>(`[data-loan="${loan.id}"] .bank-repay`)?.focus();};
        row.append(make('p',{class:'bank-repay-copy'},canAll||canPart?t('bank.repay.copy'):t('bank.repay.short',{amount:money(Math.min(owed,part))})),make('div',{class:'bank-repay-actions'},all,some,back));
      } else {const button=make('button',{type:'button',class:'bank-repay'},t('bank.repay'));button.onclick=()=>{repayFor=loan.id;officeKey='';renderOffice();list.querySelector<HTMLButtonElement>(`[data-loan="${loan.id}"] [data-repay=${canAll?'all':'cancel'}]`)?.focus();};row.append(button);}
      return row;
    }):[make('p',{class:'bank-empty'},t('bank.office.none'))]));
    const month=accountOfMonth(state);put(el('#bank-month'),bank.loans.length||month.interest>0?t('bank.office.month',{interest:money(month.interest),principal:money(month.principal),debt:money(bank.loans.reduce((sum,loan)=>sum+loanOwed(loan),0))}):'');
    put(office.querySelector('#bank-help button')!,t('bank.help.title'));put(office.querySelector('#bank-help p')!,t('bank.help.copy',{share:Math.round(terms.ownShare*100),loans:terms.maxProjectLoans}));
  }
  const accountOfMonth=(state:Readonly<GameState>)=>{const start=state.tick-PERIOD_TICKS;let interest=0,principal=0;
    for(let index=state.company.ledger.length-1;index>=0;index--){const entry=state.company.ledger[index]!;if(entry.tick<start)break;if(entry.category==='interest')interest-=entry.amount;else if(entry.category==='loan-repayment')principal-=entry.amount;}
    return {interest,principal};};

  // ---- one message per stage ---------------------------------------------------------------------------
  let before:BankSnapshot|null=null,session:object|null=null;
  function renderNotices():void {
    const now=bankSnapshot(host.state());
    if(session!==host.session()||!before){session=host.session();before=now;repayFor=null;officeKey='';cache.clear();closeCard();return;}
    const notices=open()?bankNotices(before,now):[];before=now;
    for(const notice of notices)host.toast(t(`bank.notice.${notice.kind}`,{amount:money(notice.amount),rest:money(notice.rest)}));
  }

  function sync():void {renderAsk();renderCard();renderOffice();renderNotices();}
  /** The founder loan is the safety net: it is not offered beside a loan the bank would give for the open plan. */
  const prefersLoan=(tool:string)=>open()&&lends.get(tool)===true;
  return {sync,prefersLoan,open,words};
}
