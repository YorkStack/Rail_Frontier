import type {CargoKind,Industry} from '../domain/model.js';
import {industryDefinition} from '../content/industries.js';
import {industryBlocker,isSink} from '../simulation/industry.js';
import {translate,translateSource} from '../i18n/index.js';
import {cargoSummary} from './cargo-summary.js';

export function industryStatus(industry:Industry,ticks:number):{production:string;recipe:string;/** Both in one line, without naming the same goods twice. */line:string} {
 const recipe=industryDefinition(industry.definitionId);if(!recipe)return{production:translateSource('Unknown recipe'),recipe:'',line:translateSource('Unknown recipe')};
 const cargo=(values:Partial<Record<CargoKind,number>>)=>cargoSummary(Object.entries(values).map(([kind,quantity])=>({kind:kind as CargoKind,quantity:quantity??0})));
 const blocker=industryBlocker(industry,recipe),missing=Object.fromEntries(Object.entries(recipe.inputs).map(([kind,quantity])=>[kind,Math.max(0,(quantity??0)-(industry.inventory[kind as CargoKind]??0))]));
 const production=blocker==='inputs'?translate('Waiting for {cargo}',{cargo:cargo(missing)}):blocker==='storage'?translateSource('Storage full · collect outgoing goods'):translate('Cycle: {progress}%',{progress:Math.min(100,Math.round(ticks/recipe.cycleTicks*100))});
 const complete=blocker==='inputs'&&Object.entries(recipe.inputs).every(([kind,quantity])=>missing[kind]===quantity);
 // A harbour makes nothing: it ships what arrives, each cargo on its own.
 if(isSink(recipe)){const text=translate('Ships {cargo} per cycle, each on its own',{cargo:cargo(recipe.inputs)});return {production,recipe:text,line:blocker==='inputs'?production:`${production} · ${text}`};}
 const outputs=cargo(recipe.outputs),text=Object.keys(recipe.inputs).length?`${cargo(recipe.inputs)} → ${outputs}`:translate('Produces {cargo} per cycle',{cargo:outputs});
 return {production,recipe:text,line:complete?`${production} → ${outputs}`:`${production} · ${text}`};
}
