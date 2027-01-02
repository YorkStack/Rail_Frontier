import test from 'node:test';
import {migratedTo19,withoutSchema19} from './legacy-save.js';
import assert from 'node:assert/strict';
import {createNorwayGameState} from '../src/content/industries.js';
import {FIRST_SERVICE_POINTS} from '../src/content/town-growth.js';
import {deserialize,serialize} from '../src/persistence/save.js';

test('schema 12 gains town development and the 360-day year without changing the company',()=>{
  const state=createNorwayGameState();state.operations.townEconomy['town:2']!.connectedDays=9;state.company.cash-=700;state.company.openingCash-=700;
  const old=withoutSchema19(JSON.parse(serialize(state)));delete old.state.operations.townDevelopment;delete old.state.daysPerYear;delete old.state.company.bank;delete old.state.operations.network;delete old.state.operations.lineStats;delete old.state.operations.stationStats;delete old.state.operations.advice;old.schemaVersion=12;old.gameVersion='0.12.0';const json=JSON.stringify(old),loaded=deserialize(json);
  const expected=migratedTo19(state);expected.operations.townDevelopment['town:2']!.growthPoints=FIRST_SERVICE_POINTS;
  assert.deepEqual(loaded,expected);assert.equal(loaded.daysPerYear,360);assert.equal(JSON.stringify(old),json);assert.deepEqual(deserialize(serialize(loaded)),loaded);
  assert.deepEqual(Object.values(loaded.operations.townDevelopment).map(town=>town.phase),[2,1,3]);
});
test('schema 13 rejects missing towns, duplicate ordinals, too many sites and unknown calendars',()=>{
  const site={ordinal:15,slot:15,stage:0 as const,quarterDays:0,supplied:false,year:1900,replaces:false};
  type Doc=ReturnType<typeof createNorwayGameState>;const broken=(edit:(state:Doc)=>void)=>{const doc=JSON.parse(serialize(createNorwayGameState()));edit(doc.state);return JSON.stringify(doc);},towns=(state:Doc)=>state.operations.townDevelopment;
  assert.doesNotThrow(()=>deserialize(broken(state=>{towns(state)['town:2']!.sites=[site];})));
  assert.throws(()=>deserialize(broken(state=>{delete (towns(state) as Record<string,unknown>)['town:2'];})),/must match towns/);
  assert.throws(()=>deserialize(broken(state=>{towns(state)['town:2']!.sites=[site,site];})),/Duplicate town building/);
  assert.throws(()=>deserialize(broken(state=>{towns(state)['town:2']!.sites=Array.from({length:5},(_,i)=>({...site,ordinal:15+i}));})),/construction site per town/);
  assert.throws(()=>deserialize(broken(state=>{(state as {daysPerYear:number}).daysPerYear=90;})));
});
