import type { GameCommand } from './ports.js';
import type { GameState, Speed } from '../domain/model.js';
import type { Terrain } from '../world/terrain.js';

export interface CommandContext {terrain:Terrain;speed:Speed}
export interface CommandEffect {createdIds:string[];speed?:Speed}
export type CommandHandler<C extends GameCommand=GameCommand>=(state:GameState,command:C,context:Readonly<CommandContext>)=>CommandEffect;
export type CommandHandlers={
  [K in GameCommand['type']]?:CommandHandler<Extract<GameCommand,{type:K}>>
};

const finitePosition=(value:{x:number;y:number;z:number})=>Number.isFinite(value.x)&&Number.isFinite(value.y)&&Number.isFinite(value.z);

/** Shared reference checks run before feature handlers and therefore before any mutation. */
export function validateCommand(state:GameState,command:GameCommand):void {
  switch(command.type) {
    case 'setSpeed':
      if(![0,1,2,4,8].includes(command.speed))throw new Error('Invalid simulation speed');
      return;
    case 'buildTrack':
    case 'buildAlignment': {
      if(!Number.isSafeInteger(command.expectedRevision)||command.expectedRevision!==state.railway.revision)throw new Error('Track preview is stale');
      if(!Number.isSafeInteger(command.quotedCost)||command.quotedCost<0)throw new Error('Invalid quoted cost');
      if(command.type==='buildAlignment'&&(command.curves.length<1||command.curves.length>127))throw new Error('An alignment must contain 1 to 127 sections');
      for(const anchor of [command.from,command.to]) {
        if('nodeId' in anchor&&!state.railway.nodes.some(node=>node.id===anchor.nodeId))throw new Error(`Unknown rail anchor: ${anchor.nodeId}`);
        if('position' in anchor&&!finitePosition(anchor.position))throw new Error('Invalid rail anchor position');
      }
      return;
    }
    case 'expandStation':
      if(!Number.isSafeInteger(command.expectedRevision)||command.expectedRevision!==state.railway.revision)throw new Error('Station preview is stale');
      if(!Number.isSafeInteger(command.quotedCost)||command.quotedCost<0)throw new Error('Invalid quoted cost');
      if(!state.stations.some(station=>station.id===command.stationId))throw new Error(`Unknown station: ${command.stationId}`);
      if(command.option!=='track'&&command.option!=='goods-shed')throw new Error('Unknown station expansion');
      return;
    case 'connectSiding':
      if(!Number.isSafeInteger(command.expectedRevision)||command.expectedRevision!==state.railway.revision)throw new Error('Siding preview is stale');
      if(!Number.isSafeInteger(command.quotedCost)||command.quotedCost<0)throw new Error('Invalid quoted cost');
      if(!state.industries.some(industry=>industry.id===command.industryId))throw new Error(`Unknown industry: ${command.industryId}`);
      if(command.curves.length<2||command.curves.length>127)throw new Error('A siding must contain 2 to 127 sections');
      {const anchor=command.from;
        if('nodeId' in anchor&&!state.railway.nodes.some(node=>node.id===anchor.nodeId))throw new Error(`Unknown rail anchor: ${anchor.nodeId}`);
        if('position' in anchor&&!finitePosition(anchor.position))throw new Error('Invalid rail anchor position');}
      return;
    case 'dismissAdvice':
      if(typeof command.key!=='string'||command.key.length<1||command.key.length>120)throw new Error('Invalid advice key');
      return;
    case 'buildLevelCrossing':
      if(!Number.isSafeInteger(command.expectedRevision)||command.expectedRevision!==state.railway.revision)throw new Error('Track preview is stale');
      if(!Number.isSafeInteger(command.quotedCost)||command.quotedCost<0)throw new Error('Invalid quoted cost');
      if(!Number.isFinite(command.position.x)||!Number.isFinite(command.position.z))throw new Error('Invalid crossing position');
      return;
    case 'buildPassingLoop':
      if(!Number.isSafeInteger(command.expectedRevision)||command.expectedRevision!==state.railway.revision)throw new Error('Track preview is stale');
      if(!Number.isSafeInteger(command.quotedCost)||command.quotedCost<0)throw new Error('Invalid quoted cost');
      if(!state.railway.edges.some(edge=>edge.id===command.edgeId))throw new Error(`Unknown track: ${command.edgeId}`);
      if(!Number.isFinite(command.edgeDistanceM)||command.edgeDistanceM<0||!Number.isFinite(command.usableLengthM)||(command.side!==1&&command.side!==-1))throw new Error('Invalid passing loop');
      return;
    case 'placeStation':
      if(!Number.isSafeInteger(command.expectedRevision)||command.expectedRevision!==state.railway.revision)throw new Error('Station preview is stale');
      if(!Number.isSafeInteger(command.quotedCost)||command.quotedCost<0)throw new Error('Invalid quoted cost');
      if(!Number.isFinite(command.position.x)||!Number.isFinite(command.position.z)||!Number.isFinite(command.orientationRad))throw new Error('Invalid station placement');
      if(command.classId.length===0)throw new Error('Station class is required');
      return;
    case 'buildStation':
      if(!state.railway.nodes.some(node=>node.id===command.nodeId))throw new Error(`Unknown station node: ${command.nodeId}`);
      if(command.classId.length===0)throw new Error('Station class is required');
      return;
    case 'upgradeStation':
      if(!state.stations.some(station=>station.id===command.stationId))throw new Error(`Unknown station: ${command.stationId}`);
      if(command.classId.length===0)throw new Error('Station class is required');
      return;
    case 'purchaseTrain':
      if(!state.stations.some(station=>station.id===command.stationId))throw new Error(`Unknown purchase station: ${command.stationId}`);
      if(command.locomotiveId.length===0||command.vehicleIds.some(id=>id.length===0))throw new Error('Vehicle IDs are required');
      return;
    case 'extendTrain':
      if(!state.trains.some(train=>train.id===command.trainId))throw new Error(`Unknown train: ${command.trainId}`);
      if(command.vehicleIds.length===0||command.vehicleIds.some(id=>id.length===0))throw new Error('Vehicle IDs are required');
      return;
    case 'orderWagon':
      if(!state.trains.some(train=>train.id===command.trainId))throw new Error(`Unknown train: ${command.trainId}`);
      if(command.vehicleId.length===0)throw new Error('Vehicle IDs are required');
      return;
    case 'createRoute':
      if(command.stops.length<2)throw new Error('A route needs at least two stops');
      if(command.stops.length>512)throw new Error('A route cannot exceed 512 stops');
      if(command.mode!=='shuttle'&&command.mode!=='loop')throw new Error('Unknown route mode');
      for(const stop of command.stops)if(!state.stations.some(station=>station.id===stop))throw new Error(`Unknown route stop: ${stop}`);
      return;
    case 'electrifyRoute':
      if(!state.routes.some(route=>route.id===command.routeId))throw new Error(`Unknown route: ${command.routeId}`);
      return;
    case 'assignRoute':
      if(!state.trains.some(train=>train.id===command.trainId))throw new Error(`Unknown train: ${command.trainId}`);
      if(!state.routes.some(route=>route.id===command.routeId))throw new Error(`Unknown route: ${command.routeId}`);
      return;
    case 'acceptLoan':
      if(!Number.isSafeInteger(command.amount)||command.amount<=0||!Number.isSafeInteger(command.expectedInstalment)||command.expectedInstalment<=0||!Number.isInteger(command.termMonths))throw new Error('Invalid loan request');
      if(!command.plan.build&&!command.plan.train)throw new Error('A loan needs a plan');
      return;
    case 'repayLoan':
      if(!state.company.bank.loans.some(loan=>loan.id===command.loanId))throw new Error(`Unknown loan: ${command.loanId}`);
      if(!Number.isSafeInteger(command.amount)||command.amount<=0)throw new Error('Invalid repayment amount');
      return;
    case 'dismissTutorial':
      if(state.learning?.status!=='active')throw new Error('No active introduction');
  }
}

export const baseCommandHandlers:CommandHandlers={
  setSpeed:(_state,command)=>({createdIds:[],speed:command.speed}),
  dismissTutorial:(state)=>{if(state.learning)state.learning.status='dismissed';return {createdIds:[]};}
};

export function executeCommand(state:GameState,command:GameCommand,context:Readonly<CommandContext>,handlers:CommandHandlers):CommandEffect {
  validateCommand(state,command);
  const handler=handlers[command.type] as CommandHandler|undefined;
  if(!handler)throw new Error(`${command.type} is not implemented`);
  return handler(state,command,context);
}
