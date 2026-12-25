import test from 'node:test';
import assert from 'node:assert/strict';
import {createNorwayGameState,addRegionalIndustries} from '../src/content/industries.js';
import {createInitialState} from '../src/content/norway.js';
import {europeCampaigns} from '../src/content/europe.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {dailyPassengerAllocations} from '../src/simulation/demand.js';
import {serialize,deserialize} from '../src/persistence/save.js';
import type {GameState} from '../src/domain/model.js';

const oneBatch=(state:GameState)=>state.towns.reduce((sum,town)=>sum+[...dailyPassengerAllocations(town,state.towns).values()].reduce((a,b)=>a+b,0),0);
const waiting=(state:GameState)=>state.operations.demand.reduce((sum,item)=>sum+item.quantity,0);

test('a new Norway company opens with exactly one deterministic daily batch that survives loading',()=>{
  const state=createNorwayGameState();
  assert.ok(waiting(state)>0);assert.equal(waiting(state),oneBatch(state));assert.ok(state.operations.demand.every(item=>item.generatedTick===0));
  assert.deepEqual(state,createNorwayGameState());assert.deepEqual(deserialize(serialize(state)),state);
});
test('new Rhine and Tyne companies receive the same opening batch',()=>{
  for(const campaign of [europeCampaigns.rhine,europeCampaigns.tyne]){
    const state=createInitialState(campaign);addRegionalIndustries(state,campaignContentRegistry.resolve(state).worldGenerator.generate(state.world));
    assert.equal(waiting(state),oneBatch(state));
  }
});
