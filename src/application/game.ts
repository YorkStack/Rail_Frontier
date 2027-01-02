import {SPAN_COST_WEIGHT} from '../content/wear.js';
import { executeCommand, baseCommandHandlers, type CommandHandlers } from './commands.js';
import { constructionCommandHandlers } from './construction.js';
import { stationCommandHandlers } from './stations.js';
import { sidingCommandHandlers } from './siding.js';
import { trainCommandHandlers } from './trains.js';
import { routeCommandHandlers } from './routes.js';
import { electrificationCommandHandlers } from './electrification.js';
import { starterAidCommandHandlers } from './starter-aid.js';
import { bankCommandHandlers } from './bank.js';
import { extendTrainCommandHandlers } from './extend-train.js';
import { eventCommandHandlers } from './events.js';
import { pausesOnCards,waitingCards } from '../simulation/events.js';
import { reconcileWear } from '../simulation/wear.js';
import { hazardLines,surveyHazard,surveyMissingHazards,type HazardLine } from '../simulation/hazard.js';
import type { CommandEnvelope, CommandResult, GameApplication, WorldRenderer } from './ports.js';
import { freezeCommittedState,snapshotState } from './snapshot.js';
import type { GameState, Speed } from '../domain/model.js';
import { validateState } from '../persistence/save.js';
import { compileCurve } from '../rail/geometry.js';
import { engineeringSpans,quoteTrack, type EngineeringQuote } from '../rail/planner.js';
import { SimulationClock } from '../simulation/clock.js';
import type { GridTerrain } from '../world/terrain.js';
import {EngineeredTerrain} from '../world/engineered-terrain.js';
import { createSimulationSystems } from '../simulation/systems.js';
import {evaluateObjectives} from '../simulation/objectives.js';
import {updateLearningAfterCommand,updateLearningFromSimulation} from '../ui/tutorial.js';

export interface GameOptions {
  handlers?:CommandHandlers;
  stepSystems?:(state:GameState)=>void;
  initialSpeed?:Speed;
}

export interface FrameState {
  previous:Readonly<GameState>;
  current:Readonly<GameState>;
  alpha:number;
  steps:number;
  backlogSeconds:number;
}

export class RailFrontierGame implements GameApplication {
  private state:GameState;
  private published:Readonly<GameState>;
  private previousPublished:Readonly<GameState>;
  private readonly handlers:CommandHandlers;
  private readonly stepSystems:(state:GameState)=>void;
  private clock:SimulationClock;
  private runtimeSpeed:Speed;
  readonly terrain:EngineeredTerrain;

  /** The natural ground, before any earthwork: hazards of new track are measured against it. */
  private readonly ground:GridTerrain;
  constructor(initialState:GameState,baseTerrain:GridTerrain,options:GameOptions={}) {
    this.ground=baseTerrain;
    this.state=this.surveyed(validateState(structuredClone(initialState)));
    updateLearningFromSimulation(this.state);
    this.state=freezeCommittedState(validateState(this.state));
    this.terrain=new EngineeredTerrain(baseTerrain,this.state.operations.terrain);
    this.published=snapshotState(this.state);
    this.previousPublished=this.published;
    this.handlers={...baseCommandHandlers,...constructionCommandHandlers,...stationCommandHandlers,...sidingCommandHandlers,...trainCommandHandlers,...routeCommandHandlers,...electrificationCommandHandlers,...starterAidCommandHandlers,...bankCommandHandlers,...extendTrainCommandHandlers,...eventCommandHandlers,...options.handlers};
    this.stepSystems=options.stepSystems??createSimulationSystems();
    this.runtimeSpeed=options.initialSpeed??1;
    this.clock=new SimulationClock(()=>this.step());
  }

  get speed():Speed {return this.runtimeSpeed;}

  dispatch(envelope:CommandEnvelope):CommandResult {
    const expected=this.state.operations.lastCommandSequence+1;
    if(!Number.isSafeInteger(envelope.sequence)||envelope.sequence!==expected)return {ok:false,reason:`Expected command sequence ${expected}`};
    try {
      const working=structuredClone(this.state);
      const effect=executeCommand(working,envelope.command,{terrain:this.terrain,speed:this.runtimeSpeed},this.handlers);
      updateLearningAfterCommand(working,envelope.command,effect.createdIds);
      // Goals such as connecting two towns are met by building, so they are checked without waiting for the clock.
      if(envelope.command.type!=='setSpeed')evaluateObjectives(working);
      // New track gets its wear record and its hazards, measured on the natural ground.
      this.surveyed(working);
      working.operations.lastCommandSequence=envelope.sequence;
      const committed=freezeCommittedState(validateState(working));
      this.terrain.publish(committed.operations.terrain);
      this.state=committed;
      this.previousPublished=this.published;
      this.published=snapshotState(committed);
      if(effect.speed!==undefined)this.runtimeSpeed=effect.speed;
      return {ok:true,createdIds:[...effect.createdIds]};
    } catch(error) {
      return {ok:false,reason:error instanceof Error?error.message:String(error)};
    }
  }

  /** Wear records for all track, and hazards for track that has none: new track, and the whole railway of an older save once. */
  private surveyed(state:GameState):GameState {reconcileWear(state);surveyMissingHazards(state,this.ground);return state;}

  snapshot():Readonly<GameState> {return this.published;}

  previewTrack(curve:Parameters<typeof compileCurve>[0]):EngineeringQuote {
    return quoteTrack(compileCurve(curve),this.terrain);
  }

  /** Hazard lines for a planned line, measured on the natural ground, each with the price of avoiding it when building.
   * `groundCostPerM` is the quoted price of a metre of ground track on this line. */
  previewHazards(curves:readonly Parameters<typeof compileCurve>[0][],groundCostPerM:number):HazardLine[] {
    const campaignId=this.state.campaignId;
    return hazardLines(curves.map(curve=>surveyHazard(curve,engineeringSpans(quoteTrack(compileCurve(curve),this.terrain)).map(({startM,endM,kind})=>({startM,endM,kind})),this.ground,campaignId)),campaignId,groundCostPerM);
  }

  /** The hazards of each planned curve, and the line's length weighted as construction cost weighs it (a metre of bridge
   * counts ten, of tunnel fifteen): the quoted price divided by it is the price of a metre of ground track. */
  previewHazardSurvey(curves:readonly Parameters<typeof compileCurve>[0][]):{hazards:ReturnType<typeof surveyHazard>[];weightedM:number} {
    let weightedM=0;const hazards=curves.map(curve=>{const spans=engineeringSpans(quoteTrack(compileCurve(curve),this.terrain)).map(({startM,endM,kind})=>({startM,endM,kind}));for(const span of spans)weightedM+=(span.endM-span.startM)*SPAN_COST_WEIGHT[span.kind];return surveyHazard(curve,spans,this.ground,this.state.campaignId);});
    return {hazards,weightedM};
  }
  /** A decision card waits and cards stop the clock: the game does not advance until it is answered or set aside. */
  get awaitingCard():boolean {return pausesOnCards(this.state)&&waitingCards(this.state).length>0;}

  advance(realSeconds:number,maxSteps=240):FrameState {
    if(this.awaitingCard){this.clock.reset();return {previous:this.published,current:this.published,steps:0,alpha:1,backlogSeconds:0};}
    const result=this.clock.advance(realSeconds,this.runtimeSpeed,maxSteps);
    return {previous:this.previousPublished,current:this.published,...result};
  }

  pauseForVisibility():void {this.runtimeSpeed=0;}

  replaceState(nextState:GameState):void {
    this.state=this.surveyed(validateState(structuredClone(nextState)));updateLearningFromSimulation(this.state);this.state=freezeCommittedState(validateState(this.state));this.terrain.publish(this.state.operations.terrain);
    this.published=snapshotState(this.state);
    this.previousPublished=this.published;
    this.runtimeSpeed=0;
    this.clock=new SimulationClock(()=>this.step());
  }

  /** Test builds only: the probe places events and wear by changing the committed state; the speed is kept. */
  debugMutate(change:(state:GameState)=>void):void {const working=structuredClone(this.state) as GameState;change(working);const speed=this.runtimeSpeed;this.replaceState(working);this.runtimeSpeed=speed;}

  private step():void {
    this.previousPublished=this.published;
    this.state.tick++;
    // The clock may hold several steps; none of them runs past a card that has just opened.
    if(this.awaitingCard){this.state.tick--;return;}
    this.stepSystems(this.state);
    updateLearningFromSimulation(this.state);
    this.published=snapshotState(this.state);
  }
}

export interface AnimationEnvironment {
  now():number;
  requestFrame(callback:(time:number)=>void):number;
  cancelFrame(id:number):void;
  hidden():boolean;
  listenVisibility(callback:()=>void):()=>void;
}

export function browserAnimationEnvironment():AnimationEnvironment {
  return {
    now:()=>performance.now(),
    requestFrame:callback=>requestAnimationFrame(callback),
    cancelFrame:id=>cancelAnimationFrame(id),
    hidden:()=>document.hidden,
    listenVisibility:callback=>{document.addEventListener('visibilitychange',callback);return ()=>document.removeEventListener('visibilitychange',callback);}
  };
}

/** Owns RAF, visibility timing and renderer disposal for one production session. */
export class GameSession {
  private request:number|null=null;
  private last=0;
  private removeVisibility:(()=>void)|null=null;
  private disposed=false;
  constructor(readonly game:RailFrontierGame,private readonly renderer:WorldRenderer,private readonly environment:AnimationEnvironment=browserAnimationEnvironment()) {}
  start():void {
    if(this.disposed)throw new Error('Session is disposed');
    if(this.request!==null)return;
    this.last=this.environment.now();
    this.removeVisibility=this.environment.listenVisibility(()=>this.visibilityChanged());
    this.request=this.environment.requestFrame(time=>this.frame(time));
  }
  stop():void {
    if(this.request!==null)this.environment.cancelFrame(this.request);
    this.request=null;
    this.removeVisibility?.();
    this.removeVisibility=null;
  }
  dispose():void {
    if(this.disposed)return;
    this.stop();
    this.renderer.dispose();
    this.disposed=true;
  }
  private visibilityChanged():void {
    this.last=this.environment.now();
    if(this.environment.hidden())this.game.pauseForVisibility();
  }
  private frame(time:number):void {
    if(this.request===null)return;
    const delta=Math.max(0,(time-this.last)/1000);
    this.last=time;
    const state=this.game.advance(delta);
    this.renderer.update(state.previous,state.current,this.game.speed===0?1:state.alpha);
    this.request=this.environment.requestFrame(next=>this.frame(next));
  }
}
