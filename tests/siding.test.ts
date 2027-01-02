import {test} from 'node:test';
import {documentBeforeCareers,SAVE_GAME_VERSION,SAVE_SCHEMA_VERSION} from './career-fixture.js';
import assert from 'node:assert/strict';
import {connectSiding,guidePath,sidingEligible,sidingProposal,sidingServiceStops,sidingSite,type SidingProposal} from '../src/application/siding.js';
import {RailFrontierGame} from '../src/application/game.js';
import {quoteStationExpansion} from '../src/application/stations.js';
import {createNorwayGameState} from '../src/content/industries.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {SIDING_RULES,WORKS_SIDING_CLASS,sidingSpecs} from '../src/content/sidings.js';
import {FREIGHT_PER_STOP} from '../src/content/station-modules.js';
import {stationDefinition,stationDefinitions} from '../src/content/stations.js';
import {turnoutTemplates} from '../src/content/turnouts.js';
import type {GameState,Id,Train} from '../src/domain/model.js';
import {deserialize,serialize,validateState} from '../src/persistence/save.js';
import {compileCurve} from '../src/rail/geometry.js';
import {RailNetwork} from '../src/rail/graph.js';
import {sidingStation} from '../src/rail/station-layout.js';
import {advise} from '../src/simulation/advisor.js';
import {industryCoverage,townCoverage} from '../src/simulation/coverage.js';
import {buildBlockMap} from '../src/simulation/occupancy.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {serviceStop} from '../src/simulation/transfer.js';
import {norwayWorldGeneratorFor} from '../src/world/norway-generators.js';
import {DAY,runDays} from './bank-fixture.js';
import {builtOpening} from './net-fixture.js';
import {sidingCommand,tyneSteel} from './siding-fixture.js';

type World=ReturnType<typeof builtOpening>;
const worlds=new Map<string,World>();
/** The opening line of a region, built once per test file; tests that build on it take a copy of its state. */
const opening=(region:'norway'|'rhine'|'tyne'):World=>{let world=worlds.get(region);if(!world){world=builtOpening(region);worlds.set(region,world);}return world;};
const bases=new Map<string,ReturnType<ReturnType<typeof campaignContentRegistry.resolve>['worldGenerator']['generate']>>();
const baseTerrain=(state:Readonly<GameState>)=>{let base=bases.get(state.campaignId);if(!base){base=campaignContentRegistry.resolve(state).worldGenerator.generate(state.world);bases.set(state.campaignId,base);}return base;};
const gameFrom=(world:World,change?:(state:GameState)=>void)=>{
  const state=structuredClone(world.snapshot()) as GameState;change?.(state);
  const game=new RailFrontierGame(state,baseTerrain(state),{initialSpeed:0}),dispatch=(command:Parameters<World['dispatch']>[0])=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});
  return {game,dispatch,snapshot:()=>game.snapshot() as Readonly<GameState>};
};
const industryOf=(state:Readonly<GameState>,definitionId:string)=>state.industries.find(industry=>industry.definitionId===definitionId)!;
const proposalFor=(world:{snapshot():Readonly<GameState>;game:{terrain:World['game']['terrain']}},definitionId:string):SidingProposal=>{const result=sidingProposal(world.snapshot(),world.game.terrain,industryOf(world.snapshot(),definitionId).id);if(!result.ok)throw new Error(`No siding for ${definitionId}: ${result.reason}`);return result;};

test('heavy works take a private siding; a forest, a town station class and the loading point class stay apart',()=>{
  for(const id of ['steelworks','coal-mine','iron-mine','brickworks','sawmill','freight-port','coal-terminal','cement-works','quarry'])assert.ok(sidingEligible({definitionId:id}),id);
  for(const id of ['forest','oil-terminal'])assert.equal(sidingEligible({definitionId:id}),false,id);
  // A mine or quarry has rock behind it: no loading track there.
  assert.equal(sidingSpecs['iron-mine']!.back,undefined);assert.equal(sidingSpecs.quarry!.back,undefined);assert.ok(sidingSpecs.steelworks!.back);
  const loading=stationDefinition(WORKS_SIDING_CLASS)!;assert.equal(loading.coverageRadiusM,0);assert.equal(loading.platformLengthM,SIDING_RULES.loadingLengthM);assert.equal(loading.purchaseCost,0);
  assert.equal(WORKS_SIDING_CLASS in stationDefinitions,false,'the player cannot place a loading point as a station');
  assert.equal(FREIGHT_PER_STOP.siding,240);assert.equal(FREIGHT_PER_STOP.base,80);
});

test('a guide line joins two poses with bends of the asked radius and ends in the asked direction',()=>{
  const guide=guidePath({x:0,z:0},{x:1,z:0},{x:600,z:300},{x:1,z:0},200)!;assert.ok(guide);
  assert.ok(guide.lengthM>670&&guide.lengthM<760,String(guide.lengthM));assert.deepEqual(guide.points[0],{x:0,z:0});assert.deepEqual(guide.points.at(-1),{x:600,z:300});
  for(let index=1;index<guide.points.length;index++)assert.ok(Math.hypot(guide.points[index]!.x-guide.points[index-1]!.x,guide.points[index]!.z-guide.points[index-1]!.z)<=75);
  // Two poses side by side, facing the same way, 150 m apart: no room for two bends of 200 m without a loop.
  assert.equal(guidePath({x:0,z:0},{x:1,z:0},{x:60,z:150},{x:1,z:0},200),null);
  assert.deepEqual(guidePath({x:0,z:0},{x:1,z:0},{x:600,z:300},{x:1,z:0},200),guide,'deterministic');
});

test('Norway: the sawmill siding is planned from the opening line, on the ground, and priced as turnout plus track',()=>{
  const world=opening('norway'),state=world.snapshot(),sawmill=industryOf(state,'sawmill'),proposal=proposalFor(world,'sawmill');
  assert.equal(proposal.turnouts,1);assert.equal(proposal.turnoutCost,turnoutTemplates.T190.price);assert.equal(proposal.cost,proposal.trackCost+proposal.turnoutCost);
  assert.equal(proposal.limitPerStop,240);assert.ok(proposal.lengthM>250&&proposal.lengthM<SIDING_RULES.maxLengthM,String(proposal.lengthM));
  // The last piece is the loading track: straight, 140 m, at the works.
  const loading=proposal.curves.at(-1)!,site=sidingSite(state,world.game.terrain,sawmill.id);assert.ok(!('reason' in site));if('reason' in site)return;
  assert.ok(Math.abs(compileCurve(loading).lengthM-SIDING_RULES.loadingLengthM)<.05);
  const middle={x:(loading.p0.x+loading.p3.x)/2,z:(loading.p0.z+loading.p3.z)/2},away=Math.hypot(middle.x-site.seat.x,middle.z-site.seat.z);assert.ok(away>15&&away<40,`loading track ${away.toFixed(1)} m from the mill`);
  assert.ok(Math.abs(loading.p3.y-loading.p0.y)<=SIDING_RULES.loadingLengthM*SIDING_RULES.maxLoadingGrade+1e-9);
  // Its trains reach Granli, where the forest loads: the partner of a sawmill.
  const granli=state.stations.find(station=>industryCoverage(state).get(industryOf(state,'forest').id)===station.id)!;assert.deepEqual(proposal.reaches,[granli.id]);
  assert.deepEqual(sidingProposal(state,world.game.terrain,sawmill.id),proposal,'the same railway gives the same plan');
  assert.deepEqual(sidingProposal(world.game.snapshot(),world.game.terrain,industryOf(state,'forest').id),{ok:false,reason:'not-heavy'});
});

test('a siding is refused in plain terms: no track near, the introduction running, a works high above the line',()=>{
  const empty=createNorwayGameState(),terrain=norwayWorldGeneratorFor(empty.world).generate(empty.world),game=new RailFrontierGame(empty,terrain,{initialSpeed:0});
  assert.deepEqual(sidingProposal(game.snapshot(),game.terrain,industryOf(game.snapshot(),'sawmill').id),{ok:false,reason:'no-track'});
  const world=opening('norway'),guided=gameFrom(world,state=>{state.learning={lessonId:'norway-first-railway',version:1,status:'active',completedStages:[],bound:{stationIds:[],trainId:null,routeId:null},baseline:{passengersDelivered:0,ledgerEntries:0}};});
  assert.deepEqual(sidingProposal(guided.snapshot(),guided.game.terrain,industryOf(guided.snapshot(),'sawmill').id),{ok:false,reason:'guided'});
  // The Rhine opening line runs in the gorge; mine and brickworks stand some 80 m above it.
  const rhine=opening('rhine'),state=rhine.snapshot();
  assert.deepEqual(sidingProposal(state,rhine.game.terrain,industryOf(state,'brickworks').id),{ok:false,reason:'steep'});
  assert.deepEqual(sidingProposal(state,rhine.game.terrain,industryOf(state,'steelworks').id),{ok:false,reason:'no-track'});
});

test('connectSiding builds everything or nothing and charges exactly the quote',()=>{
  const world=opening('norway'),proposal=proposalFor(world,'sawmill'),play=gameFrom(world),before=play.snapshot(),json=JSON.stringify(before),command=sidingCommand(before,proposal);
  const untouched=()=>{const {operations:{lastCommandSequence:_,...operations},...rest}=play.snapshot(),{operations:{lastCommandSequence:__,...was},...old}=JSON.parse(json) as GameState;assert.deepEqual(JSON.parse(JSON.stringify({...rest,operations})),{...old,operations:was});};
  assert.deepEqual(play.dispatch({...command,expectedRevision:command.expectedRevision-1}),{ok:false,reason:'Siding preview is stale'});
  assert.deepEqual(play.dispatch({...command,quotedCost:command.quotedCost-1}),{ok:false,reason:'Siding quote has changed'});
  // Somebody else's loading track is not accepted: the last piece must lie at this works.
  const moved=structuredClone(command.curves);for(const key of ['p0','p1','p2','p3'] as const)moved.at(-1)![key].x+=30;assert.equal(play.dispatch({...command,curves:moved}).ok,false);
  assert.equal(play.dispatch({...command,industryId:industryOf(before,'forest').id}).ok,false);untouched();
  const poor=gameFrom(world,state=>{const delta=state.company.cash-1_000;state.company.cash-=delta;state.company.openingCash-=delta;});
  assert.deepEqual(poor.dispatch(sidingCommand(poor.snapshot(),proposal)),{ok:false,reason:'Insufficient funds'});assert.equal(poor.snapshot().stations.length,before.stations.length);assert.equal(poor.snapshot().railway.edges.length,before.railway.edges.length);

  const built=play.dispatch(command);assert.equal(built.ok,true);if(!built.ok)return;
  const after=play.snapshot(),station=sidingStation(after,proposal.industryId)!;assert.ok(station);assert.equal(built.createdIds.at(-1),station.id);
  assert.equal(before.company.cash-after.company.cash,proposal.cost);assert.equal(after.company.ledger.at(-1)!.amount,-proposal.cost);assert.equal(after.company.ledger.at(-1)!.description,'Private siding');
  assert.equal(station.classId,WORKS_SIDING_CLASS);assert.equal(station.townId,null);assert.equal(station.constructionCost,proposal.cost);
  const layout=station.layout;assert.equal(layout.kind,'works-siding');if(layout.kind!=='works-siding')return;
  assert.equal(layout.industryId,proposal.industryId);assert.equal(layout.edgeIds.length,1);assert.ok(Math.abs(layout.usableLengthM-SIDING_RULES.loadingLengthM)<.05);assert.deepEqual(layout.seat,proposal.seat);
  // One turnout on the old line, a buffer stop at the end, the loading track run slowly.
  assert.equal(Object.keys(after.operations.network.turnouts).length,Object.keys(before.operations.network.turnouts).length+1);assert.ok(layout.turnoutNodeId&&after.operations.network.turnouts[layout.turnoutNodeId]);assert.equal(after.railway.nodes.find(node=>node.id===layout.turnoutNodeId)!.turnout,true);
  assert.equal(after.railway.edges.filter(edge=>edge.from===layout.stopNodeId||edge.to===layout.stopNodeId).length,1);
  assert.ok(Math.abs(after.railway.edges.find(edge=>edge.id===layout.edgeIds[0])!.speedLimitMps-SIDING_RULES.loadingSpeedMps)<1e-9);
  // Every piece has its cost record and its earthwork; together they are the price.
  const edges=built.createdIds.filter(id=>id.startsWith('edge:')&&after.railway.edges.some(edge=>edge.id===id)&&!before.railway.edges.some(edge=>edge.id===id)) as Id<'edge'>[],fresh=edges.filter(id=>after.operations.terrain.operations.some(operation=>operation.kind==='alignment'&&operation.sourceId===id));
  assert.equal(fresh.length,proposal.curves.length);assert.equal(fresh.reduce((sum,id)=>sum+after.operations.infrastructure[id]!.constructionCost,0),proposal.cost);
  assert.equal(after.railway.revision,before.railway.revision+1);
  // A works has one siding.
  assert.deepEqual(sidingProposal(after,play.game.terrain,proposal.industryId),{ok:false,reason:'connected'});
  assert.equal(play.dispatch({...command,expectedRevision:after.railway.revision}).ok,false);
  // The trial build of the proposal leaves the company's money alone.
  const trial=structuredClone(before) as GameState;connectSiding(trial,world.game.terrain,command,true);assert.equal(trial.company.cash,before.company.cash);assert.equal(trial.company.ledger.length,before.company.ledger.length);
});

/** Norway with the sawmill siding built and a freight train on the shuttle Granli – loading point. */
function sawmillService(wagons=3){
  const world=opening('norway'),play=gameFrom(world),proposal=proposalFor(world,'sawmill');
  const built=play.dispatch(sidingCommand(play.snapshot(),proposal));if(!built.ok)throw new Error(built.reason);
  const sidingId=built.createdIds.at(-1) as Id<'station'>,granli=proposal.reaches[0]!;
  const bought=play.dispatch({type:'purchaseTrain',locomotiveId:'nord-2-6-0',vehicleIds:Array<string>(wagons).fill('fjord-freight-wagon'),stationId:granli});if(!bought.ok)throw new Error(bought.reason);
  const route=play.dispatch({type:'createRoute',stops:[granli,sidingId],mode:'shuttle'});if(!route.ok)throw new Error(route.reason);
  const trainId=bought.createdIds[0] as Id<'train'>,assigned=play.dispatch({type:'assignRoute',trainId,routeId:route.createdIds[0] as Id<'route'>});if(!assigned.ok)throw new Error(assigned.reason);
  return {...play,sidingId,granli,trainId,proposal};
}

test('the loading point is a stop of its own: no catchment, a path both ways, a waiting place as long as the track',()=>{
  const service=sawmillService(),state=service.snapshot(),siding=state.stations.find(station=>station.id===service.sidingId)!,sawmill=industryOf(state,'sawmill');
  // The works stays with the station whose catchment covers it; the loading point covers nothing.
  assert.notEqual(industryCoverage(state).get(sawmill.id),siding.id);assert.ok(![...industryCoverage(state).values(),...townCoverage(state).values()].includes(siding.id));
  const network=new RailNetwork(state.railway),granli=state.stations.find(station=>station.id===service.granli)!;assert.ok(network.findPath(siding.nodeId,granli.nodeId));assert.ok(network.findPath(granli.nodeId,siding.nodeId));
  const slot=buildBlockMap(state).slots.find(item=>item.key===`siding:${siding.id}`)!;assert.ok(slot);assert.equal(slot.kind,'platform');assert.equal(slot.stationId,siding.id);assert.ok(Math.abs(slot.usableLengthM-SIDING_RULES.loadingLengthM)<.05);assert.equal(slot.stopNodeId,siding.nodeId);
  assert.deepEqual(sidingServiceStops(state,siding.id),[siding.id,service.granli]);
  // A route may not be drawn to a station the rails do not lead to from the loading point.
  const sundvik=state.stations.find(station=>station.id!==service.granli&&station.id!==siding.id)!;
  assert.deepEqual(service.dispatch({type:'createRoute',stops:[siding.id,sundvik.id],mode:'shuttle'}),{ok:false,reason:'Route contains disconnected stops'});
  // No turnout may be laid into the loading track, and the save is valid.
  validateState(structuredClone(state));assert.deepEqual(deserialize(serialize(state as GameState)),state);
});

test('a train calls at the works, holds the loading track while it stands, and a second one waits outside',()=>{
  const service=sawmillService(),sim=structuredClone(service.snapshot()) as GameState,step=createSimulationSystems(),siding=sim.stations.find(station=>station.id===service.sidingId)!,layout=siding.layout;if(layout.kind!=='works-siding')throw new Error('no siding');
  const first=sim.trains.find(train=>train.id===service.trainId)!;let arrived=-1;
  for(let tick=0;tick<12*DAY&&arrived<0;tick++){sim.tick++;step(sim);if(first.phase==='dwelling'&&first.motion.arrived&&sim.operations.trainServices[first.id]!.nextStopIndex===1)arrived=tick;}
  assert.ok(arrived>0,'the train reached the loading point');
  // It stands at the buffer stop and owns the loading track.
  const last=first.motion.path.at(-1)!;assert.equal(last.edgeId,layout.edgeIds[0]);assert.ok(sim.operations.reservations.some(item=>item.edgeId===layout.edgeIds[0]&&item.trainId===first.id));
  // With a second platform track at Granli two trains share the shuttle: one loads, the other waits its turn outside.
  const again=new RailFrontierGame(structuredClone(service.snapshot()) as GameState,baseTerrain(service.snapshot()),{initialSpeed:0}),send=(command:Parameters<World['dispatch']>[0])=>again.dispatch({sequence:again.snapshot().operations.lastCommandSequence+1,command});
  const track=quoteStationExpansion(again.snapshot() as GameState,again.terrain,service.granli,'track');assert.equal(track.ok,true);if(!track.ok)return;
  assert.equal(send({type:'expandStation',stationId:service.granli,option:'track',quotedCost:track.cost,expectedRevision:again.snapshot().railway.revision}).ok,true);
  const second=send({type:'purchaseTrain',locomotiveId:'nord-2-6-0',vehicleIds:['fjord-freight-wagon'],stationId:service.granli});assert.equal(second.ok,true);if(!second.ok)return;
  assert.equal(send({type:'assignRoute',trainId:second.createdIds[0] as Id<'train'>,routeId:again.snapshot().routes.at(-1)!.id}).ok,true);
  const both=structuredClone(again.snapshot()) as GameState,run=createSimulationSystems(),calls=new Set<string>();let together=0,waited=false;
  for(let tick=0;tick<60*DAY;tick++){
    both.tick++;run(both);
    const onTrack=both.trains.filter(train=>train.motion.path[train.motion.leg]?.edgeId===layout.edgeIds[0]);together=Math.max(together,onTrack.length);
    for(const train of both.trains){if(both.operations.trainServices[train.id]!.hold?.otherTrainId)waited=true;if(train.phase==='dwelling'&&train.motion.arrived&&train.motion.path.at(-1)?.edgeId===layout.edgeIds[0])calls.add(train.id);}
  }
  assert.equal(together,1,'never two trains on the loading track');assert.equal(calls.size,2,'both trains called at the works');assert.equal(waited,true,'one of them waited for the other');
});

test('freight limit: 240 units per stop and cargo at the loading point, 80 at the halt that covers the same works',()=>{
  const service=sawmillService(),base=service.snapshot(),sundvik=base.stations.find(station=>industryCoverage(base).get(industryOf(base,'sawmill').id)===station.id)!;
  const load=(stationId:Id<'station'>,stops:Id<'station'>[])=>{
    const state=structuredClone(base) as GameState,sawmill=industryOf(state,'sawmill');sawmill.inventory={lumber:400};
    const route=state.routes.at(-1)!;route.stops=stops;
    // Ten wagons, whatever the platform: the limit of the stop is what is measured here.
    const train:Train=state.trains.find(item=>item.id===service.trainId)!;train.vehicleIds=Array<string>(10).fill('fjord-freight-wagon');train.cargo=[];
    serviceStop(state,train,stationId);
    return {loaded:train.cargo.filter(lot=>lot.kind==='lumber').reduce((sum,lot)=>sum+lot.quantity,0),left:sawmill.inventory.lumber??0,stats:state.operations.stationStats[stationId]!,state,train};
  };
  const atSiding=load(service.sidingId,[service.granli,service.sidingId]);assert.equal(atSiding.loaded,240);assert.equal(atSiding.left,160);assert.equal(atSiding.stats.freightHandled[0],240);assert.equal(atSiding.stats.freightLeftBehind[0],160);
  // A second call of the same stop loads nothing more.
  serviceStop(atSiding.state,atSiding.train,service.sidingId);assert.equal(atSiding.train.cargo.filter(lot=>lot.kind==='lumber').reduce((sum,lot)=>sum+lot.quantity,0),240);
  const atHalt=load(sundvik.id,[service.granli,sundvik.id]);assert.equal(atHalt.loaded,80);assert.equal(atHalt.left,320);
  // Passengers and mail are no business of a loading point.
  assert.equal(atSiding.train.cargo.some(lot=>lot.kind==='passengers'||lot.kind==='mail'),false);
  // Timber for the mill is delivered at its own track, straight into its store.
  const state=structuredClone(base) as GameState,train=state.trains.find(item=>item.id===service.trainId)!,sawmill=industryOf(state,'sawmill');sawmill.inventory={};train.cargo=[{kind:'timber',quantity:60,destinationId:service.sidingId,originId:service.granli,loadedTick:0,distanceM:3_000}];
  const cash=state.company.cash;serviceStop(state,train,service.sidingId);assert.equal(sawmill.inventory.timber,60);assert.equal(train.cargo.some(lot=>lot.kind==='timber'),false);assert.ok(state.company.cash>cash);
});

test('schema 17: a save of schema 16 loads unchanged, a siding survives the round trip, a broken loading point is refused',()=>{
  const world=opening('norway'),old=world.snapshot() as GameState,document=JSON.parse(serialize(old));assert.equal(document.schemaVersion,SAVE_SCHEMA_VERSION);assert.equal(document.gameVersion,SAVE_GAME_VERSION);
  const sixteen=JSON.stringify({...documentBeforeCareers(document),schemaVersion:16,gameVersion:'0.16.0'});assert.deepEqual(deserialize(sixteen),old);assert.equal(JSON.parse(sixteen).schemaVersion,16,'the old document is not rewritten');
  assert.throws(()=>deserialize(JSON.stringify({...document,schemaVersion:SAVE_SCHEMA_VERSION+1})),/newer game/);
  const service=sawmillService(),state=service.snapshot() as GameState,loaded=deserialize(serialize(state));assert.deepEqual(loaded,state);assert.equal(sidingStation(loaded,industryOf(loaded,'sawmill').id)!.id,service.sidingId);
  // A schema-16 reader could not hold this layout: the kind is new in 17.
  assert.throws(()=>deserialize(JSON.stringify({...documentBeforeCareers(JSON.parse(serialize(state))),schemaVersion:16,gameVersion:'0.16.0'})));
  const broken=(change:(state:GameState)=>void)=>{const copy=structuredClone(state);change(copy);assert.throws(()=>validateState(copy));};
  const siding=(copy:GameState)=>copy.stations.find(station=>station.id===service.sidingId)!;
  broken(copy=>{siding(copy).classId='rural-halt';});
  broken(copy=>{const layout=siding(copy).layout;if(layout.kind==='works-siding')layout.industryId='industry:999999' as Id<'industry'>;});
  broken(copy=>{const layout=siding(copy).layout;if(layout.kind==='works-siding')layout.edgeIds=[copy.railway.edges[0]!.id];});
  broken(copy=>{copy.stations.push({...structuredClone(siding(copy)),id:`station:${copy.nextEntityId++}` as Id<'station'>});});
  broken(copy=>{copy.stations.find(station=>station.id===service.granli)!.classId=WORKS_SIDING_CLASS;});
  // The simulation continues identically after loading.
  const a=structuredClone(state),b=deserialize(serialize(state));runDays(a,6);runDays(b,6);assert.deepEqual(b,a);
});

test('Tyne: colliery and brickworks on the opening line; steelworks and export harbour on the steel line',()=>{
  const tyne=opening('tyne'),first=tyne.snapshot(),brickworks=proposalFor(tyne,'brickworks');
  // The colliery stands at North Shields now, beside the ore and above the line: too high for a short branch. Its coal loads at the halt.
  assert.deepEqual(sidingProposal(first,tyne.game.terrain,industryOf(first,'coal-mine').id),{ok:false,reason:'steep'});
  for(const proposal of [brickworks]){assert.equal(proposal.turnouts,1);assert.ok(proposal.cost>5_000_000&&proposal.cost<25_000_000,String(proposal.cost));assert.equal(proposal.reaches.length,1);}
  // The brickworks stands in the second town; its bricks go to the first.
  assert.equal(first.stations.find(station=>station.id===brickworks.reaches[0])!.townId,first.towns[0]!.id);
  assert.deepEqual(sidingProposal(first,tyne.game.terrain,industryOf(first,'steelworks').id),{ok:false,reason:'no-track'});
  // The Tyne iron mine has no works model yet, so no rail side to lay a track along.
  assert.deepEqual(sidingProposal(first,tyne.game.terrain,industryOf(first,'iron-mine').id),{ok:false,reason:'no-site'});
  const steel=tyneSteel(),state=steel.snapshot(),works=industryOf(state,'steelworks'),site=sidingSite(state,steel.game.terrain,works.id);assert.ok(!('reason' in site));if('reason' in site)return;
  // The steelworks stands on its graded bench; the seat is the bench, and front and back are both offered.
  const bench=state.operations.terrain.operations.find(operation=>operation.kind==='works-bench'&&operation.industryId===works.id&&operation.part===0)!;assert.ok(bench.kind==='works-bench'&&Math.hypot(bench.center.x-site.seat.x,bench.center.z-site.seat.z)<1e-9);
  assert.deepEqual(site.tracks.map(track=>track.side),['front','back']);
  const proposal=steel.propose();assert.equal(proposal.ok,true);if(!proposal.ok)return;
  // The front looks into a gully; the track lies behind the works, reached from the line south of it.
  const loading=proposal.curves.at(-1)!,back=site.tracks[1]!;assert.ok([back.a,back.b].some(point=>Math.hypot(point.x-loading.p0.x,point.z-loading.p0.z)<.01));
  assert.deepEqual(proposal.reaches,[steel.east]);
  // Every branch the planner finds to the harbour runs too close beside the line: the build command would refuse it, so none is offered.
  assert.deepEqual(steel.propose(industryOf(state,'freight-port').id),{ok:false,reason:'no-route'});
  const built=steel.connect(),after=steel.snapshot();assert.equal(after.stations.find(station=>station.id===built.stationId)!.classId,WORKS_SIDING_CLASS);
  // Steel goes to the export harbour: the train runs out to the east halt, turns there and runs to the harbour halt.
  assert.deepEqual(sidingServiceStops(after,built.stationId),[built.stationId,steel.east,steel.harbour]);
  assert.equal(steel.dispatch({type:'createRoute',stops:[steel.harbour,steel.east,built.stationId],mode:'shuttle'}).ok,true);
});

test('the adviser proposes a siding when freight is left behind at the halt, with the price and a cautious gain',()=>{
  const world=opening('norway'),play=gameFrom(world,state=>{
    const sawmill=industryOf(state,'sawmill'),stationId=industryCoverage(state).get(sawmill.id)!,day=Math.floor(state.tick/DAY);sawmill.inventory={lumber:300};
    state.operations.stationStats[stationId]={day,platformWaitTicks:Array<number>(10).fill(0),freightLeftBehind:[60,50,40,0,0,0,0,0,0,0],freightHandled:Array<number>(30).fill(0)};
  }),state=play.snapshot(),sawmill=industryOf(state,'sawmill'),advice=advise(state,play.game.terrain,20),item=advice.find(entry=>entry.kind==='connect-siding');
  assert.ok(item,'connect-siding is offered');if(!item)return;
  const proposal=sidingProposal(state,play.game.terrain,sawmill.id);assert.equal(proposal.ok,true);if(!proposal.ok)return;
  assert.equal(item.id,`connect-siding:${sawmill.id}`);assert.equal(item.cost,proposal.cost);assert.equal(item.estimated,false);assert.deepEqual(item.action,{type:'connect-siding',industryId:sawmill.id});
  assert.equal(item.reason.params.times,3);assert.equal(item.reason.params.limit,240);assert.equal(item.reason.params.base,80);assert.equal(item.reason.params.units,150);assert.equal(item.reason.money.cost,proposal.cost);
  assert.ok(['advisor.connect-siding','advisor.connect-siding.plain'].includes(item.reason.key));
  // With a goods shed the works already loads more, a full store is needed, and after the siding is built the offer is gone.
  assert.equal(advise(world.snapshot(),world.game.terrain,20).some(entry=>entry.kind==='connect-siding'),false,'no freight left behind, no offer');
  assert.equal(play.dispatch(sidingCommand(state,proposal)).ok,true);assert.equal(advise(play.snapshot(),play.game.terrain,20).some(entry=>entry.kind==='connect-siding'),false);
  assert.deepEqual(advise(state,play.game.terrain,20),advice,'deterministic');
});

test('720 days with a freight shuttle to the sawmill siding: timber in, lumber out, bounded state, same result twice',()=>{
  const service=sawmillService(),run=()=>{
    const state=structuredClone(service.snapshot()) as GameState,step=createSimulationSystems();let stuck=0,maxReservations=0;
    for(let tick=0;tick<720*DAY;tick++){state.tick++;step(state);if(tick%DAY===0){const train=state.trains[0]!;if(train.phase==='blocked')stuck++;maxReservations=Math.max(maxReservations,state.operations.reservations.length);}}
    return {state,stuck,maxReservations};
  };
  const first=run(),state=first.state;validateState(structuredClone(state));
  assert.ok((state.operations.delivered.timber??0)>=2_000,`timber delivered ${state.operations.delivered.timber}`);assert.ok((state.operations.delivered.lumber??0)>=600,`lumber delivered ${state.operations.delivered.lumber}`);
  assert.ok(first.stuck<=20,`blocked on ${first.stuck} of 720 days`);assert.ok(first.maxReservations<=60);
  const stats=state.operations.stationStats[service.sidingId]!;assert.ok(stats.freightHandled.reduce((sum,value)=>sum+value,0)>0,'the loading point handled freight in the last 30 days');
  assert.ok(state.operations.trainServices[service.trainId]!.revenue>0);
  assert.deepEqual(run().state,state,'deterministic');
});
