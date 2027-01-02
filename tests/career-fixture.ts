/** Helpers for tests around the career schema step. */
import {SAVE_GAME_VERSION,SAVE_SCHEMA_VERSION} from '../src/persistence/save.js';
export {SAVE_GAME_VERSION,SAVE_SCHEMA_VERSION};
/** A state as saves held it before careers existed: without the career and order-book blocks. */
export function stateBeforeCareers<T extends object>(state:T):Omit<T,'career'|'orders'> {
  const {career:_career,orders:_orders,...rest}=state as T&{career?:unknown;orders?:unknown};return rest as Omit<T,'career'|'orders'>;
}
/** A save document of today relabelled as an older one must also lose the blocks that did not exist then. */
export const documentBeforeCareers=<D extends {state:object}>(document:D):D=>({...document,state:stateBeforeCareers(document.state)});

import type {DifficultyId} from '../src/domain/career.js';
import type {GameState} from '../src/domain/model.js';
import {careerCompany,type CareerCompany} from '../tools/career-bot.js';

const opened=new Map<DifficultyId,{company:CareerCompany;day30:GameState}>();
/** A career company with the opening built and 30 days run, built once per level; tests work on copies of its state. */
export function openedCareer(difficulty:DifficultyId='rolling'):{company:CareerCompany;state:GameState} {
  let entry=opened.get(difficulty);
  if(!entry){const company=careerCompany(difficulty);company.open();company.run(30);entry={company,day30:structuredClone(company.state())};opened.set(difficulty,entry);}
  else entry.company.game.replaceState(structuredClone(entry.day30));
  return {company:entry.company,state:structuredClone(entry.day30)};
}
/** Moves a copied state to the start of an economic day without running the simulation. */
export const atDay=(state:GameState,day:number):GameState=>{state.tick=day*1200;return state;};
