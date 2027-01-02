import type {RiskClass} from '../domain/career.js';
import type {CargoKind} from '../domain/model.js';
import {vehicleRegion} from './vehicles.js';

/**
 * The order book's catalogue. Static content: a save stores offers and commissions with their terms frozen, never a
 * template. Towns are named by their place in the campaign's list. All figures are starting values for the bot career.
 */
export type OrderCondition=
  /** The town has a station with track. */
  | {kind:'town-served';town:number}
  | {kind:'towns-joined';a:number;b:number}
  /** A works of this kind lies within reach of a station on the rails. */
  | {kind:'works-served';works:string}
  /** The largest network leaves at least one town out, and holds at least two. */
  | {kind:'town-apart'}
  /** A commission from this template was kept before. */
  | {kind:'kept';template:string};
export type TemplateObjective=
  /** `share` of what the region can yield in the period is the least that is asked; `store` counts a full works store on top. */
  | {type:'deliver';cargo:CargoKind;town:number;share:number;store:boolean;step:number}
  /** The first town outside the network gets a station, and `quantity` travellers arrive there. */
  | {type:'connect';quantity:number}
  /** A line to the first town outside the network from its nearest neighbour on it. `ceiling` is a multiple of the adviser's estimate. */
  | {type:'line';maxGradePermille:number;ceiling:number;subsidyPercent:number};
export interface OrderTemplate {
  id:string;giver:string;riskClass:RiskClass;durationDays:number;objective:TemplateObjective;needs:readonly OrderCondition[];
  /** Multipliers on the class figures, each within a quarter of 1. */
  money:{reward:number;deposit:number;penalty:number};
  /** Rounds before the template may be offered again. Short, because ten templates have to fill a round every 60 days. */
  cooldownRounds:number;
}

/** Fractions of the company's operating profit per 30 days when the offer is drawn. A wager has a stake and no further penalty. */
export const riskClasses:Readonly<Record<RiskClass,{reward:number;deposit:number;penalty:number;/** Target as a multiple of what the company does today. */stretch:readonly [number,number];/** Share of the liquid means the needed purchase may take. */investment:number}>>=Object.freeze({
  B:Object.freeze({reward:.7,deposit:.1,penalty:.15,stretch:Object.freeze([1.3,1.6] as const),investment:.25}),
  C:Object.freeze({reward:1.5,deposit:.3,penalty:.4,stretch:Object.freeze([1.7,2.2] as const),investment:.6}),
  W:Object.freeze({reward:1.5,deposit:.7,penalty:0,stretch:Object.freeze([1.7,2.2] as const),investment:.6})
});
export const orderRules=Object.freeze({
  roundDays:60,offerOpenDays:30,offersPerRound:3,
  /** An offer is dropped when it asks for more than this share of what the region can yield. */
  reachShare:Object.freeze({B:.6,C:.85,W:.9}),
  /** The least a figure must lie above what the company does today. */
  leastStretch:1.15,
  /** Share of a building reward kept back, the days it waits, and the units the new line must carry meanwhile. */
  holdbackShare:.3,holdbackDays:90,holdbackTraffic:300,
  /** A line's deposit in multiples of the profit per 30 days. */
  lineDeposit:1.5,
  historyLength:40
});

const one={reward:1,deposit:1,penalty:1};
/** Ten commissions for the Norwegian fjords, rewritten from docs/studio/quests/NORWAY.md to windows of economic days. */
const norway:readonly OrderTemplate[]=Object.freeze([
  {id:'N01',giver:'granli-parish',riskClass:'B',durationDays:120,objective:{type:'deliver',cargo:'lumber',town:1,share:.18,store:false,step:50},needs:[{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:1}],money:one,cooldownRounds:2},
  {id:'N02',giver:'fjellhavn-traders',riskClass:'B',durationDays:30,objective:{type:'deliver',cargo:'passengers',town:2,share:.6,store:false,step:50},needs:[{kind:'town-served',town:2},{kind:'towns-joined',a:1,b:2}],money:one,cooldownRounds:2},
  {id:'N03',giver:'sundvik-sawmill',riskClass:'C',durationDays:120,objective:{type:'deliver',cargo:'timber',town:0,share:.75,store:false,step:100},needs:[{kind:'works-served',works:'forest'},{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:1}],money:{reward:1.2,deposit:1.25,penalty:.75},cooldownRounds:2},
  {id:'N06',giver:'county-engineer',riskClass:'C',durationDays:360,objective:{type:'line',maxGradePermille:22.5,ceiling:1.3,subsidyPercent:30},needs:[{kind:'town-apart'}],money:one,cooldownRounds:1},
  {id:'N07',giver:'sundvik-rowing',riskClass:'B',durationDays:30,objective:{type:'deliver',cargo:'passengers',town:0,share:.65,store:false,step:50},needs:[{kind:'towns-joined',a:0,b:2}],money:{reward:1.2,deposit:1.25,penalty:1},cooldownRounds:2},
  {id:'N08',giver:'fjellhavn-innkeepers',riskClass:'C',durationDays:180,objective:{type:'connect',quantity:300},needs:[{kind:'town-apart'}],money:{reward:1,deposit:.75,penalty:.75},cooldownRounds:1},
  {id:'N09',giver:'consul-rasmussen',riskClass:'W',durationDays:45,objective:{type:'deliver',cargo:'lumber',town:2,share:.88,store:true,step:50},needs:[{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:2}],money:one,cooldownRounds:4},
  {id:'N10',giver:'consul-rasmussen',riskClass:'C',durationDays:360,objective:{type:'deliver',cargo:'lumber',town:2,share:.79,store:false,step:100},needs:[{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:2},{kind:'kept',template:'N03'}],money:{reward:1.25,deposit:1,penalty:1},cooldownRounds:6},
  {id:'N15',giver:'granli-forest-owners',riskClass:'B',durationDays:60,objective:{type:'deliver',cargo:'timber',town:0,share:.6,store:false,step:50},needs:[{kind:'works-served',works:'forest'},{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:1}],money:{reward:1.1,deposit:1,penalty:1},cooldownRounds:2},
  {id:'N27',giver:'state-timber-office',riskClass:'C',durationDays:360,objective:{type:'deliver',cargo:'timber',town:0,share:.7,store:false,step:100},needs:[{kind:'works-served',works:'forest'},{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:1},{kind:'kept',template:'N15'}],money:{reward:1.25,deposit:1,penalty:1},cooldownRounds:6}
] satisfies OrderTemplate[]);

const catalogues:Readonly<Record<string,readonly OrderTemplate[]>>=Object.freeze({norway});
export const orderTemplates=(campaignId:string):readonly OrderTemplate[]=>catalogues[vehicleRegion(campaignId)]??[];
export const orderTemplate=(campaignId:string,id:string):OrderTemplate|undefined=>orderTemplates(campaignId).find(template=>template.id===id);
