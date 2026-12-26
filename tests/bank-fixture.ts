/** Shared helpers for the forecast and bank tests: the interface's opening line as a plan, and a plain day runner. */
import {planFigures,type PurchasePlan} from '../src/application/bank-plan.js';
import {RailFrontierGame} from '../src/application/game.js';
import type {GameCommand} from '../src/application/ports.js';
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {trackClasses} from '../src/content/track-classes.js';
import type {GameState} from '../src/domain/model.js';
import type {CorridorAlternative} from '../src/rail/corridor-alternatives.js';
import {accountingMonth} from '../src/simulation/accounting.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {suggestSketch} from '../src/ui/suggest-route.js';
import {openingWorld,planLikeInterface} from './opening-fixture.js';

export const DAY=1200,MONTH=30*DAY;
export type Region='norway'|'rhine'|'tyne';

export const buildCommand=(state:Readonly<GameState>,choice:CorridorAlternative):Extract<GameCommand,{type:'buildAlignment'}>=>({type:'buildAlignment',curves:choice.curves,from:{position:choice.curves[0]!.p0},to:{position:choice.curves.at(-1)!.p3},quotedCost:choice.cost,expectedRevision:state.railway.revision,trackClassId:'local',rulesVersion:ENGINEERING_RULES_VERSION});

/** Two halts and the line the interface suggests between them, not built yet. */
export function plannedOpening(region:Region){
  const world=openingWorld(region),sketch=suggestSketch(world.state,world.game.terrain,world.suggestion,trackClasses.local.constraints),planned=planLikeInterface(world,sketch.points);
  if(!planned.chosen)throw new Error('No buildable opening line');
  const dispatch=(command:GameCommand)=>world.game.dispatch({sequence:world.game.snapshot().operations.lastCommandSequence+1,command});
  const context={terrain:world.game.terrain,speed:0 as const},plan=(choice:CorridorAlternative):PurchasePlan=>({build:buildCommand(world.game.snapshot(),choice),train:null});
  return {...world,planned,choice:planned.chosen,dispatch,context,plan,figures:(choice:CorridorAlternative=planned.chosen!)=>planFigures(world.game.snapshot(),plan(choice),context)};
}

/** The same company with a different amount of cash, as a new game on freshly generated terrain. */
export function gameWithCash(snapshot:Readonly<GameState>,cash:number){
  const state=structuredClone(snapshot) as GameState,delta=cash-state.company.cash;state.company.cash+=delta;state.company.openingCash+=delta;
  const game=new RailFrontierGame(state,campaignContentRegistry.resolve(state).worldGenerator.generate(state.world),{initialSpeed:0});
  return {game,context:{terrain:game.terrain,speed:0 as const},dispatch:(command:GameCommand)=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command})};
}

/** Operating profit (fares minus upkeep and running costs) of each accounting month in the ledger. */
export function monthlyOperatingProfit(state:Readonly<GameState>):Map<number,number> {
  const result=new Map<number,number>();
  for(const entry of state.company.ledger)if(['passenger','mail','freight','maintenance'].includes(entry.category))result.set(accountingMonth(state,entry.tick),(result.get(accountingMonth(state,entry.tick))??0)+entry.amount);
  return result;
}

/** Advance a detached copy of the state by whole days with the real simulation systems. */
export function runDays(state:GameState,days:number,step=createSimulationSystems(),each?:(state:GameState)=>void):GameState {
  for(let i=0;i<days*DAY;i++){state.tick++;step(state);each?.(state);}
  return state;
}
