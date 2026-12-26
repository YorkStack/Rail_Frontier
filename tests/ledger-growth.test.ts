import test from 'node:test';
import assert from 'node:assert/strict';
import {RailFrontierGame} from '../src/application/game.js';
import {snapshotState} from '../src/application/snapshot.js';
import {createNorwayGameState} from '../src/content/industries.js';
import type {GameState,Transaction} from '../src/domain/model.js';
import {deserialize,serialize} from '../src/persistence/save.js';
import {chooseCalendar,currentYear} from '../src/simulation/calendar.js';
import {companyReport,rebuildMonthlyAccounts} from '../src/simulation/accounting.js';
import {postExpense,postIncome,reconcileCash} from '../src/simulation/finance.js';
import {compactLedger,DETAILED_LEDGER_ENTRIES} from '../src/simulation/ledger-compaction.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {Heightfield} from '../src/world/terrain.js';
import {stationConstructionYear} from '../src/world/settlement-era.js';

const DAY=1200,MONTH=30*DAY;
/** Three trains on three separate lines, each between the same pair of towns. */
function network():GameState {
  const state=createNorwayGameState();for(const town of state.towns)town.position.y=20;
  state.railway={revision:1,nodes:[],edges:[]};let next=50;
  for(let line=0;line<3;line++) {
    const a={x:2200+line*60,y:20,z:3200},b={x:4700+line*60,y:20,z:4900},third=(t:number)=>({x:a.x+(b.x-a.x)*t,y:20,z:a.z+(b.z-a.z)*t}),n=next;next+=7;
    state.railway.nodes.push({id:`node:${n}`,position:a},{id:`node:${n+1}`,position:b});
    state.railway.edges.push({id:`edge:${n+2}`,from:`node:${n}`,to:`node:${n+1}`,curve:{p0:a,p1:third(1/3),p2:third(2/3),p3:b},speedLimitMps:20,ownerId:'company:1'});
    for(const end of [0,1])state.stations.push({id:`station:${n+3+end}`,nodeId:`node:${n+end}`,townId:end?'town:3':'town:2',classId:'rural-halt',storage:[],layout:{kind:'legacy-node',version:1},constructionCost:2_500_000});
    state.routes.push({id:`route:${n+5}`,stops:[`station:${n+3}`,`station:${n+4}`],mode:'shuttle'});
    state.trains.push({id:`train:${n+6}`,routeId:`route:${n+5}`,locomotiveId:'nord-2-6-0',vehicleIds:['fjord-passenger-coach'],motion:{path:[{edgeId:`edge:${n+2}`,reverse:false}],leg:0,distanceM:0,arrived:false},speedMps:0,phase:'running',dwellTicks:0,cargo:[]});
    state.operations.trainServices[`train:${n+6}`]={nextStopIndex:1,direction:1,ageDays:0,condition:1,distanceM:0,revenue:0,operatingCosts:0,costRemainder:0};
  }
  state.nextEntityId=next;return state;
}

for(const daysPerYear of [360,60] as const)test(`720 days with three trains and growing towns stay bounded in a ${daysPerYear}-day year`,t=>{
  const state=chooseCalendar(network(),daysPerYear),step=createSimulationSystems(),opening=state.company.cash;let stepMs=0,snapshotMs=0,snapshots=0,longest=0;
  for(let i=0;i<720*DAY;i++){
    let from=performance.now();state.tick++;step(state);stepMs+=performance.now()-from;
    if(i%100===0){from=performance.now();snapshotState(state);snapshotMs+=performance.now()-from;snapshots++;longest=Math.max(longest,state.company.ledger.length);}
  }
  const perTick=stepMs/(720*DAY)+snapshotMs/snapshots;t.diagnostic(`${perTick.toFixed(3)} ms per tick and snapshot, ${longest} ledger entries at most`);
  assert.ok(perTick<2,`${perTick} ms`);assert.ok(longest<1500,`${longest} entries`);
  assert.equal(reconcileCash(state),state.company.cash);assert.equal(state.company.openingCash,opening);
  const report=companyReport(state);assert.equal(report.trains.reduce((sum,train)=>sum+train.revenue,0),report.revenue);
  assert.equal(state.operations.monthlyAccounts.reduce((sum,month)=>sum+month.operatingCost,0),report.operatingCost);
  assert.ok(Object.values(state.operations.townDevelopment).some(town=>town.buildings.length>=10),'towns grew during the run');assert.equal(currentYear(state),1900+720/daysPerYear);
  assert.deepEqual(deserialize(serialize(state)),state);
});

test('running costs share one entry per train and day without changing totals',()=>{
  const state=network(),step=createSimulationSystems();for(let i=0;i<2*DAY;i++){state.tick++;step(state);}
  for(const train of state.trains){
    const running=state.company.ledger.filter(entry=>entry.entityId===train.id&&entry.description==='Train running cost');
    assert.deepEqual(running.map(entry=>Math.floor(entry.tick/DAY)),[0,1,2]);
    const costs=state.company.ledger.filter(entry=>entry.entityId===train.id&&entry.category==='maintenance').reduce((sum,entry)=>sum-entry.amount,0);
    assert.equal(costs,state.operations.trainServices[train.id]!.operatingCosts);
  }
});

test('snapshots share immutable ledger entries and stay detached from later postings',()=>{
  const state=network(),step=createSimulationSystems();for(let i=0;i<200;i++){state.tick++;step(state);}
  const snapshot=snapshotState(state),before=JSON.stringify(snapshot);assert.equal(before,JSON.stringify(state));
  for(let i=0;i<200;i++){state.tick++;step(state);}
  assert.equal(JSON.stringify(snapshot),before);assert.notEqual(state.company.cash,snapshot.company.cash);
  assert.throws(()=>{(snapshot.company.ledger[0] as Transaction).amount=1;});assert.throws(()=>{snapshot.company.ledger.length=0;});assert.throws(()=>{snapshot.trains[0]!.speedMps=1;});assert.throws(()=>{snapshot.railway.edges[0]!.curve.p0.x=1;});
});

test('the live game shares committed track between ticks and replaces it on the next command',()=>{
  const game=new RailFrontierGame(network(),new Heightfield(2,2,16_000,new Float64Array(4).fill(20))),first=game.snapshot();
  game.advance(5);const second=game.snapshot();assert.notEqual(second.tick,first.tick);assert.equal(second.railway,first.railway);assert.notEqual(second.trains,first.trains);
  assert.equal(game.dispatch({sequence:1,command:{type:'upgradeStation',stationId:first.stations[0]!.id,classId:'small-station'}}).ok,true);
  assert.notEqual(game.snapshot().railway,first.railway);assert.deepEqual(game.snapshot().railway,first.railway);assert.equal(first.stations[0]!.classId,'rural-halt');
});

test('compaction keeps cash, reports and construction provenance of an old per-tick save',()=>{
  const state=network(),station=state.stations[0]!.id;state.startingYear=1919;state.tick=13*MONTH+10;postExpense(state,'construction',2_500_000,station,'Station construction');
  for(let i=0;i<30_000;i++)state.company.ledger.push({id:`transaction:${state.nextEntityId++}`,tick:Math.floor(i/30_000*26*MONTH),category:'maintenance',amount:-3,entityId:'train:56',description:'Train running cost'});
  state.company.cash-=90_000;state.tick=26*MONTH;for(const [category,amount] of [['passenger',500],['mail',70],['freight',9]] as const)postIncome(state,category,amount,'train:56','Income');
  rebuildMonthlyAccounts(state);const accounts=structuredClone(state.operations.monthlyAccounts),loaded=deserialize(serialize(state)),report=companyReport(loaded),year=stationConstructionYear(loaded,station);
  assert.ok(loaded.company.ledger.length>DETAILED_LEDGER_ENTRIES);compactLedger(loaded);
  assert.ok(loaded.company.ledger.length<100);assert.equal(reconcileCash(loaded),loaded.company.cash);assert.deepEqual(companyReport(loaded),report);
  rebuildMonthlyAccounts(loaded);assert.deepEqual(loaded.operations.monthlyAccounts,accounts);assert.equal(stationConstructionYear(loaded,station),year);assert.equal(year,1920);
  const once=structuredClone(loaded);compactLedger(loaded);assert.deepEqual(loaded,once);assert.deepEqual(deserialize(serialize(loaded)),loaded);
});
