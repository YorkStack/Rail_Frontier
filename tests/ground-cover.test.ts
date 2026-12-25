import assert from 'node:assert/strict';
import test from 'node:test';
import {Heightfield} from '../src/world/terrain.js';
import {BlockedGround} from '../src/rendering/realism/blocked-ground.js';
import {GROUND_COVER_CELL_M,GROUND_COVER_STRIDE,fillGroundCover,groundCoverCandidates,groundCoverKinds,type GroundCoverKind,type GroundCoverSite} from '../src/rendering/realism/ground-cover-placement.js';

const flat=(height=60,slope=0)=>new Heightfield(41,41,25,Float64Array.from({length:41*41},(_,i)=>height+(i%41)*25*slope),0);
const site=(terrain=flat(),blocked=new BlockedGround(),region:GroundCoverSite['region']='norway'):GroundCoverSite=>({region,terrain,blocked,snowLineM:1030,groundColor:(_x,_z,out)=>{out[0]=.1;out[1]=.2;out[2]=.05;}});
const fill=(place:GroundCoverSite,kind:GroundCoverKind,x:number,z:number,from=0,to=groundCoverCandidates[kind])=>{const out=new Float32Array(groundCoverCandidates[kind]*GROUND_COVER_STRIDE),count=fillGroundCover(place,kind,x,z,from,to,out,0);return {out,count};};
const total=(place:GroundCoverSite,kind:GroundCoverKind='grass')=>{let sum=0;for(let z=5;z<25;z++)for(let x=5;x<25;x++)sum+=fill(place,kind,x,z).count;return sum;};

test('a cell is deterministic, ranked and can grow in steps',()=>{
  const all=fill(site(),'grass',12,9),again=fill(site(),'grass',12,9);assert.ok(all.count>50);assert.deepEqual(all.out,again.out);
  const out=new Float32Array(all.out.length),first=fillGroundCover(site(),'grass',12,9,0,400,out,0),second=fillGroundCover(site(),'grass',12,9,400,groundCoverCandidates.grass,out,first*GROUND_COVER_STRIDE);
  assert.equal(first+second,all.count);assert.deepEqual(out,all.out);
  let rank=-1;for(let i=0;i<all.count;i++){const at=i*GROUND_COVER_STRIDE,x=all.out[at]!,z=all.out[at+2]!;assert.ok(x>=12*GROUND_COVER_CELL_M&&x<13*GROUND_COVER_CELL_M&&z>=9*GROUND_COVER_CELL_M&&z<10*GROUND_COVER_CELL_M);assert.ok(all.out[at+11]!>rank);rank=all.out[at+11]!;}
});

test('no plant or stone stands on blocked ground, in water or on steep slopes',()=>{
  const blocked=new BlockedGround();blocked.add(0,300,1000,300,4.6);blocked.add(400,400,400,400,9);
  for(const kind of groundCoverKinds)for(let z=10;z<25;z++)for(let x=10;x<30;x++){const {out,count}=fill(site(flat(),blocked),kind,x,z);for(let i=0;i<count;i++){const px=out[i*GROUND_COVER_STRIDE]!,pz=out[i*GROUND_COVER_STRIDE+2]!;assert.ok(Math.abs(pz-300)>4.6);assert.ok(Math.hypot(px-400,pz-400)>9);}}
  assert.equal(total(site(flat(.4))),0,'below the shoreline margin');assert.equal(total(site(flat(60,.9))),0,'steep slope');assert.equal(total(site(flat(1000))),0,'above the snow line');
});

test('the desert carries much less grass than a Norwegian meadow',()=>{
  const meadow=total(site()),desert=total(site(flat(),new BlockedGround(),'southwest'));assert.ok(desert>0&&desert<meadow*.6,`${desert} / ${meadow}`);
});

test('clearance is exact near a shape and unlimited far away',()=>{
  const blocked=new BlockedGround();blocked.add(100,100,200,100,5);
  assert.ok(Math.abs(blocked.clearance(150,112)-7)<1e-9);assert.ok(blocked.clearance(150,102)<0);assert.ok(Math.abs(blocked.clearance(210,100)-5)<1e-9);assert.equal(blocked.clearance(150,160),Infinity);
});
