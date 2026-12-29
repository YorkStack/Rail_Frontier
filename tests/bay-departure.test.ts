import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quoteStationExpansion} from '../src/application/stations.js';
import type {GameState,Id} from '../src/domain/model.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {builtOpening} from './net-fixture.js';
import {extendTo} from './siding-fixture.js';

/** Sundvik–Granli with a bay track at Granli, then the line carried on to Fjellhavn from Granli's other end. */
function junctionWithBay(){
  const world=builtOpening();world.startTrain();
  const granli=world.snapshot().stations.find(station=>station.townId==='town:3')!.id,sundvik=world.snapshot().stations.find(station=>station.townId==='town:2')!.id;
  const quote=quoteStationExpansion(world.snapshot() as GameState,world.game.terrain,granli,'track');assert.ok(quote.ok);
  assert.ok(world.dispatch({type:'expandStation',stationId:granli,option:'track',quotedCost:quote.cost,expectedRevision:world.snapshot().railway.revision}).ok);
  const fjellhavn=extendTo(world,2),layout=world.snapshot().stations.find(station=>station.id===granli)!.layout;assert.ok(layout.kind==='single-platform');
  const bay=layout.tracks![0]!;assert.notEqual(bay.bay,null);
  assert.equal(world.network().findPath(bay.stopNodeId,world.snapshot().stations.find(station=>station.id===fjellhavn)!.nodeId),null,'the bay leads out on one side only');
  return {world,granli,sundvik,fjellhavn,bay,layout};
}
const on=(state:Readonly<GameState>,trainId:Id<'train'>)=>{const train=state.trains.find(item=>item.id===trainId)!;return train.motion.path[train.motion.leg]!.edgeId;};

test('a train delivered to a bay track is shunted to the platform track that leads to its line',()=>{
  const {world,granli,fjellhavn,bay,layout}=junctionWithBay(),model=world.snapshot().trains[0]!;
  const buy=()=>{const bought=world.dispatch({type:'purchaseTrain',locomotiveId:model.locomotiveId,vehicleIds:['fjord-freight-wagon','fjord-freight-wagon'],stationId:granli});assert.ok(bought.ok,JSON.stringify(bought));return bought.createdIds[0] as Id<'train'>;};
  buy();const second=buy();assert.ok(bay.edgeIds.includes(on(world.snapshot(),second)),'the second train stands on the bay');
  const route=world.dispatch({type:'createRoute',stops:[granli,fjellhavn],mode:'shuttle'});assert.ok(route.ok);
  const assigned=world.dispatch({type:'assignRoute',trainId:second,routeId:route.createdIds[0] as Id<'route'>});assert.equal(assigned.ok,true,JSON.stringify(assigned));
  assert.ok(layout.internalEdgeIds.includes(on(world.snapshot(),second)));
});

test('a through train is not sent into a bay it could not leave, and keeps running',()=>{
  const {world,granli,sundvik,fjellhavn,layout}=junctionWithBay(),model=world.snapshot().trains[0]!;
  const bought=world.dispatch({type:'purchaseTrain',locomotiveId:model.locomotiveId,vehicleIds:[...model.vehicleIds],stationId:sundvik});assert.ok(bought.ok);const through=bought.createdIds[0] as Id<'train'>;
  const route=world.dispatch({type:'createRoute',stops:[sundvik,granli,fjellhavn],mode:'shuttle'});assert.ok(route.ok);assert.ok(world.dispatch({type:'assignRoute',trainId:through,routeId:route.createdIds[0] as Id<'route'>}).ok);
  const state=structuredClone(world.snapshot()) as GameState,step=createSimulationSystems(),stops=new Set<number>();let stuck=0,longest=0;
  for(let i=0;i<20*1200;i++){state.tick++;step(state);const train=state.trains.find(item=>item.id===through)!;stops.add(state.operations.trainServices[through]!.nextStopIndex);stuck=train.phase==='blocked'&&train.motion.arrived?stuck+1:0;longest=Math.max(longest,stuck);}
  assert.deepEqual([...stops].sort(),[0,1,2]);assert.equal(longest,0,'it never stands at a stop without a way out');assert.ok(layout);
});
