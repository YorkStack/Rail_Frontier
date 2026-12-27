import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import {loadGlbGeometry} from './glb-geometry.js';
import type {GameState,Industry} from '../src/domain/model.js';
import {Heightfield} from '../src/world/terrain.js';
import {industryDefinition} from '../src/content/industries.js';
import {createInitialState,norway} from '../src/content/norway.js';
import {createNorwayPreviewState} from '../src/content/norway-preview.js';
import {europeCampaigns} from '../src/content/europe.js';
import {addRegionalIndustries} from '../src/content/industries.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {currentYear} from '../src/simulation/calendar.js';
import {townPlotPlan} from '../src/rendering/town/plots.js';
import {worksModels,worksRegisteredOnly,worksSiteFor,worksSites,worksVariant,type WorksRegion} from '../src/rendering/works/works-catalogue.js';
import {APPROACH_FALL,APPROACH_MAX_M,APPROACH_STEP_M,coveredByWorks,isLegacyIndustryPlot,planWorks,WATER_SURFACE_M,type WorksAnchors} from '../src/rendering/works/works-placement.js';
import {FLOOR_BURY_M,SITE_RADIUS_M,SITE_SLACK_M,SITE_WIDE_RADIUS_M,SKIRT_REACH_M,fitFootprint,seatHeight,siteCandidates,turned} from '../src/rendering/works/works-siting.js';
import {BROOK_LIFT_M,BROOK_LIMITS,CULVERT_WATER_M,MILL_RACE_AT,POND_RIM_M,TAILRACE_WATER_M,deriveHeadwater,deriveTailwater,millRaceJoint,type BrookWorld} from '../src/rendering/works/brook.js';
import {TRACK_CLEARANCE_M} from '../src/rendering/realism/blocked-ground.js';
import {buildWorksGround,brookWidth} from '../src/rendering/works/works-ground.js';
import type {RealismShared} from '../src/rendering/realism/shared.js';
import {compileGraph} from '../src/rail/graph.js';
import {fillBucket,workFill,workSignature,workStatus} from '../src/rendering/works/works-state.js';
import {WORK_RAMP_S,WORK_STATE_S,WorkInstances,hasWorkMotion,patchWorkFragment,patchWorkVertex,workLocalTime,type WorkUniforms} from '../src/rendering/works/work-motion.js';

const regions:WorksRegion[]=['norway','rhine','tyne'];
const packIds=(region:string)=>new Map((JSON.parse(readFileSync(`assets/runtime/packs/${region}.json`,'utf8')) as {assets:{id:string;lods:{path:string}[]}[]}).assets.map(asset=>[asset.id,asset.lods[0]!.path]));
const anchorCache=new Map<string,WorksAnchors>();
async function anchorsOf(path:string):Promise<WorksAnchors> {
  const known=anchorCache.get(path);if(known)return known;
  const {scene}=await loadGlbGeometry(`assets/runtime${path}`),anchors:Record<string,[number,number,number]>={};scene.updateMatrixWorld(true);
  scene.traverse(object=>{if(!(object instanceof THREE.Mesh)&&object.children.length===0&&object.name){const point=object.getWorldPosition(new THREE.Vector3());anchors[object.name]=[point.x,point.y,point.z];}});
  anchorCache.set(path,anchors);return anchors;
}
const industry=(definitionId:string,inventory:Industry['inventory'],x=1000,z=1000):Industry=>({id:`industry:${definitionId}` as Industry['id'],definitionId,position:{x,y:6,z},inventory});

test('every works model of the packs is either placed by the catalogue or registered with a reason',()=>{
  const placed=new Set(worksModels()),seen=new Set<string>();
  for(const region of [...regions,'arizona']){
    for(const [id,path] of packIds(region)){if(!path.includes('/works/')&&!path.includes('/yard/'))continue;seen.add(id);assert.ok(placed.has(id)||id in worksRegisteredOnly,`${id} is neither placed nor registered`);}
  }
  for(const id of placed)assert.ok(seen.has(id),`${id} is in no pack`);
  for(const id of Object.keys(worksRegisteredOnly))assert.ok(!placed.has(id),`${id} is listed as waiting but the catalogue places it`);
});

test('a site uses only models of its region, and every anchor it names exists in the model',async()=>{
  for(const site of worksSites)for(const region of site.regions){
    const pack=packIds(region);
    for(const group of site.groups){
      for(const variant of group.main)assert.ok(pack.has(variant.model),`${region} lacks ${variant.model}`);
      const main=await anchorsOf(pack.get(group.main[0]!.model)!);
      if(group.ground==='land')assert.ok(main.rail_side,`${group.main[0]!.model} has no rail side`);else assert.ok(main.waterline&&group.water,`${group.main[0]!.model} has no waterline`);
      for(const variant of group.main)if(variant.stream){assert.ok(pack.has(variant.stream.race),`${region} lacks ${variant.stream.race}`);const mill=await anchorsOf(pack.get(variant.model)!),race=await anchorsOf(pack.get(variant.stream.race)!);assert.ok(mill.stream_in&&mill.stream_out&&race.stream_in&&race.stream_out,`${variant.model} and its race need stream_in and stream_out`);}
      for(const annex of group.annexes??[]){assert.ok(pack.has(annex.model),`${region} lacks ${annex.model}`);assert.ok((await anchorsOf(pack.get(annex.model)!)).rail_side,`${annex.model} has no rail side`);}
      for(const prop of group.props){
        assert.ok(pack.has(prop.model),`${region} lacks ${prop.model}`);
        if(prop.anchor)for(const variant of group.main)assert.ok((await anchorsOf(pack.get(variant.model)!))[prop.anchor],`${variant.model} has no ${prop.anchor}`);
        if(prop.afloat)assert.ok((await anchorsOf(pack.get(prop.model)!)).waterline,`${prop.model} has no waterline`);
      }
    }
  }
});

test('year and level choose the variant; the cement works waits for 1930',()=>{
  const sawmill=worksSiteFor('sawmill','norway',1900)!.groups[0]!.main;
  assert.equal(worksVariant(sawmill,1900,1).model,'norway-sawmill-1900-1');assert.equal(worksVariant(sawmill,1900,2).model,'norway-sawmill-1900-2');assert.equal(worksVariant(sawmill,1960,3).model,'norway-sawmill-1900-2');
  assert.equal(worksSiteFor('cement-works','rhine',1929),undefined);assert.equal(worksSiteFor('cement-works','rhine',1930)!.groups[0]!.main[0]!.model,'shared-cement-1930-1');
  assert.equal(worksSiteFor('sawmill','rhine',1900),undefined);assert.equal(worksSiteFor('sawmill',null,1900),undefined);assert.equal(worksSiteFor('oil-terminal','rhine',1900),undefined);
});

test('an industry runs exactly while its recipe can complete a cycle',()=>{
  const sawmill=industryDefinition('sawmill')!,forest=industryDefinition('forest')!;
  assert.deepEqual(workStatus(industry('sawmill',{lumber:14}),sawmill),{running:false,reason:'inputs',stored:14,capacity:500});
  assert.equal(workStatus(industry('sawmill',{timber:10}),sawmill).running,true);
  assert.equal(workStatus(industry('sawmill',{timber:10,lumber:495}),sawmill).reason,'storage');
  assert.equal(workStatus(industry('forest',{timber:480}),forest).running,true);assert.equal(workStatus(industry('forest',{timber:490}),forest).reason,'storage');
  assert.equal(workStatus(industry('forest',{timber:490}),forest,'active').running,true);assert.equal(workStatus(industry('forest',{}),forest,'stalled').running,false);
  assert.equal(workStatus(industry('unknown',{}),undefined).running,false);
});

test('piles grow in four layers and the signature changes only with a layer or a start or stop',()=>{
  assert.deepEqual([0,1,125,126,250,251,375,376,500,900].map(amount=>fillBucket(amount,500)),[0,.25,.25,.5,.5,.75,.75,1,1,1]);assert.equal(fillBucket(5,0),0);
  const recipe=industryDefinition('sawmill')!,at=(timber:number,lumber:number)=>{const item=industry('sawmill',{timber,lumber}),status=workStatus(item,recipe);return {item,status,signature:workSignature(item,status,['lumber','timber','full'])};};
  assert.equal(at(20,14).signature,at(100,120).signature);assert.notEqual(at(20,14).signature,at(20,130).signature);assert.notEqual(at(20,14).signature,at(5,14).signature);
  const {item,status}=at(200,14);assert.equal(workFill(item,status,'timber'),.5);assert.equal(workFill(item,status,'lumber'),.25);assert.equal(workFill(item,status,'total'),.5);assert.equal(workFill(item,status,'full'),1);assert.equal(workFill(item,status,'coal'),0);
});

test('a stopping works coasts to a halt without a jump and resumes where it stood',()=>{
  const clock={value:100},uniforms:WorkUniforms={rfWorkTime:clock,rfWorkMotion:{value:1},rfWorkGlow:{value:1}},instances=new WorkInstances(2,uniforms);
  instances.init(0,{running:true,phaseS:7});const before=instances.localTime(0);
  clock.value=110;assert.ok(Math.abs(instances.localTime(0)-before-10)<1e-4,'runs with the clock');
  instances.setRunning(0,false);const atStop=instances.localTime(0);assert.ok(Math.abs(atStop-before-10)<1e-4,'no jump at the stop');
  clock.value=110.5;const slowing=instances.localTime(0)-atStop;assert.ok(slowing>.4&&slowing<.5,'still moving, slower');
  clock.value=110+WORK_RAMP_S;const rest=instances.localTime(0);assert.ok(Math.abs(rest-atStop-WORK_RAMP_S/2)<1e-4);
  clock.value=500;assert.equal(instances.localTime(0),rest,'stands');
  instances.setRunning(0,true);assert.ok(Math.abs(instances.localTime(0)-rest)<1e-4,'no jump at the restart');
  clock.value=500+WORK_RAMP_S+3;assert.ok(Math.abs(instances.localTime(0)-rest-WORK_RAMP_S/2-3)<1e-3);
  // Local time never runs backwards, whatever the order of starts and stops.
  let last=instances.localTime(0);for(let step=0;step<400;step++){clock.value+=.13;if(step%37===0)instances.setRunning(0,step%2===0);const now=instances.localTime(0);assert.ok(now>=last-1e-4);last=now;}
  const writes=instances.writes;instances.setRunning(0,instances.isRunning(0));instances.setFill(0,1);instances.setState(0,0);assert.equal(instances.writes,writes,'an unchanged value is not written');
  instances.setFill(1,.5);instances.setState(1,1);assert.equal(instances.writes,writes+2);assert.equal(instances.a.getW(1),.5);
  clock.value+=WORK_STATE_S/2;instances.setState(1,0);assert.ok(Math.abs(instances.b.getX(1)-.5)<1e-6,'a state change starts from where the part is');
  assert.deepEqual(workLocalTime(3,10,true,10),{time:3,speed:0});assert.deepEqual(workLocalTime(3,10,false,10),{time:3,speed:1});
});

test('the motion hook patches the standard and the depth shader once and keeps the alpha test',()=>{
  const lit=patchWorkVertex(THREE.ShaderLib.standard.vertexShader,true),depth=patchWorkVertex(THREE.ShaderLib.depth.vertexShader,false),fragment=patchWorkFragment(THREE.ShaderLib.standard.fragmentShader);
  for(const [name,text] of [['lit',lit],['depth',depth]] as const){assert.ok(text.includes('rfWorkApply('),name);assert.ok(text.includes('vec3 rfLocal=rfWorkLocal();'),name);assert.ok(text.includes('vMapUv.x-=fract('),name);assert.equal(text.split('attribute vec4 _rf_anim;').length,2,name);}
  assert.ok(lit.includes('rfWorkApply(rfPosition,objectNormal,rfLocal);')&&lit.includes('transformed=rfPosition;')&&lit.includes('#define RF_WORK_LIT'));
  assert.ok(depth.includes('rfWorkApply(transformed,rfNormal,rfLocal);')&&!depth.includes('#define RF_WORK_LIT'));
  assert.equal(patchWorkVertex(lit,true),lit);assert.equal(patchWorkFragment(fragment),fragment);
  assert.ok(fragment.includes('totalEmissiveRadiance+=diffuseColor.rgb*(vRfWorkGlow*rfWorkGlow);')&&fragment.includes('#include <alphatest_fragment>'));
  // On a material that already carries another vertex hook (the town's construction sites), both stay.
  const site=THREE.ShaderLib.standard.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n{transformed.y+=0.0;/*site*/}').replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=objectNormal;/*site*/'),both=patchWorkVertex(site,true);
  assert.equal(both.split('/*site*/').length,3);assert.ok(both.indexOf('transformed=rfPosition;')<both.indexOf('{transformed.y+=0.0;/*site*/}'),'the works motion sets the vertex, the other hook then moves it');
  const plain=new THREE.BufferGeometry();plain.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0],3));assert.equal(hasWorkMotion(plain),false);
  for(const name of ['_rf_pivot','_rf_axis'])plain.setAttribute(name,new THREE.Float32BufferAttribute([0,0,0],3));for(const name of ['_rf_anim','_rf_slew'])plain.setAttribute(name,new THREE.Float32BufferAttribute([0,0,0,0],4));assert.equal(hasWorkMotion(plain),true);
});

// A plain at 6 m that falls into deep water west of x = 300.
const flat=new Heightfield(81,81,25,Float64Array.from({length:81*81},(_,i)=>Math.max(-6,Math.min(6,((i%81)*25-300)*.12))),0);
const flatAnchors:Record<string,WorksAnchors>={
  'shared-goods-shed-1900-1':{rail_side:[0,0,7.5],worker_1:[2.5,0,4.7]},'shared-harbour-quay-1900-1':{rail_side:[0,6,9.6],waterline:[0,3.6,0],crane_1:[0,6,-8.1],crane_2:[38,6,-8.1],berth_1:[0,3.6,-17.5],worker_1:[5,6,-4],worker_2:[-14,6,-6],worker_3:[34,6,-2]},
  'shared-harbour-crane-1900':{},'shared-yard-crane-1900':{},'shared-yard-porter':{},'shared-works-labourer':{},'shared-ship-coaster-1900':{waterline:[0,2.9,0]},'shared-fishing-boat-1900':{waterline:[0,.8,0]},
  'tyne-staith-1900-1':{rail_side:[-30,12.5,0],waterline:[0,6.5,0],berth_1:[0,6.5,-15],worker_1:[9,12.5,3.8],worker_2:[-22,12.5,-3.8]},'tyne-colliery-1900-1':{rail_side:[0,0,30],worker_1:[6,0,22],worker_2:[-8,0,22]},'shared-stockpile-bulk':{}
};
const flatWorld=(industries:Industry[],edges:unknown[]=[],nodes:unknown[]=[],obstacles:{x:number;z:number;radiusM:number}[]=[])=>({terrain:flat,region:'tyne' as const,year:1900,level:()=>1,anchors:(model:string)=>flatAnchors[model],obstacles,
  state:{industries,towns:[{id:'town:1',position:{x:1400,y:6,z:700}}],stations:[],railway:{nodes,edges,revision:1}} as unknown as GameState});

test('a site faces the railway, keeps clear of it and of houses, and stands on its ground',()=>{
  const mine=industry('coal-mine',{}),alone=planWorks(flatWorld([mine]));assert.deepEqual(alone,planWorks(flatWorld([mine])));
  assert.deepEqual(alone.drawn,[mine.id]);assert.deepEqual(alone.skipped,[]);
  const ground=alone.grounds[0]!,main=alone.instances.find(item=>item.role==='main')!;assert.equal(main.model,'tyne-colliery-1900-1');
  // Level ground: the floor lies on it, at the industry's own position. Nothing is raised.
  assert.equal(main.y,6);assert.equal(ground.y,6);assert.equal(ground.offsetM,0);assert.equal(ground.reliefM,0);assert.ok(ground.withinTolerance);
  // Without a railway the rail side looks toward the town, north-east of the mine.
  assert.ok(Math.abs(ground.yaw-Math.atan2(400,-300))<1e-9);assert.ok(ground.railTurn<1e-9);
  assert.equal(alone.instances.filter(item=>item.model==='shared-stockpile-bulk').length,2);assert.ok(alone.instances.filter(item=>item.role==='figure').length===2);
  assert.ok(coveredByWorks(alone,ground.x,ground.z)&&!coveredByWorks(alone,ground.x+90,ground.z));
  // A track straight through the site: the site moves aside and turns its rail side to it.
  const track={id:'edge:1',from:'node:1',to:'node:2',speedLimitMps:20,curve:{p0:{x:1000,y:6,z:600},p1:{x:1000,y:6,z:860},p2:{x:1000,y:6,z:1140},p3:{x:1000,y:6,z:1400}}};
  const railed=planWorks(flatWorld([mine],[track],[{id:'node:1',position:track.curve.p0},{id:'node:2',position:track.curve.p3}])),moved=railed.grounds[0]!;
  assert.ok(Math.abs(moved.x-1000)-moved.halfZ>=5.9,'site clear of the formation');assert.ok(Math.abs(Math.sin(moved.yaw))>.99&&Math.sign(Math.sin(moved.yaw))===Math.sign(1000-moved.x),'rail side toward the track');assert.ok(moved.railTurn<.2);
  const blocked=planWorks(flatWorld([mine],[],[],[{x:1000,z:1000,radiusM:9}])),shifted=blocked.grounds[0]!,local=turned(-shifted.yaw,1000-shifted.x,1000-shifted.z);
  assert.ok(Math.abs(local.x)>=shifted.halfX+9||Math.abs(local.z)>=shifted.halfZ+9,'site clear of the house');
});

test('a building is seated on its skirt: just below the highest ground, never above the reach of the lowest',()=>{
  assert.equal(seatHeight(10,10),10);assert.ok(Math.abs(seatHeight(10,10.4)-10.3)<1e-9);assert.ok(Math.abs(seatHeight(10,11.5)-(11.5-FLOOR_BURY_M))<1e-9);
  assert.equal(seatHeight(10,14),10+SKIRT_REACH_M,'beyond the skirt the low side wins');
  // A plane that falls 5 % toward +z of a model turned to face down the slope (+x).
  const plane=(x:number,_z:number)=>50-x*.05,yaw=Math.PI/2,fit=fitFootprint(plane,{x:200,z:300,yaw,halfX:12,halfZ:10},.08);
  assert.ok(Math.abs(fit.slopeZ-.05)<1e-9&&Math.abs(fit.slopeX)<1e-9);assert.ok(Math.abs(fit.top-fit.low-1)<1e-9);assert.ok(fit.ok&&fit.excessM===0&&fit.buriedM===0);
  assert.ok(fit.y<=fit.top&&fit.y>=fit.top-FLOOR_BURY_M&&fit.y<=fit.low+SKIRT_REACH_M);
  // The same ground under a model that takes 3 %: 2 % too steep over its 20 m of depth.
  const steep=fitFootprint(plane,{x:200,z:300,yaw,halfX:12,halfZ:10},.03);assert.ok(!steep.ok);assert.ok(Math.abs(steep.excessM-.4)<1e-9);
  // Across the slope it takes half: turned by a quarter the same ground is too steep for 8 %.
  const across=fitFootprint(plane,{x:200,z:300,yaw:0,halfX:12,halfZ:10},.08);assert.ok(Math.abs(across.slopeX+.05)<1e-9||Math.abs(across.slopeX-.05)<1e-9);assert.ok(Math.abs(across.excessM-.24)<1e-9&&across.ok,'24 cm over, within the slack');
  // A mine counts only the ground in front of its rock face.
  const face=fitFootprint((x,_z)=>x<200?50:50+(x-200)*.5,{x:200,z:300,yaw:-Math.PI/2,halfX:12,halfZ:10,fromZ:0},.03);assert.ok(face.ok&&face.top===50);
  const spots=siteCandidates(1000,2000);assert.deepEqual(spots[0],{x:1000,z:2000,distanceM:0});assert.ok(spots.every((spot,index)=>spot.distanceM<=SITE_RADIUS_M&&(index===0||spot.distanceM>=spots[index-1]!.distanceM)));assert.deepEqual(spots,siteCandidates(1000,2000));
});

// A valley side: level at 20 m west of x = 1000, rising at 12 % east of it.
const hillside=new Heightfield(81,81,25,Float64Array.from({length:81*81},(_,i)=>20+Math.max(0,(i%81)*25-1000)*.12),null);
test('on a slope the search finds ground the skirt can take, and every pile stands on the ground under it',()=>{
  const mine=industry('coal-mine',{},1100,1000),world={...flatWorld([mine]),terrain:hillside},plan=planWorks(world);assert.deepEqual(plan,planWorks(world));assert.deepEqual(plan.skipped,[]);
  const ground=plan.grounds[0]!,main=plan.instances.find(item=>item.role==='main')!,height=(x:number,z:number)=>hillside.sample(x,z).elevationM;
  // At the industry itself the footprint would span 6 m of height; the site moves to where it spans less than the skirt.
  assert.ok(fitFootprint(height,{x:1100,z:1000,yaw:ground.yaw,halfX:25,halfZ:27},.04).excessM>3);
  assert.ok(ground.withinTolerance&&ground.reliefM<=SKIRT_REACH_M+SITE_SLACK_M&&ground.buriedM<=SITE_SLACK_M,`relief ${ground.reliefM}`);assert.ok(ground.offsetM>0&&ground.offsetM<=SITE_RADIUS_M);
  // Never floating, never buried: the floor lies between the highest ground and the reach of the skirt above the lowest.
  let low=Infinity,top=-Infinity;for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){const at=turned(ground.yaw,i/4*ground.halfX,j/4*ground.halfZ),h=height(ground.x+at.x,ground.z+at.z);low=Math.min(low,h);top=Math.max(top,h);}
  assert.ok(main.y<=low+SKIRT_REACH_M+1e-9&&main.y>=top-FLOOR_BURY_M-SITE_SLACK_M-1e-9,`floor ${main.y} over ground ${low} to ${top}`);
  const piles=plan.instances.filter(item=>item.model==='shared-stockpile-bulk');assert.equal(piles.length,2);
  for(const item of plan.instances.filter(entry=>entry.role!=='main'))assert.equal(item.y,height(item.x,item.z),`${item.model} stands on the ground`);
  // Where nothing within reach is level enough, the site is still drawn, on the flattest ground there is, and says so.
  const slope=new Heightfield(81,81,25,Float64Array.from({length:81*81},(_,i)=>20+(i%81)*25*.12),null),steep=planWorks({...flatWorld([industry('coal-mine',{},1000,1000)]),terrain:slope}).grounds[0]!;
  assert.ok(!steep.withinTolerance&&steep.offsetM<=SITE_WIDE_RADIUS_M);
  // There the floor keeps to the uphill ground and a plinth carries the valley side.
  assert.ok(steep.plinthM>SKIRT_REACH_M&&steep.buriedM<=.5&&Math.abs(steep.plinthM-(steep.reliefM-.5))<1e-9);assert.equal(planWorks(flatWorld([industry('coal-mine',{})])).grounds[0]!.plinthM,0);
});

test('a harbour goes to the bank: quay front in the water, ship afloat, staith out over it',()=>{
  const port=industry('freight-port',{},520,1000),plan=planWorks(flatWorld([port]));assert.deepEqual(plan.skipped,[]);
  const quay=plan.instances.find(item=>item.model==='shared-harbour-quay-1900-1')!,ship=plan.instances.find(item=>item.model==='shared-ship-coaster-1900')!,staith=plan.instances.find(item=>item.model==='tyne-staith-1900-1')!,shed=plan.instances.find(item=>item.model==='shared-goods-shed-1900-1')!;
  assert.ok(quay&&ship&&staith&&shed);assert.ok(Math.abs(quay.y-(WATER_SURFACE_M-3.6))<1e-9&&Math.abs(ship.y-(WATER_SURFACE_M-2.9))<1e-9&&Math.abs(staith.y-(WATER_SURFACE_M-6.5))<1e-9);
  // Water lies west: the quay's own −z and the staith's own +x point there.
  assert.ok(Math.abs(Math.sin(quay.yaw)-1)<1e-6&&quay.x>300&&quay.x<310,'the origin lies 7 m behind the waterline');assert.ok(Math.abs(Math.cos(staith.yaw)+1)<1e-6&&staith.x<300);
  assert.ok(flat.sample(ship.x,ship.z).elevationM<-.6&&ship.waterside&&quay.waterside&&!shed.waterside);
  assert.equal(plan.instances.filter(item=>item.model==='shared-harbour-crane-1900').length,2);assert.ok(plan.instances.filter(item=>item.model==='shared-harbour-crane-1900').every(item=>Math.abs(item.y-(quay.y+6))<1e-9));
  assert.ok(Math.hypot(quay.x-staith.x,quay.z-staith.z)>80,'quay and staith do not share a berth');
  // The staith's deck stands above the land at its landward end: an approach trestle runs inland and down to the ground at 1 in 25.
  const approach=plan.approaches[0]!,first=approach.points[0]!,last=approach.points[approach.points.length-1]!,rail=turned(staith.yaw,-30,0);assert.equal(plan.approaches.length,1);
  assert.ok(Math.hypot(first.x-staith.x-rail.x,first.z-staith.z-rail.z)<1e-9&&Math.abs(first.y-(staith.y+12.5))<1e-9,'it starts at the rail side of the deck');assert.ok(last.aboveM<=.3&&last.x>first.x,'and ends on the ground, inland');
  for(let i=1;i<approach.points.length;i++){const a=approach.points[i-1]!,b=approach.points[i]!;assert.ok(b.y<=a.y&&a.y-b.y<=APPROACH_FALL*APPROACH_STEP_M+1e-9);assert.ok(Math.abs(b.aboveM-(b.y-flat.sample(b.x,b.z).elevationM))<1e-9&&b.aboveM>-1);assert.ok(coveredByWorks(plan,b.x,b.z));}
  assert.ok((approach.points.length-1)*APPROACH_STEP_M<=APPROACH_MAX_M);
  // Dry country: the land part is drawn, the water part is reported as skipped.
  const dry=planWorks({...flatWorld([industry('freight-port',{},1500,1000)]),terrain:new Heightfield(81,81,25,new Float64Array(81*81).fill(6),null)});
  assert.equal(dry.instances.some(item=>item.waterside),false);assert.equal(dry.skipped.length,2);assert.equal(dry.drawn.length,1);
  // A pond a ship could not turn in is no harbour.
  const pond=new Heightfield(81,81,25,Float64Array.from({length:81*81},(_,i)=>Math.hypot((i%81)*25-700,Math.floor(i/81)*25-1000)<45?-3:6),0);
  assert.equal(planWorks({...flatWorld([industry('freight-port',{},800,1000)]),terrain:pond}).instances.some(item=>item.waterside),false);
});

test('older stand-in buildings give way only where the catalogue draws the industry',()=>{
  const state={industries:[industry('steelworks',{},500,500),industry('oil-terminal',{},2000,2000)]} as unknown as GameState,drawn=[state.industries[0]!.id];
  const plot=(assetId:string,x:number,z:number,extra:object={})=>({id:'regional:rhine:9',assetId,x,z,townId:null as string|null,...extra});
  assert.equal(isLegacyIndustryPlot(plot('rhine-factory',500,500),state,drawn),true);assert.equal(isLegacyIndustryPlot(plot('rhine-crates',532,508),state,drawn),true);
  assert.equal(isLegacyIndustryPlot(plot('rhine-warehouse',2000,2000),state,drawn),false,'the oil terminal keeps its warehouse');assert.equal(isLegacyIndustryPlot(plot('rhine-warehouse',2000,2000),state),true);
  assert.equal(isLegacyIndustryPlot(plot('rhine-shop',505,505),state,drawn),false);assert.equal(isLegacyIndustryPlot({...plot('rhine-factory',500,500),townId:'town:2'},state,drawn),false);
  assert.equal(isLegacyIndustryPlot({...plot('rhine-barge',540,520),id:'barge:industry:steelworks'},state,drawn),false);
  assert.equal(isLegacyIndustryPlot({id:`building:${drawn[0]}:1`,assetId:'norway-timber-yard',x:0,z:0,townId:null,composition:'industry'},state,drawn),true);
  assert.equal(isLegacyIndustryPlot({id:'building:industry:other:1',assetId:'norway-timber-yard',x:0,z:0,townId:null,composition:'industry'},state,drawn),false);
});

// Anchors of the water mill, its race and the steam mill as the packs deliver them.
const millAnchors:Record<string,WorksAnchors>={
  'norway-sawmill-1900-1':{rail_side:[0,0,11.5],worker_1:[-9,0,6.2],worker_2:[4.6,0,7.4],stream_in:[8.75,2.72,-13.2],stream_out:[8.75,0,9.6]},'norway-mill-race-1900':{stream_in:[0,4.1,-9.1],stream_out:[0,2.72,8]},
  'norway-sawmill-1900-2':{rail_side:[0,0,14],worker_1:[-12.6,0,6.6],worker_2:[8,0,7.6]},'shared-lumber-stack':{},'shared-forestry-log-pile':{},'shared-works-labourer':{},'shared-yard-porter':{}
};
// A valley floor that falls gently west into a lake (x < 700) and a hillside that rises east of x = 1000.
const valley=new Heightfield(81,81,25,Float64Array.from({length:81*81},(_,i)=>{const x=(i%81)*25;return x<650?-4:x<700?-4+(x-650)*.56:x<=1000?24+(x-700)*.02:30+(x-1000)*.14;}),0);
const millWorld=(terrain:Heightfield,edges:unknown[]=[],nodes:unknown[]=[])=>({terrain,region:'norway' as const,year:1900,level:()=>1,anchors:(model:string)=>millAnchors[model],
  state:{industries:[industry('sawmill',{},1000,1000)],towns:[{id:'town:1',position:{x:800,y:26,z:1000}}],stations:[],railway:{nodes,edges,revision:1}} as unknown as GameState});

test('the mill race stands where the audit puts it and its flume meets the mill',async()=>{
  const pack=packIds('norway'),mill=await anchorsOf(pack.get('norway-sawmill-1900-1')!),race=await anchorsOf(pack.get('norway-mill-race-1900')!);
  for(const yaw of [0,.7,-2.1,Math.PI/2]){
    const origin={x:500,y:40,z:900,yaw},joint=millRaceJoint(origin,mill,race)!;
    assert.ok(joint.gapM<.02,`race origin ${joint.raceLocal} against the audit's ${MILL_RACE_AT}`);assert.equal(joint.race.yaw,yaw);assert.ok(Math.abs(joint.race.y-origin.y)<.02,'race and mill share a floor level');
    // The race's stream_out and the mill's stream_in are one point in the world.
    const world=(at:{x:number;y:number;z:number;yaw:number},local:readonly [number,number,number])=>{const offset=turned(at.yaw,local[0],local[2]);return [at.x+offset.x,at.y+local[1],at.z+offset.z];};
    const out=world(joint.race,race.stream_out!),into=world(origin,mill.stream_in!);assert.ok(Math.hypot(out[0]!-into[0]!,out[1]!-into[1]!,out[2]!-into[2]!)<1e-6);
    // The brook ends in the culvert mouth behind the pond and starts again at the end of the tailrace.
    const culvert=world(joint.race,race.stream_in!),outlet=world(origin,mill.stream_out!);
    assert.ok(Math.hypot(joint.culvert.x-culvert[0]!,joint.culvert.z-culvert[2]!)<1e-6&&Math.abs(joint.culvert.y-(joint.race.y+CULVERT_WATER_M))<1e-9&&Math.abs(culvert[1]!-joint.culvert.y)<.2);
    assert.ok(Math.hypot(joint.outlet.x-outlet[0]!,joint.outlet.z-outlet[2]!)<1e-6&&Math.abs(joint.outlet.y-(origin.y+TAILRACE_WATER_M))<1e-9);
  }
  assert.equal(millRaceJoint({x:0,y:0,z:0,yaw:0},{rail_side:[0,0,1]},race),null);
});

test('a brook runs downhill all the way: from its spring to the culvert, and from the tailrace to water or a pond',()=>{
  // A cone-shaped hollow: the ground falls toward (0, 0) at 10 %, with a lake inside 60 m and a house in the way to the north.
  const world:BrookWorld={ground:(x,z)=>Math.hypot(x,z)*.1,depth:(x,z)=>Math.hypot(x,z)<60?6-Math.hypot(x,z)*.1:-1,inside:(x,z)=>Math.abs(x)<900&&Math.abs(z)<900,blocked:(x,z)=>Math.hypot(x,z-150)<12};
  const culvert={x:200,y:20+BROOK_LIFT_M,z:0},head=deriveHeadwater(world,culvert)!;assert.deepEqual(head,deriveHeadwater(world,culvert));
  assert.deepEqual(head[head.length-1],{x:200,y:20+BROOK_LIFT_M,z:0});assert.ok(head.length*BROOK_LIMITS.stepM>=BROOK_LIMITS.minHeadM&&(head.length-1)*BROOK_LIMITS.stepM<=BROOK_LIMITS.maxHeadM);
  for(let i=1;i<head.length;i++){assert.ok(head[i]!.y<head[i-1]!.y,'headwater falls at every step');assert.ok(Math.abs(Math.hypot(head[i]!.x-head[i-1]!.x,head[i]!.z-head[i-1]!.z)-BROOK_LIMITS.stepM)<1e-6);assert.ok(Math.abs(head[i]!.y-world.ground(head[i]!.x,head[i]!.z)-BROOK_LIFT_M)<1e-9,'on the ground');}
  // A culvert 2 m above the ground: the brook leaves the ground 20 m up the hill and arrives in a launder.
  const high=deriveHeadwater(world,{x:200,y:22+BROOK_LIFT_M,z:0})!,aloft=high.filter(point=>point.raisedM);assert.ok(aloft.length>=4&&aloft.length*BROOK_LIMITS.stepM<=BROOK_LIMITS.maxLaunderM+BROOK_LIMITS.stepM);
  assert.ok(Math.abs(aloft[aloft.length-1]!.raisedM!-2)<1e-9&&aloft.every(point=>point.raisedM!<=BROOK_LIMITS.maxLaunderHeightM&&Math.abs(point.y-world.ground(point.x,point.z)-BROOK_LIFT_M-point.raisedM!)<1e-9));
  for(let i=1;i<high.length;i++)assert.ok(high[i]!.y<high[i-1]!.y,'the launder falls toward the mill too');assert.ok(high.findIndex(point=>point.raisedM)===high.length-aloft.length,'the launder is the last stretch');
  // Too high for trestles, ground above the arch, or no hill behind: no brook.
  assert.equal(deriveHeadwater(world,{x:200,y:20+BROOK_LIFT_M+BROOK_LIMITS.maxLaunderHeightM+.1,z:0}),null);assert.equal(deriveHeadwater(world,{x:200,y:19.5,z:0}),null);
  assert.equal(deriveHeadwater({...world,ground:()=>5},{x:200,y:5+BROOK_LIFT_M,z:0}),null);assert.equal(deriveHeadwater({...world,inside:(x,z)=>Math.hypot(x,z)<215},culvert),null,'a spring 15 m behind the mill is no brook');
  // Downstream from (200, 0): into the lake.
  const tail=deriveTailwater(world,{x:200,y:20.1,z:0},{x:-1,z:0})!;assert.equal(tail.end,'water');assert.equal(tail.pond,null);
  for(let i=1;i<tail.points.length;i++)assert.ok(tail.points[i]!.y<=tail.points[i-1]!.y,'tailwater never rises');
  const mouth=tail.points[tail.points.length-1]!;assert.ok(world.depth(mouth.x,mouth.z)>.15&&tail.points.slice(0,-1).every(point=>world.depth(point.x,point.z)<=.15));
  // From the north the house stands in the way: the brook stops short of it in a pond that lies level on its ground.
  const stopped=deriveTailwater(world,{x:0,y:30.1,z:300},{x:0,z:-1})!;assert.equal(stopped.end,'pond');assert.ok(stopped.pond&&stopped.points.every(point=>!world.blocked(point.x,point.z)));
  for(let k=0;k<16;k++){const x=stopped.pond!.x+Math.cos(k)*stopped.pond!.radiusM,z=stopped.pond!.z+Math.sin(k)*stopped.pond!.radiusM;assert.ok(!world.blocked(x,z)&&stopped.pond!.y-world.ground(x,z)<=BROOK_LIFT_M+POND_RIM_M+.02,'the rim stands no more than a hand over the ground');}
  const last=stopped.points[stopped.points.length-1]!;assert.ok(stopped.pond!.y===last.y&&stopped.pond!.x===last.x,'level with the brook that fills it');
  // On ground that lies flat the water comes to rest at once.
  const still=deriveTailwater({...world,ground:()=>5,depth:()=>-1},{x:0,y:5.1,z:0},{x:1,z:0})!;assert.equal(still.end,'pond');assert.ok(still.points.length<=2&&still.pond&&still.pond.y===5.1&&still.pond.radiusM===BROOK_LIMITS.pondRadiusM);
  assert.equal(deriveTailwater(world,{x:0,y:15.1,z:150},{x:0,z:-1}),null,'no tailrace inside a house');
});

test('the water mill is built only where a brook reaches it; without water the steam mill stands there',()=>{
  const world=millWorld(valley),plan=planWorks(world);assert.deepEqual(plan,planWorks(world));assert.deepEqual(plan.skipped,[]);
  const height=(x:number,z:number)=>valley.sample(x,z).elevationM,mill=plan.instances.find(item=>item.model==='norway-sawmill-1900-1')!,race=plan.instances.find(item=>item.model==='norway-mill-race-1900')!,brook=plan.brooks[0]!;
  assert.ok(mill&&race&&brook&&!plan.instances.some(item=>item.model==='norway-sawmill-1900-2'));assert.equal(plan.brooks.length,1);
  const joint=millRaceJoint(mill,millAnchors[mill.model]!,millAnchors[race.model]!)!;assert.deepEqual({x:race.x,y:race.y,z:race.z,yaw:race.yaw},joint.race);assert.equal(race.role,'main');
  const ground=plan.grounds.find(item=>item.model===mill.model)!;assert.ok(ground.withinTolerance&&ground.offsetM<=SITE_RADIUS_M&&ground.buriedM<=.3);
  // The hill lies behind the mill, the rail side looks down the valley.
  const back=turned(mill.yaw,0,-40),front=turned(mill.yaw,0,40);assert.ok(height(mill.x+back.x,mill.z+back.z)>mill.y+2&&height(mill.x+front.x,mill.z+front.z)<mill.y);
  // Headwater: spring uphill, monotonic fall, last point in the culvert of the race at its water level.
  const {head,tail}=brook,culvert=head[head.length-1]!;assert.ok(Math.hypot(culvert.x-joint.culvert.x,culvert.z-joint.culvert.z)<1e-9&&Math.abs(culvert.y-joint.culvert.y)<1e-9);
  assert.ok(head[0]!.y-culvert.y>=BROOK_LIMITS.minRiseM);for(let i=1;i<head.length;i++)assert.ok(head[i]!.y<head[i-1]!.y);
  for(const point of head)assert.ok(Math.abs(point.y-height(point.x,point.z)-BROOK_LIFT_M-(point.raisedM??0))<1e-9,'water lies on the ground or in the launder');
  assert.ok(head.filter(point=>point.raisedM).length*BROOK_LIMITS.stepM<=BROOK_LIMITS.maxLaunderM+BROOK_LIMITS.stepM);
  // Tailwater: from the tailrace of the mill down the valley into the lake.
  assert.ok(Math.hypot(tail[0]!.x-joint.outlet.x,tail[0]!.z-joint.outlet.z)<1e-9&&Math.abs(tail[0]!.y-(mill.y+TAILRACE_WATER_M))<1e-9);assert.ok(tail[0]!.y<culvert.y-3,'the wheel has its head of water');
  for(let i=1;i<tail.length;i++){assert.ok(tail[i]!.y<=tail[i-1]!.y);if(i<tail.length-1)assert.ok(tail[i]!.y>=height(tail[i]!.x,tail[i]!.z)+BROOK_LIFT_M-1e-9,'never under the ground');}
  assert.equal(brook.end,'water');const mouth=tail[tail.length-1]!;assert.ok(height(mouth.x,mouth.z)<0);
  // The course is ground the towns, trees and piles leave free; the log pile no longer lies in the tailrace.
  for(const point of [...head,...tail].filter((_,index)=>index%2===0))assert.ok(coveredByWorks(plan,point.x,point.z));
  for(const item of plan.instances.filter(entry=>entry.role==='prop'))for(const point of tail)assert.ok(Math.hypot(item.x-point.x,item.z-point.z)>3.5,`${item.model} stands in the tailrace`);
  assert.equal(plan.instances.filter(item=>item.model==='shared-forestry-log-pile').length,1);assert.equal(plan.instances.filter(item=>item.model==='shared-lumber-stack').length,3);
  // A railway across the valley floor: the brook has no culvert to pass under it, so it ends in a pond short of the clearance.
  const track={id:'edge:1',from:'node:1',to:'node:2',speedLimitMps:20,curve:{p0:{x:880,y:27,z:400},p1:{x:880,y:27,z:800},p2:{x:880,y:27,z:1200},p3:{x:880,y:27,z:1600}}};
  const railed=planWorks(millWorld(valley,[track],[{id:'node:1',position:track.curve.p0},{id:'node:2',position:track.curve.p3}])),dammed=railed.brooks[0]!;
  assert.ok(dammed&&dammed.end==='pond'&&dammed.pond);for(const point of [...dammed.head,...dammed.tail])assert.ok(Math.abs(point.x-880)>TRACK_CLEARANCE_M+1,'no water inside the clearance of the track');
  assert.ok(Math.abs(dammed.pond!.x-880)-dammed.pond!.radiusM>TRACK_CLEARANCE_M);assert.ok(dammed.tail.every(point=>point.x>880));
  // Level country has no brook: the steam mill is built instead, at level 1, and no race.
  const dry=planWorks(millWorld(new Heightfield(81,81,25,new Float64Array(81*81).fill(12),null)));
  assert.deepEqual(dry.brooks,[]);assert.ok(dry.instances.some(item=>item.model==='norway-sawmill-1900-2')&&!dry.instances.some(item=>item.model==='norway-sawmill-1900-1'||item.model==='norway-mill-race-1900'));
  assert.equal(dry.instances.filter(item=>item.model==='shared-forestry-log-pile').length,1);assert.deepEqual(dry.skipped,[]);
});

test('the worn ground and the brook follow the terrain: no table, no raised edge, water never under the ground',()=>{
  const plan=planWorks(millWorld(valley)),height=(x:number,z:number)=>valley.sample(Math.max(0,Math.min(valley.widthM,x)),Math.max(0,Math.min(valley.depthM,z))).elevationM;
  const uniforms:WorkUniforms={rfWorkTime:{value:0},rfWorkMotion:{value:1},rfWorkGlow:{value:1}},shared={uniforms:{rfSunColor:{value:new THREE.Color(1,1,1)},rfSunDirection:{value:new THREE.Vector3(0,1,0)}}} as unknown as RealismShared;
  const {decal,water}=buildWorksGround(plan.grounds,plan.brooks,valley,{ground:'#6f7f45',soil:'#6b6150'},shared,uniforms);assert.ok(decal&&water);
  // Every vertex of the decal lies a hand above the ground under it, wherever the ground goes; its rim is transparent.
  const position=decal.geometry.getAttribute('position'),colour=decal.geometry.getAttribute('color');let lowest=Infinity,highest=-Infinity,opaque=0;
  for(let i=0;i<position.count;i++){const lift=position.getY(i)-height(position.getX(i),position.getZ(i));assert.ok(Math.abs(lift-.09)<1e-4,`decal vertex ${lift} m over the ground`);lowest=Math.min(lowest,position.getY(i));highest=Math.max(highest,position.getY(i));if(colour.getW(i)>.5)opaque++;assert.ok(colour.getW(i)>=0&&colour.getW(i)<=1);}
  assert.ok(highest-lowest>3,'the decal climbs the hill with the brook; a levelled yard would not');assert.ok(opaque>50&&opaque<position.count);
  assert.ok((decal.material as THREE.Material).transparent&&!(decal.material as THREE.Material).depthWrite&&!decal.castShadow);
  // Water: on the ground it lies its lift above it, in the launder above that, and nowhere below.
  const wet=water.geometry.getAttribute('position'),flow=water.geometry.getAttribute('aFlow');let timber=0,pond=0;
  for(let i=0;i<wet.count;i++){for(const value of [wet.getX(i),wet.getY(i),wet.getZ(i),flow.getX(i),flow.getY(i),flow.getW(i)])assert.ok(Number.isFinite(value));if(flow.getZ(i)===1)timber++;else if(flow.getZ(i)===2)pond++;}
  const brook=plan.brooks[0]!,raised=brook.head.filter(point=>point.raisedM).length;assert.equal(timber>0,raised>0,'timber only where the water crosses air');assert.equal(pond>0,brook.pond!==null);
  for(const point of [...brook.head,...brook.tail.slice(1,-1)])assert.ok(point.y>=height(point.x,point.z)+BROOK_LIFT_M-1e-9);
  for(const along of [0,7,40,133,290])assert.ok(brookWidth(along)>=1.3&&brookWidth(along)<=2.3);
  const triangles=(decal.geometry.getIndex()!.count+water.geometry.getIndex()!.count)/3;assert.ok(triangles<12_000,`${triangles} triangles for ground and brook`);
  // Without a brook there is no water mesh, and without sites nothing at all.
  const dry=buildWorksGround(plan.grounds,[],valley,{ground:'#6f7f45',soil:'#6b6150'},shared,uniforms);assert.ok(dry.decal&&dry.water===null);assert.deepEqual(buildWorksGround([],[],valley,{ground:'#6f7f45',soil:'#6b6150'},shared,uniforms),{decal:null,water:null});
  for(const mesh of [decal,water,dry.decal]){mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();}
});

test('every industry with a model finds its ground in the three shipped regions',async()=>{
  const expected:Record<WorksRegion,string[]>={norway:['forest','sawmill'],rhine:['brickworks','coal-terminal','freight-port','iron-mine','steelworks'],tyne:['brickworks','coal-mine','freight-port','steelworks']};
  for(const region of regions){
    const campaign=region==='norway'?norway:europeCampaigns[region],content=campaignContentRegistry.resolve({campaignId:campaign.id,campaignVersion:campaign.version,world:campaign.world}),terrain=content.worldGenerator.generate(campaign.world);
    const state=region==='norway'?createNorwayPreviewState(terrain,campaign):addRegionalIndustries(createInitialState(campaign),terrain),pack=packIds(region),anchors=new Map<string,WorksAnchors>();
    for(const id of worksModels())if(pack.has(id))anchors.set(id,await anchorsOf(pack.get(id)!));
    // As FjordRenderer does it: every plot of the town plan, reserve plots for later growth included, and the fixtures.
    const town=townPlotPlan(terrain,state),plots=[...town.towns.flatMap(item=>item.slots.map(slot=>({id:`plot:${slot.townId}:${slot.slot}`,assetId:slot.initialAssetId??'reserve',townId:slot.townId as string|null,composition:slot.composition,x:slot.x,z:slot.z,footprintRadiusM:Math.max(slot.footprintRadiusM,10.5),scale:1}))),...town.fixtures.map(item=>({id:item.id,assetId:item.assetId,townId:item.townId,composition:item.composition,x:item.x,z:item.z,footprintRadiusM:item.footprintRadiusM,scale:item.scale}))];
    const obstacles=plots.filter(plot=>!isLegacyIndustryPlot(plot,state)).map(plot=>({x:plot.x,z:plot.z,radiusM:plot.footprintRadiusM*plot.scale}));
    assert.ok(plots.some(plot=>plot.assetId==='reserve'),`${region} plan has reserve plots`);assert.ok(plots.some(plot=>isLegacyIndustryPlot(plot,state)),`${region} plan has industry stand-ins`);
    const plan=planWorks({terrain,state,region,year:currentYear(state),level:()=>1,anchors:model=>anchors.get(model),obstacles});
    assert.deepEqual(plan.drawn.map(id=>state.industries.find(item=>item.id===id)!.definitionId).sort(),expected[region],region);assert.deepEqual(plan.skipped,[],region);
    // Presentation may move a site up to 160 m from its industry, and up to 320 m where nothing nearer is level enough.
    const height=(x:number,z:number)=>terrain.sample(x,z).elevationM,unlevel:string[]=[];
    for(const ground of plan.grounds){
      const definitionId=state.industries.find(item=>item.id===ground.siteId)!.definitionId;
      assert.ok(ground.offsetM<=(ground.model==='shared-steel-rolling-mill-1900'?SITE_WIDE_RADIUS_M+160:SITE_WIDE_RADIUS_M),`${region} ${ground.model} stays at its industry`);
      for(const plot of obstacles){const local=turned(-ground.yaw,plot.x-ground.x,plot.z-ground.z);assert.ok(Math.abs(local.x)>=ground.halfX+plot.radiusM||Math.abs(local.z)>=ground.halfZ+plot.radiusM,`${region} ${ground.model} on a house`);}
      // The skirt reaches the lowest ground under every building: nothing floats.
      let low=Infinity;for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){const at=turned(ground.yaw,i/4*ground.halfX,j/4*ground.halfZ);low=Math.min(low,height(ground.x+at.x,ground.z+at.z));}
      assert.ok(ground.y<=low+SKIRT_REACH_M+.1||ground.plinthM>0||ground.model.includes('mine')||ground.model.includes('quarry'),`${region} ${ground.model} floats ${ground.y-low} m over its lowest ground`);
      assert.ok(ground.buriedM<=.5+1e-9,`${region} ${ground.model} is buried ${ground.buriedM} m`);assert.equal(ground.plinthM>0,!ground.withinTolerance);
      if(ground.withinTolerance)assert.ok(ground.buriedM<=SITE_SLACK_M+1e-9&&ground.offsetM<=SITE_RADIUS_M+(ground.model==='shared-steel-rolling-mill-1900'?160:0)||ground.offsetM>SITE_RADIUS_M,`${region} ${ground.model}`);else unlevel.push(`${definitionId}:${ground.model}`);
    }
    // Known limit: the Rhine steelworks has no ground within 320 m that a 59 m furnace can stand on; the Tyne rolling mill steps down beside its furnace.
    assert.deepEqual(unlevel.sort(),region==='rhine'?['steelworks:shared-steel-rolling-mill-1900','steelworks:shared-steelworks-1900-1']:region==='tyne'?['steelworks:shared-steel-rolling-mill-1900']:[],region);
    // Piles, cranes and men on open ground stand on it.
    for(const item of plan.instances)if(item.role==='prop'&&!item.waterside)assert.equal(item.y,height(item.x,item.z),`${region} ${item.model} stands on the ground`);
    if(region==='norway'){
      // The Sundvik sawmill is a water mill with its race, fed by a brook from the hill behind it.
      const mill=plan.instances.find(item=>item.model==='norway-sawmill-1900-1')!,race=plan.instances.find(item=>item.model==='norway-mill-race-1900')!,brook=plan.brooks[0]!;assert.ok(mill&&race&&brook,'water mill, race and brook');
      const joint=millRaceJoint(mill,anchors.get(mill.model)!,anchors.get(race.model)!)!,culvert=brook.head[brook.head.length-1]!;assert.ok(joint.gapM<.02&&Math.hypot(race.x-joint.race.x,race.z-joint.race.z)<1e-9);
      assert.ok(Math.hypot(culvert.x-joint.culvert.x,culvert.y-joint.culvert.y,culvert.z-joint.culvert.z)<1e-9,'the brook ends in the culvert');
      for(let i=1;i<brook.head.length;i++)assert.ok(brook.head[i]!.y<brook.head[i-1]!.y);for(let i=1;i<brook.tail.length;i++)assert.ok(brook.tail[i]!.y<=brook.tail[i-1]!.y);
      for(const point of [...brook.head,...brook.tail.slice(1)])assert.ok(point.y-height(point.x,point.z)-(point.raisedM??0)>=BROOK_LIFT_M-1e-9&&point.y-height(point.x,point.z)-(point.raisedM??0)<=BROOK_LIFT_M+1e-9,'the water lies on the ground');
      assert.ok(brook.end==='water'||brook.pond,'the tailwater ends in water or a pond');
      const rails=[...compileGraph(structuredClone(state.railway) as GameState['railway']).values()].flatMap(track=>track.samples.map(sample=>sample.position));
      for(const point of [...brook.head,...brook.tail])assert.ok(rails.every(rail=>Math.hypot(rail.x-point.x,rail.z-point.z)>TRACK_CLEARANCE_M),'the brook keeps out of the clearance of the line');
    }else assert.deepEqual(plan.brooks,[]);
    for(const item of plan.instances){
      const sample=terrain.sample(item.x,item.z);
      if(item.model.includes('ship')||item.model.includes('boat'))assert.ok(sample.waterLevelM!==null&&sample.elevationM<sample.waterLevelM-.4,`${region} ${item.model} lies aground`);
      else if(!item.waterside)assert.ok(sample.elevationM>(sample.waterLevelM??-1e6),`${region} ${item.model} stands in water`);
    }
    if(region==='norway')assert.equal(plan.instances.filter(item=>item.scenery).length,3,'two fishing boats and a coaster off Sundvik');
    if(region==='tyne')assert.ok(plan.instances.some(item=>item.model==='tyne-staith-1900-1')&&plan.instances.some(item=>item.model==='shared-ship-coaster-1900'));
  }
});
