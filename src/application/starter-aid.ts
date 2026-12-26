import {drawLoan,founderLoanTerms} from '../simulation/bank.js';
import {postGrant} from '../simulation/finance.js';
import {starterAidStatus} from '../simulation/starter-aid.js';
import type {CommandHandlers} from './commands.js';

/**
 * The one-time starter aid. It is paid as a founder loan with soft terms: a low fixed rate and a year
 * before the first instalment. During the guided introduction, which stays free of the bank, it is
 * still the plain grant it used to be. A save that received the grant keeps it as a grant.
 */
export const starterAidCommandHandlers:CommandHandlers={claimStarterAid:state=>{
  const status=starterAidStatus(state);
  if(status.used)throw new Error('Starter aid was already used');
  if(!status.available)throw new Error('Starter aid is not available');
  if(state.learning?.status==='active'){postGrant(state,status.amount,state.company.id,'Starter aid');return {createdIds:[]};}
  const loanId=drawLoan(state,founderLoanTerms(state,status.amount));state.company.bank.founderLoanUsed=true;
  return {createdIds:[loanId]};
}};
