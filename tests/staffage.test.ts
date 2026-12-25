import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import test from 'node:test';
import type {GameState} from '../src/domain/model.js';
import {Heightfield} from '../src/world/terrain.js';
import {BlockedGround,stationGrounds} from '../src/rendering/realism/blocked-ground.js';
import {placeStaffage,staffageCatalogue,type StaffageWorld} from '../src/rendering/realism/staffage-placement.js';

// A plain at 6 m that falls gently into water west of x = 300.
const terrain=new Heightfield(81,81,25,Float64Array.from({length:81*81},(_,i)=>Math.max(-6,Math.min(6,((i%81)*25-300)*.12))),0);
const station={id:'station:1',townId:'town:1',nodeId:'node:1',classId:'halt',layout:{kind:'single-platform',orientationRad:.7,pad:{lengthM:60}}};
const world=(change:Partial<StaffageWorld>={},stations:unknown[]=[station]):StaffageWorld=>({
  terrain,state:{world:{seed:77},towns:[{id:'town:1',position:{x:600,y:6,z:1000}}],stations,railway:{nodes:[{id:'node:1',position:{x:640,y:6.4,z:1040}}],edges:[],revision:1}} as unknown as GameState,
  paths:{paths:[{points:[{x:560,z:960},{x:700,z:960}],width:4,kind:'street',townId:'town:1'}],forecourts:[]},
  plots:[{x:520,z:900,footprintRadiusM:7,scale:1},{x:760,z:1100,footprintRadiusM:7,scale:1},{x:560,z:1200,footprintRadiusM:7,scale:1}],blocked:new BlockedGround(),solid:new BlockedGround(),...change
});
const ids=(placed:ReturnType<typeof placeStaffage>,prefix:string)=>placed.filter(item=>item.id.startsWith(prefix));

test('staffage is deterministic and every catalogue role finds a place',()=>{
  const placed=placeStaffage(world());assert.deepEqual(placed,placeStaffage(world()));
  for(const entry of staffageCatalogue)assert.ok(placed.some(item=>item.id===entry.id),entry.id);assert.ok(placed.length<60);
});

test('people wait on the platform surface of built stations only',()=>{
  const placed=placeStaffage(world()),site=stationGrounds(world().state)[0]!,people=[...ids(placed,'staffage-traveller'),...ids(placed,'staffage-railway-worker')];assert.ok(people.length>=3);
  for(const item of people){
    const dx=item.x-site.x,dz=item.z-site.z,across=Math.cos(site.yaw)*dx-Math.sin(site.yaw)*dz,along=Math.sin(site.yaw)*dx+Math.cos(site.yaw)*dz;
    assert.ok(across>2.6&&across<4.6,`across ${across}`);assert.ok(Math.abs(along)<site.lengthM/2-2);assert.ok(Math.abs(item.y-(site.y+.572))<1e-9);
  }
  const without=placeStaffage(world({},[]));assert.equal(ids(without,'staffage-traveller').length+ids(without,'staffage-railway-worker').length,0);
});

test('animals leave ground that a new line claims, boats float at their waterline',()=>{
  const before=placeStaffage(world()),herd=ids(before,'staffage-cow'),blocked=new BlockedGround();assert.ok(herd.length>=3);
  blocked.add(herd[0]!.x-200,herd[0]!.z,herd[0]!.x+200,herd[0]!.z,4.6);
  for(const item of placeStaffage(world({blocked,solid:blocked})).filter(item=>/cow|sheep|horse/.test(item.id)))assert.ok(blocked.clearance(item.x,item.z)>1);
  for(const boat of ids(before,'norway-rowing-boat')){assert.ok(Math.abs(boat.y+.35-.15)<1e-9);assert.ok(terrain.sample(boat.x,boat.z).elevationM<-.35);}
});

test('the catalogue matches the asset files',()=>{
  for(const entry of staffageCatalogue){
    // Regional figures and ships live in their own pack.
    const path=['norway','rhine','tyne','arizona'].map(region=>`assets/runtime/models/${region}/${entry.id}_lod0.glb`).find(candidate=>existsSync(candidate));assert.ok(path,entry.id);
    const file=readFileSync(path),nodes=(JSON.parse(file.subarray(20,20+file.readUInt32LE(12)).toString()) as {nodes:{name:string;translation?:number[]}[]}).nodes,waterline=nodes.find(node=>node.name==='waterline')?.translation?.[1];
    assert.equal(waterline===undefined?undefined:Math.round(waterline*1000)/1000,entry.waterlineM);
    if(entry.waterlineM===undefined)assert.ok(nodes.find(node=>node.name==='forward_probe')!.translation![2]!<0,'figures look along −z');
  }
});
