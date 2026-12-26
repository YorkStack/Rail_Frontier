/** The opening line of a region, built, with helpers for turnouts and passing loops. */
import type {GameCommand} from '../src/application/ports.js';
import type {GameState} from '../src/domain/model.js';
import {RailNetwork} from '../src/rail/graph.js';
import {quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {buildCommand,plannedOpening,type Region} from './bank-fixture.js';

export function builtOpening(region:Region='norway'){
  const world=plannedOpening(region),built=world.dispatch(buildCommand(world.game.snapshot(),world.choice));
  if(!built.ok)throw new Error(built.reason);
  const snapshot=()=>world.game.snapshot() as Readonly<GameState>,network=()=>new RailNetwork(snapshot().railway);
  const dispatch=(command:GameCommand)=>world.dispatch(command);
  /** Buys the recommended train and starts it on the shuttle, as the railway office's one button does. */
  const startTrain=()=>{const offer=quickServicePlan(snapshot()) as QuickServiceOffer;if(offer.kind!=='ready')throw new Error(JSON.stringify(offer));const started=runQuickService(offer,dispatch);if(!started.ok)throw new Error(JSON.stringify(started));return started;};
  return {...world,dispatch,snapshot,network,startTrain};
}
