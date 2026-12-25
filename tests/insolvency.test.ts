import test from 'node:test';
import assert from 'node:assert/strict';
import {RailFrontierGame} from '../src/application/game.js';
import {createNorwayGameState} from '../src/content/industries.js';
import type {GameState} from '../src/domain/model.js';
import {deserialize,serialize} from '../src/persistence/save.js';
import {financeStatus,OVERDRAFT_LIMIT,reconcileCash} from '../src/simulation/finance.js';
import {postDailyMaintenance} from '../src/simulation/maintenance.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {Heightfield} from '../src/world/terrain.js';

/** The old dead end: no cash and a train the former rule had blocked between two towns. */
function strandedCompany():GameState {
  const state=createNorwayGameState(),a={x:2200,y:20,z:3200},b={x:4700,y:20,z:4900},third=(t:number)=>({x:a.x+(b.x-a.x)*t,y:20,z:a.z+(b.z-a.z)*t});
  for(const town of state.towns)town.position.y=20;
  state.railway={revision:1,nodes:[{id:'node:50',position:a},{id:'node:51',position:b}],edges:[{id:'edge:52',from:'node:50',to:'node:51',curve:{p0:a,p1:third(1/3),p2:third(2/3),p3:b},speedLimitMps:20,ownerId:'company:1'}]};
  const station=(id:'station:53'|'station:54',nodeId:'node:50'|'node:51',townId:'town:2'|'town:3')=>({id,nodeId,townId,classId:'rural-halt',storage:[],layout:{kind:'legacy-node' as const,version:1 as const},constructionCost:2_500_000});
  state.stations=[station('station:53','node:50','town:2'),station('station:54','node:51','town:3')];
  state.routes=[{id:'route:55',stops:['station:53','station:54'],mode:'shuttle'}];
  state.trains=[{id:'train:56',routeId:'route:55',locomotiveId:'nord-2-6-0',vehicleIds:['fjord-passenger-coach','fjord-passenger-coach'],motion:{path:[{edgeId:'edge:52',reverse:false}],leg:0,distanceM:500,arrived:false},speedMps:0,phase:'blocked',dwellTicks:0,cargo:[]}];
  state.operations.trainServices['train:56']={nextStopIndex:1,direction:1,ageDays:0,condition:1,distanceM:0,revenue:0,operatingCosts:0,costRemainder:0};
  state.nextEntityId=57;state.company.cash=0;state.company.openingCash=0;
  return state;
}

test('an existing save stranded at zero cash resumes and earns its way out, deterministically across a reload',()=>{
  const state=strandedCompany(),step=createSimulationSystems();let lowest=0;
  for(let i=0;i<3000;i++){state.tick++;step(state);lowest=Math.min(lowest,state.company.cash);}
  assert.ok(lowest<0);assert.ok(state.operations.trainServices['train:56']!.distanceM>1000);
  const loaded=deserialize(serialize(state)),other=createSimulationSystems();
  for(let i=0;i<9000;i++){state.tick++;step(state);loaded.tick++;other(loaded);}
  assert.deepEqual(loaded,state);assert.ok(state.company.cash>0);assert.equal(financeStatus(state).overdrawn,false);assert.equal(reconcileCash(state),state.company.cash);
});

test('daily upkeep stops at the overdraft limit, still ages trains and never blocks them',()=>{
  const state=strandedCompany();state.trains[0]!.phase='running';
  for(let day=0;day<150;day++)postDailyMaintenance(state);
  assert.equal(state.company.cash,-OVERDRAFT_LIMIT);assert.equal(financeStatus(state).limitReached,true);
  assert.equal(state.trains[0]!.phase,'running');assert.equal(state.operations.trainServices['train:56']!.ageDays,150);
  assert.equal(reconcileCash(state),state.company.cash);assert.doesNotThrow(()=>deserialize(serialize(state)));
});

test('an overdrawn company cannot buy anything and a rejected command changes nothing',()=>{
  const state=strandedCompany();postDailyMaintenance(state);assert.ok(state.company.cash<0);
  const game=new RailFrontierGame(state,new Heightfield(2,2,16_000,new Float64Array(4).fill(20))),before=structuredClone(game.snapshot());
  assert.deepEqual(game.dispatch({sequence:1,command:{type:'purchaseTrain',stationId:'station:53',locomotiveId:'nord-2-6-0',vehicleIds:[]}}),{ok:false,reason:'Insufficient funds'});
  assert.deepEqual(game.snapshot(),before);
});
