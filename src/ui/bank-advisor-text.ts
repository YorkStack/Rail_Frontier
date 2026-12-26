import {industryName} from '../content/industries.js';
import {translate,translateSource} from '../i18n/index.js';
import type {Opportunity} from '../simulation/advisor.js';

/** How the active calendar names an instalment period and a payback time. The bank and the adviser share them. */
export interface AdvisorWords {per:string;term:(months:number)=>string}

/** The adviser's sentence for one opportunity, in the active language. The bank quotes the same sentence. */
export function opportunityText(opportunity:Opportunity,money:(amount:number)=>string,words:AdvisorWords):string {
  const {key,params}=opportunity.reason,values:Record<string,string|number>={...params,per:words.per,term:words.term(opportunity.paybackMonths??0)};
  for(const [name,amount] of Object.entries(opportunity.reason.money))values[name]=money(amount);
  if(typeof params.cargo==='string')values.cargo=translate(`advisor.cargo.${params.cargo}`);
  for(const name of ['industry','source'])if(typeof params[name]==='string')values[name]=translateSource(industryName(params[name] as string));
  return translate(key,values);
}

