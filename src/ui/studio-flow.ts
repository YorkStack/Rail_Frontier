import type {CommandResult,GameCommand} from '../application/ports.js';
import type {CampaignDefinition,GameState,Id,Speed,Vec3} from '../domain/model.js';
import {installTrainForm} from './train-form.js';
import {emptyEnd,freightInstead,passengerProfit,type FreightPick} from './train-choice.js';
import {industryName} from '../content/industries.js';
import {stationDefinition} from '../content/stations.js';
import {vehicleDefinition} from '../content/vehicles.js';
import {RailNetwork} from '../rail/graph.js';
import {translate,translateSource} from '../i18n/index.js';
import {setText} from '../i18n/dom.js';
import {financeStatus} from '../simulation/finance.js';
import {financeTransition,lineBusy,moneyHelp,type MoneyHelp} from './finance-notices.js';
import {firstRideCard,ghostServesTown,lessonStationDegrees,type FirstRideTool} from './first-ride.js';
import {freightServicePlan,quickServicePlan,runQuickService,type QuickServiceOffer,type QuickServicePlan} from './quick-service.js';
import {currentGoal,rewardEvents,rewardSnapshot,type RewardEvent,type RewardSnapshot} from './rewards.js';
import {suggestRoute,type RouteSuggestion} from './suggest-route.js';
import type {BranchOffer,BranchOfferState} from './branch-suggest.js';
import {companyEvents,companySummary,eventMark,nextOffers,yearReport,yearReports,type EventMark,regionOfferKey} from './company-events.js';
import {elapsedDays} from '../simulation/calendar.js';
import {nextLessonTown,tutorialPrompt} from './tutorial.js';
import {createBankFlow,type BankFlowHost} from './bank-flow.js';
import {createAdvisorFlow} from './bank-advisor.js';
import {createContextCards} from './bank-context.js';
import {createCoupler} from './bank-coupler.js';
import {cargoSummary} from './cargo-summary.js';
import {sidingStopName} from './siding.js';
import {stationTownOrdinal} from '../domain/names.js';
import {flowLine,resultLine,starvedLine} from './freight-outlook.js';
import {forecastFreightService,type FreightServiceForecast} from '../simulation/freight-forecast.js';
import type {CargoKind} from '../domain/model.js';
import './studio-flow.css';
import './second-look.css';

/** Everything the beginner flow needs from the shell. The shell keeps owning state, tools and camera. */
/** The bank's own interface lives in bank-flow.ts; the shell only supplies the plan in the open tool. */
export interface StudioFlowHost extends Pick<BankFlowHost,'bankContext'|'trackPlan'|'groundRoute'|'chooseRoute'|'trackBuilt'|'stationName'> {
  state():Readonly<GameState>;
  /** Changes identity whenever another company is loaded or started. */
  session():object;
  speed():Speed;setSpeed(speed:Speed):void;
  dispatch(command:GameCommand):CommandResult;
  toast(message:string):void;money(amount:number):string;
  objectives():CampaignDefinition['objectives'];
  trackDraftReady():boolean;trackDraftComplete():boolean;
  stationGhost():{x:number;z:number}|null;stationClassId():string;
  placeStationGhost(position:{x:number;z:number},degrees:number|null):void;
  openStation(townId?:Id<'town'>):void;
  /** Turns the camera to a train without closing any panel. */
  showTrain?(id:Id<'train'>):void;openPlanner():void;openOffice():void;closeOffice():void;
  /** Moves keyboard focus to the current step of the detailed service forms. */
  focusOffice():void;
  focus(position:Vec3):void;followTrain(trainId:Id<'train'>):void;
  /** Draws the suggested wish path between the two stations; the host decides whether it follows the terrain. */
  suggest(suggestion:RouteSuggestion):void;
  /** A short branch from a station without track to the line nearby: whether one is being looked for, found or impossible. */
  branchOffer?():BranchOfferState;
  /** Draws the found branch as the draft, ready to build. */
  suggestBranch?(offer:BranchOffer):void;
  serviceStarted(trainId:Id<'train'>,routeId:Id<'route'>):void;
  practiceScope():boolean;
  startPractice():void;
  /** Price the open station or track tool is quoting right now, or null. */
  stationCost():number|null;trackCost():number|null;
  /** Show the current cash at once, without waiting for the next HUD pass. */
  refreshCash():void;
  /** Re-check the open build tools after money changed. */
  refreshTools():void;
  /** Opens the company report in the office. */
  openReport?():void;
  /** Shows the works of the region on the map. */
  showWorks?():void;
  /** Opens the game menu, from where another region can be started. */
  openGameMenu?():void;
}

const el=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!;
const put=(node:Element,text:string)=>{if(node.textContent!==text)node.textContent=text;};
const show=(node:HTMLElement,visible:boolean)=>{if(node.hidden===visible)node.hidden=!visible;};
function make<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},...children:(Node|string)[]):HTMLElementTagNameMap[K] {
  const node=document.createElement(tag);for(const [name,value] of Object.entries(attributes))node.setAttribute(name,value);node.append(...children);return node;
}
const friendlyReason=(reason:string)=>{const key=`flow.reason.${reason}`,text=translate(key);return text===key?translateSource(reason):text;};

export function createStudioFlow(host:StudioFlowHost) {
  // ---- guided card ---------------------------------------------------------------------------
  const card=el('#tutorial-card'),title=el('#tutorial-title'),instruction=el('#tutorial-instruction'),action=el<HTMLButtonElement>('#tutorial-action');
  for(const node of [title,instruction,action])node.dataset.noTranslate='';
  const recover=make('button',{id:'tutorial-recover',type:'button',hidden:'','data-no-translate':''});instruction.after(recover);
  const openTool=():FirstRideTool=>!el('#station-planner').hidden?'station':!el('#planner').hidden?'track':!el('#operations-panel').hidden&&el('#operations-panel').dataset.mode!=='office'?'office':null;
  const view=()=>{
    const state=host.state(),prompt=tutorialPrompt(state,host.trackDraftReady());if(!prompt)return null;
    return firstRideCard(state,prompt,{tool:openTool(),ghost:host.stationGhost(),ghostRadiusM:stationDefinition(host.stationClassId())?.coverageRadiusM??0,draftComplete:host.trackDraftComplete(),speed:host.speed()});
  };
  function renderCard():void {
    const current=view();document.body.classList.toggle('flow-guided',Boolean(current));
    if(card.hidden!==!current)card.hidden=!current;if(!current)return;
    card.classList.toggle('flow-compact',current.compact);
    const step=`STEP ${current.step} OF ${current.total}`;if(card.dataset.step!==step+translate('flow.customize')){card.dataset.step=step+translate('flow.customize');setText(el('#tutorial-step'),step);}
    put(title,translate(current.titleKey,current.params));put(instruction,translate(current.textKey,current.params));
    show(el('.tutorial-actions'),current.actionKey!==null);if(current.actionKey)put(action,translate(current.actionKey,current.params));
    if(current.actionKey===null&&!el('#tutorial-hint-copy').hidden){el('#tutorial-hint-copy').hidden=true;el('#tutorial-hint').setAttribute('aria-expanded','false');}
    show(recover,current.recovery!==null);if(current.recovery)put(recover,translate(current.recovery.key,current.params));
  }
  const lessonTown=()=>{const state=host.state(),id=state.learning?.status==='active'&&state.learning.bound.stationIds.length<2?nextLessonTown(state):null;return state.towns.find(town=>town.id===id)??null;};
  const resetGhost=()=>{const town=lessonTown();if(town)host.placeStationGhost(town.position,lessonStationDegrees(host.state(),town.id));};
  /** Opens the station tool; in the guided ride the gold preview starts on the right town, turned toward the other one. */
  function openStationTool():void {
    const hadGhost=host.stationGhost()!==null,town=lessonTown();host.openStation();if(!town)return;
    const ghost=host.stationGhost(),radius=stationDefinition(host.stationClassId())?.coverageRadiusM??0;
    if(!hadGhost||!ghost||!ghostServesTown(ghost,town,radius))resetGhost();else host.focus(town.position);
    sync();
  }
  recover.onclick=()=>{resetGhost();sync();};
  action.onclick=()=>{
    const current=view();if(!current)return;
    if(current.action==='station')openStationTool();else if(current.action==='track')host.openPlanner();else if(current.action==='operations')host.openOffice();
    else {const trainId=host.state().learning?.bound.trainId;if(trainId)host.followTrain(trainId);if(host.speed()===0)host.setSpeed(2);}
    sync();
  };

  // ---- suggest a route -------------------------------------------------------------------------
  const suggestButton=make('button',{id:'suggest-route',type:'button'},make('span'),make('small')),suggestBox=make('div',{id:'suggest-route-box','data-no-translate':'',hidden:''},suggestButton);
  el('#route-ports').before(suggestBox);
  let suggestion:RouteSuggestion|null=null,suggestionKey='',branch:BranchOffer|null=null;
  const branchNote=make('p',{id:'branch-note',class:'route-need-stations','data-no-translate':'',hidden:''});suggestBox.before(branchNote);
  const stationLabel=(id:Id<'station'>)=>{const state=host.state(),station=state.stations.find(item=>item.id===id);const town=state.towns.find(item=>item.id===station?.townId),nth=town?stationTownOrdinal(state,id):1;return (town?nth>1?`${town.name} ${nth}`:town.name:null)??sidingStopName(state,id)??translate('flow.station.unnamed',{number:id.split(':')[1]??''});};
  function renderSuggest():void {
    const planner=el('#planner');if(planner.hidden)return;
    const state=host.state(),key=`${state.railway.revision}:${state.stations.length}`;
    if(key!==suggestionKey){suggestionKey=key;suggestion=suggestRoute(state,state.learning?.status==='active'?state.learning.bound.stationIds:[]);}
    const phase=planner.dataset.phase==='start'||planner.dataset.phase==='drawing',found=host.branchOffer?.()??{state:'none' as const};branch=found.state==='found'?found.offer:null;
    // A station of the player's own beside a line gets the short branch, not a second line from the next town.
    show(branchNote,phase&&found.state==='failed');if(found.state==='failed')put(branchNote,translate('flow.branch.none',{station:host.stationName(found.stationId)}));
    suggestButton.disabled=found.state==='searching';suggestButton.dataset.kind=found.state==='found'||found.state==='searching'?'branch':found.state==='failed'?'fallback':'pair';
    if(found.state==='found'||found.state==='searching'){
      show(suggestBox,phase);put(suggestButton.querySelector('span')!,translate(found.state==='found'?'flow.branch.action':'flow.branch.searching'));
      put(suggestButton.querySelector('small')!,found.state==='found'?translate('flow.branch.offer',{station:host.stationName(found.offer.stationId),length:Math.round(found.offer.routeLengthM/10)*10,cost:host.money(found.offer.cost)}):translate('flow.branch.searching.detail',{station:host.stationName(found.stationId)}));return;
    }
    const visible=suggestion!==null&&phase;show(suggestBox,visible);if(!visible||!suggestion)return;
    put(suggestButton.querySelector('span')!,translate('flow.suggest.action'));put(suggestButton.querySelector('small')!,`${stationLabel(suggestion.from.stationId)} ↔ ${stationLabel(suggestion.to.stationId)}`);
  }
  suggestButton.onclick=()=>{if(branch&&host.suggestBranch){host.suggestBranch(branch);sync();el('#commit-track').scrollIntoView({block:'nearest'});return;}if(!suggestion)return;host.suggest(suggestion);sync();el('#commit-track').scrollIntoView({block:'nearest'});};

  // ---- one-click train ---------------------------------------------------------------------------
  const office=el('#operations-panel'),workflow=el('.service-workflow');
  const quick=make('section',{id:'quick-service',class:'quick-service','data-no-translate':'','aria-labelledby':'quick-service-title',hidden:''},
    make('p',{class:'quick-eyebrow'}),make('h3',{id:'quick-service-title'}),make('p',{id:'quick-service-copy'}),make('p',{id:'quick-service-why',hidden:''}),make('ul',{id:'quick-service-freight',hidden:''}),make('p',{id:'quick-service-price'}),make('p',{id:'quick-service-freight-result',hidden:''}),
    make('div',{class:'money-help','data-tool':'office',hidden:''}),make('button',{id:'quick-service-action',type:'button'}),make('button',{id:'quick-service-more',type:'button',hidden:''}),make('button',{id:'quick-service-other',type:'button',hidden:''}),make('p',{id:'quick-service-status',role:'status',tabindex:'-1'}));
  const customize=make('details',{id:'service-customize',class:'flow-customize',open:''},make('summary',{'data-no-translate':''}));
  workflow.before(quick,customize);customize.append(workflow,...office.querySelectorAll<HTMLElement>(':scope > .service-stage'));
  const quickAction=el<HTMLButtonElement>('#quick-service-action'),quickStatus=el('#quick-service-status');
  let network:RailNetwork|null=null,networkFor:object|null=null;
  /** The train just bought here: the card says so and shows the train before it offers the next one. */
  let bought:{from:string;to:string;trainId:Id<'train'>;/** The train was the player's already: nothing was bought. */owned:boolean}|null=null;
  let plan:QuickServicePlan={kind:'served'},officeWasOpen=false,customizeChosen=false,quickBusy=false,statusFor='';
  /** What the adviser or the note about a finished line asked for: the pair to offer first, or a freight train. */
  let wantedPair:readonly Id<'station'>[]=[],freight:{from:Id<'station'>;to:Id<'station'>;wagonId:string;profit:number|null;wagons:number;/** Chosen by the office itself, because a works at these stations has a buyer on the rails. */pick?:FreightPick}|null=null;
  /** The office's own freight recommendation for the stations on offer, worked out once per game day; and the pair the player said "coaches instead" for. */
  let pickKey='',picked:FreightPick|null=null,coachesFor='',coaches:number|null=null;
  const freightPick=(state:Readonly<GameState>,passenger:QuickServicePlan):FreightPick|null=>{
    const key=`${Math.floor(state.tick/1200)}|${state.railway.revision}|${state.stations.length}|${state.trains.map(train=>train.id+(train.routeId??'')+train.vehicleIds.length).join()}|${passenger.kind}|${'from' in passenger?passenger.from+passenger.to+(passenger.trainId??''):''}`;
    if(key!==pickKey){pickKey=key;picked=freightInstead(state,network!,passenger);const offer=offerOf(passenger);coaches=offer&&state.learning?.status!=='active'?passengerProfit(state,network!,offer):null;}
    return picked;
  };
  /** The adviser's own figure for the passenger train it sent the player to buy, so the card does not quote another one. */
  let advised:{pair:readonly Id<'station'>[];profit:number}|null=null;
  // The freight forecast is the simulation's own model; it is worked out once per game day and offer.
  let freightKey='',freightForecast:FreightServiceForecast|null=null;
  const freightView=(state:Readonly<GameState>,offer:QuickServiceOffer):FreightServiceForecast|null=>{
    const key=`${host.session()===networkFor}|${Math.floor(state.tick/1200)}|${state.railway.revision}|${state.trains.map(train=>train.id+(train.routeId??'')).join()}|${offer.from}|${offer.to}|${offer.locomotiveId}|${offer.wagonId}|${offer.wagonCount}`;
    if(key!==freightKey){freightKey=key;freightForecast=forecastFreightService(state,network!,{stops:[offer.from,offer.to],consist:{locomotiveId:offer.locomotiveId,vehicleIds:Array<string>(offer.wagonCount).fill(offer.wagonId)}},offer.trainId);}
    return freightForecast;
  };
  function renderFreight(state:Readonly<GameState>,offer:QuickServiceOffer|null):void {
    const list=el('#quick-service-freight'),result=el('#quick-service-freight-result'),forecast=freight&&offer&&offer.locomotiveId?freightView(state,offer):null;
    show(list,Boolean(forecast?.flows.length));show(result,forecast!==null);if(!forecast)return;
    // What it carries from where to where, then the monthly result on the same model the trains run on.
    const lines=forecast.flows.map(flow=>flowLine(state,flow));
    if(list.dataset.lines!==lines.join('|')){list.dataset.lines=lines.join('|');list.replaceChildren(...lines.map(line=>make('li',{},line)));}
    {const starved=starvedLine(state,forecast);put(result,resultLine(forecast,host.money)+(starved?` ${starved}`:''));result.classList.toggle('warn',starved!==null);}
    result.classList.toggle('weak',forecast.problem!==null||forecast.profit<=0);
  }
  customize.querySelector('summary')!.addEventListener('click',()=>{customizeChosen=true;});
  const offerOf=(value:QuickServicePlan):QuickServiceOffer|null=>value.kind==='ready'||value.kind==='blocked'?value:null;
  function renderQuick():void {
    const open=!office.hidden&&office.dataset.mode!=='office',state=host.state();
    if(!open){officeWasOpen=false;wantedPair=[];freight=null;advised=null;bought=null;coachesFor='';return;}
    if(network?.revision!==state.railway.revision||networkFor!==host.session()){network=new RailNetwork(state.railway);networkFor=host.session();}
    const passenger=quickServicePlan(state,state.learning?.status==='active'?state.learning.bound.stationIds:wantedPair,network,wantedPair),passengerOffer=offerOf(passenger);
    // The recommendation follows what the stations serve: a works with a buyer on the rails gets its freight train.
    const found=bought||host.practiceScope()||freight&&!freight.pick?null:freightPick(state,passenger),pairKey=found?`${found.from}|${found.to}`:'';
    if(found&&coachesFor!==pairKey){if(!freight||freight.pick!==found)freight={from:found.from,to:found.to,wagonId:found.wagonId,profit:found.profit,wagons:found.wagons,pick:found};}else if(freight?.pick&&!bought)freight=null;
    const freightOffer=freight&&freightServicePlan(state,freight.from,freight.to,freight.wagonId,network,freight.wagons);if(freight&&!freightOffer)freight=null;
    plan=freightOffer??passenger;
    const other=el<HTMLButtonElement>('#quick-service-other'),why=el('#quick-service-why'),chosen=freight?.pick??null;
    // Coaches that would lose money are not a recommendation: the card says so, and why.
    const poor=!chosen&&!freight&&!bought&&passengerOffer!==null&&!passengerOffer.trainId&&coaches!==null&&coaches<=0,hollow=poor?emptyEnd(state,passengerOffer!):null;quick.dataset.poor=String(poor);
    show(why,(chosen!==null||poor)&&!bought);
    if(chosen&&!bought)put(why,translate(chosen.elsewhere?'flow.quick.pick.why.elsewhere':chosen.passengerProfit===null?'flow.quick.pick.why':chosen.passengerProfit<0?'flow.quick.pick.why.loss':'flow.quick.pick.why.less',{works:translateSource(industryName(chosen.works)),cargo:translate(`advisor.cargo.${chosen.cargo}`),amount:host.money(Math.abs(chosen.passengerProfit??0)),...(passengerOffer?{from:stationLabel(passengerOffer.from),to:stationLabel(passengerOffer.to)}:{})}));
    else if(poor)put(why,translate(hollow?'flow.quick.poor.why.empty':'flow.quick.poor.why',{stop:hollow?stationLabel(hollow):''}));
    // The other train stays one click away: coaches where the office chose freight, and back.
    const back=!chosen&&found!==null&&coachesFor===pairKey&&!bought;
    show(other,!bought&&(chosen!==null&&passengerOffer!==null||back));
    if(!other.hidden){put(other,back?translate('flow.quick.pick.freight',{from:stationLabel(found!.from),to:stationLabel(found!.to)}):translate('flow.quick.pick.coaches',{from:stationLabel(passengerOffer!.from),to:stationLabel(passengerOffer!.to)}));other.onclick=()=>{coachesFor=back?'':pairKey;if(!back)freight=null;put(quickStatus,'');sync();quickAction.focus({preventScroll:true});};}
    const offer=offerOf(plan),visible=(plan.kind!=='served'||bought!==null)&&!host.practiceScope();show(quick,visible);quick.dataset.kind=bought?'bought':plan.kind;
    const more=el<HTMLButtonElement>('#quick-service-more');show(more,visible&&bought!==null&&offer!==null);
    put(customize.querySelector('summary')!,translate(visible?'flow.customize':'flow.customize.all'));
    if(!officeWasOpen){officeWasOpen=true;const extra=Boolean(freight?.pick)&&passenger.kind==='served';if(!customizeChosen)customize.open=!visible||extra;put(quickStatus,'');quickStatus.classList.remove('invalid');
      // A freight train offered on top of a railway that runs is a suggestion, not the next step: the office opens where it always did.
      if(visible&&!extra){quickAction.focus({preventScroll:true});office.scrollTop=0;}else host.focusOffice();}
    renderFreight(state,visible&&!bought?offer:null);
    if(!visible)return;
    if(bought){
      // Bought: the card changes its face, so that a second press is a decision and not a reflex.
      put(el('.quick-eyebrow'),translate(bought.owned?'flow.quick.sent.eyebrow':'flow.quick.bought.eyebrow'));put(el('#quick-service-title'),`${bought.from} ↔ ${bought.to}`);
      put(el('#quick-service-copy'),translate(host.speed()===0?'flow.quick.started.paused':'flow.quick.started',{from:bought.from,to:bought.to}));put(el('#quick-service-price'),translate('flow.quick.bought.next'));el('#quick-service-price').classList.remove('invalid');
      put(quickAction,translate('flow.quick.bought.watch'));quickAction.disabled=false;quickAction.classList.add('gold');
      if(offer)put(more,translate('flow.quick.bought.more',{from:stationLabel(offer.from),to:stationLabel(offer.to)}));return;
    }
    const planKey=offer?`${offer.from}|${offer.to}`:plan.kind;if(statusFor&&statusFor!==planKey){statusFor='';put(quickStatus,'');quickStatus.classList.remove('invalid');}
    if(!offer){
      put(el('.quick-eyebrow'),translate('flow.quick.eyebrow.todo'));put(el('#quick-service-title'),translate(plan.kind==='need-stations'?'flow.quick.stations.title':'flow.quick.track.title'));
      put(el('#quick-service-copy'),translate(plan.kind==='need-stations'?'flow.quick.stations.copy':'flow.quick.track.copy'));put(el('#quick-service-price'),'');
      put(quickAction,translate(plan.kind==='need-stations'?'flow.quick.stations.action':'flow.quick.track.action'));quickAction.disabled=false;quickAction.classList.remove('gold');return;
    }
    const locomotive=translateSource(vehicleDefinition(offer.locomotiveId)?.name??''),from=stationLabel(offer.from),to=stationLabel(offer.to);
    const unwise=quick.dataset.poor==='true'&&!freight;put(el('.quick-eyebrow'),translate(offer.trainId?'flow.quick.eyebrow.waiting':freight?'flow.quick.eyebrow.freight':unwise?'flow.quick.eyebrow.poor':'flow.quick.eyebrow'));put(el('#quick-service-title'),`${from} ↔ ${to}`);
    put(el('#quick-service-copy'),freight?translate('flow.quick.consist.freight',{locomotive,count:offer.wagonCount,cargo:cargoSummary(Object.entries(vehicleDefinition(offer.wagonId)?.capacity??{}).map(([kind,units])=>({kind:kind as CargoKind,quantity:(units??0)*offer.wagonCount}))).replaceAll(' · ',` ${translate('flow.or')} `)}):translate('flow.quick.consist',{locomotive,count:offer.wagonCount,seats:offer.seats}));
    put(el('#quick-service-price'),offer.blocked?.reason==='cash'?translate('flow.quick.blocked.cash',{missing:host.money(offer.blocked.missing),cost:host.money(offer.cost)}):offer.blocked?.reason==='platform'?translate('flow.quick.blocked.platform'):offer.blocked?friendlyReason(offer.blocked.detail):offer.trainId?translate(offer.shared?'flow.quick.owned.shared':'flow.quick.owned'):translate('flow.quick.price',{cost:host.money(offer.cost),rest:host.money(state.company.cash-offer.cost)}));
    el('#quick-service-price').classList.toggle('invalid',offer.blocked!==null);
    put(quickAction,translate(unwise?'flow.quick.action.anyway':'flow.quick.action'));quickAction.disabled=offer.blocked!==null||quickBusy;quickAction.classList.toggle('gold',!unwise);
  }
  /** Buys (unless `dispatch` pays another way), routes and starts the offered train, and says what happened. */
  function startOffer(offer:QuickServiceOffer,dispatch:StudioFlowHost['dispatch']):boolean {
    if(quickBusy)return false;quickBusy=true;
    const guided=host.state().learning?.status==='active',from=stationLabel(offer.from),to=stationLabel(offer.to),result=runQuickService(offer,dispatch);quickBusy=false;
    statusFor=`${offer.from}|${offer.to}`;
    if(!result.ok){
      put(quickStatus,translate(`flow.quick.failed.${result.failed}`,{reason:friendlyReason(result.reason)}));quickStatus.classList.add('invalid');sync();quickStatus.focus();quickStatus.scrollIntoView({block:'nearest'});return false;
    }
    freight=null;advised=null;wantedPair=[];host.serviceStarted(result.trainId,result.routeId);quickStatus.classList.remove('invalid');put(quickStatus,translate('flow.quick.started',{from,to}));
    // Also in free play the first thing to see after buying is the train itself.
    if(guided){host.closeOffice();host.followTrain(result.trainId);}else {bought={from,to,trainId:result.trainId,owned:Boolean(offer.trainId)};host.showTrain?.(result.trainId);host.toast(translate(host.speed()===0?'flow.quick.started.paused':'flow.quick.started',{from,to}));}
    sync();return true;
  }
  el<HTMLButtonElement>('#quick-service-more').onclick=()=>{bought=null;put(quickStatus,'');sync();quickAction.focus({preventScroll:true});};
  quickAction.onclick=()=>{
    if(bought){const trainId=bought.trainId;bought=null;host.closeOffice();host.followTrain(trainId);if(host.speed()===0)host.setSpeed(1);sync();return;}
    if(plan.kind==='need-stations'){openStationTool();return;}if(plan.kind==='need-track'){host.openPlanner();sync();return;}
    const offer=offerOf(plan);if(offer&&offer.kind==='ready')startOffer(offer,host.dispatch);
  };
  // The adviser ranks what would pay; the bank quotes it. Both are silent during the guided introduction.
  const coupler=createCoupler(host),cards=createContextCards(host,coupler);
  /** Opens the office at its forms instead of the recommended train. */
  const openForms=()=>{host.openOffice();renderQuick();customize.open=true;};
  const offerTrain=(stationIds:readonly Id<'station'>[],wagonId:string|null=null,profit:number|null=null,wagons=2)=>{
    if(!office.hidden)host.closeOffice();renderQuick();wantedPair=stationIds;freight=wagonId?{from:stationIds[0]!,to:stationIds[1]!,wagonId,profit,wagons}:null;
    // Opening runs through the panel observer as well; the wish is set again in case it was cleared on the way.
    const wished=freight,told=!wagonId&&profit!==null?{pair:stationIds,profit}:null;host.openOffice();wantedPair=stationIds;freight=wished;advised=told;renderQuick();sync();
  };
  const assignTrain=(trainId:Id<'train'>)=>{
    // The waiting train's own button first: one click sends it off where it stands. The forms are for what that cannot do.
    const ready=offerOf(quickServicePlan(host.state()));if(ready?.kind==='ready'&&ready.trainId===trainId){if(!office.hidden)host.closeOffice();host.openOffice();customize.open=false;renderQuick();sync();office.scrollTop=0;quickAction.focus({preventScroll:true});return;}
    openForms();const select=el<HTMLSelectElement>('#assign-train');if([...select.options].some(option=>option.value===trainId)){select.value=trainId;select.dispatchEvent(new Event('change',{bubbles:true}));}host.focusOffice();};
  installTrainForm(el('#app'),{recommended:()=>{const offer=offerOf(plan);return offer?{from:offer.from,to:offer.to}:null;}});
  const advisor=createAdvisorFlow({...host,offerTrain,assignTrain},()=>bank.words(),coupler);
  const bank=createBankFlow({...host,advice:()=>advisor.current(),trainOffer:()=>!office.hidden&&office.dataset.mode!=='office'&&!quick.hidden&&freight===null&&bought===null?offerOf(plan):null,advisedProfit:()=>{const offer=offerOf(plan);return advised&&offer&&advised.pair.includes(offer.from)&&advised.pair.includes(offer.to)?advised.profit:null;},startService:startOffer});

  // ---- a finished line without a train ------------------------------------------------------------
  const lineNote=make('aside',{id:'line-needs-train',role:'status','data-no-translate':'',hidden:''},make('p'),make('div',{},make('button',{type:'button',class:'gold'}),make('button',{type:'button'})));
  el('#app').append(lineNote);
  const [buyForLine,laterForLine]=lineNote.querySelectorAll('button') as unknown as [HTMLButtonElement,HTMLButtonElement];
  let lineSession:object|null=null,lineRevision=-1,lineKey='',linePair:readonly Id<'station'>[]=[];
  function renderLineNote():void {
    const state=host.state(),same=lineSession===host.session();
    if(!same){lineSession=host.session();lineRevision=state.railway.revision;lineKey='';linePair=[];}
    const quiet=state.learning?.status==='active'||document.body.classList.contains('construction-practice');
    const key=`${state.railway.revision}|${state.stations.length}|${state.routes.length}|${state.trains.map(train=>train.routeId??'-').join()}`;
    if(key!==lineKey) {
      lineKey=key;const built=same&&state.railway.revision!==lineRevision;lineRevision=state.railway.revision;
      // The note follows the player's own building; for a company just loaded the adviser says the same.
      if(built||linePair.length){
        const next=offerOf(quickServicePlan(state,linePair)),ends=next?[next.from,next.to]:[],running=new Set(state.routes.filter(route=>state.trains.some(train=>train.routeId===route.id)).flatMap(route=>route.stops));
        linePair=ends.some(id=>!running.has(id))?ends:[];
      }
    }
    show(lineNote,!quiet&&linePair.length>0&&openTool()===null&&Boolean(office.hidden)&&Boolean(el('#main-menu').hidden));if(lineNote.hidden)return;
    put(lineNote.querySelector('p')!,translate('flow.line.needs-train',{from:stationLabel(linePair[0]!),to:stationLabel(linePair[1]!)}));put(buyForLine,translate('flow.line.buy'));put(laterForLine,translate('flow.line.later'));
  }
  buyForLine.onclick=()=>offerTrain(linePair);laterForLine.onclick=()=>{linePair=[];renderLineNote();};

  // ---- money: starter aid, overdraft, busy line -------------------------------------------------
  const helpBox=(tool:string)=>make('div',{class:'money-help','data-tool':tool,'data-no-translate':'',hidden:''});
  el('#commit-station').before(helpBox('station'));el('#commit-track').before(helpBox('track'));
  for(const box of document.querySelectorAll<HTMLElement>('.money-help')){box.dataset.noTranslate='';box.append(make('p',{role:'status'}),make('button',{type:'button',class:'money-help-action'}));
    box.querySelector('button')!.onclick=()=>{const amount=moneyHelpNow(box.dataset.tool!);if(amount.kind!=='aid')return;const result=host.dispatch({type:'claimStarterAid'});host.toast(result.ok?translate(bank.open()?'bank.founder.claimed':'flow.aid.claimed',{amount:host.money(amount.amount)}):friendlyReason(result.reason));host.refreshTools();sync();};}
  const missingFor=(tool:string):number|null=>{const cash=host.state().company.cash,cost=tool==='station'?el('#station-planner').hidden?null:host.stationCost():tool==='track'?el('#planner').hidden?null:host.trackCost():null;
    if(tool==='office'){const offer=offerOf(plan);return !office.hidden&&offer?.blocked?.reason==='cash'?offer.blocked.missing:null;}
    return cost===null?null:cost-cash;};
  const moneyHelpNow=(tool:string):MoneyHelp=>moneyHelp(host.state(),missingFor(tool));
  const busyNote=make('p',{id:'line-busy-note',role:'status','data-no-translate':'',hidden:''});el('#assign-route .office-action').before(busyNote);
  let finance=financeStatus(host.state()),financeSession:object|null=null;
  function renderMoney():void {
    const state=host.state(),now=financeStatus(state);
    if(financeSession!==host.session()){financeSession=host.session();finance=now;}
    const notice=financeTransition(finance,now);finance=now;
    if(notice)host.toast(translate(`${bank.open()?'bank.line.notice':'flow.finance'}.${notice}`,{amount:host.money(now.overdraft),limit:host.money(now.overdraftLimit)}));
    el('#cash').classList.toggle('overdrawn',now.overdrawn);
    for(const box of document.querySelectorAll<HTMLElement>('.money-help')){
      // While the bank would finance the open plan, the one-time founder loan stays in reserve.
      const found=moneyHelpNow(box.dataset.tool!),help:MoneyHelp=found.kind==='aid'&&bank.prefersLoan(box.dataset.tool!)?{kind:'none'}:found;show(box,help.kind!=='none');if(help.kind==='none')continue;
      put(box.querySelector('p')!,help.kind==='aid'?translate(bank.open()?'bank.founder.offer':'flow.aid.offer',{amount:host.money(help.amount)}):translate(help.kind==='aid-used'?bank.open()?'bank.founder.used':'flow.aid.used':'flow.finance.purchase'));
      const button=box.querySelector<HTMLButtonElement>('button')!;show(button,help.kind==='aid');put(button,translate(bank.open()?'bank.founder.take':'flow.aid.action'));
    }
    const assignOpen=!office.hidden&&!el('#assign-route').hidden,busy=assignOpen&&lineBusy(state,(el<HTMLSelectElement>('#assign-route-select').value||null) as Id<'route'>|null,(el<HTMLSelectElement>('#assign-train').value||null) as Id<'train'>|null);
    show(busyNote,busy);if(busy)put(busyNote,translate('flow.line.busy'));
  }

  // ---- rewards -----------------------------------------------------------------------------------
  const app=el('#app');
  const cheer=make('div',{id:'flow-cheer','aria-live':'polite','data-no-translate':'',hidden:''},make('i',{'aria-hidden':'true'}),make('span'));
  const tick=make('div',{id:'income-tick','aria-hidden':'true','data-no-translate':'',hidden:''});
  const success=make('aside',{id:'first-ride-success',role:'dialog','aria-labelledby':'first-ride-success-title','data-no-translate':'',hidden:''},
    make('p',{class:'quick-eyebrow'}),make('h2',{id:'first-ride-success-title'}),make('p',{id:'first-ride-success-copy'}),
    make('div',{id:'first-ride-next',class:'success-next'},make('small'),make('strong'),make('span')),
    make('div',{class:'success-actions'},make('button',{id:'first-ride-continue',type:'button',class:'gold'}),make('button',{id:'first-ride-practice',type:'button'})));
  app.append(cheer,tick,success);
  let session:object|null=null,before:RewardSnapshot|null=null,cheerTimer=0,tickTimer=0,resumeSpeed:Speed=1,won:{amount:number;passengers:number}|null=null;
  const cheers:string[]=[];
  const nextCheer=()=>{const text=cheers.shift();if(!text){cheer.hidden=true;cheerTimer=0;return;}put(cheer.querySelector('span')!,text);cheer.hidden=false;cheer.classList.remove('pop');void cheer.offsetWidth;cheer.classList.add('pop');cheerTimer=window.setTimeout(nextCheer,cheers.length?2600:4600);};
  let spoken=0;
  /** `ownAction`: the banner answers something the player just did, so it replaces that action's own message. */
  const celebrate=(text:string,ownAction=false)=>{if(ownAction){spoken++;el('#toast').classList.remove('visible');}cheers.push(text);if(!cheerTimer)nextCheer();};
  const objectiveName=(id:string)=>document.querySelector(`.objective-row[data-objective="${CSS.escape(id)}"] b`)?.textContent??id;
  function showIncome(amount:number):void {
    const anchor=[el('#cash'),...document.querySelectorAll<HTMLElement>('.tool-balance')].find(node=>node.getClientRects().length>0);if(!anchor)return;
    const rect=anchor.getBoundingClientRect();put(tick,`+${host.money(amount)}`);tick.hidden=false;
    // The rise takes it 22 px up: under the cash box when there is no room above it, so that it never leaves the window.
    tick.style.left=`${Math.round(Math.max(8,rect.right-tick.offsetWidth))}px`;tick.style.top=`${Math.round(rect.top-tick.offsetHeight-2>=34?rect.top-tick.offsetHeight-2:rect.bottom+14)}px`;
    tick.classList.remove('rise');void tick.offsetWidth;tick.classList.add('rise');window.clearTimeout(tickTimer);tickTimer=window.setTimeout(()=>{tick.hidden=true;},1700);
    anchor.classList.remove('flow-cash-flash');void anchor.offsetWidth;anchor.classList.add('flow-cash-flash');
  }
  function renderSuccess():void {
    if(!won||success.hidden)return;const state=host.state(),goal=currentGoal(state,host.objectives());
    put(success.querySelector('.quick-eyebrow')!,translate('flow.success.eyebrow'));put(el('#first-ride-success-title'),translate('flow.success.title'));
    put(el('#first-ride-success-copy'),translate('flow.success.copy',{count:won.passengers,amount:host.money(won.amount)}));
    const next=el('#first-ride-next');show(next,goal!==null);
    if(goal){put(next.querySelector('small')!,translate('flow.success.next'));put(next.querySelector('strong')!,objectiveName(goal.id));put(next.querySelector('span')!,document.querySelector(`.objective-row[data-objective="${CSS.escape(goal.id)}"] small`)?.textContent??'');}
    put(el('#first-ride-continue'),translate('flow.success.continue'));put(el('#first-ride-practice'),translate('flow.success.practice'));
  }
  const closeSuccess=(resume:boolean)=>{if(success.hidden)return;success.hidden=true;won=null;if(resume&&host.speed()===0)host.setSpeed(resumeSpeed);};
  el('#first-ride-continue').onclick=()=>{closeSuccess(true);el('#world').focus();};
  el('#first-ride-practice').onclick=()=>{closeSuccess(false);host.startPractice();};
  success.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();closeSuccess(true);el('#world').focus();}});
  function handle(event:RewardEvent):void {
    if(event.kind==='income')showIncome(event.amount);
    else if(event.kind==='first-station')celebrate(translate(event.town?'flow.cheer.station':'flow.cheer.station.rural',{town:event.town??''}),true);
    else if(event.kind==='first-track')celebrate(translate('flow.cheer.track'),true);
    else if(event.kind==='first-train')celebrate(translate('flow.cheer.train'),true);
    else if(event.kind==='first-fare')celebrate(translate('flow.cheer.fare',{amount:host.money(event.amount)}));
    else if(event.kind==='objective')celebrate(translate('flow.cheer.objective',{objective:objectiveName(event.objectiveId)}));
    else {won={amount:event.amount,passengers:event.passengers};resumeSpeed=host.speed()===0?1:host.speed();if(host.speed()!==0)host.setSpeed(0);success.hidden=false;renderSuccess();el('#first-ride-continue').focus();}
  }
  function renderRewards():void {
    const now=rewardSnapshot(host.state());
    if(session!==host.session()||!before){session=host.session();before=now;closeSuccess(false);cheers.length=0;customizeChosen=false;suggestionKey='';return;}
    const events=rewardEvents(before,now);before=now;for(const event of events)handle(event);
    if(!success.hidden&&openTool()!==null)closeSuccess(false);else renderSuccess();
  }

  // ---- events: the last goal, the turn of the year ------------------------------------------------
  const eventCard=make('aside',{id:'company-event',role:'dialog','aria-labelledby':'company-event-title','data-no-translate':'',hidden:''},
    make('p',{class:'quick-eyebrow'}),make('h2',{id:'company-event-title'}),make('p',{id:'company-event-copy'}),make('dl',{id:'company-event-figures'}),
    make('p',{id:'company-event-next'}),make('div',{id:'company-event-actions',class:'success-actions'}),make('p',{id:'company-event-region'}));
  const yearNote=make('aside',{id:'year-note',role:'status','data-no-translate':'',hidden:''},make('div',{},make('strong'),make('span')),make('button',{type:'button',id:'year-note-report'}),make('button',{type:'button',id:'year-note-close',class:'square'},'×'));
  const yearRows=make('div',{id:'year-results','data-no-translate':''});el('#company-report').after(yearRows);
  app.append(eventCard,yearNote);
  let mark:EventMark|null=null,markSession:object|null=null,eventResume:Speed=1,yearShown:{year:number;day:number}|null=null,yearKey='';
  const signed=(amount:number)=>`${amount>0?'+':amount<0?'−':''}${host.money(Math.abs(amount))}`;
  const closeEvent=(resume:boolean)=>{if(eventCard.hidden)return;eventCard.hidden=true;if(resume&&host.speed()===0)host.setSpeed(eventResume);};
  function showAllGoals():void {
    const state=host.state(),summary=companySummary(state),tip=advisor.best(),offers=nextOffers(state),figure=(label:string,value:string)=>[make('dt',{},label),make('dd',{},value)];
    put(eventCard.querySelector('.quick-eyebrow')!,translate('event.goals.eyebrow'));put(el('#company-event-title'),translate('event.goals.title'));
    put(el('#company-event-copy'),translate('event.goals.copy',{goals:host.objectives().length,days:summary.days}));
    el('#company-event-figures').replaceChildren(...figure(translate('event.figure.passengers'),summary.passengers.toLocaleString(document.documentElement.lang)),...(summary.freight>0?figure(translate('event.figure.freight'),`${summary.freight.toLocaleString(document.documentElement.lang)} t`):[]),
      ...figure(translate('event.figure.network'),[translate('event.part.stations',{count:summary.stations}),translate('event.part.trains',{count:summary.trains}),translate('event.part.track',{km:Math.round(summary.trackKm*10)/10})].join(' · ')),...figure(translate('event.figure.result'),signed(summary.operatingResult)),...figure(translate('event.figure.value'),host.money(summary.companyValue)));
    put(el('#company-event-next'),translate('event.goals.next'));
    const actions=el('#company-event-actions'),button=(label:string,act:()=>void,gold=false,detail='')=>{const node=make('button',{type:'button',...(gold?{class:'gold'}:{})},make('span',{},label));if(detail)node.append(make('small',{},detail));node.onclick=()=>{closeEvent(true);act();};return node;};
    actions.replaceChildren(...(tip?[button(tip.label,tip.act,true,tip.text)]:[]),
      ...offers.flatMap(offer=>offer.kind==='town'?[button(translate('event.offer.town',{town:offer.name}),()=>host.openStation(offer.townId),!tip)]:offer.kind==='freight'&&host.showWorks?[button(translate('event.offer.freight'),()=>host.showWorks!(),false,translate('event.offer.freight.detail'))]:[]),
      button(translate('event.continue'),()=>el('#world').focus()));
    const region=el('#company-event-region');region.replaceChildren(translate(regionOfferKey(host.state()))+' ');if(host.openGameMenu){const open=make('button',{type:'button',class:'link'},translate('event.offer.region.action'));open.onclick=()=>{closeEvent(false);host.openGameMenu!();};region.append(open);}
    eventResume=host.speed()===0?1:host.speed();if(host.speed()!==0)host.setSpeed(0);eventCard.hidden=false;actions.querySelector('button')!.focus();
  }
  eventCard.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();closeEvent(true);el('#world').focus();}});
  function showYear(year:number):void {
    const state=host.state(),report=yearReport(state,year);yearShown={year,day:elapsedDays(state)};
    put(yearNote.querySelector('strong')!,translate('event.year.title',{year:String(year)}));
    put(yearNote.querySelector('span')!,translate(report.revenue||report.operatingCost?'event.year.copy':'event.year.copy.idle',{result:signed(report.result),revenue:host.money(report.revenue),cost:host.money(report.operatingCost),invested:host.money(report.invested),cash:host.money(state.company.cash)}));
    put(el('#year-note-report'),translate('event.year.report'));el('#year-note-close').setAttribute('aria-label',translate('event.year.close'));yearNote.hidden=false;
  }
  el('#year-note-close').onclick=()=>{yearNote.hidden=true;yearShown=null;};
  el('#year-note-report').onclick=()=>{yearNote.hidden=true;yearShown=null;host.openReport?.();};
  function renderEvents():void {
    const state=host.state(),now=eventMark(state);
    if(markSession!==host.session()||!mark){markSession=host.session();mark=now;closeEvent(false);yearNote.hidden=true;yearShown=null;yearKey='';}
    const events=state.learning?.status==='active'?[]:companyEvents(mark,now,host.objectives().length);mark=now;
    for(const event of events){if(event.kind==='year-end')showYear(event.year);else showAllGoals();}
    // The year's note is news for a while, not furniture.
    if(yearShown&&elapsedDays(state)-yearShown.day>45){yearNote.hidden=true;yearShown=null;}
    if(!eventCard.hidden&&openTool()!==null)closeEvent(false);
    // Year by year in the company report, so that a year's result can be looked up later.
    if(!el('#operations-panel').hidden){const key=`${now.year}|${state.operations.monthlyAccounts.length}|${state.operations.monthlyAccounts.at(-1)?.revenue??0}|${document.documentElement.lang}`;
      if(key!==yearKey){yearKey=key;const reports=yearReports(state).reverse().slice(0,6);yearRows.replaceChildren(make('p',{class:'office-heading'},translate('event.years.heading')),...reports.map(report=>make('p',{class:'year-row'},make('b',{},report.year===now.year?translate('event.years.running',{year:String(report.year)}):String(report.year)),make('span',{class:report.result<0?'expense':''},translate('event.years.row',{result:signed(report.result),revenue:host.money(report.revenue),cost:host.money(report.operatingCost),invested:host.money(report.invested)})))));}}
  }

  // ---- one goal at a time --------------------------------------------------------------------------
  const goals=el('.objective-card'),goalToggle=make('button',{id:'objective-toggle',type:'button','aria-expanded':'false','data-no-translate':''});goals.append(goalToggle);
  goalToggle.onclick=()=>{const open=goals.classList.toggle('flow-expanded');goalToggle.setAttribute('aria-expanded',String(open));renderGoals();};
  function renderGoals():void {
    const goal=currentGoal(host.state(),host.objectives()),rows=[...goals.querySelectorAll<HTMLElement>('.objective-row')],open=goals.classList.contains('flow-expanded');
    goals.classList.add('flow-goals');goals.classList.toggle('flow-all-done',goal===null);
    rows.forEach((row,index)=>row.classList.toggle('flow-current',goal?index===goal.index:index===rows.length-1));
    put(goalToggle,translate(open?'flow.goals.less':goal===null?'flow.goals.done':'flow.goals.all'));
  }

  // ---- menu copy -----------------------------------------------------------------------------------
  setText(el('#new-game span'),'flow.menu.ride.title');setText(el('#new-game small'),'flow.menu.ride.copy');

  function sync():void {host.refreshCash();renderCard();renderSuggest();renderQuick();bank.sync();cards.settle();advisor.sync();renderMoney();renderRewards();renderEvents();renderLineNote();renderGoals();}
  const observer=new MutationObserver(()=>sync());for(const selector of ['#station-planner','#planner','#operations-panel'])observer.observe(el(selector),{attributes:true,attributeFilter:['hidden','data-phase','data-mode']});
  /** True when the action that is about to be announced has just earned a milestone banner: the banner is then the only voice. */
  const speaking=()=>{const before=spoken;renderRewards();return spoken!==before;};
  return {sync,renderCard,openStationTool,speaking,contextCard:cards.render};
}
