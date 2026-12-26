/** The opening line of a region, built, with helpers for turnouts and passing loops. */
import type {GameCommand} from '../src/application/ports.js';
import type {GameState} from '../src/domain/model.js';
import {RailNetwork} from '../src/rail/graph.js';
import {quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {buildCommand,plannedOpening,type Region} from './bank-fixture.js';
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {trackClasses} from '../src/content/track-classes.js';
import type {Vec3} from '../src/domain/model.js';
import {evaluateCorridorAlternatives} from '../src/rail/corridor-alternatives.js';
import {captureTerrainWindow,hydrateTerrainWindow} from '../src/rail/terrain-window.js';
import {generateWishCandidates} from '../src/rail/wish-corridor.js';
import {resolveBranchEnds,withJunctions} from '../src/ui/branch-planning.js';

export function builtOpening(region:Region='norway'){
  const world=plannedOpening(region),built=world.dispatch(buildCommand(world.game.snapshot(),world.choice));
  if(!built.ok)throw new Error(built.reason);
  const snapshot=()=>world.game.snapshot() as Readonly<GameState>,network=()=>new RailNetwork(snapshot().railway);
  const dispatch=(command:GameCommand)=>world.dispatch(command);
  /** Buys the recommended train and starts it on the shuttle, as the railway office's one button does. */
  const startTrain=()=>{const offer=quickServicePlan(snapshot()) as QuickServiceOffer;if(offer.kind!=='ready')throw new Error(JSON.stringify(offer));const started=runQuickService(offer,dispatch);if(!started.ok)throw new Error(JSON.stringify(started));return started;};
  return {...world,dispatch,snapshot,network,startTrain};
}

/** What the track tool does with a finished sketch whose end lies on an open line: turnout,
 * planner request with the turnout's direction and grade, options priced with the turnout. */
export function planBranchLikeInterface(world:ReturnType<typeof builtOpening>,sketch:Vec3[]){
  const state=world.snapshot(),terrain=world.game.terrain,ends=resolveBranchEnds(state,world.network().geometry,sketch,'local');if(!ends)throw new Error('The sketch does not touch an open line');
  for(const wide of [false,true]) {
    const window=hydrateTerrainWindow(captureTerrainWindow(terrain,ends.anchors,wide?1400:850));
    const candidates=generateWishCandidates({anchors:ends.anchors,tangents:ends.tangents,endpointGrades:ends.endpointGrades,terrain:window,trackClass:trackClasses.local,candidateBudget:wide?15:9,maxOffsetM:wide?300:60,searchExpansionBudget:wide?12_000:6_000});
    const options=evaluateCorridorAlternatives(candidates,terrain,trackClasses.local,true).flatMap(item=>{try{return [withJunctions(item,ends,state as GameState,terrain,'local')];}catch{return [];}});
    if(options.length){const choice=options[0]!;return {ends,options,choice,command:{type:'buildAlignment' as const,curves:choice.curves,from:{position:choice.curves[0]!.p0},to:{position:choice.curves.at(-1)!.p3},quotedCost:choice.cost,expectedRevision:state.railway.revision,trackClassId:'local' as const,rulesVersion:ENGINEERING_RULES_VERSION}};}
  }
  throw new Error('No buildable branch');
}
