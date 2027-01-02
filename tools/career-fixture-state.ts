/**
 * Prints a career company on the Norwegian fjords as JSON, for the browser spec: the opening built, a goods train
 * between forest and sawmill, stopped on the eve of the first round of offers.
 * Usage: node_modules/.bin/tsx tools/career-fixture-state.ts [level|rolling] [day=59] [day the goods train is bought=50]
 */
import {RailNetwork} from '../src/rail/graph.js';
import {freightChances} from '../src/simulation/advisor.js';
import {freightServicePlan,runQuickService} from '../src/ui/quick-service.js';
import type {DifficultyId} from '../src/domain/career.js';
import {careerCompany} from './career-bot.js';
const company=careerCompany((process.argv[2]??'rolling') as DifficultyId),day=Number(process.argv[3]??59),goodsDay=Number(process.argv[4]??50);
company.open();company.run(goodsDay);
const chance=freightChances(company.state(),new RailNetwork(company.state().railway)).find(item=>item.kind==='timber');if(!chance)throw new Error('No timber train on offer');
const offer=freightServicePlan(company.state(),chance.from.id,chance.to.id,chance.wagonId,null,2);if(offer?.kind!=='ready'||!runQuickService(offer,company.dispatch).ok)throw new Error('The goods train could not be started');
company.run(day-goodsDay);
process.stdout.write(JSON.stringify(company.state()));
