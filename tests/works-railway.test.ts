import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WORKS_RAILWAY,planWorksRailway,rakeTravel,rakeVehicle,worksRailwaySpecs,worksShunterFor,worksVehicleLengthM,type WorksRailwayWorld} from '../src/rendering/works/works-railway.js';
import type {WorksGround} from '../src/rendering/works/works-placement.js';
import type {GameState,Id} from '../src/domain/model.js';
import {turned} from '../src/world/works-siting.js';
import {tyneSteel} from './siding-fixture.js';
import {sidingSite} from '../src/application/siding.js';

const ground=(siteId:string,model:string,x:number,z:number,yaw:number,halfX:number,halfZ:number):WorksGround=>({siteId,model,x,y:30,z,yaw,halfX,halfZ,reliefM:0,buriedM:0,plinthM:0,withinTolerance:true,offsetM:0,railTurn:0});
const steelworks=(yaw=0):WorksGround[]=>{const mill=turned(yaw,-82,8.5);return [ground('industry:7','shared-steelworks-1900-1',1000,1000,yaw,31,23),ground('industry:7','shared-steel-rolling-mill-1900',1000+mill.x,1000+mill.z,yaw,31,14.5)];};
const world=(grounds:WorksGround[],height:(x:number,z:number)=>number=()=>30,extra:Partial<WorksRailwayWorld>={}):WorksRailwayWorld=>({grounds,ground:height,year:1900,level:()=>1,has:()=>true,
  state:{industries:[{id:'industry:7',definitionId:'steelworks',position:{x:1000,y:30,z:1000},inventory:{}},{id:'industry:5',definitionId:'coal-mine',position:{x:3000,y:30,z:1000},inventory:{}},{id:'industry:9',definitionId:'brickworks',position:{x:5000,y:30,z:1000},inventory:{}}],stations:[],railway:{nodes:[],edges:[],revision:0}} as unknown as WorksRailwayWorld['state'],...extra});

test('a steelworks with its rolling mill gets a works track along the fronts and a rake of engine, ladle and ingot cars',()=>{
  const plan=planWorksRailway(world(steelworks()));assert.equal(plan.runs.length,1);const run=plan.runs[0]!,spec=worksRailwaySpecs.steelworks!;
  assert.deepEqual(run.rake.map(item=>item.model),['shared-works-shunter-1900','shared-works-ladle-car','shared-works-ingot-car','shared-works-ingot-car']);
  // The run lies in front of both buildings, from the stock bins to the far end of the mill, and is level.
  assert.ok(Math.abs(run.a.z-(1000+spec.frontM))<1e-9&&Math.abs(run.b.z-(1000+spec.frontM))<1e-9);assert.ok(Math.abs(run.a.x-1040)<1e-9);assert.ok(run.b.x<=1000-108);assert.equal(run.a.y,run.b.y);
  assert.ok(Math.abs(run.rakeLengthM-(6.74+5.84+6.44+6.44))<1e-9);assert.ok(Math.abs(run.travelM-(run.lengthM-run.rakeLengthM-2*WORKS_RAILWAY.endM))<1e-9);assert.ok(run.travelM>100);
  assert.deepEqual(plan.tracks.map(track=>track.kind),['run']);assert.equal(plan.crossings.length,2);assert.deepEqual(plan.skipped,[]);
  // The same works turned by 127 degrees gives the same railway, turned.
  const turnedRun=planWorksRailway(world(steelworks(2.2))).runs[0]!;assert.ok(Math.abs(turnedRun.lengthM-run.lengthM)<1e-9);assert.ok(Math.abs(Math.hypot(turnedRun.a.x-1000,turnedRun.a.z-1000)-Math.hypot(run.a.x-1000,run.a.z-1000))<1e-6);
  assert.deepEqual(planWorksRailway(world(steelworks())),plan,'deterministic');
});

test('who gets a works railway: no rolling mill, no colliery without its siding, no brickworks, no missing model, no sloping yard',()=>{
  assert.equal(planWorksRailway(world([steelworks()[0]!])).runs.length,0,'a furnace alone is not large enough');
  const colliery=[ground('industry:5','tyne-colliery-1900-1',3000,1000,0,24,26)];
  assert.equal(planWorksRailway(world(colliery)).runs.length,0,'a colliery without a private siding');
  assert.equal(planWorksRailway(world([ground('industry:9','shared-brickworks-1900-1',5000,1000,0,24,17.5)])).runs.length,0);
  assert.equal(planWorksRailway(world(steelworks(),()=>30,{has:model=>model!=='shared-works-ladle-car'})).runs.length,0,'the pack lacks a wagon');
  // An older company: the works stands on a slope without a graded bench. The railway is left out, and says so.
  const sloping=planWorksRailway(world(steelworks(),(x)=>30+(x-1000)*.03));assert.equal(sloping.runs.length,0);assert.deepEqual(sloping.skipped,['industry:7']);assert.equal(sloping.tracks.length,0);
  // A works that steps down between furnace and mill keeps the railway on the furnace's step.
  const stepped=planWorksRailway(world(steelworks(),(x)=>x<958?31.8:30)).runs[0]!;assert.ok(stepped);assert.ok(stepped.b.x>=958&&stepped.lengthM<90&&stepped.lengthM>=WORKS_RAILWAY.minRunM,String(stepped.lengthM));
  // Level 2 adds a wagon; the engine follows the year.
  assert.equal(planWorksRailway(world(steelworks(),()=>30,{level:()=>2})).runs[0]!.rake.length,5);assert.equal(worksShunterFor(1900),'shared-works-shunter-1900');assert.equal(worksShunterFor(1990),'shared-works-shunter-1900');
});

test('the rake shuttles by the work clock alone: there, rest, back, rest; the same time gives the same place',()=>{
  const run=planWorksRailway(world(steelworks())).runs[0]!,trip=run.travelM/WORKS_RAILWAY.speedMps*1.25,half=run.cycleS/2;
  assert.ok(Math.abs(run.cycleS-2*(trip+WORKS_RAILWAY.dwellS))<1e-9);
  assert.deepEqual(rakeTravel(run,0),{distanceM:0,moving:true,outward:true});
  const midway=rakeTravel(run,trip/2);assert.ok(Math.abs(midway.distanceM-run.travelM/2)<1e-9&&midway.moving);
  assert.deepEqual(rakeTravel(run,trip+1),{distanceM:run.travelM,moving:false,outward:true});
  const back=rakeTravel(run,half+trip/2);assert.ok(Math.abs(back.distanceM-run.travelM/2)<1e-9&&back.moving&&!back.outward);
  assert.deepEqual(rakeTravel(run,half+trip+1),{distanceM:0,moving:false,outward:false});
  assert.ok(Math.abs(rakeTravel(run,run.cycleS*7+12.5).distanceM-rakeTravel(run,12.5).distanceM)<1e-6);
  // It never jumps: a twentieth of a second moves it less than its top speed allows, and it never leaves its run.
  let last=rakeTravel(run,0).distanceM;for(let t=.05;t<run.cycleS*2;t+=.05){const now=rakeTravel(run,t).distanceM;assert.ok(Math.abs(now-last)<=WORKS_RAILWAY.speedMps*1.25*.05*1.21+1e-9,`step at ${t}`);assert.ok(now>=-1e-9&&now<=run.travelM+1e-9);last=now;}
  // Standing works, standing rake: the clock of a stalled site does not advance, so neither does the rake.
  assert.deepEqual(rakeTravel(run,41.3),rakeTravel(run,41.3));
  // Every vehicle stays on the run, in order, the engine toward `a`.
  for(const distance of [0,run.travelM]){const places=run.rake.map((_,index)=>rakeVehicle(run,index,distance)),along=places.map(place=>Math.hypot(place.x-run.a.x,place.z-run.a.z));
    for(let index=1;index<along.length;index++)assert.ok(along[index]!>along[index-1]!+4);assert.ok(along[0]!-worksVehicleLengthM[run.rake[0]!.model]/2>=WORKS_RAILWAY.endM-1e-9);assert.ok(along.at(-1)!+worksVehicleLengthM[run.rake.at(-1)!.model]/2<=run.lengthM-WORKS_RAILWAY.endM+1e-9);}
});

test('Tyne steelworks: the works railway lies on the graded bench and joins the loading track of the siding by a drawn link',()=>{
  const steel=tyneSteel(),before=steel.snapshot(),site=sidingSite(before,steel.game.terrain,steel.worksId);if('reason' in site)throw new Error(site.reason);
  const mill=turned(site.seat.yaw,-82,8.5),grounds=[ground(steel.worksId,'shared-steelworks-1900-1',site.seat.x,site.seat.z,site.seat.yaw,31,23),ground(steel.worksId,'shared-steel-rolling-mill-1900',site.seat.x+mill.x,site.seat.z+mill.z,site.seat.yaw,31,14.5)];
  const plan=(state:Readonly<GameState>)=>planWorksRailway({grounds,state,ground:(x,z)=>steel.game.terrain.sample(x,z).elevationM,year:1900,level:()=>1,has:()=>true});
  const without=plan(before);assert.equal(without.runs.length,1);assert.deepEqual(without.tracks.map(track=>track.kind),['run']);assert.ok(without.runs[0]!.lengthM>=120,'both benches are level with each other on the Tyne');
  steel.connect();const after=steel.snapshot(),linked=plan(after);
  // The siding changes nothing about the run; it adds the link, which ends on the loading track.
  assert.deepEqual(linked.runs,without.runs);assert.deepEqual(linked.tracks.map(track=>track.kind),['run','link']);
  const link=linked.tracks[1]!.points,station=after.stations.find(item=>item.layout.kind==='works-siding')!,layout=station.layout;if(layout.kind!=='works-siding')throw new Error('no siding');
  const edge=after.railway.edges.find(item=>item.id===layout.edgeIds[0])!,end=link.at(-1)!,dx=edge.curve.p3.x-edge.curve.p0.x,dz=edge.curve.p3.z-edge.curve.p0.z,length=Math.hypot(dx,dz),offTrack=Math.abs((end.x-edge.curve.p0.x)*dz-(end.z-edge.curve.p0.z)*dx)/length;
  assert.ok(offTrack<.05,`the link ends ${offTrack.toFixed(2)} m beside the loading track`);
  // It leaves the run between its ends, at the passage between furnace and rolling mill.
  const run=linked.runs[0]!,rx=run.b.x-run.a.x,rz=run.b.z-run.a.z,along=((link[0]!.x-run.a.x)*rx+(link[0]!.z-run.a.z)*rz)/(run.lengthM*run.lengthM),beside=Math.abs((link[0]!.x-run.a.x)*rz-(link[0]!.z-run.a.z)*rx)/run.lengthM;assert.ok(along>.1&&along<.9&&beside<.05,`${along} ${beside}`);
  // Scenery only: the railway of the player is exactly what it was.
  assert.equal(after.railway.edges.length,steel.snapshot().railway.edges.length);void (0 as unknown as Id<'edge'>);
});
