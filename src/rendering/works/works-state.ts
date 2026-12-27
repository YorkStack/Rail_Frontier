/** What the renderer shows of an industry, derived from its saved state. Pure and cheap:
 * the renderer compares `workSignature` a few times a second and writes instance attributes
 * only for the industries whose signature changed. */
import type {CargoKind,Industry} from '../../domain/model.js';
import type {IndustryRecipe} from '../../domain/operations.js';
import {industryBlocker} from '../../simulation/industry.js';
import type {WorksFill} from './works-catalogue.js';

export type WorkReason='producing'|'inputs'|'storage'|'forced';
export interface WorkStatus {
  /** Machines turn, belts run, chimneys smoke. */
  readonly running:boolean;
  readonly reason:WorkReason;
  /** Tonnes in store, all cargo together. */
  readonly stored:number;
  readonly capacity:number;
}
/** A probe or a tool may hold an industry in one state for a screenshot or a test. */
export type ForcedWork='active'|'stalled'|null;

/** Piles come in four layers; a pile shows its first layer as soon as anything is stored. */
export function fillBucket(amount:number,capacity:number):number {
  if(!(amount>0)||!(capacity>0))return 0;
  return Math.min(4,Math.ceil(amount/capacity*4))/4;
}

/** An industry runs while its recipe can complete a cycle: it has every input and room for the output.
 * It stands when an input is missing or the store is full, which is also what "not served" comes to. */
export function workStatus(industry:Readonly<Industry>,recipe:IndustryRecipe|undefined,forced:ForcedWork=null):WorkStatus {
  const stored=Object.values(industry.inventory).reduce((sum,value)=>sum+(value??0),0),capacity=recipe?.storageCapacity??0;
  if(forced)return {running:forced==='active',reason:'forced',stored,capacity};
  if(!recipe)return {running:false,reason:'inputs',stored,capacity};
  const blocker=industryBlocker(industry as Industry,recipe);
  return {running:blocker===null,reason:blocker??'producing',stored,capacity};
}

/** Fill 0, 0.25, 0.5, 0.75 or 1 for one pile. */
export function workFill(industry:Readonly<Industry>,status:WorkStatus,fill:WorksFill):number {
  if(fill==='full')return 1;
  return fillBucket(fill==='total'?status.stored:industry.inventory[fill as CargoKind]??0,status.capacity);
}

/** Changes exactly when something visible changes: running or a pile layer. */
export function workSignature(industry:Readonly<Industry>,status:WorkStatus,fills:readonly WorksFill[]):string {
  return `${status.running?1:0}|${fills.map(fill=>workFill(industry,status,fill)).join(',')}`;
}
