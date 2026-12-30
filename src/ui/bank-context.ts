import {extendTrainStatus} from '../application/extend-train.js';
import type {WorldSelection} from '../application/ports.js';
import type {GameState,Id} from '../domain/model.js';
import {translate,translateSource} from '../i18n/index.js';
import {townNeeds} from '../simulation/town-needs.js';
import {freightOutlets,freightSupply,townMaterialPerDay,type FreightOutlet} from '../simulation/freight-forecast.js';
import {localProducers} from '../simulation/town-development.js';
import {industryDefinition,industryName} from '../content/industries.js';
import {tariffTable} from '../content/tariffs.js';
import {MATERIAL_BONUS_PER_UNIT} from '../content/town-growth.js';
import {RailNetwork} from '../rail/graph.js';
import {townCardLines,wagonChoices,type Coupler} from './bank-coupler.js';
import './bank.css';

export interface ContextHost {state():Readonly<GameState>;toast(message:string):void;money(amount:number):string;refreshCash():void}

function make<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},...children:(Node|string)[]):HTMLElementTagNameMap[K] {
  const node=document.createElement(tag);for(const [name,value] of Object.entries(attributes))node.setAttribute(name,value);node.append(...children);return node;
}
const put=(node:Element,text:string)=>{if(node.textContent!==text)node.textContent=text;};
const show=(node:HTMLElement,visible:boolean)=>{if(node.hidden===visible)node.hidden=!visible;};

/** Additions to the selection card: how a town grows, and coupling a coach or freight wagon to a train. */
export function createContextCards(host:ContextHost,coupler:Coupler) {
  const t=translate,metrics=document.querySelector<HTMLElement>('#context-metrics')!;
  const hint=make('p',{id:'context-town-hint','data-no-translate':'',hidden:''});
  const actions=make('div',{id:'context-train-actions','data-no-translate':'',hidden:''},
    make('button',{type:'button','data-wagon':'coach'}),make('button',{type:'button','data-wagon':'freight'}),make('p',{id:'context-train-status',role:'status'}));
  // The hint stands above the numbers, where it is seen without scrolling; the card's own button stays the one gold action.
  metrics.before(hint);metrics.after(actions);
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
  // The card is refreshed several times a second; the outlets change only with the railway and the stations.
  let outletKey='',outletList:FreightOutlet[]=[];
  const outletsOf=(state:Readonly<GameState>,industryId:Id<'industry'>):FreightOutlet[]=>{const key=`${industryId}|${state.railway.revision}|${state.stations.length}|${state.railway.edges.length}`;if(key!==outletKey){outletKey=key;outletList=freightOutlets(state,new RailNetwork(state.railway),industryId);}return outletList;};
  /** Called after the shell has filled the card for the current selection. */
  function render(selection:WorldSelection|null):void {
    const state=host.state(),town=selection?.kind==='town'?townNeeds(state).find(need=>need.townId===selection.id):undefined,train=selection?.kind==='train'?state.trains.find(item=>item.id===selection.id):undefined;
    show(hint,Boolean(town?.growth.limit));show(actions,Boolean(train)&&state.learning?.status!=='active');
    if(town) {
      const lines=townCardLines(town);
      const cargo=t(`advisor.cargo.${town.material.kind}`),works=localProducers(state,town.townId)[0];
      metrics.append(metric(t('town.phase.label'),t(lines.phase)),metric(t('town.store.label',{cargo}),t('town.store.value',lines.store)),metric(t('town.sites.label'),t(lines.sites.key,{count:lines.sites.count,cargo})),
        // What the railway can sell here, so freight needs no guessing.
        metric(t('freight.town.buys.label'),works?t('freight.town.local'):t('freight.town.buys',{units:Math.round(townMaterialPerDay(state,town.townId)),cargo,bonus:host.money(MATERIAL_BONUS_PER_UNIT)})));
      if(lines.hint)put(hint,t(lines.hint,{cargo}));
    }
    if(selection?.kind==='industry') {
      // What the works itself still lacks: every input, who makes it, and whether a train brings it.
      const supply=freightSupply(state,selection.id);
      if(supply.length)metrics.append(metric(t('freight.needs.label'),supply.map(item=>t(item.sourceDefinitionId===null?'freight.needs.none':item.carried?'freight.needs.carried':'freight.needs.missing',{cargo:t(`advisor.cargo.${item.kind}`),source:translateSource(industryName(item.sourceDefinitionId??''))})).join(' · ')));
      // Who buys what this works makes, and what a unit earns on the track that is there.
      const outlets=outletsOf(state,selection.id),name=(outlet:FreightOutlet)=>'townId' in outlet.buyer?state.towns.find(item=>item.id===(outlet.buyer as {townId:string}).townId)?.name??'':translateSource(industryName(outlet.buyer.definitionId));
      if(outlets.length) {
        const kinds=[...new Set(outlets.map(outlet=>outlet.kind))],tariff=tariffTable(state.campaignId).freight;
        metrics.append(metric(t('freight.buyers.label'),kinds.map(kind=>[...new Set(outlets.filter(outlet=>outlet.kind===kind).map(name))].join(', ')).join(' · ')),
          metric(t('freight.earns.label'),kinds.map(kind=>{const best=outlets.find(outlet=>outlet.kind===kind&&outlet.farePerUnit!==null);
            return best?t('freight.earns.line',{fare:host.money(best.farePerUnit!),cargo:t(`advisor.cargo.${kind}`),buyer:name(best),km:(Math.round(best.lengthM!/100)/10).toLocaleString(document.documentElement.lang||'en')}):t('freight.earns.tariff',{base:host.money(tariff.basePerUnit),perKm:host.money(tariff.perUnitKm)});}).join(' · ')));
      } else if(Object.keys(industryDefinition(state.industries.find(item=>item.id===selection.id)?.definitionId??'')?.outputs??{}).length)metrics.append(metric(t('freight.buyers.label'),t('freight.buyers.none')));
    }
    if(!train||actions.hidden)return;
    const choices=wagonChoices(state,train);
    for(const kind of ['coach','freight'] as const) {
      const button=actions.querySelector<HTMLButtonElement>(`[data-wagon=${kind}]`)!,vehicleId=choices[kind];show(button,vehicleId!==null);if(!vehicleId)continue;
      const check=extendTrainStatus(state,train.id,[vehicleId]),waiting=coupler.waiting(train.id,vehicleId);
      put(button,t(waiting?'train.extend.waiting':kind==='coach'?'train.extend.coach':'train.extend.freight',{cost:host.money(check.cost)}));
      button.disabled=waiting||check.blocked==='platform'||check.blocked==='unknown-vehicle';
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
