import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createInitialState,norway} from '../src/content/norway.js';
import {createNorwayPreviewState} from '../src/content/norway-preview.js';
import {norwayV3WorldGenerator} from '../src/world/norway-generators.js';
import {createFirstRailwayLearning} from '../src/ui/tutorial.js';
import {currentGoal,rewardEvents,rewardSnapshot} from '../src/ui/rewards.js';

test('first-time moments fire once, on the step that caused them',()=>{
  const empty=createInitialState(),built=createNorwayPreviewState(norwayV3WorldGenerator.generate(norway.world));
  const before=rewardSnapshot(empty),after=rewardSnapshot(built);
  assert.deepEqual(rewardEvents(before,after),[{kind:'first-station',town:'Sundvik'},{kind:'first-track'},{kind:'first-train'}]);
  assert.deepEqual(rewardEvents(after,after),[]);
  // Loading a company that already has everything is not a celebration: the first snapshot is the baseline.
  assert.deepEqual(rewardEvents(rewardSnapshot(built),rewardSnapshot(structuredClone(built))),[]);
});

test('fares raise the income tick, the first fare toast and the goal message',()=>{
  const state=createNorwayPreviewState(norwayV3WorldGenerator.generate(norway.world)),before=rewardSnapshot(state);
  state.company.ledger.push({id:'transaction:90',tick:10,category:'maintenance',amount:-500,entityId:'train:14',description:'Upkeep'});
  assert.deepEqual(rewardEvents(before,rewardSnapshot(state)),[]);
  state.company.ledger.push({id:'transaction:91',tick:11,category:'passenger',amount:36_000,entityId:'train:14',description:'Fare'},{id:'transaction:92',tick:11,category:'mail',amount:9_000,entityId:'train:14',description:'Mail'});
  state.operations.delivered.passengers=24;state.operations.completedObjectives.push('first-connection');
  const first=rewardSnapshot(state);
  assert.deepEqual(rewardEvents(before,first),[{kind:'income',amount:45_000},{kind:'objective',objectiveId:'first-connection'},{kind:'first-fare',amount:45_000}]);
  state.company.ledger.push({id:'transaction:93',tick:12,category:'passenger',amount:1_500,entityId:'train:14',description:'Fare'});
  assert.deepEqual(rewardEvents(first,rewardSnapshot(state)),[{kind:'income',amount:1_500}]);
});

test('finishing the guided ride replaces the fare toast with the success card data',()=>{
  const state=createNorwayPreviewState(norwayV3WorldGenerator.generate(norway.world));state.learning=createFirstRailwayLearning(state);const before=rewardSnapshot(state);
  state.company.ledger.push({id:'transaction:91',tick:11,category:'passenger',amount:36_000,entityId:'train:14',description:'Fare'});state.operations.delivered.passengers=24;state.learning.status='complete';
  assert.deepEqual(rewardEvents(before,rewardSnapshot(state)).filter(event=>event.kind!=='income'),[{kind:'first-ride-complete',amount:36_000,passengers:24}]);
});

test('exactly one goal is current: the first that is not complete',()=>{
  const state=createInitialState(),objectives=norway.objectives;
  assert.deepEqual(currentGoal(state,objectives),{id:'first-connection',index:0,total:5,type:'connectTowns',progress:0,target:2,complete:false});
  state.operations.completedObjectives.push('first-connection');state.objectiveProgress['first-passengers']=250;
  const next=currentGoal(state,objectives)!;assert.equal(next.id,'first-passengers');assert.equal(next.index,1);assert.equal(next.progress,200);
  state.operations.completedObjectives.push('first-passengers','profitable-railway');assert.equal(currentGoal(state,objectives)!.id,'town-buildings');state.operations.completedObjectives.push('town-buildings','town-phase');assert.equal(currentGoal(state,objectives),null);
});
