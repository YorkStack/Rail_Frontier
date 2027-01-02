/** Regional climate tables for `simulation/weather.ts`: twelve months, January first. Index targets run from 0 to 4;
 * spell odds are per block of five days. The model is the nature designer's (`docs/studio/events/nature.md`, last section). */
export const SPELL_KINDS=['gale','storm','frost','thaw','heat','fog'] as const;
export type SpellKind=typeof SPELL_KINDS[number];
export interface Climate {
  wetness:readonly number[];snowpack:readonly number[];dryness:readonly number[];
  spells:Readonly<Record<SpellKind,readonly number[]>>;
  /** Ground track lower than this above the water floods; cuttings above `driftAboveM` drift shut. */
  floodBenchM:number;driftAboveM:number;
}
const none=[0,0,0,0,0,0,0,0,0,0,0,0];
export const climates:Readonly<Record<string,Climate>>=Object.freeze({
  // Deep snow from December to April, melt flood in May and June, autumn gales.
  'norwegian-fjords':{wetness:[1.2,1.2,1.4,2,3,2.8,1.6,1.4,1.8,2.2,2,1.4],snowpack:[3.2,3.4,3.2,2.4,1,.2,0,0,0,.4,1.4,2.6],dryness:[.2,.2,.4,.6,.8,1.2,1.8,1.8,1,.4,.2,.2],
    spells:{gale:[.22,.2,.16,.1,.06,.04,.03,.05,.14,.24,.26,.24],storm:[0,0,0,.02,.05,.1,.14,.12,.06,.02,0,0],frost:[.25,.22,.12,.04,0,0,0,0,0,.03,.12,.22],thaw:[.04,.06,.14,.2,.1,0,0,0,0,0,.03,.04],heat:[0,0,0,0,0,.03,.06,.05,0,0,0,0],fog:[.05,.05,.05,.04,.03,.02,.02,.04,.08,.1,.08,.06]},floodBenchM:2,driftAboveM:150},
  // Winter and spring high water, a dry late summer, autumn fog, now and then a hard winter.
  'middle-rhine':{wetness:[2.6,2.6,2.6,2.2,1.8,1.4,1,.8,1,1.4,2,2.4],snowpack:[.8,.7,.3,0,0,0,0,0,0,0,.2,.6],dryness:[.2,.2,.4,.8,1.2,1.8,2.6,2.8,2,1,.4,.2],
    spells:{gale:[.12,.12,.1,.06,.04,.03,.03,.03,.06,.12,.14,.14],storm:[0,0,.01,.04,.1,.16,.2,.18,.08,.02,0,0],frost:[.14,.12,.05,.01,0,0,0,0,0,0,.04,.12],thaw:[.05,.06,.05,0,0,0,0,0,0,0,0,.03],heat:[0,0,0,0,.03,.1,.18,.16,.05,0,0,0],fog:[.1,.08,.05,.03,.02,.01,.01,.03,.1,.18,.18,.12]},floodBenchM:3,driftAboveM:320},
  // Wet and windy autumn and winter, sea fog in spring, little snow, no heat.
  'tyne-wear-coast':{wetness:[2.4,2.2,2,1.6,1.4,1.4,1.4,1.6,2,2.6,2.8,2.6],snowpack:[.6,.6,.3,0,0,0,0,0,0,0,.1,.4],dryness:[.2,.2,.3,.6,.9,1.1,1.3,1.2,.8,.4,.2,.2],
    spells:{gale:[.24,.22,.18,.1,.06,.04,.04,.06,.14,.24,.28,.26],storm:[0,0,0,.02,.04,.07,.09,.08,.04,.01,0,0],frost:[.1,.1,.05,.01,0,0,0,0,0,0,.03,.08],thaw:[.03,.04,.03,0,0,0,0,0,0,0,0,.02],heat:none,fog:[.05,.06,.1,.14,.16,.14,.08,.05,.05,.06,.06,.05]},floodBenchM:2,driftAboveM:250},
  // Dry nearly all year, heat from May to September, monsoon storms in late summer, frost at night on the plateau.
  'arizona-territory':{wetness:[.6,.5,.4,.2,.1,.1,1.4,1.6,1,.4,.3,.5],snowpack:[.3,.2,0,0,0,0,0,0,0,0,0,.2],dryness:[2.8,2.8,3,3.4,3.8,3.9,3,2.8,3,3.2,3,2.8],
    spells:{gale:[.05,.05,.08,.1,.08,.05,.04,.04,.04,.05,.05,.05],storm:[0,0,0,0,.02,.06,.3,.32,.18,.03,0,0],frost:[.12,.1,.04,0,0,0,0,0,0,0,.04,.1],thaw:none,heat:[0,0,0,.05,.2,.35,.3,.28,.18,.04,0,0],fog:none},floodBenchM:2,driftAboveM:2_400}
});
export const climateFor=(campaignId:string):Climate=>climates[campaignId]??climates['middle-rhine']!;
