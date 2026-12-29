import assert from 'node:assert/strict';
import test from 'node:test';
import {firstNetwork} from './first-network-fixture.js';
import {easeTightCorners,loopFromPlatform} from '../src/rail/end-loops.js';
import {lineNeighbours} from '../src/ui/suggest-station.js';

// What a beginner gets by accepting every suggestion: three stations and two lines, paid from the starting cash.
for(const region of ['norway','rhine','tyne'] as const)for(const order of ['stations-first','one-by-one'] as const)test(`${region}, ${order}: suggested stations can all be joined by the suggested lines`,()=>{
  const {game,stations,lines}=firstNetwork(region,'suggested',2,order);
  assert.equal(stations.length,3);assert.equal(lines.length,2);
  for(const line of lines)assert.ok(line.ok,`${line.pair} is not buildable`);
  for(const station of stations)assert.ok(station.offM<=600,`${station.town} station is ${station.offM} m from its town`);
  const {cash,openingCash}=game.snapshot().company;assert.ok(cash>openingCash*.08,`only ${cash/100} left for trains`);
});

test('a sketch that turns back behind the platform gets a loop, a straight departure stays as drawn',()=>{
  const terrain={widthM:10_000,depthM:10_000,sample:()=>({elevationM:5})},weigh=(way:readonly {x:number;z:number}[])=>way.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-way[i]!.x,p.z-way[i]!.z),0);
  const line=(...xs:number[])=>xs.map((x,i)=>({x,y:5,z:5000+i*15})),back=line(5000,5100,4700,4400,4100,3800,3500,3200),looped=loopFromPlatform(back,{x:1,z:0},100,terrain,weigh);
  assert.ok(looped.some(p=>Math.abs(p.z-5000)>150));
  assert.deepEqual([looped[0],looped.at(-1)],[back[0],back.at(-1)]);
  const ahead=[0,1,2,3,4].map(i=>({x:5000+i*300,y:5,z:5000}));assert.deepEqual(loopFromPlatform(ahead,{x:1,z:0},100,terrain,weigh),ahead);
});

test('easing keeps the ends and leaves gentle lines alone',()=>{
  const gentle=[0,300,600,900].map(x=>({x,y:0,z:x*x/9000}));assert.deepEqual(easeTightCorners(gentle,{},100,()=>0),gentle);
  const sharp=[{x:0,y:0,z:0},{x:200,y:0,z:0},{x:210,y:0,z:80},{x:0,y:0,z:260},{x:-300,y:0,z:300}],eased=easeTightCorners(sharp,{},100,()=>0);
  assert.deepEqual([eased[0],eased.at(-1)],[sharp[0],sharp.at(-1)]);
});

test('towns in a row are joined in a row',()=>{
  const towns=[{x:0,z:0},{x:10,z:0},{x:25,z:0}];assert.deepEqual(lineNeighbours(towns,0),[1]);assert.deepEqual(lineNeighbours(towns,1),[0,2]);assert.deepEqual(lineNeighbours(towns,2),[1]);
});
