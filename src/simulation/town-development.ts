import {
  activityPoints,dailyMaterialUse,DEMOLITION_QUARTER_DAYS,FIRST_SERVICE_POINTS,GROWTH_POINTS_PER_SITE,LOCAL_CART_QUARTER_DAYS,LOCAL_SUPPLY_PER_DAY,LOCAL_SUPPLY_RESERVE,MAIL_WAITING_DAYS,MATERIAL_STORE,MATERIAL_USE_RESERVE,MAX_ACTIVE_SITES,
  NATURAL_GROWTH_PER_100K,PROTECTED_ONE_IN,REPLACEMENT_EVERY_NTH_SITE,REPLACEMENT_MIN_AGE_YEARS,REPLACEMENT_SHARE_PER_YEAR,RESIDENTS_PER_BUILDING,RESIDENTS_PER_REPLACEMENT,
  SATISFACTION_DAYS,STAGE_MATERIALS,STAGE_QUARTER_DAYS,STARTING_AGE_YEARS,SUPPLIED_QUARTER_DAYS,townPlan
} from '../content/town-growth.js';
import {industryDefinition} from '../content/industries.js';
import type {GameState,Id,Industry,Town} from '../domain/model.js';
import {dailyMailDemand,townPhaseFor,type ConstructionSite,type TownDevelopment} from '../domain/operations.js';
import {settlementEra} from '../world/settlement-era.js';
import {currentYear} from './calendar.js';
import {industryCoverage,townCoverage} from './coverage.js';

const eras=['steam','transition','motor','modern'] as const;
const eraIndex=(year:number)=>eras.indexOf(settlementEra(year));
/** Stable choices without the simulation RNG: same company, same answer, in any order. */
function stableHash(text:string):number {let hash=0x811c9dc5;for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),0x01000193);hash=Math.imul(hash^hash>>>15,0x85ebca6b);return (hash^hash>>>13)>>>0;}

export type SiteStep='staked'|'demolition'|'foundation'|'shell'|'roof';
export interface SiteProgress {step:SiteStep;/** 0 to 1 within the step. */progress:number;waiting:boolean}
/** What a site looks like, shared by interface and renderer. */
export function siteProgress(site:Readonly<ConstructionSite>):SiteProgress {
  const demolition=site.replaces&&site.stage===0?DEMOLITION_QUARTER_DAYS:0;
  if(site.quarterDays<demolition)return {step:'demolition',progress:site.quarterDays/demolition,waiting:false};
  const done=(site.quarterDays-demolition)/STAGE_QUARTER_DAYS,step=site.stage===0?(site.supplied||done>0?'foundation':'staked'):site.stage===1?'shell':'roof';
  return {step,progress:done,waiting:!site.supplied};
}
export const waitingSites=(town:Readonly<TownDevelopment>):number=>town.sites.filter(site=>siteProgress(site).waiting).length;

export interface TownBuildingView {ordinal:number;slot:number;year:number;generation:number;protected:boolean}
/** Every standing building of a town, including the starting town that saves do not repeat. */
export function townBuildings(state:Pick<GameState,'world'|'startingYear'>,townId:Id<'town'>,town:Readonly<TownDevelopment>):TownBuildingView[] {
  const known=new Set(town.buildings.map(building=>building.ordinal)),views:Omit<TownBuildingView,'protected'>[]=[...town.buildings],spread=STARTING_AGE_YEARS.max-STARTING_AGE_YEARS.min+1;
  const hash=(ordinal:number,purpose:string)=>stableHash(`${state.world.seed}|${townId}|${ordinal}|${purpose}`);
  for(let ordinal=0;ordinal<townPlan(state.world.biomeId).startingBuildings;ordinal++)if(!known.has(ordinal))views.push({ordinal,slot:ordinal,year:state.startingYear-STARTING_AGE_YEARS.min-hash(ordinal,'age')%spread,generation:0});
  return views.map(view=>({...view,protected:hash(view.ordinal,`protected${view.generation}`)%PROTECTED_ONE_IN===0})).sort((a,b)=>a.ordinal-b.ordinal);
}
/** Buildings finished by the company's service, replacements included. */
export const completedBuildings=(state:Pick<GameState,'world'>,town:Readonly<TownDevelopment>):number=>town.buildings.reduce((sum,building)=>sum+building.generation+(building.ordinal>=townPlan(state.world.biomeId).startingBuildings?1:0),0);

/** Producers of a town's building material that share its station. */
export function localProducers(state:Readonly<GameState>,townId:Id<'town'>):Industry[] {
  const station=townCoverage(state).get(townId);if(!station)return [];
  const covered=industryCoverage(state),material=townPlan(state.world.biomeId).material;
  return state.industries.filter(industry=>covered.get(industry.id)===station&&(industryDefinition(industry.definitionId)?.outputs[material]??0)>0).sort((a,b)=>a.id.localeCompare(b.id));
}
/** Carts bring local products to the town served by the same station. The railway earns nothing. */
function supplyLocally(state:GameState,town:Town,development:TownDevelopment):void {
  const material=townPlan(state.world.biomeId).material;let wanted=Math.min(LOCAL_SUPPLY_PER_DAY,MATERIAL_STORE-development.materialStock);
  if(wanted>0)for(const industry of localProducers(state,town.id)) {
    const available=industry.inventory[material]??0,moved=Math.min(wanted,available-LOCAL_SUPPLY_RESERVE);if(moved<=0)continue;
    industry.inventory[material]=available-moved;
    development.materialStock+=moved;development.materialReceived+=moved;wanted-=moved;
  }
}

function takeMaterial(town:TownDevelopment,site:ConstructionSite):void {
  if(site.supplied||site.replaces&&site.stage===0&&site.quarterDays<DEMOLITION_QUARTER_DAYS)return;
  const needed=STAGE_MATERIALS[site.stage];if(town.materialStock<needed)return;
  town.materialStock-=needed;site.supplied=true;
}

/** Advance every site by one day. Returns the residents who move into finished buildings. */
function advanceSites(town:TownDevelopment):number {
  let residents=0;
  for(const site of [...town.sites]) {
    takeMaterial(town,site);
    const demolition=site.replaces&&site.stage===0?DEMOLITION_QUARTER_DAYS:0;
    site.quarterDays+=site.supplied||site.quarterDays<demolition?SUPPLIED_QUARTER_DAYS:LOCAL_CART_QUARTER_DAYS;
    if(site.quarterDays>=STAGE_QUARTER_DAYS+demolition) {
      if(site.stage===2) {
        const previous=town.buildings.find(building=>building.ordinal===site.ordinal),generation=site.replaces?(previous?.generation??0)+1:0;
        town.sites=town.sites.filter(item=>item!==site);
        town.buildings=[...town.buildings.filter(building=>building!==previous),{ordinal:site.ordinal,slot:site.slot,year:site.year,generation}].sort((a,b)=>a.ordinal-b.ordinal);
        residents+=site.replaces?RESIDENTS_PER_REPLACEMENT:RESIDENTS_PER_BUILDING;continue;
      }
      site.stage=site.stage===0?1:2;site.quarterDays=0;site.supplied=false;
    }
    // Material already in store is reserved at once, so a supplied site never appears to wait.
    takeMaterial(town,site);
  }
  return residents;
}

/** Oldest building of an earlier era that is due, unprotected and not already a site. */
function dueReplacement(state:Readonly<GameState>,townId:Id<'town'>,development:Readonly<TownDevelopment>):TownBuildingView|null {
  const year=currentYear(state),buildings=townBuildings(state,townId,development),limit=Math.max(1,Math.floor(buildings.length*REPLACEMENT_SHARE_PER_YEAR));
  const renewedThisYear=buildings.filter(building=>building.generation>0&&building.year===year).length+development.sites.filter(site=>site.replaces&&site.year===year).length;
  if(renewedThisYear>=limit)return null;
  return buildings.filter(building=>!building.protected&&year-building.year>=REPLACEMENT_MIN_AGE_YEARS&&eraIndex(building.year)<eraIndex(year)&&!development.sites.some(site=>site.ordinal===building.ordinal)).sort((a,b)=>a.year-b.year||a.ordinal-b.ordinal)[0]??null;
}

/** Where the next site would go, or null when the town has neither a free plot nor a building due for renewal. */
export function nextSitePlot(state:Readonly<GameState>,townId:Id<'town'>):{ordinal:number;slot:number;replaces:boolean}|null {
  const development=state.operations.townDevelopment[townId]!,plan=townPlan(state.world.biomeId),taken=new Set([...development.buildings,...development.sites].map(item=>item.ordinal));
  let free=plan.startingBuildings;while(taken.has(free))free++;
  const full=free>=plan.buildingCap,started=completedBuildings(state,development)+development.sites.length;
  const renew=full||(started+1)%REPLACEMENT_EVERY_NTH_SITE===0?dueReplacement(state,townId,development):null;
  return renew?{ordinal:renew.ordinal,slot:renew.slot,replaces:true}:full?null:{ordinal:free,slot:free,replaces:false};
}
function openSite(state:GameState,town:Town,development:TownDevelopment):void {
  if(development.growthPoints<GROWTH_POINTS_PER_SITE||development.sites.length>=MAX_ACTIVE_SITES)return;
  const plot=nextSitePlot(state,town.id);if(!plot)return;
  development.growthPoints-=GROWTH_POINTS_PER_SITE;
  const site:ConstructionSite={ordinal:plot.ordinal,slot:plot.slot,stage:0,quarterDays:0,supplied:false,year:currentYear(state),replaces:plot.replaces};
  takeMaterial(development,site);development.sites.push(site);
}

/** One economic day for every town, in stable ID order. `served` holds towns on an operating route. */
export function advanceTownDevelopment(state:GameState,served:ReadonlySet<Id<'town'>>):void {
  for(const town of [...state.towns].sort((a,b)=>a.id.localeCompare(b.id))) {
    const economy=state.operations.townEconomy[town.id],development=state.operations.townDevelopment[town.id];if(!economy||!development)throw new Error(`Town economy is missing: ${town.id}`);
    supplyLocally(state,town,development);
    const hasService=served.has(town.id),movedIn=advanceSites(development);
    // What the sites did not need goes into repairs and trade, so a town that has finished building still buys from the railway.
    // A town with a works of its own gets that by cart, as before.
    if(localProducers(state,town.id).length===0)development.materialStock-=Math.min(dailyMaterialUse(town.population),Math.max(0,development.materialStock-MATERIAL_USE_RESERVE));
    const generated=state.towns.length>1?Math.floor(town.population*.025):0;
    if(generated>0)development.satisfaction=Math.max(0,Math.min(1000,development.satisfaction+Math.trunc((Math.min(1000,Math.floor(1000*development.boardedToday/generated))-development.satisfaction)/SATISFACTION_DAYS)));
    development.boardedToday=0;
    const points=activityPoints,mailServed=economy.mailWaiting<=dailyMailDemand(town.population)*MAIL_WAITING_DAYS,materialServed=development.materialReceived>0&&waitingSites(development)===0;
    economy.economicActivity=points.base+(hasService?points.served+Math.round(points.passengers*development.satisfaction/1000)+(mailServed?points.mail:0)+(materialServed?points.material:0):0);
    // The first service puts a town just short of its first site.
    if(hasService&&economy.connectedDays===0&&development.growthPoints===0&&development.sites.length===0&&development.buildings.length===0)development.growthPoints=FIRST_SERVICE_POINTS;
    economy.connectedDays=hasService?economy.connectedDays+1:0;
    development.growthPoints=Math.min(GROWTH_POINTS_PER_SITE,development.growthPoints+Math.max(0,economy.economicActivity-points.growthFrom));
    if(hasService)openSite(state,town,development);
    const natural=(hasService?town.population*NATURAL_GROWTH_PER_100K/100_000:0)+economy.growthRemainder,change=Math.floor(natural)+movedIn;
    if(!Number.isSafeInteger(town.population+change))throw new Error('Town population exceeds range');
    town.population+=change;economy.lastPopulationChange=change;economy.growthRemainder=natural-Math.floor(natural);
    development.phase=Math.max(development.phase,townPhaseFor(town.population)) as TownDevelopment['phase'];
    const mail=dailyMailDemand(town.population);economy.mailWaiting=Math.min(mail*7,economy.mailWaiting+mail);
    economy.lumberDemand=MATERIAL_STORE-development.materialStock;economy.lumberReceivedToday=0;
  }
}
