import test from 'node:test';
import assert from 'node:assert/strict';
import {extendTrainStatus} from '../src/application/extend-train.js';
import {RailFrontierGame} from '../src/application/game.js';
import {createNorwayGameState} from '../src/content/industries.js';
import type {GameState} from '../src/domain/model.js';
import {Heightfield} from '../src/world/terrain.js';

function company():GameState {
  const state=createNorwayGameState();for(const town of state.towns)town.position.y=20;
  const a={x:2200,y:20,z:3200},b={x:4700,y:20,z:4900},third=(t:number)=>({x:a.x+(b.x-a.x)*t,y:20,z:a.z+(b.z-a.z)*t});
  state.railway={revision:1,nodes:[{id:'node:50',position:a},{id:'node:51',position:b}],edges:[{id:'edge:52',from:'node:50',to:'node:51',curve:{p0:a,p1:third(1/3),p2:third(2/3),p3:b},speedLimitMps:20,ownerId:'company:1'}]};
  state.stations=(['node:50','node:51'] as const).map((nodeId,i)=>({id:`station:${53+i}` as const,nodeId,townId:i?'town:3' as const:'town:2' as const,classId:'rural-halt',storage:[],layout:{kind:'legacy-node' as const,version:1 as const},constructionCost:2_500_000}));
  state.routes=[{id:'route:55',stops:['station:53','station:54'],mode:'shuttle'}];
  state.trains=[{id:'train:56',routeId:null,locomotiveId:'nord-2-6-0',vehicleIds:['fjord-passenger-coach','fjord-passenger-coach'],motion:{path:[{edgeId:'edge:52',reverse:false}],leg:0,distanceM:0,arrived:false},speedMps:0,phase:'idle',dwellTicks:0,cargo:[]}];
  state.operations.trainServices['train:56']={nextStopIndex:0,direction:1,ageDays:0,condition:1,distanceM:0,revenue:0,operatingCosts:0,costRemainder:0};
  state.nextEntityId=57;return state;
}
const coach='fjord-passenger-coach',extend=(sequence:number)=>({sequence,command:{type:'extendTrain' as const,trainId:'train:56' as const,vehicleIds:[coach]}});

test('a coach joins a standing train, costs its price once, and a running train accepts one at its next stop',()=>{
  const game=new RailFrontierGame(company(),new Heightfield(2,2,16_000,new Float64Array(4).fill(20))),cash=game.snapshot().company.cash;
  assert.deepEqual(game.dispatch(extend(1)),{ok:true,createdIds:[]});assert.equal(game.snapshot().trains[0]!.vehicleIds.length,3);assert.equal(game.snapshot().company.cash,cash-3_000_000);
  assert.equal(game.dispatch(extend(1)).ok,false);assert.equal(game.snapshot().trains[0]!.vehicleIds.length,3);
  assert.equal(game.dispatch({sequence:2,command:{type:'assignRoute',trainId:'train:56',routeId:'route:55'}}).ok,true);
  game.advance(2);const before=JSON.stringify(game.snapshot());assert.deepEqual(game.dispatch(extend(3)),{ok:false,reason:'Train must be standing at a station'});assert.equal(JSON.stringify(game.snapshot()),before);
  let joined=false;for(let i=0;i<8000&&!joined;i++){game.advance(.05);if(extendTrainStatus(game.snapshot(),'train:56',[coach]).ok)joined=game.dispatch(extend(3)).ok;}
  assert.equal(joined,true);assert.equal(game.snapshot().trains[0]!.vehicleIds.length,4);
});
test('platform length, cash and unsuitable vehicles are refused with a reason',()=>{
  const state=company();assert.equal(extendTrainStatus(state,'train:56',[coach,coach,coach]).blocked,'platform');
  for(const ids of [['nord-2-6-0'],['rhine-coach'],[]])assert.equal(extendTrainStatus(state,'train:56',ids).blocked,'unknown-vehicle');
  state.company.cash=2_999_999;assert.equal(extendTrainStatus(state,'train:56',[coach]).blocked,'cash');
});
