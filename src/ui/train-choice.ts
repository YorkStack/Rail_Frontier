import type {CargoKind,GameState,Id,Money} from '../domain/model.js';
import type {RailNetwork} from '../rail/graph.js';
import {FREIGHT_MAX_PAYBACK_MONTHS,freightChances,type FreightChance} from '../simulation/advisor.js';
import {consistFigures,forecastShuttle,paybackMonths} from '../simulation/forecast.js';
import type {QuickServiceOffer,QuickServicePlan} from './quick-service.js';

/** The freight train the office recommends in place of, or besides, a passenger train. */
export interface FreightPick {from:Id<'station'>;to:Id<'station'>;wagonId:string;wagons:number;profit:Money;cargo:CargoKind;works:string;
  /** The passenger train for the same stations would earn this per 30 days; null where none is on offer. */
  passengerProfit:Money|null}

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
  const paying=chances.filter(chance=>chance.forecast.profit>0).sort((a,b)=>b.forecast.profit-a.forecast.profit||a.from.id.localeCompare(b.from.id));
  if(plan.kind==='served'){const best=paying.find(chance=>(paybackMonths(chance.cost,chance.forecast.profit)??Infinity)<=FREIGHT_MAX_PAYBACK_MONTHS);return best?pick(best,null):null;}
  if(plan.kind!=='ready'&&plan.kind!=='blocked')return null;
  const offer:QuickServiceOffer=plan;if(offer.trainId)return null;
  const best=paying.find(chance=>[chance.from.id,chance.to.id].some(id=>id===offer.from||id===offer.to));if(!best)return null;
  const consist={locomotiveId:offer.locomotiveId,vehicleIds:Array<string>(offer.wagonCount).fill(offer.wagonId)};
  const passenger=offer.locomotiveId?forecastShuttle(state,network,{from:offer.from,to:offer.to,consist,upkeepPerDay:consistFigures(consist).maintenancePerDay})?.profit??null:null;
  return passenger===null||best.forecast.profit>passenger?pick(best,passenger):null;
}
