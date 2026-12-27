import type {GameState} from '../domain/model.js';
import type {GridTerrain,Heightfield} from '../world/terrain.js';
import {validateState} from '../persistence/save.js';
import type {CampaignContent,ContentRegistry} from '../content/registry.js';
import {RailFrontierGame} from './game.js';
import type {WorldRenderer} from './ports.js';
import {resetPhaseTimings,timed,timedAsync} from './startup-timing.js';

/** The steps of preparing a session, in order. A listener may return a promise; the host waits for it, which lets a loading
 * indicator paint before the next step blocks the main thread. */
export type SessionPhase='terrain'|'scene'|'models'|'scenery';
export type SessionProgress=(phase:SessionPhase)=>void|Promise<void>;
export interface PreparedWorldRenderer extends WorldRenderer {loadAssets(progress?:SessionProgress):Promise<void>}
export interface WorldRendererFactory<Renderer extends PreparedWorldRenderer=PreparedWorldRenderer> {
  create(terrain:GridTerrain,state:GameState,content:CampaignContent):Renderer;
  dispose():void;
}
interface ActiveSession<Renderer extends PreparedWorldRenderer> {game:RailFrontierGame;terrain:GridTerrain;renderer:Renderer;content:CampaignContent}

/** Builds candidate sessions off-screen and publishes only fully prepared content. */
export class ActiveSessionHost<Renderer extends PreparedWorldRenderer=PreparedWorldRenderer> {
  private active:ActiveSession<Renderer>|null=null;
  private switching=false;
  constructor(private readonly registry:ContentRegistry,private readonly renderers:WorldRendererFactory<Renderer>) {}
  get game():RailFrontierGame {if(!this.active)throw new Error('Session host is not initialized');return this.active.game;}
  get renderer():Renderer {if(!this.active)throw new Error('Session host is not initialized');return this.active.renderer;}
  get terrain():GridTerrain {if(!this.active)throw new Error('Session host is not initialized');return this.active.terrain;}
  get content():CampaignContent {if(!this.active)throw new Error('Session host is not initialized');return this.active.content;}
  async initialize(initial:GameState,progress?:SessionProgress):Promise<void> {if(this.active)throw new Error('Session host is already initialized');this.active=await this.prepare(initial,1,progress);}
  async replace(candidate:GameState,progress?:SessionProgress):Promise<Readonly<GameState>> {
    if(!this.active)throw new Error('Session host is not initialized');
    if(this.switching)throw new Error('A session switch is already in progress');
    this.switching=true;
    try {
      const next=await this.prepare(candidate,0,progress),previous=this.active;
      this.active=next;
      previous.renderer.dispose();
      return next.game.snapshot();
    } finally {this.switching=false;}
  }
  dispose():void {this.active?.renderer.dispose();this.active=null;this.renderers.dispose();}
  private async prepare(value:GameState,initialSpeed:0|1,progress?:SessionProgress):Promise<ActiveSession<Renderer>> {
    resetPhaseTimings();await progress?.('terrain');
    const state=timed('validate state',()=>validateState(structuredClone(value))),content=this.registry.resolve(state),baseTerrain:Heightfield=timed('generate terrain',()=>content.worldGenerator.generate(state.world)),game=timed('game and engineered terrain',()=>new RailFrontierGame(state,baseTerrain,{initialSpeed})),terrain=game.terrain;
    await progress?.('scene');const renderer=timed('build scene',()=>this.renderers.create(terrain,state,content));
    try {await progress?.('models');await timedAsync('load and place assets',()=>renderer.loadAssets(progress));return {game,terrain,renderer,content};}
    catch(error){renderer.dispose();throw error;}
  }
}
