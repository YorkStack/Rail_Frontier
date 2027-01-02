import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quoteStationExpansion} from '../src/application/stations.js';
import {FREIGHT_PER_STOP,GOODS_SHED,STATION_TRACK} from '../src/content/station-modules.js';
import {industryDefinition} from '../src/content/industries.js';
import {turnoutTemplates} from '../src/content/turnouts.js';
import type {GameState,Id} from '../src/domain/model.js';
import {certifyCurve} from '../src/rail/constraints.js';
import {RailNetwork} from '../src/rail/graph.js';
import {planStationTrack} from '../src/rail/station-tracks.js';
import {turnoutConstraints} from '../src/rail/turnout.js';
import {deserialize,serialize} from '../src/persistence/save.js';
import {withFreightBuffer} from '../src/simulation/industry.js';
import {motionPosition} from '../src/simulation/motion.js';
import {buildBlockMap} from '../src/simulation/occupancy.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {serviceStop} from '../src/simulation/transfer.js';
import {builtOpening} from './net-fixture.js';

type World=ReturnType<typeof builtOpening>;
const DAY=1200;
function run(state:GameState,ticks:number,each?:(state:GameState)=>void,step=createSimulationSystems()){for(let index=0;index<ticks;index++){state.tick++;step(state);each?.(state);}return state;}
const revenue=(state:GameState)=>Object.values(state.operations.trainServices).reduce((sum,service)=>sum+service.revenue,0);
function expand(world:World,stationIndex:number,option:'track'|'goods-shed'){
  const state=world.snapshot(),station=state.stations[stationIndex]!,quote=quoteStationExpansion(state as GameState,world.game.terrain,station.id,option);assert.ok(quote.ok,JSON.stringify(quote));
  const result=world.dispatch({type:'expandStation',stationId:station.id,option,quotedCost:quote.cost,expectedRevision:state.railway.revision});assert.equal(result.ok,true,JSON.stringify(result));return quote;
}
function addTrain(world:World,stationIndex:number,assign=true){
  const state=world.snapshot(),model=state.trains[0]!,bought=world.dispatch({type:'purchaseTrain',locomotiveId:model.locomotiveId,vehicleIds:[...model.vehicleIds],stationId:state.stations[stationIndex]!.id});assert.ok(bought.ok,JSON.stringify(bought));
  const trainId=bought.createdIds[0] as Id<'train'>;if(assign){const assigned=world.dispatch({type:'assignRoute',trainId,routeId:state.routes[0]!.id});assert.equal(assigned.ok,true,JSON.stringify(assigned));}return trainId;
}

test('a second platform track lies 4.5 m beside the first on the far side of the building, as a bay at a terminus',()=>{
  const world=builtOpening(),state=world.snapshot(),geometry=world.network().geometry;
  for(const station of state.stations) {
    const plan=planStationTrack(state,geometry,world.game.terrain,station.id);assert.ok(plan.ok,JSON.stringify(plan));assert.ok(station.layout.kind==='single-platform');
    assert.ok(plan.bay==='a'||plan.bay==='b','the opening halts are termini');assert.equal(plan.toes.length,1);assert.equal(plan.extensionM,35);
    const stop=plan.curves[plan.stopAfter]!.p3,centre=station.layout.pad.center,angle=station.layout.orientationRad,along={x:Math.sin(angle),z:Math.cos(angle)},building={x:along.z,z:-along.x};
    const lateral=(stop.x-centre.x)*building.x+(stop.z-centre.z)*building.z,lengthwise=(stop.x-centre.x)*along.x+(stop.z-centre.z)*along.z;
    assert.ok(Math.abs(lateral+STATION_TRACK.offsetM)<.05,`track 2 is ${lateral.toFixed(2)} m from track 1`);assert.ok(Math.abs(lengthwise)<.5,'its stop is beside the first stop');assert.ok(Math.abs(stop.y-centre.y)<.05);
    const end=plan.curves.at(-1)!.p3;assert.ok(Math.abs(Math.abs((end.x-centre.x)*along.x+(end.z-centre.z)*along.z)-station.layout.pad.lengthM/2)<.5,'the bay ends at the end of the pad');
    for(const curve of plan.curves)assert.ok(certifyCurve(curve,{...turnoutConstraints(plan.template,'local'),minRadiusM:STATION_TRACK.minTrackRadiusM}).valid);
    assert.equal(plan.turnoutCost,turnoutTemplates.T190.price);assert.equal(plan.cost,STATION_TRACK.price+plan.trackCost+plan.turnoutCost);assert.ok(plan.cost>8_000_000&&plan.cost<14_000_000,`price ${plan.cost}`);
  }
});

test('expanding a station builds the track with a throat turnout, charges the quote once and refuses a third track',()=>{
  const world=builtOpening();world.startTrain();const before=world.snapshot(),quote=expand(world,0,'track'),after=world.snapshot(),station=after.stations[0]!;
  assert.ok(station.layout.kind==='single-platform');const track=station.layout.tracks![0]!;
  assert.equal(before.company.cash-after.company.cash,quote.cost);assert.equal(track.index,2);assert.equal(Object.keys(after.operations.network.turnouts).length,1);
  const throat=after.railway.nodes.find(node=>node.turnout)!;assert.equal(after.railway.edges.filter(edge=>edge.from===throat.id||edge.to===throat.id).length,3);
  assert.ok(buildBlockMap(after).slots.some(slot=>slot.key===`platform:${station.id}:2`&&slot.stopNodeId===track.stopNodeId));
  assert.deepEqual(deserialize(serialize(after as GameState)),after);
  assert.deepEqual(quoteStationExpansion(after as GameState,world.game.terrain,station.id,'track'),{ok:false,reason:'full'});
  const stale=world.dispatch({type:'expandStation',stationId:after.stations[1]!.id,option:'track',quotedCost:1,expectedRevision:after.railway.revision});assert.deepEqual(stale,{ok:false,reason:'Station quote is stale'});
  // Both platform tracks lead to the other halt.
  const network=new RailNetwork(after.railway);assert.ok(network.findPath(track.stopNodeId,after.stations[1]!.nodeId));assert.ok(network.findPath(after.stations[1]!.nodeId,track.stopNodeId));
  const state=structuredClone(after) as GameState;run(state,3*DAY);assert.ok(revenue(state)>0,'the train that was running keeps earning');
});

test('with a second track at each halt two trains stand side by side and nobody has to be let through',()=>{
  const world=builtOpening();expand(world,0,'track');expand(world,1,'track');world.startTrain();addTrain(world,1);
  const state=structuredClone(world.snapshot()) as GameState,network=new RailNetwork(state.railway),platforms=new Map(buildBlockMap(state).slots.filter(slot=>slot.kind==='platform').flatMap(slot=>slot.edges.map(edge=>[edge,slot] as const)));
  let together=0,nearest=Infinity,passes=0;
  run(state,30*DAY,current=>{
    if(Object.values(current.operations.trainServices).some(service=>service.passUntilLeg!=null))passes++;
    if(current.tick%10)return;const slots=current.trains.map(train=>platforms.get(train.motion.path[train.motion.leg]?.edgeId as Id<'edge'>));
    if(slots[0]&&slots[1]&&slots[0].stationId===slots[1].stationId){assert.notEqual(slots[0],slots[1],'two trains never share a platform track');together++;const [a,b]=current.trains.map(train=>motionPosition(train.motion,network.geometry));nearest=Math.min(nearest,Math.hypot(a!.x-b!.x,a!.z-b!.z));}
  });
  assert.equal(passes,0,'the breaker never fired');assert.ok(together>0,'both trains were at one station at the same time, on different tracks');assert.ok(nearest>4,`never closer than the track spacing, ${nearest.toFixed(2)} m`);
  assert.ok(Object.values(state.operations.trainServices).every(service=>service.revenue>0));
  assert.equal(new Set(state.operations.reservations.map(item=>item.edgeId)).size,state.operations.reservations.length);
});

test('an idle train on the first track no longer blocks the running one where a second track exists',()=>{
  const blocked=builtOpening();blocked.startTrain();addTrain(blocked,1,false);
  const plain=run(structuredClone(blocked.snapshot()) as GameState,10*DAY);
  const world=builtOpening();expand(world,1,'track');world.startTrain();const idle=addTrain(world,1,false);
  let passes=0;const state=run(structuredClone(world.snapshot()) as GameState,10*DAY,current=>{if(Object.values(current.operations.trainServices).some(service=>service.passUntilLeg!=null))passes++;});
  assert.equal(passes,0);assert.equal(state.trains.find(train=>train.id===idle)!.phase,'idle');
  // The running train calls on track 2 while the idle one stands on track 1: side by side, 4.5 m apart.
  const check=structuredClone(world.snapshot()) as GameState,geometry=new RailNetwork(check.railway).geometry;let beside=Infinity;
  run(check,3*DAY,current=>{const [a,b]=current.trains;if(a!.motion.arrived&&a!.phase==='dwelling'&&current.operations.trainServices[a!.id]!.nextStopIndex===1){const p=motionPosition(a!.motion,geometry),q=motionPosition(b!.motion,geometry);beside=Math.min(beside,Math.hypot(p.x-q.x,p.z-q.z));}});
  assert.ok(Math.abs(beside-4.5)<.1,`standing ${beside.toFixed(2)} m apart`);assert.ok(revenue(state)>revenue(plain),`with the second track ${revenue(state)}, without ${revenue(plain)}`);
  assert.equal(state.operations.stationStats[state.stations[1]!.id]?.platformWaitTicks.reduce((sum,value)=>sum+value,0)??0,0);
  assert.ok((plain.operations.stationStats[plain.stations[1]!.id]?.platformWaitTicks.reduce((sum,value)=>sum+value,0)??0)>0,'without it the wait for the platform is counted');
  // A train bought while another stands on track 1 is delivered to track 2.
  const delivered=builtOpening();expand(delivered,0,'track');delivered.startTrain();const second=addTrain(delivered,0,false),now=delivered.snapshot(),layout=now.stations[0]!.layout;assert.ok(layout.kind==='single-platform');
  assert.ok(layout.tracks![0]!.edgeIds.includes(now.trains.find(train=>train.id===second)!.motion.path[0]!.edgeId));
});

test('a stop loads 80 units of a cargo, 160 with a goods shed; what stays behind is counted once',()=>{
  const load=(shed:boolean)=>{
    const world=builtOpening();if(shed)expand(world,1,'goods-shed');
    const state=world.snapshot(),bought=world.dispatch({type:'purchaseTrain',locomotiveId:'nord-2-6-0',vehicleIds:['fjord-freight-wagon','fjord-freight-wagon','fjord-freight-wagon','fjord-freight-wagon','fjord-freight-wagon'],stationId:state.stations[1]!.id});assert.ok(bought.ok,JSON.stringify(bought));
    const route=world.dispatch({type:'createRoute',stops:[state.stations[1]!.id,state.stations[0]!.id],mode:'shuttle'});assert.ok(route.ok,JSON.stringify(route));
    const live=structuredClone(world.snapshot()) as GameState,train=live.trains[0]!;train.routeId=route.createdIds[0] as Id<'route'>;
    live.industries.find(industry=>industry.definitionId==='forest')!.inventory.timber=400;
    // Arrival and departure both serve the stop.
    serviceStop(live,train,live.stations[1]!.id);serviceStop(live,train,live.stations[1]!.id);
    const stats=live.operations.stationStats[live.stations[1]!.id]!;return {timber:train.cargo.filter(lot=>lot.kind==='timber').reduce((sum,lot)=>sum+lot.quantity,0),left:stats.freightLeftBehind[0]!,handled:stats.freightHandled[0]!,live};
  };
  const plain=load(false),shed=load(true);
  assert.equal(plain.timber,FREIGHT_PER_STOP.base);assert.equal(plain.left,200-80);assert.equal(plain.handled,80);
  assert.equal(shed.timber,FREIGHT_PER_STOP['goods-shed']);assert.equal(shed.left,200-160);assert.equal(shed.handled,160);
  // The shed also lets the forest it serves store more.
  const forest=shed.live.industries.find(industry=>industry.definitionId==='forest')!,recipe=industryDefinition('forest')!;
  assert.equal(withFreightBuffer(shed.live,forest,recipe).storageCapacity,recipe.storageCapacity+200);assert.equal(withFreightBuffer(plain.live,plain.live.industries.find(industry=>industry.definitionId==='forest')!,recipe).storageCapacity,recipe.storageCapacity);
  const layout=shed.live.stations[1]!.layout;assert.ok(layout.kind==='single-platform'&&layout.freight?.kind==='goods-shed'&&layout.freight.constructionCost===GOODS_SHED.price);
  assert.deepEqual(deserialize(serialize(shed.live)),shed.live);
  // A store filled into the shed's room is a valid company: it can be saved and a command can be given. Without the shed it is not.
  const full=structuredClone(shed.live),fullForest=full.industries.find(industry=>industry.definitionId==='forest')!;fullForest.inventory={timber:recipe.storageCapacity+200};
  assert.deepEqual(deserialize(serialize(full)),full);fullForest.inventory={timber:recipe.storageCapacity+201};assert.throws(()=>serialize(full),/storage exceeds capacity/);
  const bare=structuredClone(plain.live);bare.industries.find(industry=>industry.definitionId==='forest')!.inventory={timber:recipe.storageCapacity+1};assert.throws(()=>serialize(bare),/storage exceeds capacity/);
});

test('schema 15 saves gain empty station counters and keep their single-track stations',()=>{
  const world=builtOpening();world.startTrain();const state=run(structuredClone(world.snapshot()) as GameState,2*DAY);state.operations.stationStats={};
  const old=JSON.parse(serialize(state));delete old.state.career;delete old.state.orders;delete old.state.operations.stationStats;delete old.state.operations.advice;delete old.state.operations.network.crossings;old.schemaVersion=15;old.gameVersion='0.15.0';
  const json=JSON.stringify(old),loaded=deserialize(json);assert.equal(JSON.stringify(old),json);assert.deepEqual(loaded,state);
  assert.deepEqual(loaded.operations.advice,{dismissedUntilDay:{}});assert.deepEqual(loaded.operations.network.crossings,[]);
  const earned=revenue(loaded);run(loaded,5*DAY);assert.ok(revenue(loaded)>earned);
  assert.throws(()=>deserialize(json.replace('"schemaVersion":15','"schemaVersion":99')),/newer/);
});

test('720 days with three trains, second tracks at both halts and a loop: no deadlock, identical after reload',()=>{
  const world=builtOpening();expand(world,0,'track');expand(world,1,'track');world.startTrain();addTrain(world,1);addTrain(world,0);
  const state=structuredClone(world.snapshot()) as GameState,step=createSimulationSystems();let last=0,total=0;
  for(let month=0;month<24;month++){const started=performance.now();run(state,30*DAY,undefined,step);total+=performance.now()-started;const now=revenue(state);assert.ok(now>last,`trains still earn in month ${month}`);last=now;assert.ok(Object.values(state.operations.trainServices).every(service=>service.waitingSinceTick==null||state.tick-service.waitingSinceTick<8*DAY));}
  assert.ok(total/(720*DAY)<2,`mean tick ${(total/(720*DAY)).toFixed(3)} ms`);
  assert.ok(Object.values(state.operations.trainServices).every(service=>(service.passUntilLeg??null)===null));
  const copy=deserialize(serialize(state));run(state,2*DAY);run(copy,2*DAY);assert.equal(serialize(copy),serialize(state));
});

test('a suggestion appears from measured waiting, stays away once dismissed and is gone when built; the adviser lists it',async()=>{
  const {stationSuggestions,stationTrackBenefit,freightLeftBehind,ADVICE_THRESHOLDS}=await import('../src/simulation/station-advice.js'),{advise}=await import('../src/simulation/advisor.js'),{languages}=await import('../src/i18n/index.js');
  const world=builtOpening();world.startTrain();addTrain(world,1,false);
  // The idle train holds Granli's only platform; the running one waits outside every time.
  const waited=run(structuredClone(world.snapshot()) as GameState,9*DAY),granli=waited.stations[1]!.id,terrain=world.game.terrain;
  const fact=stationTrackBenefit(waited,terrain,granli);assert.ok(fact.platformWaitTicks10d>=ADVICE_THRESHOLDS.platformWaitTicks,`waited ${fact.platformWaitTicks10d} ticks`);assert.equal(fact.option,'bay');assert.equal(fact.tracks,1);assert.ok(fact.cost>8_000_000);
  const cards=stationSuggestions(waited,terrain);assert.deepEqual(cards.map(card=>card.key),[`track:${granli}`]);assert.equal(cards[0]!.cause,'platform-wait');assert.equal(cards[0]!.cost,fact.cost);
  assert.deepEqual(stationSuggestions(world.snapshot(),terrain),[],'nothing is suggested before anything was measured');
  // Freight left behind asks for a goods shed.
  const freight=structuredClone(waited) as GameState;freight.operations.stationStats[granli]!.freightLeftBehind[0]=ADVICE_THRESHOLDS.freightLeftBehind;
  assert.deepEqual(stationSuggestions(freight,terrain).map(card=>card.kind).sort(),['goods-shed','track']);assert.deepEqual(freightLeftBehind(freight,granli),{stationId:granli,units10d:120,handled30d:0,limitPerStop:80,nextModule:'goods-shed',nextLimitPerStop:160,cost:4_000_000});
  // The adviser has the same facts, with the tool that shows the offer.
  const advice=advise(freight,terrain,20),track=advice.find(item=>item.kind==='expand-station-track'),shed=advice.find(item=>item.kind==='add-freight-module');
  assert.ok(track&&shed,advice.map(item=>item.kind).join(','));assert.deepEqual(track.action,{type:'expand-station',stationId:granli,option:'track'});assert.deepEqual(shed.action,{type:'expand-station',stationId:granli,option:'goods-shed'});assert.equal(track.cost,fact.cost);
  for(const item of [track,shed])for(const pack of Object.values(languages))assert.ok(pack.messages[item.reason.key as keyof typeof pack.messages],`${pack.code} has ${item.reason.key}`);
  // Two running trains on the plain line wait for each other: the adviser proposes the loop.
  const pair=builtOpening();pair.startTrain();addTrain(pair,1);const busy=run(structuredClone(pair.snapshot()) as GameState,20*DAY),loop=advise(busy,pair.game.terrain,20).find(item=>item.kind==='build-loop');
  assert.ok(loop,'build-loop is offered');assert.equal(loop.action.type,'build-loop');assert.ok(loop.cost>4_000_000&&loop.cost<9_000_000);assert.ok(Number(loop.reason.params.hours)>10);
  // Dismissed for 30 days, then back; gone for good once built.
  const key=`track:${granli}`,today=Math.floor(waited.tick/DAY),sent=structuredClone(waited) as GameState;sent.operations.advice.dismissedUntilDay[key]=today+30;assert.deepEqual(stationSuggestions(sent,terrain),[]);
  sent.operations.advice.dismissedUntilDay[key]=today;assert.equal(stationSuggestions(sent,terrain)[0]?.key,key);
  assert.equal(world.dispatch({type:'dismissAdvice',key}).ok,true);assert.deepEqual(world.snapshot().operations.advice.dismissedUntilDay,{[key]:Math.floor(world.snapshot().tick/DAY)+30});
  const builtWorld=builtOpening();expand(builtWorld,1,'track');assert.deepEqual(stationSuggestions(builtWorld.snapshot(),builtWorld.game.terrain),[]);
});

test('a station with a second track gets an exit signal for each platform track, and its timbers and lower bed',async()=>{
  const {turnoutLayout}=await import('../src/rendering/turnout-layout.js');
  const world=builtOpening();expand(world,0,'track');const state=world.snapshot(),layout=turnoutLayout(state,world.network().geometry),station=state.stations[0]!;assert.ok(station.layout.kind==='single-platform');
  assert.equal(layout.turnouts.length,1);assert.equal(layout.signals.length,2);
  const track=station.layout.tracks![0]!,onNew=layout.signals.filter(signal=>track.edgeIds.includes(signal.trackEdgeId));assert.equal(onNew.length,1,'one signal on the new track, one on the first');
  assert.ok(layout.signals.every(signal=>signal.beyondEdgeId&&!track.edgeIds.includes(signal.beyondEdgeId)));
  const apart=Math.hypot(layout.signals[0]!.x-layout.signals[1]!.x,layout.signals[0]!.z-layout.signals[1]!.z);assert.ok(apart>7&&apart<10,`the two signals stand outside their tracks, ${apart.toFixed(1)} m apart`);
  assert.ok(track.edgeIds.every(edgeId=>(layout.options.get(edgeId)?.bedDropM??0)>0));
});
