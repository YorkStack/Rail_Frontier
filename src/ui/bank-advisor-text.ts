import {industryName} from '../content/industries.js';
import {translate,translateSource} from '../i18n/index.js';
import {estimateBand,type Opportunity} from '../simulation/advisor.js';

/** How the active calendar names an instalment period and a payback time. The bank and the adviser share them. */
export interface AdvisorWords {per:string;term:(months:number)=>string}

function make<K extends keyof HTMLElementTagNameMap>(tag:K,attributes:Record<string,string>={},...children:(Node|string)[]):HTMLElementTagNameMap[K] {
  const node=document.createElement(tag);for(const [name,value] of Object.entries(attributes))node.setAttribute(name,value);node.append(...children);return node;
}
/** A button that opens and closes the block after it. The office's own disclosure is the only <details> there. */
export function disclosure(id:string,...content:Node[]):HTMLDivElement {
  const button=make('button',{type:'button',class:'bank-disclosure','aria-expanded':'false','aria-controls':`${id}-body`}),body=make('div',{id:`${id}-body`,hidden:''},...content);
  button.onclick=()=>{const open=body.hidden;body.hidden=!open;button.setAttribute('aria-expanded',String(open));};
  return make('div',{id},button,body);
}

/** The adviser's sentence for one opportunity, in the active language. The bank quotes the same sentence. */
export function opportunityText(opportunity:Opportunity,money:(amount:number)=>string,words:AdvisorWords):string {
  const {key,params}=opportunity.reason,values:Record<string,string|number>={...params,...(typeof params.sites==='number'?{count:params.sites}:{}),per:words.per,term:words.term(opportunity.paybackMonths??0)};
  for(const [name,amount] of Object.entries(opportunity.reason.money))values[name]=money(amount);
  if(typeof params.cargo==='string')values.cargo=translate(`advisor.cargo.${params.cargo}`);
  for(const name of ['raw','lacks','cargo2'])if(typeof params[name]==='string')values[name]=translate(`advisor.cargo.${params[name]}`);
  for(const name of ['from','to'] as const){const works=params[`${name}At`],nth=Number(params[`${name}Nth`]??1);if(typeof works==='string')values[name]=translateSource(industryName(works))+(nth>1?` ${nth}`:'');}
  for(const [name,works] of [['from',params.fromWorks],['to',params.toWorks]] as const)if(typeof works==='string')values[name]=translate('siding.stop',{works:translateSource(industryName(works))});
  for(const name of ['industry','source','supplier','works'])if(typeof params[name]==='string')values[name]=translateSource(industryName(params[name] as string));
  // A works is named with the station it loads at: on the map it may lie some way from the line.
  if(typeof params.sourceStation==='string'&&typeof values.source==='string')values.source=translate('advisor.works.at',{works:values.source,station:params.sourceStation});
  // A rough estimate is a span, not a figure to the last hundred.
  if(opportunity.estimated&&typeof opportunity.reason.money.cost==='number'){const band=estimateBand(opportunity.reason.money.cost);values.cost=translate('advisor.cost.span',{low:money(band.low),high:money(band.high)});}
  if(typeof params.buyerWorks==='string')values.buyer=translateSource(industryName(params.buyerWorks));
  return translate(key,values);
}

