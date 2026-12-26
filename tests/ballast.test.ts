import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bedCoordinate,bedSection,BED_TOE} from '../src/rendering/realism/ballast-bed.js';
import {ballastStoneData,BALLAST_TEXTURE_SIZE} from '../src/rendering/realism/ballast-texture.js';
import {trackCoverChunk,TRACK_COVER_STRIDE as STRIDE} from '../src/rendering/realism/track-cover.js';
import {compileCurve} from '../src/rail/geometry.js';
import {Heightfield} from '../src/world/terrain.js';

const line=(y:number)=>compileCurve({p0:{x:100,y,z:200},p1:{x:150,y,z:200},p2:{x:200,y,z:200},p3:{x:250,y,z:200}}),flat=(elevation:number)=>new Heightfield(3,3,500,new Float64Array(9).fill(elevation));

test('the bed slumps from below the railhead to the real ground on both sides',()=>{
  for(const clearance of [.55,1.6,4]){
    const section=bedSection(line(20),flat(20-clearance),60);assert.ok(section.natural);
    for(const side of [-1,1]){let last=section.height(side*1.3);assert.ok(last<-.05,'below the railhead and the sleeper tops');for(let offset=1.4;offset<12;offset+=.1){const height=section.height(side*offset);assert.ok(height<=last+1e-9,`does not rise outward at ${offset}`);last=height;}assert.ok(Math.abs(last+clearance-.035)<1e-6,'lies on the terrain');}
    assert.equal(section.bank[0]>0,clearance>.8,'an earth slope only where the ground is deeper than the formation');
    assert.ok(Math.abs(bedCoordinate(section,section.toe[1])-BED_TOE)<1e-9);assert.ok(bedCoordinate(section,-3.5)<-BED_TOE);
  }
});

test('bridges and tunnels carry a plain bed without stray stones or plants',()=>{
  const water=new Heightfield(3,3,500,new Float64Array(9).fill(-2),0);
  for(const [geometry,terrain] of [[line(40),flat(10)],[line(20),flat(45)],[line(2),water]] as const){
    const section=bedSection(geometry,terrain,60),chunk=trackCoverChunk('edge:1',geometry,terrain,3);
    assert.equal(section.natural,false);assert.ok(section.height(2.3)>-.5);assert.equal(chunk.stones.length+chunk.plants.length,0);
  }
});

test('loose stones and plants are deterministic per edge, sparse, and never reach the rails',()=>{
  const geometry=line(20),terrain=flat(19.45),first=trackCoverChunk('edge:1',geometry,terrain,2);
  assert.deepEqual(first,trackCoverChunk('edge:1',geometry,terrain,2));assert.notDeepEqual(first,trackCoverChunk('edge:2',geometry,terrain,2));
  let inside=0,plants=0;for(let chunk=0;chunk<12;chunk++){const {plants:data,stones}=trackCoverChunk('edge:1',geometry,terrain,chunk);for(let i=0;i<data.length;i+=STRIDE){plants++;if(Math.abs(data[i+2]!-200)<1.4)inside++;}for(let i=0;i<stones.length;i+=STRIDE)assert.ok(stones[i+1]!+stones[i+5]!<20.02,'no stone stands above the railhead');}
  assert.ok(inside<plants*.3,'mostly on the shoulders');
});

test('ballast stones are deterministic and individually numbered',()=>{
  const data=ballastStoneData();assert.equal(data.length,BALLAST_TEXTURE_SIZE**2*4);const ids=new Set<number>();let deep=0;for(let i=0;i<data.length;i+=4){ids.add(data[i+3]!);if(data[i+2]!<40)deep++;}
  assert.ok(ids.size>240);assert.ok(deep<data.length/4*.4,'two piles pushed through each other close the rest');
});
