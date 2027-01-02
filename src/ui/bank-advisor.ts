import {advisorActions} from './advisor-actions.js';
import {adviserSells} from '../simulation/career-locks.js';
import type {CommandResult,GameCommand} from '../application/ports.js';
import type {GameState,Id,Vec3} from '../domain/model.js';
import {translate,translateSource} from '../i18n/index.js';
import {advise,type Opportunity} from '../simulation/advisor.js';
import {ECONOMY_INTERVAL_TICKS} from '../simulation/clock.js';
import type {Terrain} from '../world/terrain.js';
import {suggestRoute,type RouteSuggestion} from './suggest-route.js';
import {disclosure,opportunityText,type AdvisorWords} from './bank-advisor-text.js';
import type {Coupler} from './bank-coupler.js';
import './bank.css';

export interface AdvisorHost {
  state():Readonly<GameState>;session():object;
  dispatch(command:GameCommand):CommandResult;
  toast(message:string):void;money(amount:number):string;
  bankContext():{terrain:Pick<Terrain,'sample'>};
  openStation(townId?:Id<'town'>):void;openPlanner():void;openOffice():void;
  placeStationGhost(position:{x:number;z:number},degrees:number|null):void;
  focus(position:Vec3):void;
  suggest(suggestion:RouteSuggestion):void;
  /** Opens the office with this train as the one-click offer; with a wagon it is a freight train. */
  offerTrain(stationIds:readonly [Id<'station'>,Id<'station'>],wagonId:string|null,monthlyProfit:number|null,/** Freight wagons, where not the usual two. */wagons?:number):void;
  /** Opens the form that gives a waiting train its line. */
  assignTrain(trainId:Id<'train'>):void;
  refreshCash():void;
}

const el=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!;
const put=(node:Element,text:string)=>{if(node.textContent!==text)node.textContent=text;};
const show=(node:HTMLElement,visible:boolean)=>{if(node.hidden===visible)node.hidden=!visible;};
function make<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},...children:(Node|string)[]):HTMLElementTagNameMap[K] {
  const node=document.createElement(tag);for(const [name,value] of Object.entries(attributes))node.setAttribute(name,value);node.append(...children);return node;
}

export function createAdvisorFlow(host:AdvisorHost,words:()=>AdvisorWords,coupler:Coupler) {
  const t=translate,open=()=>host.state().learning?.status!=='active';
  const office=make('div',{id:'advisor-office',class:'office-section','data-no-translate':''},make('p',{class:'office-heading'}),make('p',{id:'advisor-intro'}),
    make('article',{id:'advisor-top'},make('p',{id:'advisor-top-text'}),make('p',{id:'advisor-top-funding'}),make('button',{type:'button',id:'advisor-top-action',class:'gold'})),
    disclosure('advisor-more',make('ul',{id:'advisor-list'})));
  el('#company-report').closest('.office-section')!.before(office);
  const bulb=make('button',{type:'button',id:'advisor-hint','data-no-translate':'',hidden:''},make('span',{'aria-hidden':'true'},'💡'),make('b'));el('.session-tools').prepend(bulb);
  let list:Opportunity[]=[],key='',shownKey='',session:object|null=null,seenTop:string|null=null;
  const ordered=(item:Opportunity)=>item.action.type==='extend-train'&&coupler.waiting(item.action.trainId,item.action.vehicleId);
  function refresh():void {
    const state=host.state(),next=`${Math.floor(state.tick/ECONOMY_INTERVAL_TICKS)}|${state.railway.revision}|${state.stations.length}|${state.trains.map(train=>`${train.vehicleIds.length}${train.routeId?'r':''}${state.operations.trainServices[train.id]?.orderedVehicleIds?.join('+')??''}`).join(',')}|${state.routes.length}|${state.company.bank.loans.length}`;
    if(next===key)return;key=next;const found=open()?advise(state,host.bankContext().terrain):[];
    // What is ordered already is no news: it goes to the end of the list, and the lamp does not light for it.
    list=[...found.filter(item=>!ordered(item)),...found.filter(ordered)];
  }
  const actionLabel=(item:Opportunity):string=>{const action=item.action;
    return action.type==='plan-line'?action.needsStation?t('advisor.action.station',{town:host.state().towns.find(town=>town.id===action.needsStation)?.name??''}):action.stationAt?t('advisor.action.station-at'):t('advisor.action.plan-line'):action.type==='extend-train'?coupler.waiting(action.trainId,action.vehicleId)?t('train.extend.ordered',{cost:host.money(item.cost)}):t(item.kind==='supply-town'||item.kind==='run-freight'?'train.extend.freight':'train.extend.coach',{cost:host.money(item.cost)}):action.type==='buy-train'&&action.wagonId?t('advisor.action.buy-freight'):action.type==='expand-station'?t(`advisor.action.expand-station.${action.option}`):t(`advisor.action.${action.type}`);};
  function extend(trainId:Id<'train'>,vehicleId:string):void {
    const outcome=coupler.request(trainId,vehicleId);
    if(outcome.kind==='done'){host.toast(t('train.extend.done',{cost:host.money(outcome.cost)}));host.refreshCash();key='';}
    // A moving train gets its wagon at the next stop; anything else is a lasting obstacle.
    else if(outcome.kind==='pending')host.toast(t('train.extend.pending'));
    else if(outcome.kind==='blocked')host.toast(outcome.reason==='platform'?t('train.extend.platform'):outcome.reason==='cash'?t('train.extend.cash',{missing:host.money(Math.max(0,outcome.status.cost-host.state().company.cash))}):t('train.extend.unavailable'));
    else host.toast(translateSource(outcome.reason));
  }
  function act(item:Opportunity):void {
    const action=item.action,state=host.state();
    if(action.type==='extend-train'){extend(action.trainId,action.vehicleId);return;}
    if(action.type==='open-office'){host.openOffice();return;}
    // Loop and station expansion show their own preview with the price; nothing is bought here.
    if(action.type==='build-loop'){advisorActions.buildLoop?.(action.routeId);return;}
    if(action.type==='expand-station'){advisorActions.expandStation?.(action.stationId,action.option);return;}
    if(action.type==='connect-siding'){advisorActions.connectSiding?.(action.industryId);return;}
    if(action.type==='buy-train'){host.offerTrain(action.stationIds,action.wagonId,item.monthlyProfit,action.wagons);return;}
    if(action.type==='assign-train'){host.assignTrain(action.trainId);return;}
    if(action.needsStation){host.openStation(action.needsStation);return;}
    if(action.stationAt){host.openStation();host.placeStationGhost(action.stationAt,null);return;}
    host.openPlanner();const suggestion=suggestRoute(state,action.stationIds);
    if(suggestion&&action.stationIds.includes(suggestion.from.stationId)&&action.stationIds.includes(suggestion.to.stationId))host.suggest(suggestion);
  }
  function render():void {
    const state=host.state();
    if(session!==host.session()){session=host.session();key='';seenTop=null;}
    refresh();const top=list[0]??null,visible=open();
    // The lamp in the top bar lights when a new best tip appears; opening the office puts it out.
    const officeOpen=!el('#operations-panel').hidden&&el('#operations-panel').dataset.mode==='office';
    if(officeOpen||seenTop===null)seenTop=top?.id??'';
    show(bulb,visible&&top!==null&&!ordered(top)&&top.id!==seenTop&&!officeOpen);if(!bulb.hidden){put(bulb.querySelector('b')!,t('advisor.hud'));bulb.title=opportunityText(top!,host.money,words());}
    show(office,visible);if(!visible||el('#operations-panel').hidden)return;
    const now=`${key}|${document.documentElement.lang}|${state.company.cash>=(top?.cost??0)}`;if(now===shownKey)return;shownKey=now;
    put(office.querySelector('.office-heading')!,t('advisor.heading'));put(el('#advisor-intro'),t(top?'advisor.intro':'advisor.empty'));
    show(el('#advisor-top'),top!==null);const rest=list.slice(1);show(el('#advisor-more'),rest.length>0);
    const describe=(item:Opportunity,text:HTMLElement,funding:HTMLElement,button:HTMLButtonElement)=>{put(text,opportunityText(item,host.money,words()));text.classList.toggle('warning',item.warning);
      put(funding,item.funding==='unknown'||item.cost===0?'':t(`advisor.funding.${item.funding}`));funding.dataset.funding=item.funding;put(button,actionLabel(item));button.disabled=item.action.type==='extend-train'&&coupler.waiting(item.action.trainId,item.action.vehicleId);button.onclick=()=>{act(item);render();};
      // On Rolling Line the adviser names the chance; once a train has earned, the buying is the player's own.
      show(button,adviserSells(state)||item.action.type==='open-office'||item.action.type==='assign-train');};
    if(top)describe(top,el('#advisor-top-text'),el('#advisor-top-funding'),el<HTMLButtonElement>('#advisor-top-action'));
    put(el('#advisor-more>button'),t('advisor.more',{count:rest.length}));
    el('#advisor-list').replaceChildren(...rest.map(item=>{const text=make('p'),funding=make('small'),button=make('button',{type:'button'}),row=make('li',{'data-kind':item.kind},text,funding,button);describe(item,text,funding,button);return row;}));
  }
  bulb.onclick=()=>{el<HTMLButtonElement>('#company-office').click();office.scrollIntoView({block:'start'});el<HTMLButtonElement>('#advisor-top-action').focus({preventScroll:true});};
  return {sync:render,current:()=>{refresh();return list;},
    /** The best tip as the office shows it: its sentence, the words on its button, and the button's deed. */
    best:():{text:string;label:string;act():void}|null=>{refresh();if(!adviserSells(host.state()))return null;const top=list.find(item=>!(item.action.type==='extend-train'&&coupler.waiting(item.action.trainId,item.action.vehicleId)))??null;return top?{text:opportunityText(top,host.money,words()),label:actionLabel(top),act:()=>act(top)}:null;}};
}
