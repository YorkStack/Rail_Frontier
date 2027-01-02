import type { GameState, Transaction } from '../domain/model.js';

const deepFreeze=<T>(value:T):T=>{
  // Children are frozen before their owner, so a frozen root is frozen all the way down.
  if(value!==null&&typeof value==='object'&&!Object.isFrozen(value)){for(const child of Object.values(value))deepFreeze(child);Object.freeze(value);}
  return value;
};
/** An immutable value needs no copy; anything still mutable is detached first. */
const detach=<T>(value:T):T=>Object.isFrozen(value)?value:deepFreeze(structuredClone(value));

/** Freeze what only commands replace, on a state the caller owns. Each command works on a new, unfrozen clone, so
 * later snapshots can share these parts instead of copying them on every tick. */
export function freezeCommittedState<T extends GameState>(state:T):T {
  deepFreeze(state.world);deepFreeze(state.railway);deepFreeze(state.operations.infrastructure);deepFreeze(state.operations.terrain);
  // Track condition and hazards change once a day or by command, and are then replaced, never edited in place.
  deepFreeze(state.operations.wear.edges);deepFreeze(state.operations.wear.turnouts);deepFreeze(state.operations.wear.hazards);deepFreeze(state.operations.events.chronicle);
  for(const entry of state.company.ledger)Object.freeze(entry);
  return state;
}

/** UI cannot mutate the live simulation through a snapshot, even from plain JavaScript. */
export function snapshotState(state:GameState):Readonly<GameState> {
  const {company,operations}=state,fields=(value:object)=>Object.freeze(Object.fromEntries(Object.entries(value).map(([key,item])=>[key,detach(item)])));
  const ledger=Object.freeze(company.ledger.map(entry=>detach<Transaction>(entry)));
  return Object.freeze({...fields({...state,company:null,operations:null}),company:Object.freeze({...company,ledger,bank:detach(company.bank)}),operations:Object.freeze({...fields({...operations,wear:null,events:null}),wear:fields(operations.wear),events:fields(operations.events)})}) as unknown as Readonly<GameState>;
}
