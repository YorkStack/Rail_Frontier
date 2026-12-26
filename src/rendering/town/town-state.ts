/** The ONE place where the presentation reads town growth from the game state
 * (`operations.townDevelopment`, save schema 13, src/simulation/town-development.ts).
 * Everything in rendering/town works on `TownView`; if the saved record changes, only
 * `readTownViews` changes.
 *
 * The contract, as the simulation implements it:
 *   - A town starts with `startingBuildings` buildings (ordinals 0..n-1) that saves do not list.
 *   - `slot` always equals `ordinal`: the simulation knows no positions. Which plot an
 *     ordinal stands on is decided in plots.ts.
 *   - A site is described by `siteProgress(site)`: staked, demolition, foundation, shell or
 *     roof, and whether it waits for material.
 *   - A replacement site keeps the old building in `townBuildings` until it is finished;
 *     the presentation takes the old building down as soon as the site opens.
 *   - `year` is the game year from the state's own calendar (360 or 60 days), never wall time.
 */
import type {GameState,Id} from '../../domain/model.js';
import {siteProgress,townBuildings,type SiteStep} from '../../simulation/town-development.js';
import {advanceTownDevelopment} from '../../simulation/town-development.js';
import {MATERIAL_STORE,townPlan as growthRules} from '../../content/town-growth.js';
import {elapsedDays} from '../../simulation/calendar.js';

export interface TownSiteView {
  readonly ordinal:number;readonly step:SiteStep;
  /** 0..1 within the step. Not used for drawing today. */
  readonly progress:number;
  /** Waiting for building material: drawn idle. */
  readonly waiting:boolean;
  /** Game year the site opened; decides the era of the building. */
  readonly year:number;
  readonly replaces:boolean;
}
export interface TownBuildingView {readonly ordinal:number;readonly year:number;readonly generation:number;readonly protected:boolean}
export interface TownView {
  readonly townId:string;readonly phase:1|2|3|4;readonly startingBuildings:number;readonly cap:number;
  /** Every standing building, the starting town included, by ordinal. */
  readonly buildings:readonly TownBuildingView[];
  readonly sites:readonly TownSiteView[];
}
type TownState=Pick<GameState,'world'|'startingYear'|'towns'|'operations'>;

/** Views for every town; a town without a development record (reduced test states) has its starting buildings. */
export function readTownViews(state:TownState):TownView[] {
  const rules=growthRules(state.world.biomeId);
  return state.towns.map(town=>{
    const record=state.operations?.townDevelopment?.[town.id]??{growthPoints:0,materialStock:0,materialReceived:0,satisfaction:0,boardedToday:0,phase:1 as const,sites:[],buildings:[]};
    return {townId:town.id,phase:record.phase,startingBuildings:rules.startingBuildings,cap:rules.buildingCap,
      buildings:townBuildings(state,town.id as Id<'town'>,record).map(({ordinal,year,generation,protected:kept})=>({ordinal,year,generation,protected:kept})),
      sites:record.sites.map(site=>{const {step,progress,waiting}=siteProgress(site);return {ordinal:site.ordinal,step,progress,waiting,year:site.year,replaces:site.replaces};}).sort((a,b)=>a.ordinal-b.ordinal)};
  });
}
/** Changes exactly when something visible changes: not with progress inside a step. */
export function townSignature(state:TownState):string {
  let out='';
  for(const town of state.towns){const record=state.operations?.townDevelopment?.[town.id];if(!record)continue;out+=`${town.id}/${record.phase}/`;for(const site of record.sites){const view=siteProgress(site);out+=`${site.ordinal}${view.step[0]}${view.step[1]}${view.waiting?'w':''},`;}out+='/';for(const building of record.buildings)out+=`${building.ordinal}.${building.generation},`;out+='|';}
  return out;
}

export interface FastForwardOptions {
  /** supplied: the material store is refilled every day. unsupplied: carts only. mixed: sixty days with, sixty without. */
  readonly supply:'supplied'|'unsupplied'|'mixed';
  /** Economic days to run ahead of the game. */
  readonly days:number;
}
/** For tests, screenshots and the probe's fast-forward ONLY: runs the real town rules ahead
 * on a private copy of the state, with every town counted as served. Nothing is written back.
 * The copy advances from the previous call when it can, so asking day after day is cheap. */
export class TownFastForward {
  private copy:GameState|null=null;private key='';private done=0;
  constructor(public options:FastForwardOptions={supply:'supplied',days:0}){}
  set(options:Partial<FastForwardOptions>):void {this.options={...this.options,...options};this.copy=null;}
  /** The state as the towns would be `options.days` later. Only towns, town records and the clock differ. */
  apply(state:Readonly<GameState>):GameState {
    const key=`${state.world.seed}:${state.campaignId}:${state.tick}:${this.options.supply}`;
    if(!this.copy||key!==this.key||this.done>this.options.days){this.copy=structuredClone({...state,company:{...state.company,ledger:[]},trains:[],routes:[]}) as GameState;this.key=key;this.done=0;}
    const copy=this.copy,served=new Set(copy.towns.map(town=>town.id)),start=elapsedDays(state);
    for(;this.done<this.options.days;this.done++){
      const day=start+this.done,supplied=this.options.supply==='supplied'||(this.options.supply==='mixed'&&Math.floor(day/60)%2===0);
      copy.tick=(day+1)*1200;
      for(const town of copy.towns){const record=copy.operations.townDevelopment[town.id];if(!record)continue;record.materialStock=supplied?MATERIAL_STORE:0;if(supplied)record.materialReceived=Math.max(1,record.materialReceived);record.boardedToday=Math.floor(town.population*(supplied?.025:.008));}
      advanceTownDevelopment(copy,served);
    }
    return {...state,tick:copy.tick,towns:copy.towns,operations:{...state.operations,townDevelopment:copy.operations.townDevelopment,townEconomy:copy.operations.townEconomy}} as GameState;
  }
}
