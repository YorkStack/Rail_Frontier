import type {GameState,Id,Money} from '../domain/model.js';
import {financeStatus,type FinanceStatus} from '../simulation/finance.js';
import {starterAidStatus} from '../simulation/starter-aid.js';

export type FinanceNotice='overdrawn'|'limitReached'|'recovered';

/** The one account message worth showing when the balance crosses a line; null while nothing changes. */
export function financeTransition(before:FinanceStatus,after:FinanceStatus):FinanceNotice|null {
  if(after.limitReached&&!before.limitReached)return 'limitReached';
  if(after.overdrawn&&!before.overdrawn)return 'overdrawn';
  if(before.overdrawn&&!after.overdrawn)return 'recovered';
  return null;
}

export type MoneyHelp=
  | {kind:'none'}
  | {kind:'aid';amount:Money}
  | {kind:'aid-used'}
  | {kind:'overdrawn'};

/**
 * What to tell a player whose next purchase costs more than the cash at hand.
 * `missing` is the shortfall of the purchase the open tool is quoting; null or 0 means nothing is short.
 */
export function moneyHelp(state:Readonly<GameState>,missing:Money|null):MoneyHelp {
  if(missing===null||missing<=0)return {kind:'none'};
  const aid=starterAidStatus(state);
  if(aid.available)return {kind:'aid',amount:aid.amount};
  if(financeStatus(state).overdrawn)return {kind:'overdrawn'};
  return aid.used?{kind:'aid-used'}:{kind:'none'};
}

/** Another train already runs between two stops of this line: on a single track the second one has to wait. */
export function lineBusy(state:Pick<GameState,'routes'|'trains'>,routeId:Id<'route'>|null,trainId:Id<'train'>|null):boolean {
  const route=state.routes.find(item=>item.id===routeId);if(!route)return false;
  return state.trains.some(train=>{
    if(train.id===trainId||train.routeId===null)return false;
    const other=state.routes.find(item=>item.id===train.routeId);
    return other!==undefined&&other.stops.filter(stop=>route.stops.includes(stop)).length>=2;
  });
}
