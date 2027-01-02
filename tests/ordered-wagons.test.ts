import {test} from 'node:test';
import {documentBeforeCareers,SAVE_GAME_VERSION,SAVE_SCHEMA_VERSION} from './career-fixture.js';
import assert from 'node:assert/strict';
import {orderedWagons} from '../src/application/extend-train.js';
import {RailFrontierGame} from '../src/application/game.js';
import type {GameCommand} from '../src/application/ports.js';
import {createNorwayPreviewState} from '../src/content/norway-preview.js';
import {norway} from '../src/content/norway.js';
import type {GameState} from '../src/domain/model.js';
import {deserialize,serialize,validateState} from '../src/persistence/save.js';
import {createCoupler} from '../src/ui/bank-coupler.js';
import {norwayV3WorldGenerator} from '../src/world/norway-generators.js';

const terrain=norwayV3WorldGenerator.generate(norway.world),coach='fjord-passenger-coach',freight='fjord-freight-wagon';
function play(state:GameState){
  const game=new RailFrontierGame(state,terrain,{initialSpeed:1}),dispatch=(command:GameCommand)=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command}),state_=()=>game.snapshot();
  return {game,dispatch,state:state_,train:()=>state_().trains[0]!,coupler:createCoupler({state:state_,dispatch}),
    depart(){for(let i=0;i<120&&state_().trains[0]!.speedMps===0;i++)game.advance(1);assert.ok(state_().trains[0]!.speedMps>0);},
    untilStop(){for(let i=0;i<900&&!state_().trains[0]!.motion.arrived;i++)game.advance(1);assert.ok(state_().trains[0]!.motion.arrived);}};
}
const invested=(state:Readonly<GameState>)=>state.company.ledger.filter(entry=>entry.description==='Train extension');

test('a wagon ordered for a moving train survives saving and loading, comes at the next stop and is charged once',()=>{
  const first=play(createNorwayPreviewState(terrain) as GameState);first.depart();
  const id=first.train().id,before=first.train().vehicleIds.length;
  assert.deepEqual(first.coupler.request(id,coach),{kind:'pending'});assert.deepEqual(first.coupler.request(id,coach),{kind:'pending'},'a second click is the same order');
  assert.deepEqual(orderedWagons(first.state(),id),[coach]);assert.equal(invested(first.state()).length,0,'nothing is paid yet');
  const json=serialize(structuredClone(first.state()) as GameState),second=play(deserialize(json));
  second.coupler.retry();assert.equal(second.coupler.waiting(id,coach),true,'the order is shown after loading');assert.equal(second.train().vehicleIds.length,before);
  second.untilStop();assert.equal(second.train().vehicleIds.length,before+1);assert.deepEqual(invested(second.state()).map(entry=>entry.amount),[-3_000_000]);
  assert.deepEqual(second.coupler.retry().map(item=>item.outcome),[{kind:'done',cost:3_000_000}]);assert.equal(second.coupler.waiting(id,coach),false);
  second.depart();second.untilStop();assert.equal(second.train().vehicleIds.length,before+1,'the order is carried out once');
});

test('two different wagons may be on order together; an order the company can no longer pay is dropped, not charged',()=>{
  const world=play(createNorwayPreviewState(terrain) as GameState);world.depart();const id=world.train().id,before=world.train().vehicleIds.length;
  world.coupler.request(id,coach);world.coupler.request(id,freight);assert.deepEqual(orderedWagons(world.state(),id),[coach,freight]);
  assert.deepEqual(world.dispatch({type:'orderWagon',trainId:id,vehicleId:coach}),{ok:false,reason:'This wagon is already on order'});
  assert.equal(world.dispatch({type:'orderWagon',trainId:id,vehicleId:'nord-2-6-0'}).ok,false);
  const poor=structuredClone(world.state()) as GameState;
  world.untilStop();assert.deepEqual(world.train().vehicleIds.slice(before),[coach,freight]);
  poor.company.openingCash-=poor.company.cash-100;poor.company.cash=100;const broke=play(poor);broke.coupler.retry();broke.untilStop();
  const [item]=broke.coupler.retry();assert.equal(broke.train().vehicleIds.length,before+(invested(broke.state()).length));assert.ok(item);assert.deepEqual(orderedWagons(broke.state(),id),[]);
});

test('schema 18: a save of schema 17 loads unchanged; a broken order is refused; schema 17 cannot hold an order',()=>{
  const world=play(createNorwayPreviewState(terrain) as GameState),old=structuredClone(world.state()) as GameState,document=JSON.parse(serialize(old));
  assert.equal(document.schemaVersion,SAVE_SCHEMA_VERSION);assert.equal(document.gameVersion,SAVE_GAME_VERSION);
  const seventeen=JSON.stringify({...documentBeforeCareers(document),schemaVersion:17,gameVersion:'0.17.0'});assert.deepEqual(deserialize(seventeen),old);assert.equal(JSON.parse(seventeen).schemaVersion,17,'the old document is not rewritten');
  assert.throws(()=>deserialize(JSON.stringify({...document,schemaVersion:SAVE_SCHEMA_VERSION+1})),/newer game/);
  world.depart();world.coupler.request(world.train().id,coach);const ordered=structuredClone(world.state()) as GameState,json=serialize(ordered);assert.deepEqual(deserialize(json),ordered);
  assert.throws(()=>deserialize(JSON.stringify({...documentBeforeCareers(JSON.parse(json)),schemaVersion:17,gameVersion:'0.17.0'})));
  for(const wrong of [['rhine-coach'],['nord-2-6-0'],['nothing'],[],Array<string>(9).fill(coach)]){const copy=structuredClone(ordered);copy.operations.trainServices[copy.trains[0]!.id]!.orderedVehicleIds=wrong;assert.throws(()=>validateState(copy),JSON.stringify(wrong));}
});
