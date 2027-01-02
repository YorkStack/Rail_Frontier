import type {CargoKind,GameState,Id,Money} from '../domain/model.js';
import type {RailNetwork} from '../rail/graph.js';
import {FREIGHT_MAX_PAYBACK_MONTHS,freightChances,type FreightChance} from '../simulation/advisor.js';
import {townCoverage} from '../simulation/coverage.js';
import {consistFigures,forecastShuttle,paybackMonths} from '../simulation/forecast.js';
import type {QuickServiceOffer,QuickServicePlan} from './quick-service.js';

/** The freight train the office recommends in place of, or besides, a passenger train. */
export interface FreightPick {from:Id<'station'>;to:Id<'station'>;wagonId:string;wagons:number;profit:Money;cargo:CargoKind;works:string;
  /** The passenger train for the same stations would earn this per 30 days; null where none is on offer. */
  passengerProfit:Money|null;
  /** The freight runs between other stations than the passenger train on offer, which would only lose money. */
  elsewhere?:boolean}

const pick=(chance:FreightChance,passengerProfit:Money|null):FreightPick=>({from:chance.from.id,to:chance.to.id,wagonId:chance.wagonId,wagons:chance.consist.vehicleIds.length,profit:chance.forecast.profit,cargo:chance.kind,works:chance.industry.definitionId,passengerProfit});

/**
 * The recommended train follows what the stations serve (blind test 2: two coaches at a loss were recommended for a
 * halt at a forest, three times). Where a works at one of the two stations has a buyer on the same rails and a freight
 * train earns more there than the coaches would, the freight train is the recommendation. With every pair of stations
 * served, a freight train that earns its price back is recommended instead of nothing. A train that waits is sent
 * off first, and the guided first ride keeps its passenger train.
 */
export function freightInstead(state:Readonly<GameState>,network:RailNetwork,plan:QuickServicePlan,chances:readonly FreightChance[]=freightChances(state,network)):FreightPick|null {
  if(state.learning?.status==='active')return null;
  // One train often carries two cargoes, out and back: it is named by the one it carries more of, the works the player built at.
  const paying=chances.filter(chance=>chance.forecast.profit>0).sort((a,b)=>b.forecast.profit-a.forecast.profit||b.flow.unitsPerDay-a.flow.unitsPerDay||a.from.id.localeCompare(b.from.id));
  if(plan.kind==='served'){const best=paying.find(chance=>(paybackMonths(chance.cost,chance.forecast.profit)??Infinity)<=FREIGHT_MAX_PAYBACK_MONTHS);return best?pick(best,null):null;}
  if(plan.kind!=='ready'&&plan.kind!=='blocked')return null;
  const offer:QuickServiceOffer=plan;if(offer.trainId)return null;
  const passenger=passengerProfit(state,network,offer),best=paying.find(chance=>[chance.from.id,chance.to.id].some(id=>id===offer.from||id===offer.to));
  // Freight between the very two stations replaces the coaches; freight that only shares one of them is named as another train.
  const same=(chance:FreightChance)=>[chance.from.id,chance.to.id].every(id=>id===offer.from||id===offer.to);
  if(best)return passenger===null||best.forecast.profit>passenger?{...pick(best,passenger),...(same(best)||passenger===null||passenger>0?{}:{elsewhere:true})}:null;
  // Coaches that would only lose money, and a works with a buyer somewhere else on the rails: that train is the better advice.
  return passenger!==null&&passenger<=0&&paying[0]?{...pick(paying[0],passenger),elsewhere:true}:null;
}
/** What the passenger train on offer would earn in 30 days, on the forecast the card itself quotes; null for a train that waits. */
export function passengerProfit(state:Readonly<GameState>,network:RailNetwork,offer:QuickServiceOffer):Money|null {
  if(offer.trainId||!offer.locomotiveId||offer.seats<=0)return null;
  const consist={locomotiveId:offer.locomotiveId,vehicleIds:Array<string>(offer.wagonCount).fill(offer.wagonId)};
  return forecastShuttle(state,network,{from:offer.from,to:offer.to,consist,upkeepPerDay:consistFigures(consist).maintenancePerDay})?.profit??null;
}
/** The end of a pair at which nobody boards: it covers no town. Null when both ends have one. */
export function emptyEnd(state:Readonly<GameState>,offer:Pick<QuickServiceOffer,'from'|'to'>):Id<'station'>|null {
  const covered=new Set(townCoverage(state).values());return [offer.to,offer.from].find(id=>!covered.has(id))??null;
}
