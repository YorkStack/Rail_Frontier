import {test} from 'node:test';
import assert from 'node:assert/strict';
import {trackClasses} from '../src/content/track-classes.js';
import {straightLineNeedsStructure,straightLineWeightedM,terrainFollowingSketch} from '../src/rail/terrain-sketch.js';
import {captureTerrainWindow,hydrateTerrainWindow} from '../src/rail/terrain-window.js';
import {suggestSketch} from '../src/ui/suggest-route.js';
import {Heightfield} from '../src/world/terrain.js';
import {openingWorld} from './opening-fixture.js';

const limits=trackClasses.local.constraints;
/** 6 × 6 km at 25 m. `height(x,z)` shapes the ground; an optional lake level floods everything below it. */
const land=(height:(x:number,z:number)=>number,waterLevelM:number|null=null)=>{const size=241,spacing=25,heights=new Float64Array(size*size);for(let z=0;z<size;z++)for(let x=0;x<size;x++)heights[z*size+x]=height(x*spacing,z*spacing);return new Heightfield(size,size,spacing,heights,waterLevelM);};
const from={x:800,y:20,z:3000},to={x:5200,y:20,z:3000};

test('level ground keeps the straight line and needs no sketch',()=>{
  const flat=land(()=>20);
  assert.equal(straightLineNeedsStructure(from,to,flat),false);
  const sketch=terrainFollowingSketch({from,to,terrain:flat,...limits})!;
  // Asked anyway, the walk is the straight line: same weighted length within the grid's own zigzag.
  assert.ok(sketch.lengthM<4400*1.05);assert.ok(sketch.weightedM<straightLineWeightedM(from,to,flat)*1.06);
});

test('a ridge with one gap is passed through the gap, not through the rock',()=>{
  // A 150 m ridge across the line, open only around z = 1,200.
  const ridge=land((x,z)=>20+150*Math.exp(-(((x-3000)/260)**2))*(1-Math.exp(-(((z-1200)/320)**2))));
  assert.equal(straightLineNeedsStructure(from,to,ridge),true);
  const sketch=terrainFollowingSketch({from,to,terrain:ridge,...limits})!;
  assert.ok(sketch,'a walk exists');assert.deepEqual(sketch.points[0],from);assert.deepEqual(sketch.points.at(-1),to);
  const crossing=sketch.points.filter(point=>Math.abs(point.x-3000)<400);
  assert.ok(crossing.length>0&&crossing.every(point=>Math.abs(point.z-1200)<450),`crosses at z ${crossing.map(point=>Math.round(point.z)).join(', ')}`);
  // Every sketch point lies on ground the even-grade rail can use without a structure.
  assert.ok(sketch.points.every(point=>Math.abs(ridge.sample(point.x,point.z).elevationM-20)<9));
  assert.ok(sketch.weightedM<straightLineWeightedM(from,to,ridge)*.75);
  // Bounded and repeatable.
  assert.ok(sketch.points.length<=48);assert.ok(sketch.cells<=450_000);assert.deepEqual(terrainFollowingSketch({from,to,terrain:ridge,...limits})!.points,sketch.points);
});

test('a lake across the line is walked round on dry ground',()=>{
  const lake=land((x,z)=>Math.hypot(x-3000,z-3000)<900?10:20,15);
  assert.equal(straightLineNeedsStructure(from,to,lake),true);
  const sketch=terrainFollowingSketch({from,to,terrain:lake,...limits})!;
  assert.ok(sketch.points.every(point=>lake.sample(point.x,point.z).elevationM>15),'no sketch point in the water');
  assert.ok(sketch.lengthM>4400&&sketch.lengthM<4400*1.4);
});

test('station ends are left and reached along the platform',()=>{
  const flat=land(()=>20),sketch=terrainFollowingSketch({from,to,startDirection:{x:0,z:1},endDirection:{x:0,z:-1},terrain:flat,...limits})!;
  const first=sketch.points[1]!,last=sketch.points.at(-2)!;
  assert.ok(first.z-from.z>100&&Math.abs(first.x-from.x)<120,'leaves along +z');assert.ok(last.z-to.z>100&&Math.abs(last.x-to.x)<120,'arrives along -z');
});

const rhine=openingWorld('rhine');
test('the worker terrain window carries a river that falls along its course',()=>{
  const terrain=rhine.game.terrain,window=captureTerrainWindow(terrain,[rhine.from,rhine.to],850),local=hydrateTerrainWindow(window);
  assert.ok(window.water,'per-cell water levels are captured');
  for(const point of [rhine.from,rhine.to,{x:(rhine.from.x+rhine.to.x)/2,z:(rhine.from.z+rhine.to.z)/2}]){const live=terrain.sample(point.x,point.z).waterLevelM!,seen=local.sample(point.x,point.z).waterLevelM!;assert.ok(Math.abs(live-seen)<.2,`${seen} against ${live}`);}
  // One level everywhere needs no extra array.
  assert.equal(captureTerrainWindow(land(()=>20,15),[from,to],100).water,undefined);
});

test('Middle Rhine: the suggested sketch runs along the bank and stays out of the river',()=>{
  const terrain=rhine.game.terrain,started=performance.now(),sketch=suggestSketch(rhine.state,terrain,rhine.suggestion,limits),elapsedMs=performance.now()-started;
  assert.equal(sketch.followsTerrain,true);assert.ok(sketch.points.length>20&&sketch.points.length<=48);
  // The bank bench lies a few metres above the river; the heights are 150 m and more above it.
  const interior=sketch.points.slice(1,-1),above=interior.map(point=>{const sample=terrain.sample(point.x,point.z);return sample.elevationM-sample.waterLevelM!;});
  assert.ok(above.filter(value=>value>0).length>=interior.length-3,'at most a few points over water');assert.ok(above.every(value=>value<25),`highest point ${Math.max(...above).toFixed(0)} m above the river`);
  assert.ok(elapsedMs<3_000,`suggestion took ${Math.round(elapsedMs)} ms`);
});

test('Norway: the straight first line stays the suggestion',()=>{
  const norway=openingWorld('norway'),sketch=suggestSketch(norway.state,norway.game.terrain,norway.suggestion,limits);
  assert.equal(sketch.followsTerrain,false);assert.deepEqual(sketch.points,[norway.from,norway.to]);
});
