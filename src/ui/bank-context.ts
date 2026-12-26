import {extendTrainStatus} from '../application/extend-train.js';
import type {WorldSelection} from '../application/ports.js';
import type {GameState,Id} from '../domain/model.js';
import {translate,translateSource} from '../i18n/index.js';
import {townNeeds,type TownNeeds} from '../simulation/town-needs.js';
import {wagonChoices,type Coupler} from './bank-coupler.js';
import './bank.css';

export interface ContextHost {state():Readonly<GameState>;toast(message:string):void;money(amount:number):string;refreshCash():void}

function make<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},...children:(Node|string)[]):HTMLElementTagNameMap[K] {
  const node=document.createElement(tag);for(const [name,value] of Object.entries(attributes))node.setAttribute(name,value);node.append(...children);return node;
}
const put=(node:Element,text:string)=>{if(node.textContent!==text)node.textContent=text;};
const show=(node:HTMLElement,visible:boolean)=>{if(node.hidden===visible)node.hidden=!visible;};

/** What the town card adds about growth, as message keys: size, material store, building sites and what holds the town back. */
export function townCardLines(need:TownNeeds):{phase:string;store:{stored:number;capacity:number};sites:{key:string;count:number};hint:string|null} {
  const sites=need.growth.activeSites,waiting=need.material.waitingSites;
  return {phase:`town.phase.${need.growth.phase}`,store:{stored:need.material.stored,capacity:need.material.capacity},
    sites:sites===0?{key:'town.sites.none',count:0}:waiting>0?{key:'town.sites.waiting',count:waiting}:{key:'town.sites.supplied',count:sites},hint:need.growth.limit?`town.limit.${need.growth.limit}`:null};
}

/** Additions to the selection card: how a town grows, and coupling a coach or freight wagon to a train. */
export function createContextCards(host:ContextHost,coupler:Coupler) {
  const t=translate,metrics=document.querySelector<HTMLElement>('#context-metrics')!;
  const hint=make('p',{id:'context-town-hint','data-no-translate':'',hidden:''});
  const actions=make('div',{id:'context-train-actions','data-no-translate':'',hidden:''},
    make('button',{type:'button','data-wagon':'coach'}),make('button',{type:'button','data-wagon':'freight'}),make('p',{id:'context-train-status',role:'status'}));
  metrics.after(hint,actions);
  const status=actions.querySelector<HTMLElement>('#context-train-status')!;let said='',saidFor='';
  const metric=(label:string,value:string)=>{const node=make('span',{'data-no-translate':'','data-bank-metric':''}),name=make('small',{},label),amount=make('strong',{},value);node.append(name,amount);return node;};
  const announce=(trainId:string,text:string)=>{said=text;saidFor=trainId;};
  function couple(trainId:Id<'train'>,vehicleId:string,freight:boolean):void {
    const outcome=coupler.request(trainId,vehicleId);
    if(outcome.kind==='done'){host.refreshCash();host.toast(t(freight?'train.extend.done.freight':'train.extend.done',{cost:host.money(outcome.cost)}));announce(trainId,'');}
    else if(outcome.kind==='pending')announce(trainId,t('train.extend.pending'));
    else if(outcome.kind==='blocked')announce(trainId,outcome.reason==='platform'?t('train.extend.platform'):outcome.reason==='cash'?t('train.extend.cash',{missing:host.money(Math.max(0,outcome.status.cost-host.state().company.cash))}):t('train.extend.unavailable'));
    else announce(trainId,translateSource(outcome.reason));
  }
  /** Called after the shell has filled the card for the current selection. */
  function render(selection:WorldSelection|null):void {
    const state=host.state(),town=selection?.kind==='town'?townNeeds(state).find(need=>need.townId===selection.id):undefined,train=selection?.kind==='train'?state.trains.find(item=>item.id===selection.id):undefined;
    show(hint,Boolean(town?.growth.limit));show(actions,Boolean(train)&&state.learning?.status!=='active');
    if(town) {
      const lines=townCardLines(town);
      metrics.append(metric(t('town.phase.label'),t(lines.phase)),metric(t('town.store.label'),t('town.store.value',lines.store)),metric(t('town.sites.label'),t(lines.sites.key,{count:lines.sites.count})));
      if(lines.hint)put(hint,t(lines.hint));
    }
    if(!train||actions.hidden)return;
    const choices=wagonChoices(state,train);
    for(const kind of ['coach','freight'] as const) {
      const button=actions.querySelector<HTMLButtonElement>(`[data-wagon=${kind}]`)!,vehicleId=choices[kind];show(button,vehicleId!==null);if(!vehicleId)continue;
      const check=extendTrainStatus(state,train.id,[vehicleId]),waiting=coupler.waiting(train.id,vehicleId);
      put(button,t(waiting?'train.extend.waiting':kind==='coach'?'train.extend.coach':'train.extend.freight',{cost:host.money(check.cost)}));
      button.disabled=waiting||check.blocked==='platform'||check.blocked==='unknown-vehicle';button.classList.toggle('gold',kind==='coach'&&!button.disabled);
      button.title=check.blocked==='platform'?t('train.extend.platform'):'';
      button.onclick=()=>{couple(train.id,vehicleId,kind==='freight');render(selection);};
    }
    const coach=choices.coach?extendTrainStatus(state,train.id,[choices.coach]):null;
    put(status,saidFor===train.id&&said?said:coach?.blocked==='platform'?t('train.extend.platform'):'');
  }
  /** Coupling that waited for a stop reports itself once it happened. */
  function settle():void {
    for(const item of coupler.retry()) {
      if(item.outcome.kind==='done'){host.refreshCash();host.toast(t('train.extend.done',{cost:host.money(item.outcome.cost)}));if(saidFor===item.trainId)said='';}
      else if(item.outcome.kind==='blocked')host.toast(item.outcome.reason==='platform'?t('train.extend.platform'):item.outcome.reason==='cash'?t('train.extend.cash',{missing:host.money(Math.max(0,item.outcome.status.cost-host.state().company.cash))}):t('train.extend.unavailable'));
    }
  }
  return {render,settle};
}
