import {test} from 'node:test';
import assert from 'node:assert/strict';
import {extendTrainStatus} from '../src/application/extend-train.js';
import {createNorwayGameState} from '../src/content/industries.js';
import {vehicleInCampaign} from '../src/content/vehicles.js';
import {createNorwayPreviewState} from '../src/content/norway-preview.js';
import {norway} from '../src/content/norway.js';
import type {GameState} from '../src/domain/model.js';
import {languages,setLanguage,translate} from '../src/i18n/index.js';
import {RailNetwork} from '../src/rail/graph.js';
import {adviceForStations,advise,estimateLine,type Opportunity} from '../src/simulation/advisor.js';
import {industryCoverage,stationWithoutTrack,townCoverage} from '../src/simulation/coverage.js';
import {consistFigures,recommendedConsist,shortestPlatformM} from '../src/simulation/forecast.js';
import {opportunityText} from '../src/ui/bank-advisor-text.js';
import {quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {norwayV3WorldGenerator} from '../src/world/norway-generators.js';
import {monthlyOperatingProfit,plannedOpening,runDays} from './bank-fixture.js';

const terrain=norwayV3WorldGenerator.generate(norway.world);
const withCash=(state:GameState,cash:number)=>{state.company.cash=cash;state.company.openingCash=cash;return state;};
const say=(item:Opportunity)=>{setLanguage('de');const text=opportunityText(item,amount=>`${Math.round(amount/100).toLocaleString('de')} NOK`,{per:'im Monat',term:months=>`${months} Monaten`});setLanguage('en');return text;};
/** Nothing the adviser proposes may be something the rules refuse. */
function assertAllowed(state:Readonly<GameState>,list:readonly Opportunity[]):void {
  const network=new RailNetwork(state.railway),coverage=townCoverage(state);
  for(const item of list){
    assert.ok(Object.hasOwn(languages.en.messages,item.reason.key)&&Object.hasOwn(languages.de.messages,item.reason.key),item.reason.key);assert.ok(!translate(item.reason.key,{...item.reason.params,...item.reason.money,per:'',term:''}).includes('{'),item.reason.key);
    assert.ok(Number.isSafeInteger(item.cost)&&item.cost>=0);
    if(item.action.type==='extend-train'){const status=extendTrainStatus(state,item.action.trainId,[item.action.vehicleId]);assert.ok(status.ok||status.blocked==='moving'||status.blocked==='cash',`${item.id}: ${status.blocked}`);assert.equal(status.cost,item.cost);}
    if(item.action.type==='buy-train'){const stops=item.action.stationIds.map(id=>state.stations.find(station=>station.id===id)!),consist=recommendedConsist(state,shortestPlatformM(stops))!;assert.ok(consist);if(!item.action.wagonId)assert.equal(consistFigures(consist).purchaseCost,item.cost);else assert.ok(vehicleInCampaign(item.action.wagonId,state.campaignId));assert.ok(network.findPath(stops[0]!.nodeId,stops[1]!.nodeId));}
    if(item.action.type==='plan-line'&&item.action.townIds.length===2){const stations=item.action.townIds.map(id=>state.stations.find(station=>station.id===coverage.get(id)));assert.ok(!(stations[0]&&stations[1]&&network.findPath(stations[0].nodeId,stations[1].nodeId)),`${item.id} is already connected`);assert.equal(item.estimated,true);}
  }
}

test('a fresh company: the line between the two nearest towns leads, as an estimate the player can pay',t=>{
  const state=createNorwayGameState(),list=advise(state,terrain);for(const item of list)t.diagnostic(say(item));
  assert.ok(list.length>=1&&list.length<=5);assertAllowed(state,list);
  const top=list[0]!;assert.deepEqual([top.id,top.kind,top.estimated,top.funding,top.warning],['connect-towns:town:2:town:3','connect-towns',true,'cash',false]);
  assert.deepEqual(top.action,{type:'plan-line',townIds:['town:2','town:3'],stationIds:[],needsStation:'town:2',stationAt:null});
  // Sorted by how fast the money comes back.
  const paybacks=list.filter(item=>item.kind==='connect-towns').map(item=>item.paybackMonths!);assert.deepEqual(paybacks,[...paybacks].sort((a,b)=>a-b));
  // Blind test 1: the estimate was read as a price and was 3 million off. It is a span now (812,000 × 0.55 … 1.45, two figures).
  assert.equal(top.cost,81_200_000);assert.match(say(top),/^Strecke Sundvik–Granli: 3\.050 Einwohner ohne Anschluss · etwa 450\.000 NOK bis 1\.200\.000 NOK \(grobe Schätzung; den Preis nennt erst der Streckenplan\), zahlt sich in 24 Monaten aus$/);
  // Deterministic, and reading the state changes nothing.
  const before=JSON.stringify(state);assert.deepEqual(advise(state,terrain),list);assert.deepEqual(advise(structuredClone(state),terrain),list);assert.equal(JSON.stringify(state),before);
});

test('with little money the adviser marks what the bank would finance and what it would refuse',()=>{
  const list=advise(withCash(createNorwayGameState(),30_000_000),terrain);
  assert.equal(list.find(item=>item.id==='connect-towns:town:2:town:3')!.funding,'loan');
  for(const item of list.filter(item=>item.id!=='connect-towns:town:2:town:3'))assert.equal(item.funding,'refused',item.id);
  assert.equal(advise(withCash(createNorwayGameState(),2_000_000),terrain)[0]!.funding,'refused');
});

test('the cost estimate from the map is close to the certified quote of the first line and stays near the suggested line to Fjellhavn',()=>{
  const [sundvik,granli,fjellhavn]=norway.towns.map(town=>town.position),easy=estimateLine(terrain,sundvik!,granli!),hard=estimateLine(terrain,granli!,fjellhavn!);
  // Certified: 524,331 for 3.0 km on the ground; the suggested line to Fjellhavn follows the ground for about 836,000.
  assert.ok(easy.cost>52_433_112*.7&&easy.cost<52_433_112*1.4,String(easy.cost));assert.equal(easy.structureShare,0);
  assert.ok(hard.cost>83_600_000*.7&&hard.cost<83_600_000*1.8,String(hard.cost));assert.ok(hard.structureShare>.1);
  assert.deepEqual(estimateLine(terrain,sundvik!,granli!),easy);
});

test('the Norway preview company: its one train is full, so a coach is the tip, and the rules allow it',t=>{
  const state=createNorwayPreviewState(terrain);assert.ok(!advise(state,terrain).some(item=>item.action.type==='extend-train'),'no wagon is advised before the first trip');
  // Blind test 1: "100 % full" right after a first arrival with 21 of 96 seats taken. The tip waits until the train has been there, back and out again.
  state.operations.trainServices[state.trains[0]!.id]!.revenue=1;assert.ok(!advise(state,terrain).some(item=>item.action.type==='extend-train'),'no wagon is advised right after the first arrival');
  state.operations.trainServices[state.trains[0]!.id]!.distanceM=1_000_000;const list=advise(state,terrain);for(const item of list)t.diagnostic(say(item));
  assertAllowed(state,list);const top=list[0]!;
  assert.deepEqual([top.kind,top.action.type,top.cost,top.estimated],['strengthen-line','extend-train',3_000_000,false]);assert.ok(top.monthlyProfit!>0&&top.paybackMonths!<=12);
  assert.match(say(top),/^Wagen anhängen Sundvik–Fjellhavn: der Zug ist zu 100 % voll, \d+ Fahrgäste bleiben täglich zurück · \+[\d.]+ NOK im Monat$/);
  assert.ok(!list.some(item=>item.kind==='connect-towns'),'all three towns are connected');
});

test('after the first line: its forecast matched the simulation, the next line is the tip, and the bank can quote the adviser',t=>{
  const world=plannedOpening('norway'),before=world.game.snapshot(),first=advise(before,world.game.terrain)[0]!;
  // Both halts exist: the tip opens the planner between them, and the bank finds the adviser's view of the planned line.
  assert.deepEqual(first.action,{type:'plan-line',townIds:['town:2','town:3'],stationIds:before.stations.map(station=>station.id),needsStation:null,stationAt:null});
  assert.equal(adviceForStations(advise(before,world.game.terrain),before,world.figures().stationIds)?.id,first.id);
  // The estimate and the certified plan agree on what the line earns.
  assert.ok(Math.abs(first.monthlyProfit!-world.figures().monthlyProfit)<world.figures().monthlyProfit*.1,`${first.monthlyProfit} against ${world.figures().monthlyProfit}`);
  assert.equal(world.dispatch(world.plan(world.choice).build!).ok,true);assert.equal(runQuickService(quickServicePlan(world.game.snapshot()) as QuickServiceOffer,world.dispatch).ok,true);
  const state=runDays(structuredClone(world.game.snapshot()) as GameState,120),months=monthlyOperatingProfit(state),simulated=((months.get(1)??0)+(months.get(2)??0)+(months.get(3)??0))/3,ratio=first.monthlyProfit!/simulated;
  assert.ok(ratio>=.5&&ratio<=1.1,`ratio ${ratio}`);
  const list=advise(state,world.game.terrain);for(const item of list)t.diagnostic(say(item));assertAllowed(state,list);
  assert.ok(!list.some(item=>item.id==='connect-towns:town:2:town:3'));assert.ok(list.some(item=>item.kind==='connect-towns'&&item.action.type==='plan-line'&&item.action.townIds.includes('town:4')));
  assert.ok(!list.some(item=>item.warning),'a line that earns is not a warning');assert.deepEqual(advise(state,world.game.terrain),list);
});

test('a line that has cost more than it earned for a month is a warning and leads the list',()=>{
  const state=createNorwayPreviewState(terrain),service=state.operations.trainServices[state.trains[0]!.id]!;service.ageDays=60;service.revenue=1_000_000;service.operatingCosts=3_000_000;
  const top=advise(state,terrain)[0]!;assert.deepEqual([top.kind,top.warning,top.monthlyProfit,top.cost],['losing-line',true,-1_000_000,0]);assert.match(say(top),/^Linie Sundvik–Fjellhavn fährt Verlust: etwa 10\.000 NOK im Monat in den letzten 60 Tagen\./);
});

test('a finished line without a train is the first tip, once, and it is gone when a train runs there',()=>{
  const world=plannedOpening('norway');assert.equal(world.dispatch(world.plan(world.choice).build!).ok,true);
  const state=world.game.snapshot(),list=advise(state,world.game.terrain);assertAllowed(state,list);
  assert.equal(list[0]!.kind,'run-line');assert.equal(list.filter(item=>item.kind==='run-line').length,1);assert.deepEqual(list[0]!.action,{type:'buy-train',stationIds:state.stations.map(station=>station.id),wagonId:null});
  assert.match(say(list[0]!),/^Sundvik–Granli hat Gleise, aber noch keinen Zug\. Ein Zug kostet 180\.000 NOK · \+[\d.]+ NOK im Monat$/);
  assert.equal(runQuickService(quickServicePlan(state) as QuickServiceOffer,world.dispatch).ok,true);const running=world.game.snapshot();
  assert.ok(!advise(running,world.game.terrain).some(item=>item.kind==='run-line'));assert.ok(!advise(running,world.game.terrain).some(item=>item.action.type==='extend-train'));
});

test('one place is offered once: Fjellhavn is not named from Granli and from Sundvik with two prices',()=>{
  const world=plannedOpening('norway');assert.equal(world.dispatch(world.plan(world.choice).build!).ok,true);assert.equal(runQuickService(quickServicePlan(world.game.snapshot()) as QuickServiceOffer,world.dispatch).ok,true);
  const state=structuredClone(world.game.snapshot()) as GameState;for(const town of ['town:2','town:3'] as const)state.operations.townEconomy[town]!.connectedDays=5;
  const lines=advise(runDays(state,10),world.game.terrain,20).filter(item=>item.kind==='connect-towns');assert.deepEqual(lines.map(item=>item.id),['connect-towns:town:3:town:4']);
});

test('a works inside the reach of a station without track: the station is named, and only the missing line is priced',()=>{
  const world=plannedOpening('norway'),state=world.game.snapshot(),forest=state.industries.find(industry=>industry.definitionId==='forest')!;
  const granli=state.stations.find(station=>station.townId==='town:3')!;assert.equal(stationWithoutTrack(state,forest.position),granli.id);
  assert.equal(world.dispatch(world.plan(world.choice).build!).ok,true);const built=world.game.snapshot();assert.equal(stationWithoutTrack(built,forest.position),null);assert.equal(industryCoverage(built).get(forest.id),granli.id);
});
