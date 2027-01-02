import {abandonCommission,acceptCommission} from '../simulation/orders.js';
import {trackClasses} from '../content/track-classes.js';
import type {GameState,Money} from '../domain/model.js';
import {stationLine,wantsEstimate} from '../simulation/career.js';
import {suggestedLine} from '../ui/suggested-line.js';
import type {Terrain} from '../world/terrain.js';
import type {CommandHandlers} from './commands.js';
import type {GameCommand} from './ports.js';

/**
 * Before a building order in a career: what the planner would quote for its own suggestion between the two stations the
 * order joins. It is the measure for "below the estimate", taken on the network as it stands before the order, and only
 * for a line that can still earn the commendation, because the search takes a moment.
 */
export function careerLineEstimate(state:Readonly<GameState>,command:GameCommand,terrain:Terrain):Money|null {
  if(!state.career)return null;
  const line=stationLine(state,command);if(!line||!wantsEstimate(state,line)||!Object.hasOwn(trackClasses,line.trackClassId))return null;
  try{return suggestedLine(state,terrain,line.stationIds,line.trackClassId as keyof typeof trackClasses)?.cost??null;}catch{return null;}
}

/** Career and order-book commands. Each refuses with a locale key as its message. */
export const careerCommandHandlers:CommandHandlers={
  acceptCommission:(state,command)=>{
    if(!Number.isSafeInteger(command.round)||!Number.isSafeInteger(command.index))throw new Error('orders.refused.closed');
    acceptCommission(state,command.round,command.index);return {createdIds:[]};
  },
  abandonCommission:state=>{abandonCommission(state);return {createdIds:[]};},
  putAwayCertificate:state=>{if(!state.career||state.career.certificate===null)throw new Error('career.certificate.none');state.career.certificate=null;return {createdIds:[]};}
};
