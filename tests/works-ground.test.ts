import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import {loadGlbGeometry} from './glb-geometry.js';
import type {GameState,Id} from '../src/domain/model.js';
import {createInitialState} from '../src/content/norway.js';
import {europeCampaigns} from '../src/content/europe.js';
import {addRegionalIndustries} from '../src/content/industries.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {currentYear} from '../src/simulation/calendar.js';
import {Heightfield} from '../src/world/terrain.js';
import {EngineeredTerrain} from '../src/world/engineered-terrain.js';
import {turned} from '../src/world/works-siting.js';
import {BENCH_BALANCE,BENCH_LEVEL_MARGIN_M,BENCH_REACH_M,BENCH_SHARED_LEVEL_M,benchElevation,gradeWorksGrounds,planWorksBenches,worksBenchOperation,worksBenchSpecs,type WorksBenchOperation} from '../src/world/works-ground.js';
import {townPlotPlan} from '../src/rendering/town/plots.js';
import {worksModels} from '../src/rendering/works/works-catalogue.js';
import {isLegacyIndustryPlot,planWorks,type WorksAnchors} from '../src/rendering/works/works-placement.js';
import {validateState} from '../src/persistence/save.js';

const industryId='industry:7' as Id<'industry'>;
// A hillside that rises east at 13 %, as the valley side of the Rhine does.
const slope=new Heightfield(81,81,25,Float64Array.from({length:81*81},(_,i)=>100+(i%81)*25*.13),null);
const balanced=(operation:WorksBenchOperation)=>Math.abs(operation.cutM3-operation.fillM3)<=Math.max(40,BENCH_BALANCE*Math.max(operation.cutM3,operation.fillM3));

test('a bench is level, with a cutting at 1:1 above it and an embankment at 1:1.5 below, and leaves the rest alone',()=>{
  const bench=worksBenchOperation(slope,industryId,1,{x:1000,z:1000,yaw:Math.PI/2,halfX:31,halfZ:23});assert.deepEqual(bench,worksBenchOperation(slope,industryId,1,{x:1000,z:1000,yaw:Math.PI/2,halfX:31,halfZ:23}));
  assert.equal(bench.kind,'works-bench');assert.equal(bench.id,`terrain:1:${industryId}:0`);assert.equal(bench.center.y,bench.targetElevationM);
  // Cut and fill balance, and the floor lies near the height of the middle of the footprint.
  assert.ok(balanced(bench),`cut ${bench.cutM3} fill ${bench.fillM3}`);assert.ok(bench.cutM3>2000&&Math.abs(bench.targetElevationM-230)<1.2);
  const target=bench.targetElevationM,level=23+BENCH_LEVEL_MARGIN_M;
  // Local z of the bench runs along world x here: uphill is +x.
  for(const [x,z] of [[1000,1000],[1023,1031],[977,969],[1000+level,1000]] as const)assert.equal(benchElevation(bench,x,z,slope.sample(x,z).elevationM),target);
  // 5 m outside on the hill side the ground may stand 5 m over the floor; it stands lower, so it stays natural or is cut to that.
  const up=1000+level+5,natural=slope.sample(up,1000).elevationM,cut=benchElevation(bench,up,1000,natural);assert.ok(cut<=target+5+1e-9&&cut<=natural);
  // 6 m outside on the valley side the embankment has fallen 4 m.
  const down=1000-level-6,filled=benchElevation(bench,down,1000,slope.sample(down,1000).elevationM);assert.ok(Math.abs(filled-(target-4))<1e-9,'1:1.5');
  // Far enough out nothing changes, and inside the band natural ground is kept.
  assert.equal(benchElevation(bench,1000-level-BENCH_REACH_M,1000,50),50);assert.equal(benchElevation(bench,1000-level-12,1000,target-3),target-3);
  for(const point of [[bench.bounds.minX,1000],[bench.bounds.maxX,1000],[1000,bench.bounds.minZ],[1000,bench.bounds.maxZ]] as const){const height=slope.sample(point[0],point[1]).elevationM;assert.equal(benchElevation(bench,point[0],point[1],height),height,'natural at the bounds');}
});

test('the engineered terrain carries the bench: level under the works, closed at its border, base heights untouched',()=>{
  const bench=worksBenchOperation(slope,industryId,1,{x:1000,z:1000,yaw:.6,halfX:31,halfZ:23}),before=slope.sample(1000,1000).elevationM;
  const terrain=new EngineeredTerrain(slope,{revision:1,patchGeneratorVersion:1,operations:[bench]});
  assert.equal(slope.sample(1000,1000).elevationM,before,'the base terrain keeps its heights');assert.equal(terrain.base,slope);
  // Under the whole footprint, at every heading, the surface is the floor to a millimetre.
  for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++){const at=turned(bench.orientationRad,i/8*31,j/8*23),height=terrain.sample(1000+at.x,1000+at.z).elevationM;assert.ok(Math.abs(height-bench.targetElevationM)<.001,`floor ${height} at ${i},${j}`);}
  // Outside what the bench can reach the surface is the natural one, so the patch closes without a step.
  for(const [x,z] of [[bench.bounds.minX-1,1000],[bench.bounds.maxX+1,1000],[1000,bench.bounds.minZ-1],[1000,bench.bounds.maxZ+1],[400,400]] as const)assert.equal(terrain.sample(x,z).elevationM,slope.sample(x,z).elevationM);
  // No wall anywhere: along lines through the bench the surface never jumps more than a cutting face allows between two samples.
  for(const z of [960,1000,1040]){let previous=terrain.sample(820,z).elevationM;for(let x=821;x<=1180;x++){const height=terrain.sample(x,z).elevationM;assert.ok(Math.abs(height-previous)<=1.2,`step of ${height-previous} m at ${x},${z}`);previous=height;}}
  // The plane the planner reads agrees with the surface.
  const plane=terrain.planeAt(1003,998);assert.ok(Math.abs(plane.dx*1003+plane.dz*998+plane.constant-terrain.sample(1003,998).elevationM)<.001&&Math.hypot(plane.dx,plane.dz)<1e-6);
  // Under water nothing is graded.
  const lake=new Heightfield(81,81,25,Float64Array.from({length:81*81},(_,i)=>(i%81)*25<1000?-3:5+((i%81)*25-1000)*.1),0),shore=new EngineeredTerrain(lake,{revision:1,patchGeneratorVersion:1,operations:[worksBenchOperation(lake,industryId,1,{x:1060,z:1000,yaw:0,halfX:24,halfZ:17.5})]});
  assert.equal(shore.sample(990,1000).elevationM,lake.sample(990,1000).elevationM);
});

const packAnchors=async(region:string)=>{
  const pack=new Map((JSON.parse(readFileSync(`assets/runtime/packs/${region}.json`,'utf8')) as {assets:{id:string;lods:{path:string}[]}[]}).assets.map(asset=>[asset.id,asset.lods[0]!.path])),anchors=new Map<string,WorksAnchors>();
  for(const id of worksModels())if(pack.has(id)){const {scene}=await loadGlbGeometry(`assets/runtime${pack.get(id)}`),found:Record<string,[number,number,number]>={};scene.updateMatrixWorld(true);scene.traverse(object=>{if(!(object instanceof THREE.Mesh)&&object.children.length===0&&object.name){const point=object.getWorldPosition(new THREE.Vector3());found[object.name]=[point.x,point.y,point.z];}});anchors.set(id,found);}
  return anchors;
};

test('a new Rhine or Tyne company gets its works grounds graded with the world: balanced, clear of the towns, free, and saved',async()=>{
  for(const region of ['rhine','tyne'] as const){
    const campaign=europeCampaigns[region],content=campaignContentRegistry.resolve({campaignId:campaign.id,campaignVersion:campaign.version,world:campaign.world}),base=content.worldGenerator.generate(campaign.world);
    const fresh=createInitialState(campaign),cash=fresh.company.cash,state=addRegionalIndustries(fresh,base),benches=state.operations.terrain.operations.filter((operation):operation is WorksBenchOperation=>operation.kind==='works-bench');
    // The same world twice gives the same benches; grading again changes nothing.
    assert.deepEqual(addRegionalIndustries(createInitialState(campaign),base).operations.terrain,state.operations.terrain);const again=structuredClone(state);gradeWorksGrounds(again,base);assert.deepEqual(again,state);
    const kinds=benches.map(bench=>`${state.industries.find(industry=>industry.id===bench.industryId)!.definitionId}:${bench.part}`).sort();
    assert.deepEqual(kinds,region==='rhine'?['brickworks:0','steelworks:0','steelworks:1']:['coal-mine:0','steelworks:0','steelworks:1'],region);
    // Free: no ledger line, no cash moved. Valid as a save.
    assert.equal(state.company.cash,cash);assert.deepEqual(state.company.ledger,[]);assert.equal(state.operations.terrain.revision,1);assert.ok(benches.every(bench=>bench.sequence===1));validateState(structuredClone(state));
    const terrain=new EngineeredTerrain(base,state.operations.terrain),plan=townPlotPlan(base,state),plots=[...plan.towns.flatMap(town=>town.slots),...plan.fixtures.filter(fixture=>!isLegacyIndustryPlot({...fixture,composition:fixture.composition},state))];
    assert.deepEqual(townPlotPlan(terrain,state),plan,'the town plan is the same on the graded ground');
    const bySite=new Map<string,WorksBenchOperation[]>();for(const bench of benches)bySite.set(bench.industryId,[...(bySite.get(bench.industryId)??[]),bench]);
    for(const [id,site] of bySite){
      // Cut and fill balance over the site (benches that share a level balance together).
      const cut=site.reduce((sum,bench)=>sum+bench.cutM3,0),fill=site.reduce((sum,bench)=>sum+bench.fillM3,0),industry=state.industries.find(item=>item.id===id)!;
      assert.ok(Math.abs(cut-fill)<=Math.max(80,.12*Math.max(cut,fill)),`${region} ${industry.definitionId}: cut ${cut} fill ${fill}`);
      const levels=site.map(bench=>bench.targetElevationM);if(site.length>1)assert.ok(levels[0]===levels[1]||Math.abs(levels[0]!-levels[1]!)>=BENCH_SHARED_LEVEL_M);
      for(const bench of site){
        const spec=worksBenchSpecs[industry.definitionId]!.parts[bench.part]!;assert.deepEqual([bench.halfXM,bench.halfZM],[...spec.halfM]);assert.ok(Math.hypot(bench.center.x-industry.position.x,bench.center.z-industry.position.z)<=320+90);
        // Level under the building, dry, and no cut or fill higher than a storey and a half.
        let low=Infinity,high=-Infinity;for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++){const at=turned(bench.orientationRad,i/6*bench.halfXM,j/6*bench.halfZM),x=bench.center.x+at.x,z=bench.center.z+at.z,natural=base.sample(x,z);assert.ok(Math.abs(terrain.sample(x,z).elevationM-bench.targetElevationM)<.001,`${region} bench is level`);assert.ok(natural.waterLevelM===null||natural.elevationM>natural.waterLevelM+1);low=Math.min(low,natural.elevationM);high=Math.max(high,natural.elevationM);}
        assert.ok(high-bench.targetElevationM<=5.5&&bench.targetElevationM-low<=5.5,`${region} ${industry.definitionId}:${bench.part} cuts ${high-bench.targetElevationM} m, fills ${bench.targetElevationM-low} m`);
        // No plot of a town, reserve plots included, lies on the bench or on its slopes.
        for(const plot of plots){const local=turned(-bench.orientationRad,plot.x-bench.center.x,plot.z-bench.center.z);assert.ok(Math.abs(local.x)>=bench.halfXM+BENCH_LEVEL_MARGIN_M+plot.footprintRadiusM||Math.abs(local.z)>=bench.halfZM+BENCH_LEVEL_MARGIN_M+plot.footprintRadiusM,`${region} bench on a plot`);}
      }
    }
    // The renderer seats the works on their benches: level ground, no plinth, floor at the bench.
    const anchors=await packAnchors(region),world={terrain,state,region,year:currentYear(state),level:()=>1,anchors:(model:string)=>anchors.get(model)},works=planWorks({...world,benches});assert.deepEqual(works.skipped,[]);
    for(const bench of benches){
      const ground=works.grounds.find(item=>item.siteId===bench.industryId&&Math.hypot(item.x-bench.center.x,item.z-bench.center.z)<1e-6)!;assert.ok(ground,`${region}: a building stands on every bench`);
      assert.ok(ground.withinTolerance&&ground.plinthM===0&&ground.buriedM===0&&ground.reliefM<.01&&Math.abs(ground.y-bench.targetElevationM)<1e-9&&ground.yaw===bench.orientationRad);
    }
    assert.ok(works.grounds.every(item=>item.plinthM===0),`${region}: no plinth is left`);
    // A save from before the benches has no such operation: the works are sited by the search as they were (tests/works.test.ts covers the plinth).
    const old={...state,operations:{...state.operations,terrain:{revision:0,patchGeneratorVersion:1 as const,operations:[]}}} as GameState,legacy=planWorks({...world,terrain:base,state:old});
    assert.ok(legacy.grounds.length>=works.grounds.length-1&&legacy.grounds.some(item=>benches.every(bench=>Math.hypot(item.x-bench.center.x,item.z-bench.center.z)>1)));assert.deepEqual(legacy,planWorks({...world,terrain:base,state:old,benches:[]}));
  }
});

test('ground that is level enough is not graded, and a bench keeps off what stands in its way',()=>{
  const level=new Heightfield(81,81,25,new Float64Array(81*81).fill(12),null),state=(definitionId:string)=>({industries:[{id:industryId,definitionId,position:{x:1000,y:12,z:1000},inventory:{}}],towns:[{id:'town:1',position:{x:1500,y:12,z:1000}}],operations:{terrain:{revision:0,patchGeneratorVersion:1,operations:[]}}}) as unknown as GameState;
  assert.deepEqual(planWorksBenches(level,state('brickworks')),[]);assert.deepEqual(planWorksBenches(slope,state('forest')),[]);
  // A steelworks is always built to a plan: two benches, here on one level.
  const pair=planWorksBenches(level,state('steelworks'));assert.equal(pair.length,2);assert.ok(pair.every(bench=>bench.targetElevationM===12&&bench.cutM3===0&&bench.fillM3===0));
  // On the hillside the brickworks gets its bench; a house at the best spot moves it away.
  const free=planWorksBenches(slope,state('brickworks'))[0]!,blocked=planWorksBenches(slope,state('brickworks'),[{x:free.center.x,z:free.center.z,radiusM:12}])[0]!;assert.ok(free&&blocked&&balanced(free)&&balanced(blocked));
  const local=turned(-blocked.orientationRad,free.center.x-blocked.center.x,free.center.z-blocked.center.z);assert.ok(Math.abs(local.x)>=blocked.halfXM+BENCH_LEVEL_MARGIN_M+12||Math.abs(local.z)>=blocked.halfZM+BENCH_LEVEL_MARGIN_M+12);
});
