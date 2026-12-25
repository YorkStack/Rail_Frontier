import {postGrant} from '../simulation/finance.js';
import {starterAidStatus} from '../simulation/starter-aid.js';
import type {CommandHandlers} from './commands.js';

export const starterAidCommandHandlers:CommandHandlers={claimStarterAid:state=>{
  const status=starterAidStatus(state);
  if(status.used)throw new Error('Starter aid was already used');
  if(!status.available)throw new Error('Starter aid is not available');
  postGrant(state,status.amount,state.company.id,'Starter aid');
  return {createdIds:[]};
}};
