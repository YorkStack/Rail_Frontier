import {extendTrainStatus} from '../application/extend-train.js';
import type {CommandResult,GameCommand} from '../application/ports.js';
import type {GameState,Id,Vec3} from '../domain/model.js';
import {translate,translateSource} from '../i18n/index.js';
import {advise,type Opportunity} from '../simulation/advisor.js';
import {ECONOMY_INTERVAL_TICKS} from '../simulation/clock.js';
import type {Terrain} from '../world/terrain.js';
import {suggestRoute,type RouteSuggestion} from './suggest-route.js';
import {opportunityText,type AdvisorWords} from './bank-advisor-text.js';
import './bank.css';

export interface AdvisorHost {
  state():Readonly<GameState>;session():object;
  dispatch(command:GameCommand):CommandResult;
  toast(message:string):void;money(amount:number):string;
  bankContext():{terrain:Pick<Terrain,'sample'>};
  openStation():void;openPlanner():void;openOffice():void;
  placeStationGhost(position:{x:number;z:number},degrees:number|null):void;
  focus(position:Vec3):void;
  suggest(suggestion:RouteSuggestion):void;
  refreshCash():void;
}

const el=<T extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<T>(selector)!;
const put=(node:Element,text:string)=>{if(node.textContent!==text)node.textContent=text;};
const show=(node:HTMLElement,visible:boolean)=>{if(node.hidden===visible)node.hidden=!visible;};
function make<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},...children:(Node|string)[]):HTMLElementTagNameMap[K] {
  const node=document.createElement(tag);for(const [name,value] of Object.entries(attributes))node.setAttribute(name,value);node.append(...children);return node;
}

export function createAdvisorFlow(host:AdvisorHost,words:()=>AdvisorWords) {
  const t=translate,open=()=>host.state().learning?.status!=='active';
  const office=make('div',{id:'advisor-office',class:'office-section','data-no-translate':''},make('p',{class:'office-heading'}),make('p',{id:'advisor-intro'}),
    make('article',{id:'advisor-top'},make('p',{id:'advisor-top-text'}),make('p',{id:'advisor-top-funding'}),make('button',{type:'button',id:'advisor-top-action',class:'gold'})),
    make('details',{id:'advisor-more'},make('summary'),make('ul',{id:'advisor-list'})));
  el('#company-report').closest('.office-section')!.before(office);
  const bulb=make('button',{type:'button',id:'advisor-hint','data-no-translate':'',hidden:''},make('span',{'aria-hidden':'true'},'💡'),make('b'));el('.session-tools').prepend(bulb);
  let list:Opportunity[]=[],key='',shownKey='',session:object|null=null,seenTop:string|null=null,pending:{trainId:Id<'train'>;vehicleId:string}|null=null;
  function refresh():void {
    const state=host.state(),next=`${Math.floor(state.tick/ECONOMY_INTERVAL_TICKS)}|${state.railway.revision}|${state.stations.length}|${state.trains.map(train=>train.vehicleIds.length).join(',')}|${state.routes.length}|${state.company.bank.loans.length}`;
    if(next===key)return;key=next;list=open()?advise(state,host.bankContext().terrain):[];
  }
  const actionLabel=(item:Opportunity):string=>{const action=item.action;
    return action.type==='plan-line'?action.needsStation?t('advisor.action.station',{town:host.state().towns.find(town=>town.id===action.needsStation)?.name??''}):t('advisor.action.plan-line'):action.type==='extend-train'?t('advisor.action.extend-train',{cost:host.money(item.cost)}):t(`advisor.action.${action.type}`);};
  function extend(trainId:Id<'train'>,vehicleId:string,announce:boolean):void {
    const status=extendTrainStatus(host.state(),trainId,[vehicleId]);
    if(status.ok){const result=host.dispatch({type:'extendTrain',trainId,vehicleIds:[vehicleId]});pending=null;host.toast(result.ok?t('advisor.extend.done',{cost:host.money(status.cost)}):translateSource(result.reason));host.refreshCash();key='';return;}
    // A moving train gets its coach at the next stop; anything else is a lasting obstacle.
    if(status.blocked==='moving'){pending={trainId,vehicleId};if(announce)host.toast(t('advisor.extend.moving'));return;}
    pending=null;if(announce)host.toast(status.blocked==='platform'?t('advisor.extend.platform'):status.blocked==='cash'?t('advisor.extend.cash'):translateSource('Vehicle is not available'));
  }
  function act(item:Opportunity):void {
    const action=item.action,state=host.state();
    if(action.type==='extend-train'){extend(action.trainId,action.vehicleId,true);return;}
    if(action.type==='buy-train'||action.type==='open-office'){host.openOffice();return;}
    if(action.needsStation){const town=state.towns.find(candidate=>candidate.id===action.needsStation);host.openStation();if(town)host.placeStationGhost(town.position,null);return;}
    host.openPlanner();const suggestion=suggestRoute(state,action.stationIds);
    if(suggestion&&action.stationIds.includes(suggestion.from.stationId)&&action.stationIds.includes(suggestion.to.stationId))host.suggest(suggestion);
  }
  function render():void {
    const state=host.state();
    if(session!==host.session()){session=host.session();key='';seenTop=null;pending=null;}
    if(pending&&state.trains.some(train=>train.id===pending!.trainId))extend(pending.trainId,pending.vehicleId,false);
    refresh();const top=list[0]??null,visible=open();
    // The lamp in the top bar lights when a new best tip appears; opening the office puts it out.
    const officeOpen=!el('#operations-panel').hidden&&el('#operations-panel').dataset.mode==='office';
    if(officeOpen||seenTop===null)seenTop=top?.id??'';
    show(bulb,visible&&top!==null&&top.id!==seenTop&&!officeOpen);if(!bulb.hidden){put(bulb.querySelector('b')!,t('advisor.hud'));bulb.title=opportunityText(top!,host.money,words());}
    show(office,visible);if(!visible||el('#operations-panel').hidden)return;
    const now=`${key}|${document.documentElement.lang}|${state.company.cash>=(top?.cost??0)}`;if(now===shownKey)return;shownKey=now;
    put(office.querySelector('.office-heading')!,t('advisor.heading'));put(el('#advisor-intro'),t(top?'advisor.intro':'advisor.empty'));
    show(el('#advisor-top'),top!==null);const rest=list.slice(1);show(el('#advisor-more'),rest.length>0);
    const describe=(item:Opportunity,text:HTMLElement,funding:HTMLElement,button:HTMLButtonElement)=>{put(text,opportunityText(item,host.money,words()));text.classList.toggle('warning',item.warning);
      put(funding,item.funding==='unknown'||item.cost===0?'':t(`advisor.funding.${item.funding}`));funding.dataset.funding=item.funding;put(button,actionLabel(item));button.onclick=()=>{act(item);render();};};
    if(top)describe(top,el('#advisor-top-text'),el('#advisor-top-funding'),el<HTMLButtonElement>('#advisor-top-action'));
    put(el('#advisor-more summary'),t('advisor.more',{count:rest.length}));
    el('#advisor-list').replaceChildren(...rest.map(item=>{const text=make('p'),funding=make('small'),button=make('button',{type:'button'}),row=make('li',{'data-kind':item.kind},text,funding,button);describe(item,text,funding,button);return row;}));
  }
  bulb.onclick=()=>{el<HTMLButtonElement>('#company-office').click();office.scrollIntoView({block:'start'});el<HTMLButtonElement>('#advisor-top-action').focus({preventScroll:true});};
  return {sync:render,current:()=>{refresh();return list;}};
}
