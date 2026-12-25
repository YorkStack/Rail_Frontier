import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createConstructionPractice} from '../src/application/construction-practice.js';
import {RailFrontierGame} from '../src/application/game.js';
import type {GameCommand} from '../src/application/ports.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {trackClasses} from '../src/content/track-classes.js';
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {generateWishCandidates} from '../src/rail/wish-corridor.js';
import {evaluateCorridorAlternatives} from '../src/rail/corridor-alternatives.js';
import {quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {suggestRoute} from '../src/ui/suggest-route.js';
import {rewardEvents,rewardSnapshot} from '../src/ui/rewards.js';

/** Two stations at Sundvik and Granli; the suggested end points are joined by the planner's first proposal. */
function fixture(connect=true){
  const state=createConstructionPractice('valley'),game=new RailFrontierGame(state,campaignContentRegistry.resolve(state).worldGenerator.generate(state.world),{initialSpeed:0});
  const dispatch=(command:GameCommand)=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});
  const suggestion=suggestRoute(game.snapshot());
  if(connect){
    const outward=(stationId:string,point:{x:number;z:number})=>{const station=state.stations.find(item=>item.id===stationId)!;if(station.layout.kind!=='single-platform')throw new Error('No platform');return station.layout.ports.find(port=>{const node=state.railway.nodes.find(item=>item.id===port.nodeId)!;return Math.hypot(node.position.x-point.x,node.position.z-point.z)<.001;})!.outward;};
    const start=outward(suggestion!.from.stationId,suggestion!.from.point),end=outward(suggestion!.to.stationId,suggestion!.to.point);
    const candidates=generateWishCandidates({anchors:[suggestion!.from.point,suggestion!.to.point],terrain:game.terrain,trackClass:trackClasses.local,maxOffsetM:300,tangents:{start,end:{x:-end.x,z:-end.z}}}),choice=evaluateCorridorAlternatives(candidates,game.terrain,trackClasses.local,true)[0]!;
    const built=dispatch({type:'buildAlignment',curves:choice.curves,from:{position:choice.curves[0]!.p0},to:{position:choice.curves.at(-1)!.p3},quotedCost:choice.cost,expectedRevision:state.railway.revision,trackClassId:'local',rulesVersion:ENGINEERING_RULES_VERSION});
    assert.equal(built.ok,true,JSON.stringify(built));
  }
  return {game,dispatch,suggestion};
}

test('suggested route joins the facing free ends of the two unconnected stations and disappears once built',()=>{
  const open=fixture(false),state=open.game.snapshot(),[a,b]=state.stations;
  assert.ok(open.suggestion);assert.deepEqual([open.suggestion.from.stationId,open.suggestion.to.stationId],[a!.id,b!.id]);
  const ends=(station:typeof a)=>{if(station?.layout.kind!=='single-platform')throw new Error('No platform');return station.layout.ports.map(port=>state.railway.nodes.find(node=>node.id===port.nodeId)!.position);};
  // The chosen ends are the pair with the shortest gap, i.e. the ends that face each other.
  const gaps=ends(a).flatMap(p=>ends(b).map(q=>Math.hypot(p.x-q.x,p.z-q.z)));assert.ok(Math.abs(open.suggestion.distanceM-Math.min(...gaps))<1e-6);
  // A preferred order (the tutorial's bound stations) is respected.
  const reversed=suggestRoute(state,[b!.id,a!.id]);assert.deepEqual([reversed!.from.stationId,reversed!.to.stationId],[b!.id,a!.id]);
  assert.equal(quickServicePlan(state).kind,'need-track');
  const built=fixture();assert.equal(suggestRoute(built.game.snapshot()),null);
});

test('one click buys the recommended train, creates the shuttle and starts it',()=>{
  const {game,dispatch}=fixture(),before=game.snapshot(),[a,b]=before.stations,plan=quickServicePlan(before);
  assert.equal(plan.kind,'ready');const offer=plan as QuickServiceOffer;
  assert.deepEqual({from:offer.from,to:offer.to,locomotiveId:offer.locomotiveId,wagonId:offer.wagonId,wagonCount:offer.wagonCount,cost:offer.cost,seats:offer.seats,trainId:offer.trainId,routeId:offer.routeId},{from:a!.id,to:b!.id,locomotiveId:'nord-2-6-0',wagonId:'fjord-passenger-coach',wagonCount:2,cost:18_000_000,seats:96,trainId:null,routeId:null});
  const baseline=rewardSnapshot(before),result=runQuickService(offer,dispatch);assert.equal(result.ok,true,JSON.stringify(result));if(!result.ok)return;
  assert.deepEqual(result.steps,['purchase','route','assign']);
  const after=game.snapshot(),train=after.trains.find(item=>item.id===result.trainId)!,route=after.routes.find(item=>item.id===result.routeId)!;
  assert.equal(train.routeId,route.id);assert.equal(train.phase,'running');assert.deepEqual(route.stops,[a!.id,b!.id]);assert.equal(route.mode,'shuttle');assert.equal(after.company.cash,before.company.cash-18_000_000);
  assert.deepEqual(rewardEvents(baseline,rewardSnapshot(after)).map(event=>event.kind),['first-train']);
  assert.equal(quickServicePlan(after).kind,'served');
});

test('a train or line that already exists is reused instead of bought twice',()=>{
  const {game,dispatch}=fixture(),[a,b]=game.snapshot().stations;
  assert.equal(dispatch({type:'purchaseTrain',stationId:b!.id,locomotiveId:'nord-2-6-0',vehicleIds:['fjord-passenger-coach']}).ok,true);
  assert.equal(dispatch({type:'createRoute',stops:[a!.id,b!.id],mode:'shuttle'}).ok,true);
  const state=game.snapshot(),offer=quickServicePlan(state) as QuickServiceOffer;
  assert.equal(offer.kind,'ready');assert.equal(offer.trainId,state.trains[0]!.id);assert.equal(offer.routeId,state.routes[0]!.id);assert.equal(offer.cost,0);assert.equal(offer.from,b!.id);assert.equal(offer.seats,48);
  const result=runQuickService(offer,dispatch);assert.equal(result.ok,true,JSON.stringify(result));if(result.ok)assert.deepEqual(result.steps,['assign']);
  assert.equal(game.snapshot().trains.length,1);assert.equal(game.snapshot().routes.length,1);assert.equal(game.snapshot().company.cash,state.company.cash);
});

test('too little cash blocks the offer with the missing amount, and a failed step keeps what succeeded',()=>{
  const {game,dispatch}=fixture(),poor=structuredClone(game.snapshot());poor.company.cash=14_000_000;
  const blocked=quickServicePlan(poor) as QuickServiceOffer;assert.equal(blocked.kind,'blocked');assert.deepEqual(blocked.blocked,{reason:'cash',missing:4_000_000});assert.equal(blocked.wagonCount,2);
  let calls=0;assert.equal(runQuickService(blocked,command=>{calls++;return dispatch(command);}).ok,false);assert.equal(calls,0);
  poor.company.cash=15_000_000;const smaller=quickServicePlan(poor) as QuickServiceOffer;assert.equal(smaller.kind,'ready');assert.equal(smaller.wagonCount,1);assert.equal(smaller.cost,15_000_000);
  // The line cannot be created: the train stays bought and the next offer starts that same train.
  const offer=quickServicePlan(game.snapshot()) as QuickServiceOffer;
  const failed=runQuickService(offer,command=>command.type==='createRoute'?{ok:false,reason:'Route contains disconnected stops'}:dispatch(command));
  assert.equal(failed.ok,false);if(failed.ok)return;assert.equal(failed.failed,'route');assert.equal(failed.reason,'Route contains disconnected stops');assert.ok(failed.trainId);
  const retry=quickServicePlan(game.snapshot()) as QuickServiceOffer;assert.equal(retry.trainId,failed.trainId);assert.equal(retry.cost,0);
  const second=runQuickService(retry,dispatch);assert.equal(second.ok,true,JSON.stringify(second));assert.equal(game.snapshot().trains.length,1);
});

test('the office explains what is missing before a train makes sense',()=>{
  const {game}=fixture(false),state=structuredClone(game.snapshot());
  assert.equal(quickServicePlan(state).kind,'need-track');
  state.stations.length=1;assert.deepEqual(quickServicePlan(state),{kind:'need-stations',stations:1});
});
