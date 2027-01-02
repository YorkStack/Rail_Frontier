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
  | {type:'deliver';cargo:CargoKind;town:number;share:number;store:boolean;step:number;/** The most it may ask of the region and the least it must lie above today, where these differ from the class and the rule. */cap?:number;least?:number}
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
  /** Standing business that is only drawn when a round would otherwise hold fewer than three offers. */
  fill?:true;
}

/**
 * What a commission puts at risk and what it pays. `deposit` and `penalty` are shares of the company's liquid means on
 * the day the offer is drawn, on Rolling Line; Level Line asks for half of the two together, as a deposit alone. A wager
 * has a stake and no further penalty. `reward` is a multiple of what is at risk, so a commission pays when it is kept more
 * often than `1/(1+reward)`: 56 % of the time for a solid one, 44 % for a daring one, 40 % for a wager. `rewardFloor` is
 * the least it pays, in operating profits of 30 days, so that a company short of money is still offered work worth doing.
 */
export const riskClasses:Readonly<Record<RiskClass,{reward:number;rewardFloor:number;deposit:number;penalty:number;/** Target as a multiple of what the company does today. */stretch:readonly [number,number];/** Share of the liquid means the needed purchase may take. */investment:number}>>=Object.freeze({
  B:Object.freeze({reward:.8,rewardFloor:.7,deposit:.04,penalty:.06,stretch:Object.freeze([1.3,1.6] as const),investment:.4}),
  C:Object.freeze({reward:1.25,rewardFloor:1.5,deposit:.08,penalty:.12,stretch:Object.freeze([1.7,2.2] as const),investment:.6}),
  W:Object.freeze({reward:1.5,rewardFloor:1.5,deposit:.3,penalty:0,stretch:Object.freeze([1.7,2.2] as const),investment:.6})
});
export const orderRules=Object.freeze({
  roundDays:60,offerOpenDays:30,offersPerRound:3,
  /** An offer is dropped when it asks for more than this share of what the region can yield. */
  reachShare:Object.freeze({B:.6,C:.85,W:.9}),
  /** The least a figure must lie above what the company does today. */
  leastStretch:1.15,
  /** What a fill may ask of the region, and the least it must lie above today. A thin round offers the solid deliveries on these terms too. */
  fillShare:.95,fillStretch:1.05,
  /** Share of a building reward kept back, the days it waits, and the units the new line must carry meanwhile. */
  holdbackShare:.3,holdbackDays:90,holdbackTraffic:300,
  /** The share of a new line's table rate the company must hold in liquid means; the bank lends the rest of a sound project. */
  lineOwnShare:.3,
  historyLength:40
});

const one={reward:1,deposit:1,penalty:1};
/** Ten commissions for the Norwegian fjords, rewritten from docs/studio/quests/NORWAY.md to windows of economic days, and three that fill a thin round. */
const norway:readonly OrderTemplate[]=Object.freeze([
  {id:'N01',giver:'granli-parish',riskClass:'B',durationDays:120,objective:{type:'deliver',cargo:'lumber',town:1,share:.18,store:false,step:50},needs:[{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:1}],money:one,cooldownRounds:2},
  {id:'N02',giver:'fjellhavn-traders',riskClass:'B',durationDays:30,objective:{type:'deliver',cargo:'passengers',town:2,share:.6,store:false,step:50},needs:[{kind:'town-served',town:2},{kind:'towns-joined',a:1,b:2}],money:one,cooldownRounds:2},
  {id:'N03',giver:'sundvik-sawmill',riskClass:'C',durationDays:120,objective:{type:'deliver',cargo:'timber',town:0,share:.75,store:false,step:100},needs:[{kind:'works-served',works:'forest'},{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:1}],money:{reward:1.2,deposit:1.25,penalty:.75},cooldownRounds:2},
  {id:'N06',giver:'county-engineer',riskClass:'C',durationDays:360,objective:{type:'line',maxGradePermille:22.5,ceiling:1.3,subsidyPercent:30},needs:[{kind:'town-apart'}],money:one,cooldownRounds:0},
  {id:'N07',giver:'sundvik-rowing',riskClass:'B',durationDays:30,objective:{type:'deliver',cargo:'passengers',town:0,share:.65,store:false,step:50},needs:[{kind:'towns-joined',a:0,b:2}],money:{reward:1.2,deposit:1.25,penalty:1},cooldownRounds:2},
  {id:'N08',giver:'fjellhavn-innkeepers',riskClass:'C',durationDays:180,objective:{type:'connect',quantity:300},needs:[{kind:'town-apart'}],money:{reward:1,deposit:.75,penalty:.75},cooldownRounds:0},
  {id:'N09',giver:'consul-rasmussen',riskClass:'W',durationDays:45,objective:{type:'deliver',cargo:'timber',town:0,share:.6,store:true,step:50,cap:.65},needs:[{kind:'works-served',works:'forest'},{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:1}],money:one,cooldownRounds:4},
  {id:'N10',giver:'consul-rasmussen',riskClass:'C',durationDays:360,objective:{type:'deliver',cargo:'lumber',town:2,share:.18,store:false,step:100},needs:[{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:2},{kind:'kept',template:'N03'}],money:{reward:1.25,deposit:1,penalty:1},cooldownRounds:6},
  {id:'N15',giver:'granli-forest-owners',riskClass:'B',durationDays:60,objective:{type:'deliver',cargo:'timber',town:0,share:.6,store:false,step:50},needs:[{kind:'works-served',works:'forest'},{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:1}],money:{reward:1.1,deposit:1,penalty:1},cooldownRounds:2},
  {id:'N27',giver:'state-timber-office',riskClass:'C',durationDays:360,objective:{type:'deliver',cargo:'timber',town:0,share:.7,store:false,step:100},needs:[{kind:'works-served',works:'forest'},{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:1},{kind:'kept',template:'N15'}],money:{reward:1.25,deposit:1,penalty:1},cooldownRounds:6},
  // Standing business for a map on which every town is joined. A solid commission may ask for six tenths of what the
  // region yields, which one goods train or one passenger train soon carries. These three may ask for 95 %, and a step of
  // a twentieth above today still counts, so they stay on offer until the company carries nearly all there is.
  {id:'N31',giver:'sundvik-yard',riskClass:'B',durationDays:60,objective:{type:'deliver',cargo:'timber',town:0,share:.5,store:false,step:50,cap:.95,least:1.05},needs:[{kind:'works-served',works:'forest'},{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:1}],money:one,cooldownRounds:0,fill:true},
  // A pledge of service: most of all who set out for the town.
  {id:'N32',giver:'granli-traders',riskClass:'B',durationDays:60,objective:{type:'deliver',cargo:'passengers',town:1,share:.7,store:false,step:10,cap:.95,least:1.05},needs:[{kind:'towns-joined',a:0,b:1}],money:one,cooldownRounds:0,fill:true},
  {id:'N33',giver:'fjellhavn-builders',riskClass:'B',durationDays:90,objective:{type:'deliver',cargo:'lumber',town:2,share:.1,store:false,step:50,cap:.95,least:1.05},needs:[{kind:'works-served',works:'sawmill'},{kind:'towns-joined',a:0,b:2}],money:{reward:1.1,deposit:1,penalty:1},cooldownRounds:0,fill:true}
] satisfies OrderTemplate[]);

const catalogues:Readonly<Record<string,readonly OrderTemplate[]>>=Object.freeze({norway});
export const orderTemplates=(campaignId:string):readonly OrderTemplate[]=>catalogues[vehicleRegion(campaignId)]??[];
export const orderTemplate=(campaignId:string,id:string):OrderTemplate|undefined=>orderTemplates(campaignId).find(template=>template.id===id);
