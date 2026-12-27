import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RailFrontierGame} from '../src/application/game.js';
import {createNorwayPreviewState} from '../src/content/norway-preview.js';
import {norwayV3} from '../src/content/norway.js';
import type {GameState} from '../src/domain/model.js';
import {compileGraph} from '../src/rail/graph.js';
import {planTownBase} from '../src/rendering/town/layout.js';
import {deserialize,serialize} from '../src/persistence/save.js';
import {EngineeredTerrain} from '../src/world/engineered-terrain.js';
import {CROSSING_HALF_GAP_M,LEVEL_CROSSING_PRICE,crossingSite,gapRails} from '../src/world/level-crossings.js';
import type {GridTerrain} from '../src/world/terrain.js';
import {builtOpening} from './net-fixture.js';
import {doorCatalogue,townWorld} from './town-fixture.js';

/** Doors of a town by what the road planner makes of them. */
function doors(access:Record<string,string>,townId:string){let connected=0,blocked=0;for(const [id,status] of Object.entries(access))if(id.includes(`${townId}:`)){if(status==='connected')connected++;else if(status==='blocked')blocked++;}return {connected,blocked};}

test('rails open for streets at a crossing and nowhere else',()=>{
  const line=Array.from({length:41},(_,index)=>({x:index*5,z:0})),open=gapRails([line],[{position:{x:100,y:0,z:0}}]);
  assert.equal(open.length,2);assert.ok(Math.abs(open[0]!.at(-1)!.x-(100-CROSSING_HALF_GAP_M))<=1&&Math.abs(open[1]![0]!.x-(100+CROSSING_HALF_GAP_M))<=1);
  assert.deepEqual(gapRails([line],[]),[line]);assert.deepEqual(gapRails([line],[{position:{x:100,y:0,z:300}}]),[line]);
});

test('Granli in the preview company: the railway cuts six houses off; one level crossing joins them again',async()=>{
  const base=townWorld('norway').terrain as GridTerrain,state=createNorwayPreviewState(base,norwayV3),assets=await doorCatalogue('norway'),granli=state.towns[1]!.id;
  const before=planTownBase(new EngineeredTerrain(base,state.operations.terrain),state,assets,false);
  assert.deepEqual(doors(before.access.access,granli),{connected:2,blocked:6});
  const candidates=before.access.crossingCandidates.filter(item=>item.townId===granli);assert.equal(candidates.length,1,'the main street meets the track once');assert.equal(candidates[0]!.main,true);
  // The command builds it on the track, charges the fixed price and bumps the railway revision so streets follow.
  const game=new RailFrontierGame(structuredClone(state) as GameState,base,{initialSpeed:0}),cash=game.snapshot().company.cash,revision=game.snapshot().railway.revision;
  const command={type:'buildLevelCrossing' as const,position:{x:candidates[0]!.position.x,z:candidates[0]!.position.z},roadHeadingRad:candidates[0]!.roadHeadingRad,quotedCost:LEVEL_CROSSING_PRICE,expectedRevision:revision};
  const result=game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});assert.equal(result.ok,true,JSON.stringify(result));
  const after=game.snapshot();assert.equal(cash-after.company.cash,LEVEL_CROSSING_PRICE);assert.equal(after.railway.revision,revision+1);assert.equal(after.operations.network.crossings.length,1);assert.equal(after.operations.network.crossings[0]!.townId,granli);
  assert.deepEqual(deserialize(serialize(after as GameState)),after);
  const again=game.dispatch({sequence:after.operations.lastCommandSequence+1,command:{...command,expectedRevision:after.railway.revision}});assert.ok(!again.ok&&/too-close/.test(again.reason),JSON.stringify(again));
  const joined=planTownBase(new EngineeredTerrain(base,after.operations.terrain),after,assets,false);
  assert.deepEqual(doors(joined.access.access,granli),{connected:8,blocked:0});assert.equal(joined.access.crossingCandidates.filter(item=>item.townId===granli).length,0);
  // The other towns keep every door.
  for(const town of [state.towns[0]!,state.towns[2]!])assert.deepEqual(doors(joined.access.access,town.id),doors(before.access.access,town.id));
});

test('a crossing is refused off the track, inside a station and on a bridge or in a tunnel',()=>{
  const world=builtOpening(),state=world.snapshot(),geometry=compileGraph(structuredClone(state.railway)),station=state.stations[0]!;assert.ok(station.layout.kind==='single-platform');
  assert.deepEqual(crossingSite(state,geometry,{x:station.layout.pad.center.x,z:station.layout.pad.center.z}),{ok:false,reason:'station'});
  assert.deepEqual(crossingSite(state,geometry,{x:station.layout.pad.center.x+400,z:station.layout.pad.center.z-400}),{ok:false,reason:'no-track'});
  const edge=state.railway.edges.find(item=>!(station.layout.kind==='single-platform'&&station.layout.internalEdgeIds.includes(item.id))&&!state.stations.some(other=>other.layout.kind==='single-platform'&&other.layout.internalEdgeIds.includes(item.id)))!,track=geometry.get(edge.id)!,middle=track.samples[Math.floor(track.samples.length/2)]!.position;
  const open=crossingSite(state,geometry,middle);assert.ok(open.ok,JSON.stringify(open));
  const bridged=structuredClone(state) as GameState;bridged.operations.infrastructure[edge.id]!.spans=[{startM:0,endM:track.lengthM,kind:'bridge'}];assert.deepEqual(crossingSite(bridged,geometry,middle),{ok:false,reason:'bridge'});
  const far=structuredClone(state) as GameState;far.towns=[];assert.deepEqual(crossingSite(far,geometry,middle),{ok:false,reason:'no-town'});
});

test('St. Goar on the Rhine: its unreachable doors are a matter of the hillside, not of the railway',async()=>{
  // Counted by plot: 39 of St. Goar's 54 houses have no path before any track exists.
  const tally=(base:ReturnType<typeof planTownBase>,townId:string)=>{let connected=0,blocked=0;for(const plot of base.plots)if(plot.townId===townId){const status=base.access.access[plot.id];if(status==='connected')connected++;else if(status==='blocked')blocked++;}return {connected,blocked};};
  const assets=await doorCatalogue('rhine'),plain=townWorld('rhine'),goar=plain.state.towns[1]!.id,boppard=plain.state.towns[0]!.id,empty=planTownBase(plain.terrain,plain.state,assets,false);
  assert.deepEqual(tally(empty,goar),{connected:15,blocked:39});assert.deepEqual(empty.access.crossingCandidates,[]);
  const world=builtOpening('rhine'),state=world.snapshot() as GameState,terrain=world.game.terrain as unknown as GridTerrain,lined=planTownBase(terrain,state,assets,false);
  assert.equal(tally(lined,goar).blocked,39,'the first line cuts nobody off in St. Goar');assert.equal(lined.access.crossingCandidates.filter(item=>item.townId===goar).length,0);
  // In Boppard the line crosses one street; a crossing keeps that street whole and costs no door.
  const candidates=lined.access.crossingCandidates.filter(item=>item.townId===boppard),opened=structuredClone(state);assert.equal(candidates.length,1);
  for(const candidate of candidates)opened.operations.network.crossings.push({key:`test-${opened.operations.network.crossings.length}`,position:candidate.position,roadHeadingRad:candidate.roadHeadingRad,townId:boppard,builtYear:1900,constructionCost:LEVEL_CROSSING_PRICE});
  const joined=planTownBase(terrain,opened,assets,false);assert.deepEqual(tally(joined,boppard),tally(lined,boppard));assert.equal(tally(joined,boppard).blocked,0);assert.equal(joined.access.crossingCandidates.length,0);
});
