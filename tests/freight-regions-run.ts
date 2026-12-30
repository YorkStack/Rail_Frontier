/** The two-year run behind tests/freight-rhine.test.ts and tests/freight-tyne.test.ts: one region each, so the
 * test runner works on both at once. */
import assert from 'node:assert/strict';
import {industryDefinition} from '../src/content/industries.js';
import {FREIGHT_MAX_PAYBACK_MONTHS} from '../src/simulation/advisor.js';
import {industryCoverage} from '../src/simulation/coverage.js';
import {paybackMonths} from '../src/simulation/forecast.js';
import {freightSupply} from '../src/simulation/freight-forecast.js';
import {beginner} from './freight-regions-fixture.js';
import type {Region} from './first-network-fixture.js';

/** Months in which the beginner takes what the adviser offers; the result is measured over the time after them. */
const FOLLOW_MONTHS=8,MONTHS=24;

export function followTheAdviser(region:Exclude<Region,'norway'>):void {
  const b=beginner(region),works=(id:string)=>b.state().industries.find(industry=>industry.definitionId===id)!;
  // The network the game suggests puts coal, ore, brickworks and harbour at the middle town's station and the steelworks at the third.
  const coverage=industryCoverage(b.state()),coal=works(region==='rhine'?'coal-terminal':'coal-mine'),hub=coverage.get(coal.id);
  assert.ok(hub,'the coal has a station');for(const id of ['iron-mine','brickworks','freight-port'])assert.equal(coverage.get(works(id).id),hub,`${id} loads where the coal does`);
  assert.ok(coverage.get(works('steelworks').id)&&coverage.get(works('steelworks').id)!==hub,'the steelworks is one line away');
  b.passengerTrains();
  assert.deepEqual(b.freightOffers().filter(item=>item.action.type==='extend-train'),[],'nothing is known about a train before its first trip');
  let income=0,km=b.distances(),from=0;const taken:string[]=[];
  for(let month=1;month<=MONTHS;month++) {
    b.days(30);
    if(month===1) {
      // The adviser speaks of freight on the beginner's network, with a figure, and offers nothing that does not pay.
      const offers=b.freightOffers().filter(item=>item.action.type==='extend-train');assert.ok(offers.length>=1,'the adviser offers a freight flow');
      for(const item of offers){assert.ok(item.monthlyProfit!==null&&item.monthlyProfit>0,item.id);assert.ok(paybackMonths(item.cost,item.monthlyProfit)!<=FREIGHT_MAX_PAYBACK_MONTHS,item.id);}
    }
    if(month<=FOLLOW_MONTHS)for(const item of b.follow())taken.push(`${item.reason.params.cargo}${item.reason.params.cargo2?'+'+item.reason.params.cargo2:''}`);
    if(month===FOLLOW_MONTHS){income=b.freightIncome();km=b.distances();from=b.day();}
  }
  const state=b.state(),span=b.day()-from,run=new Map([...b.distances()].map(([id,value])=>[id,value-(km.get(id)??0)]));
  const monthly=(b.freightIncome()-income-b.wagonCost(span,run))/span*30,promised=b.followed.reduce((sum,entry)=>sum+(entry.item.monthlyProfit??0),0),invested=b.followed.reduce((sum,entry)=>sum+entry.item.cost,0);
  const summary=`${region}: ${b.followed.length} wagons for ${invested/100} (${taken.join(', ')}), freight earns ${Math.round(monthly/100)} a month, promised ${Math.round(promised/100)}`;
  assert.ok(b.followed.length>=2,summary);
  assert.ok(monthly>0,`following the adviser earns: ${summary}`);
  assert.ok(invested/monthly<=72,`the wagons pay for themselves within six years: ${summary}`);
  assert.ok(promised<=monthly*1.15,`the forecast stays below or near the result: ${summary}`);
  // The steel chain runs: coal and ore reach the steelworks, steel reaches the harbour, and nothing is stuck.
  for(const kind of ['coal','ore','steel','materials'] as const)assert.ok((state.operations.delivered[kind]??0)>0,`${kind} was delivered: ${JSON.stringify(state.operations.delivered)}`);
  const steelworks=works('steelworks'),recipe=industryDefinition('steelworks')!,held=Object.values(steelworks.inventory).reduce((sum,value)=>sum+(value??0),0);
  assert.ok(held<recipe.storageCapacity,`the steelworks' store is not full: ${JSON.stringify(steelworks.inventory)}`);
  assert.ok(freightSupply(state,steelworks.id).every(item=>item.carried),'the steelworks card says a train brings each input');
  // The passenger business is as it was: no second train took a place on the single track.
  assert.equal(state.trains.length,2);for(const train of state.trains){const service=state.operations.trainServices[train.id]!;assert.ok(service.revenue>service.operatingCosts*3,'the trains still earn mostly from passengers');}
}
