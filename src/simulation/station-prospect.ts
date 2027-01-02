import {industryDefinition} from '../content/industries.js';
import {stationDefinition,worksReachM} from '../content/stations.js';
import {trackClasses} from '../content/track-classes.js';
import type {CargoKind,GameState,Id,Money} from '../domain/model.js';
import {sidingStation} from '../rail/station-layout.js';
import {cheapestFreightEngine,cheapestWagonFor,ESTIMATE_DETOUR} from './advisor.js';
import {ECONOMY_INTERVAL_TICKS} from './clock.js';
import {industryCoverage,townCoverage} from './coverage.js';
import {consistFigures,forecastFreight,runSeconds} from './forecast.js';
import {townMaterialPerDay} from './freight-forecast.js';
import {localProducers} from './town-development.js';
import {townPlan} from '../content/town-growth.js';

/** A town within reach of a station site, and who serves it today. */
export interface ProspectTown {townId:Id<'town'>;name:string;population:number;distanceM:number;
  /** The station the town boards at today, null when it has none. */
  servedBy:Id<'station'>|null;
  /** True when the town would board here once the site has track: it has no station, or this one lies nearer. */
  comesHere:boolean}
/** What a works in reach sells, who buys it, and what a freight train between the two would earn in 30 days. */
export interface ProspectCargo {kind:CargoKind;
  buyer:{industryId:Id<'industry'>;definitionId:string}|{townId:Id<'town'>;name:string}|null;
  /** The station the buyer takes goods at; null while it has none. */
  buyerStation:Id<'station'>|null;
  /** Cautious result of a two-wagon train over the straight distance; null without a buyer's station. */
  monthly:Money|null}
export interface ProspectWorks {industryId:Id<'industry'>;definitionId:string;distanceM:number;
  /** The station the works loads at today (its own siding included), null when none reaches it. */
  servedBy:Id<'station'>|null;
  /** True when the works would load here once the site has track. */
  comesHere:boolean;
  /** Metres from the works to the station it loads at today; a site farther away than this leaves it there. */
  heldAtM:number|null;
  sells:ProspectCargo[];
  /** What the works needs delivered to run. */
  needs:CargoKind[]}
export interface StationProspect {
  /** Metres from the platform within which a town boards and a works loads. */
  townReachM:number;worksReachM:number;
  towns:ProspectTown[];works:ProspectWorks[];
  /** Nothing would board or load here that does not already do so elsewhere. */
  nothingNew:boolean}

const FREIGHT_WAGONS=2;
/**
 * What a station at this place would serve, before it is built: the towns and works in reach, which of them another
 * station has already, and what the goods of a newly reached works would earn on the way to their buyer. The rule is
 * the simulation's own: a town and a works each use the nearest station that reaches them and has track.
 */
export function stationProspect(state:Readonly<GameState>,position:{x:number;z:number},classId:string):StationProspect {
  const definition=stationDefinition(classId),townReach=definition?.coverageRadiusM??0,worksReach=definition?worksReachM(definition):0;
  const towns=townCoverage(state),industries=industryCoverage(state),far=(point:{x:number;z:number})=>Math.hypot(point.x-position.x,point.z-position.z);
  const nodeOf=(id:Id<'station'>)=>{const station=state.stations.find(item=>item.id===id);return state.railway.nodes.find(node=>node.id===station?.nodeId)?.position;};
  const nearer=(holder:Id<'station'>|null,place:{x:number;z:number},distanceM:number)=>{const at=holder?nodeOf(holder):undefined;return !at||distanceM<Math.hypot(at.x-place.x,at.z-place.z);};
  const material=townPlan(state.world.biomeId).material,engine=cheapestFreightEngine(state);
  const prospectTowns=state.towns.map(town=>({town,distanceM:far(town.position)})).filter(item=>item.distanceM<=townReach).sort((a,b)=>a.distanceM-b.distanceM||a.town.id.localeCompare(b.town.id))
    .map(({town,distanceM}):ProspectTown=>{const servedBy=towns.get(town.id)??null;return {townId:town.id,name:town.name,population:town.population,distanceM,servedBy,comesHere:nearer(servedBy,town.position,distanceM)};});
  const earn=(kind:CargoKind,perDay:number,buyerPerDay:number,target:{x:number;z:number}):Money|null=>{
    const wagon=cheapestWagonFor(state,kind);if(!wagon||!engine)return null;
    const lengthM=Math.max(200,far(target))*ESTIMATE_DETOUR,consist={locomotiveId:engine.id,vehicleIds:Array<string>(FREIGHT_WAGONS).fill(wagon.id)},figures=consistFigures(consist);
    return forecastFreight(state,{kind,lengthM,seconds:runSeconds([{lengthM,speedLimitMps:trackClasses.local.speedLimitMps}],consist),sourcePerDay:perDay,sinkPerDay:buyerPerDay,wagonSpace:FREIGHT_WAGONS*(wagon.capacity[kind]??0),runningCostPerKm:figures.runningCostPerKm,upkeepPerDay:figures.maintenancePerDay}).profit;
  };
  const works=state.industries.map(industry=>({industry,distanceM:far(industry.position)})).filter(item=>item.distanceM<=worksReach).sort((a,b)=>a.distanceM-b.distanceM||a.industry.id.localeCompare(b.industry.id)).flatMap(({industry,distanceM}):ProspectWorks[]=>{
    const recipe=industryDefinition(industry.definitionId);if(!recipe)return [];
    const siding=sidingStation(state,industry.id)?.id??null,covered=industries.get(industry.id)??null,servedBy=siding??covered,comesHere=siding===null&&nearer(covered,industry.position,distanceM),holder=covered?nodeOf(covered):undefined,heldAtM=holder?Math.hypot(holder.x-industry.position.x,holder.z-industry.position.z):null;
    const sells=(Object.entries(recipe.outputs) as [CargoKind,number][]).map(([kind,units]):ProspectCargo=>{
      const perDay=units*ECONOMY_INTERVAL_TICKS/recipe.cycleTicks;
      // The nearest buyer with a station first, then the nearest at all: a works that takes the cargo, or a town that builds with it.
      const buyers=[...state.industries.filter(other=>other.id!==industry.id&&(industryDefinition(other.definitionId)?.inputs[kind]??0)>0).map(other=>{const wanted=industryDefinition(other.definitionId)!;return {buyer:{industryId:other.id,definitionId:other.definitionId} as ProspectCargo['buyer'],position:other.position,station:sidingStation(state,other.id)?.id??industries.get(other.id)??null,perDay:wanted.inputs[kind]!*ECONOMY_INTERVAL_TICKS/wanted.cycleTicks};}),
        ...(kind===material?state.towns.filter(town=>localProducers(state,town.id).length===0).map(town=>({buyer:{townId:town.id,name:town.name} as ProspectCargo['buyer'],position:town.position,station:towns.get(town.id)??null,perDay:townMaterialPerDay(state,town.id)})):[])]
        .map(item=>({...item,distanceM:Math.hypot(item.position.x-industry.position.x,item.position.z-industry.position.z)})).sort((a,b)=>Number(a.station===null)-Number(b.station===null)||a.distanceM-b.distanceM);
      const best=buyers[0];if(!best)return {kind,buyer:null,buyerStation:null,monthly:null};
      const at=best.station?nodeOf(best.station):undefined;
      return {kind,buyer:best.buyer,buyerStation:best.station,monthly:at?earn(kind,perDay,best.perDay,at):null};
    });
    return [{industryId:industry.id,definitionId:industry.definitionId,distanceM,servedBy,comesHere,heldAtM,sells,needs:Object.keys(recipe.inputs) as CargoKind[]}];
  });
  const nothingNew=!prospectTowns.some(town=>town.servedBy===null)&&!works.some(item=>item.servedBy===null);
  return {townReachM:townReach,worksReachM:worksReach,towns:prospectTowns,works,nothingNew};
}
