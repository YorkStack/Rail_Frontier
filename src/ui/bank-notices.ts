import {bankTerms} from '../content/bank.js';
import type {GameState,Id,Money} from '../domain/model.js';
import {loanOwed} from '../simulation/bank.js';
import {bankCalendar} from '../simulation/bank-credit-line.js';

export interface BankSnapshot {
  loans:{id:Id<'loan'>;missedInRow:number;rescue:boolean;monthsPaid:number;owed:Money;arrears:Money;instalment:Money}[];
  repaid:number;
  /** Missed instalments in a row from which the overdue amount costs penalty interest. */
  penaltyAt:number;
}
export const bankSnapshot=(state:Pick<GameState,'company'|'campaignId'|'daysPerYear'>):BankSnapshot=>({
  loans:state.company.bank.loans.map(loan=>({id:loan.id,missedInRow:loan.missedInRow,rescue:loan.rescue,monthsPaid:loan.monthsPaid,owed:loanOwed(loan),arrears:loan.arrears,instalment:loan.instalment})),
  repaid:state.company.bank.loansRepaid,penaltyAt:bankCalendar(state).periods(bankTerms(state.campaignId).rescueAfterMissed-1)
});

export type BankNoticeKind='paid'|'missed'|'penalty'|'rescue'|'recovered'|'repaid';
/** `amount` is what the notice is about (paid, overdue or repaid); `rest` is what is still owed. */
export interface BankNotice {kind:BankNoticeKind;amount:Money;rest:Money}

/**
 * What changed at the bank between two looks at the company, worst news last so it is the message that stays.
 * Instalments of several loans paid on the same day are one notice. A loan that is new says nothing here:
 * signing it has its own message.
 */
export function bankNotices(before:BankSnapshot,after:BankSnapshot):BankNotice[] {
  const notices:BankNotice[]=[],rest=after.loans.reduce((sum,loan)=>sum+loan.owed,0);let paid=0;
  const worst:BankNotice[]=[];
  for(const was of before.loans) {
    const now=after.loans.find(loan=>loan.id===was.id);
    if(!now){if(after.repaid>before.repaid)notices.push({kind:'repaid',amount:was.owed,rest});continue;}
    if(now.rescue&&!was.rescue)worst.push({kind:'rescue',amount:now.arrears,rest:now.owed});
    else if(was.rescue&&!now.rescue)notices.push({kind:'recovered',amount:0,rest:now.owed});
    else if(now.missedInRow>was.missedInRow) {
      if(was.missedInRow<after.penaltyAt&&now.missedInRow>=after.penaltyAt)worst.push({kind:'penalty',amount:now.arrears,rest:now.owed});
      else if(was.missedInRow===0)worst.push({kind:'missed',amount:now.arrears,rest:now.owed});
    } else if(now.monthsPaid>was.monthsPaid)paid+=Math.max(0,was.owed-now.owed)||now.instalment;
  }
  if(paid>0)notices.unshift({kind:'paid',amount:paid,rest});
  return [...notices,...worst];
}
