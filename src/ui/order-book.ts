import type {CommandResult,GameCommand} from '../application/ports.js';
import {commissionWeight} from '../content/career.js';
import {orderRules} from '../content/orders.js';
import type {Commission,OrderOffer} from '../domain/career.js';
import type {GameState} from '../domain/model.js';
import {translate} from '../i18n/index.js';
import {acceptRefusal,commissionProgress,exposureLimit,exposureOf,liquidMeans,tableCost} from '../simulation/orders.js';
import {difficultyLevels} from '../content/career.js';

/** What the order book needs from the shell. */
export interface OrderBookHost {
  state():Readonly<GameState>;
  dispatch(command:GameCommand):CommandResult;
  toast(message:string):void;money(amount:number):string;
}
const put=(node:Element,text:string)=>{if(node.textContent!==text)node.textContent=text;};
function make<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},...children:(Node|string)[]):HTMLElementTagNameMap[K] {
  const node=document.createElement(tag);for(const [name,value] of Object.entries(attributes))node.setAttribute(name,value);node.append(...children);return node;
}
const dayOf=(state:Pick<GameState,'tick'>)=>Math.floor(state.tick/1200);
const townName=(state:Readonly<GameState>,townId:string|undefined)=>state.towns.find(town=>town.id===townId)?.name??'';

/** The words of an offer or a commission: who asks, for what, in the giver's own voice. */
export function orderWords(state:Readonly<GameState>,order:OrderOffer,money:(amount:number)=>string) {
  const objective=order.objective,town=townName(state,objective.type==='line'?objective.toTownId:objective.townId),from=objective.type==='line'?townName(state,objective.fromTownId):'',quantity=objective.type==='line'?0:objective.quantity;
  const params={town,to:town,from,quantity,days:order.durationDays},key=`orders.tpl.${order.templateId}`;
  const objectiveLine=objective.type==='deliver'?translate('orders.objective.deliver',{quantity,cargo:translate(`advisor.cargo.${objective.cargo}`),town}):objective.type==='connect'?translate('orders.objective.connect',{town,quantity}):translate('orders.objective.line',{from,to:town,grade:objective.maxGradePermille/10,ceiling:money(objective.costCeiling)});
  return {title:translate(`${key}.title`,params),giver:translate(`${key}.giver`,params),brief:translate(`${key}.brief`,params),hazard:translate(`${key}.hazard`,params),objective:objectiveLine};
}
/** The short line for the chip in the top bar. */
export function commissionChip(state:Readonly<GameState>,commission:Commission,money:(amount:number)=>string):string {
  const words=orderWords(state,commission,money),progress=commissionProgress(state,commission),left=Math.max(0,commission.deadlineDay-dayOf(state));
  return commission.objective.type==='line'?translate('orders.chip.line',{title:words.title,days:left}):translate('orders.chip',{title:words.title,done:progress.done,of:progress.of});
}

export function createOrderBook(host:OrderBookHost) {
  const panel=make('aside',{id:'order-book',class:'career-dialog',role:'dialog','aria-labelledby':'order-book-title','data-no-translate':'',hidden:''},
    make('header',{},make('div',{},make('p',{class:'quick-eyebrow'}),make('h2',{id:'order-book-title'})),make('button',{type:'button',id:'order-book-close',class:'square'},'×')),make('div',{id:'order-book-body'}));
  document.querySelector('#app')!.append(panel);
  const body=panel.querySelector<HTMLElement>('#order-book-body')!;
  let view:{kind:'list'}|{kind:'offer';index:number}|{kind:'abandon'}={kind:'list'},key='',returnFocus:HTMLElement|null=null;
  const close=()=>{if(panel.hidden)return;panel.hidden=true;view={kind:'list'};key='';returnFocus?.focus();returnFocus=null;};
  const open=(from:HTMLElement|null=null)=>{returnFocus=from??(document.activeElement instanceof HTMLElement?document.activeElement:null);panel.hidden=false;view={kind:'list'};key='';render();(body.querySelector<HTMLElement>('button')??panel.querySelector<HTMLElement>('#order-book-close')!).focus();};
  panel.querySelector<HTMLButtonElement>('#order-book-close')!.onclick=close;
  panel.addEventListener('keydown',event=>{if(event.key!=='Escape')return;event.stopPropagation();if(view.kind==='list')close();else {view={kind:'list'};render();body.querySelector<HTMLElement>('button')?.focus();}});

  const terms=(state:Readonly<GameState>,order:OrderOffer):HTMLElement=>{
    const objective=order.objective,means=liquidMeans(state),loss=exposureOf(order),list=make('ul',{class:'order-terms'}),line=(text:string,kind='')=>list.append(make('li',kind?{'data-term':kind}:{},text));
    line(orderWords(state,order,host.money).objective,'objective');line(translate('orders.term.deadline',{days:order.durationDays}),'deadline');
    line(translate(order.riskClass==='W'?'orders.term.stake':'orders.term.deposit',{amount:host.money(order.deposit)}),'deposit');
    line(objective.type==='line'?translate('orders.term.subsidy',{percent:objective.subsidyPercent,amount:host.money(order.reward),held:Math.round(orderRules.holdbackShare*100),units:orderRules.holdbackTraffic}):translate('orders.term.reward',{amount:host.money(order.reward)}),'reward');
    line(translate(order.riskClass==='W'?'orders.term.loss.stake':order.penalty>0?'orders.term.loss':'orders.term.loss.deposit',{amount:host.money(loss),penalty:host.money(order.penalty),share:means>0?Math.max(1,Math.round(loss*100/means)):100}),'loss');
    line(translate('orders.term.experience',{weight:commissionWeight[order.riskClass]}),'experience');
    return list;
  };
  const badges=(order:OrderOffer)=>make('p',{class:'order-badges'},make('span',{class:'order-class','data-class':order.riskClass},translate(`orders.class.${order.riskClass}`)),make('span',{class:'order-band','data-band':order.band},translate(`orders.band.${order.band}`)));
  const head=(state:Readonly<GameState>,order:OrderOffer)=>{const words=orderWords(state,order,host.money);return [badges(order),make('h3',{},words.title),make('p',{class:'order-giver'},words.giver),make('p',{class:'order-brief'},document.documentElement.lang==='de'?`„${words.brief}“`:`“${words.brief}”`)];};

  function offerCard(state:Readonly<GameState>,offer:OrderOffer):HTMLElement {
    const read=make('button',{type:'button','data-offer':String(offer.index)},translate('orders.action.view'));read.onclick=()=>{view={kind:'offer',index:offer.index};render();panel.scrollTop=0;body.querySelector<HTMLElement>('button.gold, button')?.focus({preventScroll:true});};
    return make('article',{class:'order-offer','data-template':offer.templateId},...head(state,offer),terms(state,offer),make('p',{class:'order-until'},translate('orders.offers.until',{days:Math.max(0,offer.expiresDay-dayOf(state))})),read);
  }
  /** The accept dialog: the gap between today and the figure asked, and the hazard. No shopping list. */
  function offerDetail(state:Readonly<GameState>,offer:OrderOffer):HTMLElement[] {
    const objective=offer.objective,words=orderWords(state,offer,host.money),town=townName(state,objective.type==='line'?objective.toTownId:objective.townId),refusal=acceptRefusal(state,offer),limit=exposureLimit(state),means=liquidMeans(state);
    const gap=objective.type==='deliver'?translate(offer.baseline>0?'orders.gap.deliver':'orders.gap.deliver.none',{days:offer.durationDays,baseline:offer.baseline,quantity:objective.quantity}):objective.type==='connect'?translate('orders.gap.connect',{town}):translate('orders.gap.line',{from:townName(state,objective.fromTownId),to:town,table:host.money(tableCost(state.towns.find(item=>item.id===objective.fromTownId)!,state.towns.find(item=>item.id===objective.toTownId)!)),ceiling:host.money(objective.costCeiling)});
    const sign=make('button',{type:'button',class:'gold',id:'order-sign'},translate('orders.action.accept')),back=make('button',{type:'button',id:'order-back'},translate('orders.action.back')),status=make('p',{id:'order-status',role:'status'},refusal==='none'?'':translate(`orders.refused.${refusal}`));
    sign.disabled=refusal!=='none';
    sign.onclick=()=>{const result=host.dispatch({type:'acceptCommission',round:offer.round,index:offer.index});if(!result.ok){put(status,translate(result.reason));return;}host.toast(translate('orders.toast.signed',{title:words.title,days:offer.durationDays}));view={kind:'list'};key='';render();body.querySelector<HTMLElement>('button')?.focus();};
    back.onclick=()=>{view={kind:'list'};render();body.querySelector<HTMLElement>(`[data-offer="${offer.index}"]`)?.focus();};
    return [...head(state,offer),make('h4',{},translate('orders.gap.heading')),make('p',{id:'order-gap'},gap),...(objective.type==='deliver'?[make('p',{class:'order-note'},translate('orders.gap.loaded')),make('p',{class:'order-note'},translate('orders.band.share',{share:offer.reach>0?Math.round(objective.quantity*100/offer.reach):0}))]:[]),
      make('h4',{},translate('orders.hazard.heading')),make('p',{id:'order-hazard'},words.hazard),terms(state,offer),
      make('p',{class:'order-note',id:'order-stake'},translate(objective.type==='line'?'orders.stake.note.line':'orders.stake.note',{amount:host.money(exposureOf(offer)),deposit:host.money(offer.deposit),reward:host.money(offer.reward)})),
      make('p',{class:'order-note',id:'order-exposure'},translate('orders.exposure',{limit:host.money(limit),share:Math.round(difficultyLevels[state.career!.difficulty].exposureLimit*100),means:host.money(means)})),status,make('div',{class:'success-actions'},sign,back)];
  }
  function running(state:Readonly<GameState>,active:Commission):HTMLElement {
    const words=orderWords(state,active,host.money),progress=commissionProgress(state,active),left=Math.max(0,active.deadlineDay-dayOf(state)),objective=active.objective;
    const text=objective.type!=='line'?translate('orders.running.progress',{done:progress.done,of:progress.of,days:left}):!progress.line?.joined?translate('orders.running.line.none',{days:left}):progress.done>0?translate('orders.running.line.load',{grade:progress.line.gradePermille/10,cost:host.money(progress.line.cost),days:left}):translate('orders.running.line.broken',{grade:progress.line.gradePermille/10,limit:objective.maxGradePermille/10,cost:host.money(progress.line.cost),ceiling:host.money(objective.costCeiling),days:left});
    const bar=make('progress',{id:'order-progress',max:String(progress.of),value:String(progress.done),'aria-label':text});
    const actions=make('div',{class:'order-actions'});
    if(view.kind==='abandon') {
      const yes=make('button',{type:'button',id:'order-abandon-yes'},translate('orders.action.abandon.yes',{amount:host.money(active.deposit)})),no=make('button',{type:'button',id:'order-abandon-no'},translate('orders.action.abandon.no'));
      yes.onclick=()=>{const result=host.dispatch({type:'abandonCommission'});host.toast(result.ok?translate('orders.toast.abandoned',{title:words.title}):translate(result.reason));view={kind:'list'};key='';render();};
      no.onclick=()=>{view={kind:'list'};render();body.querySelector<HTMLElement>('#order-abandon')?.focus();};actions.append(yes,no);
    } else {const abandon=make('button',{type:'button',id:'order-abandon'},translate('orders.action.abandon'));abandon.onclick=()=>{view={kind:'abandon'};render();body.querySelector<HTMLElement>('#order-abandon-no')?.focus();};actions.append(abandon);}
    return make('article',{class:'order-running','data-template':active.templateId},make('h3',{},words.title),make('p',{class:'order-giver'},words.giver),make('p',{class:'order-objective'},words.objective),bar,make('p',{id:'order-progress-text'},text),actions);
  }
  function history(state:Readonly<GameState>):HTMLElement[] {
    const rows=[...state.orders!.history].reverse().slice(0,12).flatMap(item=>{const words=orderWords(state,item,host.money),status=item.status==='kept'?translate('orders.status.kept',{amount:host.money(item.paid)}):translate(`orders.status.${item.status}`);
      return [make('li',{'data-status':item.status},translate('orders.history.row',{day:item.closedDay??0,title:words.title,status})),...(item.holdback?[make('li',{class:'order-note'},translate('orders.history.holdback',{amount:host.money(item.holdback.amount),needed:item.holdback.needed,traffic:item.holdback.traffic}))]:[])];});
    return [make('h4',{},translate('orders.history.heading')),rows.length?make('ul',{class:'order-history'},...rows):make('p',{class:'order-note'},translate('orders.history.none'))];
  }
  function render():void {
    const state=host.state(),orders=state.orders;if(panel.hidden||!orders||!state.career)return;
    const active=orders.active,progress=active?commissionProgress(state,active):null;
    const next=`${JSON.stringify(view)}|${dayOf(state)}|${orders.round}|${orders.offers.map(offer=>offer.templateId).join()}|${active?.templateId??''}|${progress?.done??''}|${progress?.line?.joined??''}|${orders.history.length}|${orders.history.filter(item=>item.holdback).map(item=>item.holdback!.traffic).join()}|${Math.round(state.company.cash/100_000)}|${document.documentElement.lang}`;
    if(next===key)return;key=next;
    put(panel.querySelector('.quick-eyebrow')!,translate('orders.offers.rule'));put(panel.querySelector('#order-book-title')!,translate('orders.title'));panel.querySelector('#order-book-close')!.setAttribute('aria-label',translate('orders.close'));
    const focused=document.activeElement instanceof HTMLElement&&body.contains(document.activeElement)?document.activeElement.id||document.activeElement.dataset.offer&&`[data-offer="${document.activeElement.dataset.offer}"]`:null;
    if(view.kind==='offer'){const offer=orders.offers.find(item=>item.index===(view as {index:number}).index);if(offer){body.replaceChildren(...offerDetail(state,offer));panel.dataset.view='offer';restore(focused);return;}view={kind:'list'};}
    panel.dataset.view='list';
    body.replaceChildren(make('h4',{},translate('orders.running.heading')),active?running(state,active):make('p',{class:'order-note',id:'order-none-running'},translate('orders.running.none')),
      make('h4',{},translate('orders.offers.heading')),...(orders.offers.length?orders.offers.map(offer=>offerCard(state,offer)):[make('p',{class:'order-note',id:'order-no-offers'},translate('orders.offers.none',{day:(orders.round+1)*orderRules.roundDays}))]),...history(state));
    restore(focused);
  }
  const restore=(focused:string|null|undefined|false)=>{if(!focused)return;const node=body.querySelector<HTMLElement>(focused.startsWith('[')?focused:`#${CSS.escape(focused)}`);node?.focus();};
  return {open,close,sync:render,isOpen:()=>!panel.hidden};
}
