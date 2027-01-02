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
import { advanceWear } from './wear.js';
import { advanceWorks } from './works.js';
import { advanceEvents } from './events.js';

export function createSimulationSystems():(state:GameState)=>void {
  const trains=createTrainSimulation();
  return state=>{
    trains(state);
    advanceIndustries(state);
    if(state.tick%ECONOMY_INTERVAL_TICKS===0){advanceTownEconomies(state);generateDailyDemand(state);postDailyMaintenance(state);advanceBank(state);compactLedger(state);rebuildMonthlyAccounts(state);
      // Wear of the day, trains due back from the works, then the events: always in this order, after the accounts.
      const entries=state.company.ledger.length,cash=state.company.cash;advanceWear(state);advanceWorks(state);advanceEvents(state);
      // The events read the accounts as they stood; what they booked today belongs in them too.
      if(state.company.ledger.length!==entries||state.company.cash!==cash)rebuildMonthlyAccounts(state);}
    evaluateObjectives(state);
  };
}
