import type { GameState } from '../domain/model.js';
import { ECONOMY_INTERVAL_TICKS } from './clock.js';
import { generateDailyDemand } from './demand.js';
import { createTrainSimulation } from './trains.js';
import { postDailyMaintenance } from './maintenance.js';
import { rebuildMonthlyAccounts } from './accounting.js';
import { compactLedger } from './ledger-compaction.js';
import { evaluateObjectives } from './objectives.js';
import { advanceIndustries } from './industry.js';
import { advanceTownEconomies } from './city.js';
import { advanceBank } from './bank.js';
import { advanceCareer, trackCareer } from './career.js';
import { advanceOrders } from './orders.js';

export function createSimulationSystems():(state:GameState)=>void {
  const trains=createTrainSimulation();
  return state=>{
    trains(state);
    advanceIndustries(state);
    trackCareer(state);
    if(state.tick%ECONOMY_INTERVAL_TICKS===0){advanceTownEconomies(state);generateDailyDemand(state);postDailyMaintenance(state);advanceBank(state);compactLedger(state);rebuildMonthlyAccounts(state);advanceOrders(state);advanceCareer(state);}
    evaluateObjectives(state);
  };
}
