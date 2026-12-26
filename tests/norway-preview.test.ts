import { test } from 'node:test';import assert from 'node:assert/strict';
import { norway } from '../src/content/norway.js';import { createNorwayPreviewState } from '../src/content/norway-preview.js';import {norwayV3WorldGenerator} from '../src/world/norway-generators.js';import { validateState } from '../src/persistence/save.js';import { quoteTrack } from '../src/rail/planner.js';import {EngineeredTerrain} from '../src/world/engineered-terrain.js';import { compileCurve,sampleDistance } from '../src/rail/geometry.js';

test('production preview commissions a valid three-town passenger corridor',()=>{const terrain=norwayV3WorldGenerator.generate(norway.world),state=validateState(createNorwayPreviewState(terrain));assert.equal(state.world.widthM,16000);assert.equal(state.stations.length,3);assert.equal(state.trains[0]!.vehicleIds.length,2);for(const edge of state.railway.edges)assert.equal(quoteTrack(compileCurve(edge.curve),terrain).valid,true);});

test('the preview line lies on its own formation: rails neither buried nor floating',()=>{
  const base=norwayV3WorldGenerator.generate(norway.world),state=createNorwayPreviewState(base),terrain=new EngineeredTerrain(base,state.operations.terrain);
  for(const edge of state.railway.edges){const track=compileCurve(edge.curve);for(const span of state.operations.infrastructure[edge.id]!.spans)if(span.kind==='ground')for(let at=span.startM>0?span.startM+10:0;at<=span.endM-10;at+=2){
    const rail=sampleDistance(track,at),clearance=rail.y-terrain.sample(rail.x,rail.z).elevationM;assert.ok(clearance>.4&&clearance<.8,`${edge.id} at ${at} m: ${clearance.toFixed(2)} m`);
  }}
});
