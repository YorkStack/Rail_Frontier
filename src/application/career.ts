import {abandonCommission,acceptCommission} from '../simulation/orders.js';
import type {CommandHandlers} from './commands.js';

/** Career and order-book commands. Each refuses with a locale key as its message. */
export const careerCommandHandlers:CommandHandlers={
  acceptCommission:(state,command)=>{
    if(!Number.isSafeInteger(command.round)||!Number.isSafeInteger(command.index))throw new Error('orders.refused.closed');
    acceptCommission(state,command.round,command.index);return {createdIds:[]};
  },
  abandonCommission:state=>{abandonCommission(state);return {createdIds:[]};},
  putAwayCertificate:state=>{if(!state.career||state.career.certificate===null)throw new Error('career.certificate.none');state.career.certificate=null;return {createdIds:[]};}
};
