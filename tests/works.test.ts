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
import {coveredByWorks,isLegacyIndustryPlot,planWorks,yardLevel,WATER_SURFACE_M,type WorksAnchors} from '../src/rendering/works/works-placement.js';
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
    for(const [id,path] of packIds(region)){if(!path.includes('/works/'))continue;seen.add(id);assert.ok(placed.has(id)||id in worksRegisteredOnly,`${id} is neither placed nor registered`);}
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
      assert.ok(group.yardM===undefined||group.yardM[0]>=group.halfM[0]&&group.yardM[1]>=group.halfM[1],`${group.main[0]!.model} is larger than its yard`);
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

test('a yard faces the railway, keeps clear of it and of houses, and stands on its ground',()=>{
  const mine=industry('coal-mine',{}),alone=planWorks(flatWorld([mine]));assert.deepEqual(alone,planWorks(flatWorld([mine])));
  assert.deepEqual(alone.drawn,[mine.id]);assert.deepEqual(alone.skipped,[]);
  const yard=alone.yards[0]!,main=alone.instances.find(item=>item.role==='main')!;assert.equal(main.model,'tyne-colliery-1900-1');assert.ok(Math.abs(yard.y-6.12)<1e-9&&main.y===yard.y);
  // Without a railway the rail side looks toward the town, north-east of the mine.
  assert.ok(Math.abs(yard.yaw-Math.atan2(400,-300))<1e-9);
  assert.equal(alone.instances.filter(item=>item.model==='shared-stockpile-bulk').length,2);assert.ok(alone.instances.filter(item=>item.role==='figure').length===2);
  assert.ok(coveredByWorks(alone,yard.x,yard.z)&&!coveredByWorks(alone,yard.x+90,yard.z));
  // A track straight through the site: the yard moves aside and turns its rail side to it.
  const track={id:'edge:1',from:'node:1',to:'node:2',speedLimitMps:20,curve:{p0:{x:1000,y:6,z:600},p1:{x:1000,y:6,z:860},p2:{x:1000,y:6,z:1140},p3:{x:1000,y:6,z:1400}}};
  const railed=planWorks(flatWorld([mine],[track],[{id:'node:1',position:track.curve.p0},{id:'node:2',position:track.curve.p3}])),moved=railed.yards[0]!;
  assert.ok(Math.abs(moved.x-1000)-moved.halfZ>=5.9,'yard clear of the formation');assert.ok(Math.abs(Math.sin(moved.yaw))>.99&&Math.sign(Math.sin(moved.yaw))===Math.sign(1000-moved.x),'rail side toward the track');
  const blocked=planWorks(flatWorld([mine],[],[],[{x:1000,z:1000,radiusM:9}])),shifted=blocked.yards[0]!,local={x:(1000-shifted.x)*Math.cos(-shifted.yaw)+(1000-shifted.z)*Math.sin(-shifted.yaw),z:-(1000-shifted.x)*Math.sin(-shifted.yaw)+(1000-shifted.z)*Math.cos(-shifted.yaw)};
  assert.ok(Math.abs(local.x)>=shifted.halfX+9||Math.abs(local.z)>=shifted.halfZ+9,'yard clear of the house');
  assert.equal(yardLevel(10,12),12.12);assert.equal(yardLevel(10,20),10+3+3.5+.12);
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
    for(const yard of plan.yards){
      const origin=state.industries.find(item=>item.id===yard.siteId)!.position;assert.ok(Math.hypot(yard.x-origin.x,yard.z-origin.z)<=160,`${region} yard stays at its industry`);
      for(const plot of obstacles){const dx=plot.x-yard.x,dz=plot.z-yard.z,lx=dx*Math.cos(-yard.yaw)+dz*Math.sin(-yard.yaw),lz=-dx*Math.sin(-yard.yaw)+dz*Math.cos(-yard.yaw);assert.ok(Math.abs(lx)>=yard.halfX+plot.radiusM||Math.abs(lz)>=yard.halfZ+plot.radiusM,`${region} yard on a house`);}
    }
    for(const item of plan.instances){
      const sample=terrain.sample(item.x,item.z);
      if(item.model.includes('ship')||item.model.includes('boat'))assert.ok(sample.waterLevelM!==null&&sample.elevationM<sample.waterLevelM-.4,`${region} ${item.model} lies aground`);
      else if(!item.waterside)assert.ok(sample.elevationM>(sample.waterLevelM??-1e6),`${region} ${item.model} stands in water`);
    }
    if(region==='norway')assert.equal(plan.instances.filter(item=>item.scenery).length,3,'two fishing boats and a coaster off Sundvik');
    if(region==='tyne')assert.ok(plan.instances.some(item=>item.model==='tyne-staith-1900-1')&&plan.instances.some(item=>item.model==='shared-ship-coaster-1900'));
  }
});
