import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {GameState} from '../src/domain/model.js';
import {RailNetwork} from '../src/rail/graph.js';
import {consistFigures,forecastShuttle,paybackMonths,recommendedConsist} from '../src/simulation/forecast.js';
import {quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {monthlyOperatingProfit,plannedOpening,runDays,type Region} from './bank-fixture.js';

// Long lines run one or two trips a month, so their months differ; the window averages that out.
for(const [region,lastMonth,expected] of [['norway',3,34_500],['tyne',4,11_000],['rhine',4,4_100]] as [Region,number,number][])
test(`${region}: the forecast of the opening line stays cautious but close to the simulated monthly profit`,t=>{
  const world=plannedOpening(region),figures=world.figures(),forecast=figures.forecast!;
  assert.ok(forecast,'the planned line joins two stations');assert.equal(forecast.towns,2);assert.equal(figures.stationIds.length,2);
  assert.ok(Math.abs(figures.monthlyProfit/100-expected)<expected*.03,`forecast ${figures.monthlyProfit/100}`);
  // The plan is priced by the build rules themselves: the line as quoted, the recommended train, both halts as own share.
  assert.equal(figures.buildCost,world.choice.cost);assert.equal(figures.cost,figures.buildCost+figures.trainCost);assert.equal(figures.projectCost,figures.cost+figures.paidShare);
  assert.equal(figures.paidShare,world.game.snapshot().stations.reduce((sum,station)=>sum+station.constructionCost,0));
  const before=JSON.stringify(world.game.snapshot());world.figures();assert.equal(JSON.stringify(world.game.snapshot()),before,'pricing a plan changes nothing');
  assert.deepEqual(world.figures(),figures,'same plan, same numbers');
  const built=world.dispatch(world.plan(world.choice).build!);assert.equal(built.ok,true,JSON.stringify(built));
  const offer=quickServicePlan(world.game.snapshot()) as QuickServiceOffer;
  // The bank assumes the train the office recommends.
  assert.deepEqual({locomotiveId:offer.locomotiveId,vehicleIds:Array<string>(offer.wagonCount).fill(offer.wagonId)},figures.consist);assert.equal(offer.cost,figures.trainCost);
  assert.equal(runQuickService(offer,world.dispatch).ok,true);
  const state=runDays(structuredClone(world.game.snapshot()) as GameState,(lastMonth+1)*30),months=monthlyOperatingProfit(state);
  let simulated=0;for(let month=1;month<=lastMonth;month++)simulated+=months.get(month)??0;simulated/=lastMonth;
  const ratio=figures.monthlyProfit/simulated;t.diagnostic(`${region}: forecast ${Math.round(figures.monthlyProfit/100)}, simulated ${Math.round(simulated/100)} a month, ratio ${ratio.toFixed(2)}, payback ${figures.paybackMonths} months`);
  // On the 15 km Rhine line the run-time rule is slow by a few percent, which costs a whole trip in the forecast month.
  assert.ok(ratio>=.45&&ratio<=1.1,`ratio ${ratio}`);
  // With the first train running, a second one on the same pair is forecast from what the first leaves behind.
  const after=world.game.snapshot(),second=forecastShuttle(after,new RailNetwork(after.railway),{from:figures.stationIds[0]!,to:figures.stationIds[1]!,consist:figures.consist!,upkeepPerDay:consistFigures(figures.consist!).maintenancePerDay})!;
  assert.ok(region==='norway'?second.income<forecast.income:second.income<=forecast.income,'a second train never earns more than the first');
});

test('payback is whole months and never promised without a profit',()=>{
  assert.equal(paybackMonths(75_433_112,3_454_113),22);assert.equal(paybackMonths(100,0),null);assert.equal(paybackMonths(100,-5),null);assert.equal(paybackMonths(100,100),1);
});

test('the recommended train shrinks to the platform and needs no overhead line',()=>{
  const state={tick:0,startingYear:1900,campaignId:'norwegian-fjords'};
  assert.deepEqual(recommendedConsist(state,90),{locomotiveId:'nord-2-6-0',vehicleIds:['fjord-passenger-coach','fjord-passenger-coach']});
  assert.deepEqual(recommendedConsist(state,40),{locomotiveId:'nord-2-6-0',vehicleIds:['fjord-passenger-coach']});assert.equal(recommendedConsist(state,20),null);
  const figures=consistFigures(recommendedConsist(state,90)!);assert.deepEqual({...figures,lengthM:Math.round(figures.lengthM)},{seats:96,mail:48,maxSpeedMps:22.22,runningCostPerKm:6_600,maintenancePerDay:26_000,purchaseCost:18_000_000,lengthM:52});
});
