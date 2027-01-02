import type {GameCommand} from '../application/ports.js';
import {difficultyLevels,projectLoansAtRank,unlockRank,type UnlockId} from '../content/career.js';
import type {GameState} from '../domain/model.js';

type CareerView=Pick<GameState,'career'>;
/** Free play and companies from before careers have everything open. */
export const unlocked=(state:CareerView,item:UnlockId):boolean=>state.career===null||state.career.rank>=unlockRank[item];
/** The lock a station class, a track class or an extension falls under, if any. */
export const lockOf=(id:string|undefined):UnlockId|null=>id!==undefined&&Object.hasOwn(unlockRank,id)?id as UnlockId:null;
const refuse=(item:UnlockId):never=>{throw new Error(`career.locked.${item}`);};
const check=(state:CareerView,id:string|undefined):void=>{const item=lockOf(id);if(item&&!unlocked(state,item))refuse(item);};

/** Project loans that may run side by side: the bank's own number in free play, fewer at the start of a career. */
export const projectLoanSlots=(state:CareerView,bankLimit:number):number=>state.career?Math.min(bankLimit,projectLoansAtRank[state.career.rank]):bankLimit;

/** Refuses a command that needs something the manager's rank has not opened yet. The message is a locale key. */
export function assertCareerAllows(state:Pick<GameState,'career'|'company'>,command:GameCommand):void {
  if(!state.career)return;
  switch(command.type) {
    case 'placeStation':case 'buildStation':case 'upgradeStation':check(state,command.classId);return;
    case 'expandStation':if(command.option==='goods-shed')check(state,'goods-shed');return;
    case 'buildTrack':case 'buildAlignment':case 'buildPassingLoop':check(state,command.trackClassId);return;
    case 'electrifyRoute':check(state,'electrification');return;
    case 'acceptLoan':
      check(state,command.plan.build?.trackClassId);
      if(state.company.bank.loans.filter(loan=>loan.kind==='project').length>=projectLoansAtRank[state.career.rank])throw new Error('career.locked.loan');
  }
}
/** On Rolling Line the adviser names the chance and leaves the buying to the player once a train has earned. */
export function adviserSells(state:Pick<GameState,'career'|'operations'>):boolean {
  if(!state.career||difficultyLevels[state.career.difficulty].adviserSells)return true;
  return !Object.values(state.operations.trainServices).some(service=>service.revenue>0);
}
