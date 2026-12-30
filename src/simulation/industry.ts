import {FREIGHT_BUFFER} from '../content/station-modules.js';
import {industryCoverage} from './coverage.js';
import type {IndustryRecipe} from '../domain/operations.js';
import { industryDefinition } from '../content/industries.js';
import type { CargoKind, GameState, Industry } from '../domain/model.js';

const kinds:CargoKind[]=['passengers','mail','timber','lumber','coal','ore','steel','oil','materials'];
const totalInventory=(industry:Industry)=>kinds.reduce((sum,kind)=>sum+(industry.inventory[kind]??0),0);

/** A works that makes nothing of what it takes in, such as an export harbour: it ships each cargo on its own and
 * never waits for a second one. */
export const isSink=(recipe:Pick<IndustryRecipe,'inputs'|'outputs'>):boolean=>Object.keys(recipe.outputs).length===0&&Object.keys(recipe.inputs).length>0;
/** Units of one input a works has room for: the free store, and no more than that input's share of the whole
 * store by the recipe. Without the share the first cargo to arrive filled the store and locked the second one out
 * for good. Pass the recipe with the freight buffer of the station that delivers. */
export function inputRoom(industry:Industry,recipe:IndustryRecipe,kind:CargoKind):number {
  const all=kinds.reduce((sum,item)=>sum+(recipe.inputs[item]??0),0),wanted=recipe.inputs[kind]??0;if(wanted<=0||all<=0)return 0;
  return Math.max(0,Math.min(recipe.storageCapacity-totalInventory(industry),Math.ceil(recipe.storageCapacity*wanted/all)-(industry.inventory[kind]??0)));
}

export function industryBlocker(industry:Industry,recipe:IndustryRecipe):'inputs'|'storage'|null {
  const {inputs,outputs,storageCapacity:capacity}=recipe;
  if(isSink(recipe))return kinds.some(kind=>(inputs[kind]??0)>0&&(industry.inventory[kind]??0)>0)?null:'inputs';
  for(const kind of kinds)if((industry.inventory[kind]??0)<(inputs[kind]??0))return 'inputs';
  const consumed=kinds.reduce((sum,kind)=>sum+(inputs[kind]??0),0),produced=kinds.reduce((sum,kind)=>sum+(outputs[kind]??0),0);
  return totalInventory(industry)-consumed+produced>capacity?'storage':null;
}

/** A goods shed or freight yard at the station that serves an industry lets it store more. */
export function withFreightBuffer(state:Pick<GameState,'industries'|'stations'|'railway'>,industry:Industry,recipe:IndustryRecipe):IndustryRecipe {
  const stationId=industryCoverage(state).get(industry.id),station=stationId&&state.stations.find(item=>item.id===stationId),facility=station&&station.layout.kind==='single-platform'?station.layout.freight?.kind:undefined;
  return facility?{...recipe,storageCapacity:recipe.storageCapacity+FREIGHT_BUFFER[facility]}:recipe;
}

/** Advance every recipe by one fixed tick and commit a completed cycle atomically. */
export function advanceIndustries(state:GameState):void {
  for(const industry of [...state.industries].sort((a,b)=>a.id.localeCompare(b.id))) {
    const recipe=industryDefinition(industry.definitionId);if(!recipe)throw new Error(`Unknown industry: ${industry.definitionId}`);
    const current=state.operations.industryCycleTicks[industry.id]??0,progress=Math.min(recipe.cycleTicks,current+1);
    if(progress<recipe.cycleTicks){state.operations.industryCycleTicks[industry.id]=progress;continue;}
    // Missing inputs do not depend on the store; only a full store asks which station serves the works, and that
    // question is dear: a works that waits asks it every tick.
    const plain=industryBlocker(industry,recipe);
    if(plain==='inputs'||plain==='storage'&&industryBlocker(industry,withFreightBuffer(state,industry,recipe))){state.operations.industryCycleTicks[industry.id]=recipe.cycleTicks;continue;}
    for(const kind of kinds) {
      const held=industry.inventory[kind]??0,next=held-(isSink(recipe)?Math.min(held,recipe.inputs[kind]??0):recipe.inputs[kind]??0)+(recipe.outputs[kind]??0);
      if(next>0)industry.inventory[kind]=next;else delete industry.inventory[kind];
    }
    state.operations.industryCycleTicks[industry.id]=0;
  }
}
