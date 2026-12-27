import {test} from 'node:test';
import assert from 'node:assert/strict';
import {norway} from '../src/content/norway.js';
import {norwayWorldGeneratorFor} from '../src/world/norway-generators.js';
import {generateNorwayV3World} from '../src/world/norway-v3.js';
import {generateNorwayV2World} from '../src/world/norway-v2.js';
import {timed,timedAsync,phaseTimings,resetPhaseTimings} from '../src/application/startup-timing.js';

test('a Norway heightfield is generated once per world definition and equals a fresh one',()=>{
  const generator=norwayWorldGeneratorFor(norway.world),first=generator.generate(norway.world),again=generator.generate({...norway.world});
  assert.equal(again,first,'the same definition returns the kept terrain');
  const fresh=(norway.world.generatorVersion===3?generateNorwayV3World:generateNorwayV2World)(norway.world);assert.notEqual(fresh,first);
  assert.equal(fresh.columns,first.columns);assert.equal(fresh.rows,first.rows);assert.equal(fresh.waterLevelM,first.waterLevelM);
  // Every grid vertex and a spread of points between them: elevation and the forest, rock and urban layers.
  for(let iz=0;iz<first.rows;iz+=7)for(let ix=0;ix<first.columns;ix+=5){const x=ix*first.cellM,z=iz*first.cellM;assert.deepEqual(first.sample(x,z),fresh.sample(x,z));}
  for(let i=0;i<4000;i++){const x=(i*7919.37)%first.widthM,z=(i*104729.13)%first.depthM;assert.deepEqual(first.sample(x,z),fresh.sample(x,z));}
  // Another seed is another world.
  const other=generator.generate({...norway.world,seed:norway.world.seed+1});assert.notEqual(other,first);
  let differs=false;for(let i=0;i<200&&!differs;i++){const x=(i*811.7)%first.widthM,z=(i*1543.3)%first.depthM;differs=other.sample(x,z).elevationM!==first.sample(x,z).elevationM;}assert.ok(differs);
  assert.equal(generator.generate(norway.world),first,'the first world is still kept');
});

test('phase timings add up repeated phases and survive a throwing phase',async()=>{
  resetPhaseTimings();assert.equal(timed('a',()=>7),7);timed('a',()=>{});await timedAsync('b',async()=>{await new Promise(resolve=>setTimeout(resolve,5));});
  assert.throws(()=>timed('c',()=>{throw new Error('boom');}),/boom/);
  const phases=phaseTimings();assert.deepEqual(phases.map(phase=>phase.name),['a','b','c']);assert.ok(phases[1]!.ms>=4);
  phases[0]!.ms=1e9;assert.ok(phaseTimings()[0]!.ms<1e6,'callers get copies');resetPhaseTimings();assert.deepEqual(phaseTimings(),[]);
});
