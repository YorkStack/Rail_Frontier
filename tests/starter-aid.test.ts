import test from 'node:test';
import assert from 'node:assert/strict';
import {RailFrontierGame} from '../src/application/game.js';
import {starterLineTarget} from '../src/content/starter-aid.js';
import {europeCampaigns} from '../src/content/europe.js';
import {createNorwayGameState} from '../src/content/industries.js';
import {createInitialState} from '../src/content/norway.js';
import type {GameState} from '../src/domain/model.js';
import {deserialize,serialize} from '../src/persistence/save.js';
import {companyReport} from '../src/simulation/accounting.js';
import {compactLedger} from '../src/simulation/ledger-compaction.js';
import {starterAidStatus,starterConsistCost} from '../src/simulation/starter-aid.js';
import {Heightfield} from '../src/world/terrain.js';

const terrain=()=>new Heightfield(2,2,16_000,new Float64Array(4).fill(20));
function company(cash:number,connected=true):GameState {
  const state=createNorwayGameState();for(const town of state.towns)town.position.y=20;
  const a={x:2200,y:20,z:3200},b={x:4700,y:20,z:4900},c={x:2300,y:20,z:3268},to=connected?b:c,third=(t:number)=>({x:a.x+(to.x-a.x)*t,y:20,z:a.z+(to.z-a.z)*t});
  state.railway={revision:1,nodes:[{id:'node:50',position:a},{id:'node:51',position:to}],edges:[{id:'edge:52',from:'node:50',to:'node:51',curve:{p0:a,p1:third(1/3),p2:third(2/3),p3:to},speedLimitMps:20,ownerId:'company:1'}]};
  state.stations=[{id:'station:53',nodeId:'node:50',townId:'town:2',classId:'rural-halt',storage:[],layout:{kind:'legacy-node',version:1},constructionCost:2_500_000}];
  if(connected)state.stations.push({id:'station:54',nodeId:'node:51',townId:'town:3',classId:'rural-halt',storage:[],layout:{kind:'legacy-node',version:1},constructionCost:2_500_000});
  state.nextEntityId=55;state.company.cash=cash;state.company.openingCash=cash;return state;
}
const claim=(game:RailFrontierGame)=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command:{type:'claimStarterAid'}});

test('starter aid pays exactly the cheapest train for a connected line, once, as a founder loan, and survives reload',()=>{
  const state=company(-2_000_000),cost=starterConsistCost(state);assert.equal(cost,15_000_000);
  const game=new RailFrontierGame(state,terrain());assert.deepEqual(starterAidStatus(game.snapshot()),{available:true,amount:cost+2_000_000,used:false});
  const before=companyReport(game.snapshot()),envelope={sequence:1,command:{type:'claimStarterAid' as const}};
  assert.deepEqual(game.dispatch(envelope),{ok:true,createdIds:['loan:55']});assert.equal(game.snapshot().company.cash,cost);assert.equal(game.dispatch(envelope).ok,false);
  const entry=game.snapshot().company.ledger.at(-1)!;assert.deepEqual([entry.category,entry.amount,entry.entityId],['loan-draw',cost+2_000_000,'loan:55']);
  // Soft terms: 2 % a year, five years, and a year before the first instalment.
  const loan=game.snapshot().company.bank.loans[0]!;assert.deepEqual([loan.kind,loan.principal,loan.rateBp,loan.termMonths,loan.firstDueMonth],['founder',cost+2_000_000,200,60,12]);assert.equal(game.snapshot().company.bank.founderLoanUsed,true);
  const after=companyReport(game.snapshot());assert.deepEqual([after.revenue,after.operatingCost,after.capitalCost],[before.revenue,before.operatingCost,before.capitalCost]);
  assert.equal(game.dispatch({sequence:2,command:{type:'purchaseTrain',stationId:'station:53',locomotiveId:'nord-2-6-0',vehicleIds:['fjord-passenger-coach']}}).ok,true);
  const committed=JSON.stringify(game.snapshot());assert.deepEqual(claim(game),{ok:false,reason:'Starter aid was already used'});assert.equal(JSON.stringify(game.snapshot()),committed);
  const loaded=deserialize(serialize(structuredClone(game.snapshot()) as GameState));loaded.tick=1200*30*12*5;compactLedger(loaded);assert.deepEqual(starterAidStatus(loaded),{available:false,amount:0,used:true});
});

test('a save that already received the grant keeps it as a grant, and the guided introduction still pays a grant',()=>{
  const old=company(-2_000_000),amount=starterAidStatus(old).amount;old.company.ledger.push({id:'transaction:55',tick:0,category:'grant',amount,entityId:old.company.id,description:'Starter aid'});old.company.cash+=amount;old.nextEntityId=56;
  const loaded=deserialize(serialize(old));assert.deepEqual(starterAidStatus(loaded),{available:false,amount:0,used:true});assert.equal(loaded.company.bank.loans.length,0);assert.equal(companyReport(loaded).debt,0);
  assert.deepEqual(claim(new RailFrontierGame(loaded,terrain())),{ok:false,reason:'Starter aid was already used'});
  const guided=company(-2_000_000);guided.learning={lessonId:'norway-first-railway',version:1,status:'active',completedStages:[],bound:{stationIds:[],trainId:null,routeId:null},baseline:{passengersDelivered:0,ledgerEntries:0}};
  const lesson=new RailFrontierGame(guided,terrain());assert.deepEqual(claim(lesson),{ok:true,createdIds:[]});
  assert.equal(lesson.snapshot().company.ledger.at(-1)!.category,'grant');assert.equal(lesson.snapshot().company.bank.loans.length,0);
});

test('a company without a served line is topped up to the bounded regional target',()=>{
  const state=company(1_000_000,false);assert.deepEqual(starterAidStatus(state),{available:true,amount:starterLineTarget(state.campaignId)-1_000_000,used:false});
  for(const campaign of [europeCampaigns.rhine,europeCampaigns.tyne]){const regional=createInitialState(campaign);assert.equal(starterAidStatus(regional).available,false);regional.company.cash=0;assert.equal(starterAidStatus(regional).amount,starterLineTarget(campaign.id));assert.ok(starterConsistCost(regional)>0);}
});

test('starter aid is refused while the company can pay or owns a train that can earn',()=>{
  assert.equal(starterAidStatus(company(15_000_000)).available,false);
  const rejected=new RailFrontierGame(company(15_000_000),terrain()),before=JSON.stringify(rejected.snapshot());assert.deepEqual(claim(rejected),{ok:false,reason:'Starter aid is not available'});assert.equal(JSON.stringify(rejected.snapshot()),before);
  const withTrain=(connected:boolean,vehicleIds:string[])=>{const state=company(0,connected);state.trains=[{id:'train:55',routeId:null,locomotiveId:'nord-2-6-0',vehicleIds,motion:{path:[{edgeId:'edge:52',reverse:false}],leg:0,distanceM:0,arrived:false},speedMps:0,phase:'idle',dwellTicks:0,cargo:[]}];state.operations.trainServices['train:55']={nextStopIndex:0,direction:1,ageDays:0,condition:1,distanceM:0,revenue:0,operatingCosts:0,costRemainder:0};state.nextEntityId=56;return state;};
  assert.equal(starterAidStatus(withTrain(true,['fjord-passenger-coach'])).available,false);
  assert.equal(starterAidStatus(withTrain(true,['fjord-freight-wagon'])).available,false);
  assert.equal(starterAidStatus(withTrain(true,[])).available,true);
  assert.equal(starterAidStatus(withTrain(false,['fjord-passenger-coach'])).available,true);
  const earned=withTrain(false,['fjord-passenger-coach']);earned.operations.trainServices['train:55']!.revenue=1;assert.equal(starterAidStatus(earned).available,false);
});
