import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RailFrontierGame} from '../src/application/game.js';
import {norway} from '../src/content/norway.js';
import {createNorwayPreviewState,straightCurve} from '../src/content/norway-preview.js';
import {stationDefinition} from '../src/content/stations.js';
import {trackClasses} from '../src/content/track-classes.js';
import type {GameState,Id} from '../src/domain/model.js';
import {deserialize,serialize,validateState} from '../src/persistence/save.js';
import {certifyCurve,tangentCompatible} from '../src/rail/constraints.js';
import {compileCurve,sampleDistance} from '../src/rail/geometry.js';
import {engineeringSpans,quoteTrack} from '../src/rail/planner.js';
import {generateNorwayScenery} from '../src/rendering/scenery-placement.js';
import {generateNorwaySettlements} from '../src/rendering/settlement-placement.js';
import {slopedAlignmentOperation} from '../src/world/earthwork-surface.js';
import {EngineeredTerrain} from '../src/world/engineered-terrain.js';
import {norwayV3WorldGenerator} from '../src/world/norway-generators.js';

const base=norwayV3WorldGenerator.generate(norway.world),preview=createNorwayPreviewState(base),terrain=new EngineeredTerrain(base,preview.operations.terrain),limits=trackClasses.local.constraints;
const builtEdges=preview.railway.edges.filter(edge=>!preview.stations.some(station=>station.layout.kind==='single-platform'&&station.layout.internalEdgeIds.includes(edge.id)));

test('production preview commissions a valid three-town passenger corridor',()=>{
  const state=validateState(structuredClone(preview));
  assert.equal(state.world.widthM,16000);assert.equal(state.stations.length,3);assert.deepEqual(state.stations.map(station=>station.townId),state.towns.map(town=>town.id));assert.equal(state.trains[0]!.vehicleIds.length,2);
  assert.ok(state.stations.every(station=>station.layout.kind==='single-platform'));assert.equal(state.company.cash,norway.startingCash);assert.equal(state.company.ledger.length,0);
  for(const edge of state.railway.edges)assert.equal(quoteTrack(compileCurve(edge.curve),base).valid,true);
});

test('the authored line follows the valley: certified, smooth, no tunnel, one low bridge',()=>{
  let lengthM=0,bridgeM=0,cost=0,highest=0,maxGrade=0;
  for(const [index,edge] of builtEdges.entries()){
    const certificate=certifyCurve(edge.curve,limits);assert.equal(certificate.valid,true,`${edge.id}: ${certificate.reasons.join()}`);
    const next=builtEdges[index+1];if(next&&next.from===edge.to)assert.ok(tangentCompatible(edge.curve,next.curve),edge.id);
    const track=compileCurve(edge.curve),record=preview.operations.infrastructure[edge.id]!;lengthM+=track.lengthM;cost+=record.constructionCost;maxGrade=Math.max(maxGrade,quoteTrack(track,base).maxGrade);
    for(const span of record.spans){assert.notEqual(span.kind,'tunnel',edge.id);if(span.kind==='bridge')bridgeM+=span.endM-span.startM;}
    for(let at=0;at<=track.lengthM;at+=5){const rail=sampleDistance(track,at);highest=Math.max(highest,rail.y-base.sample(rail.x,rail.z).elevationM);}
  }
  assert.ok(lengthM>7780&&lengthM<7900,`${lengthM} m`);assert.ok(bridgeM>100&&bridgeM<200,`${bridgeM} m of bridge`);assert.ok(highest<10,`${highest} m above the ground`);assert.ok(maxGrade<.03,`${maxGrade}`);assert.ok(cost<175_000_000,`${cost}`);
});

test('the preview line lies on its own formation: rails neither buried nor floating',()=>{
  for(const edge of preview.railway.edges){const track=compileCurve(edge.curve);for(const span of preview.operations.infrastructure[edge.id]!.spans)if(span.kind!=='bridge'){
    const from=span.startM>0?span.startM+10:0,to=span.endM<track.lengthM-.01?span.endM-10:span.endM;
    for(let at=from;at<=to;at+=2){const rail=sampleDistance(track,at),clearance=rail.y-terrain.sample(rail.x,rail.z).elevationM;assert.ok(clearance>.4&&clearance<.8,`${edge.id} at ${at} m: ${clearance.toFixed(2)} m`);}
  }}
});

test('no building, yard or plant stands in the clearance of the line, and the industries keep their station',()=>{
  const rails=preview.railway.edges.flatMap(edge=>{const track=compileCurve(edge.curve);return Array.from({length:Math.ceil(track.lengthM/3)+1},(_,index)=>sampleDistance(track,index*3));}),distance=(item:{x:number;z:number})=>Math.min(...rails.map(rail=>Math.hypot(rail.x-item.x,rail.z-item.z)));
  for(const building of generateNorwaySettlements(terrain,preview))assert.ok(distance(building)-building.footprintRadiusM>15,`${building.id}: ${distance(building).toFixed(1)} m`);
  for(const plant of generateNorwayScenery(terrain,preview,{trees:9000,understorey:4000,rocks:600}))assert.ok(distance(plant)>12,`${plant.id}: ${distance(plant).toFixed(1)} m`);
  for(const [definitionId,index] of [['sawmill',0],['forest',1]] as const){
    const industry=preview.industries.find(item=>item.definitionId===definitionId)!,station=preview.stations[index]!,at=preview.railway.nodes.find(node=>node.id===station.nodeId)!.position;
    assert.ok(distance(industry.position)>70);assert.ok(Math.hypot(industry.position.x-at.x,industry.position.z-at.z)<stationDefinition('rural-halt')!.coverageRadiusM/2);
  }
});

test('the first train leaves Sundvik at once and earns its first fares on the line',()=>{
  const game=new RailFrontierGame(preview,base,{initialSpeed:8}),run=(seconds:number)=>{for(let done=0;done<seconds;done+=.25)game.advance(.25);return game.snapshot();};
  const start=preview.stations[0]!,at=preview.railway.nodes.find(node=>node.id===start.nodeId)!.position,early=run(2);
  assert.ok(early.trains[0]!.speedMps>4);const motion=early.trains[0]!.motion,edge=early.railway.edges.find(item=>item.id===motion.path[motion.leg]!.edgeId)!,position=sampleDistance(compileCurve(edge.curve),motion.distanceM);assert.ok(Math.hypot(position.x-at.x,position.z-at.z)<500);
  let state=early;for(let round=0;round<30&&!state.company.ledger.some(entry=>entry.category==='passenger');round++)state=run(5);
  assert.ok(state.company.ledger.some(entry=>entry.category==='passenger'&&entry.amount>0));assert.ok(state.tick<9600,`first fare after ${state.tick} ticks`);
});

test('a preview company saved with the former straight line still loads and runs',()=>{
  // Rebuilds what older versions stored: legacy stations at the towns and two straight edges over the viaduct.
  const state=createNorwayPreviewState(base),points=state.towns.map(town=>town.position),node=(index:number)=>`node:${105+index}` as Id<'node'>,edge=(index:number)=>`edge:${108+index}` as Id<'edge'>;
  const old:GameState={...state,nextEntityId:200,railway:{revision:1,nodes:points.map((position,index)=>({id:node(index),position:{...position}})),edges:[0,1].map(index=>({id:edge(index),from:node(index),to:node(index+1),curve:straightCurve(points[index]!,points[index+1]!),speedLimitMps:22.22,ownerId:'company:1'}))}};
  old.operations.infrastructure={};old.operations.terrain={revision:1,patchGeneratorVersion:1,operations:[]};
  for(const item of old.railway.edges){const quote=quoteTrack(compileCurve(item.curve),base);old.operations.infrastructure[item.id]={spans:engineeringSpans(quote).map(({startM,endM,kind})=>({startM,endM,kind})),constructionCost:quote.cost,maintenancePerDay:1,electrified:false,electrificationCost:0,electrificationMaintenancePerDay:0};old.operations.terrain.operations.push(slopedAlignmentOperation(item.id,item.curve,base,quote.intervals,1));}
  old.stations=old.stations.map((station,index)=>({...station,nodeId:node(index),layout:{kind:'legacy-node',version:1}}));old.trains[0]!.motion={path:[{edgeId:edge(0),reverse:false}],leg:0,distanceM:120,arrived:false};
  const loaded=deserialize(serialize(old));assert.deepEqual(loaded,old);assert.ok(Object.values(loaded.operations.infrastructure).some(item=>item.spans.some(span=>span.kind==='bridge'&&span.endM-span.startM>1900)));
  const game=new RailFrontierGame(loaded,base,{initialSpeed:8});for(let step=0;step<40;step++)game.advance(.25);assert.ok(game.snapshot().trains[0]!.motion.distanceM>200);
});
