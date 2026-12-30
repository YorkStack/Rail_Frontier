import {test} from 'node:test';
import assert from 'node:assert/strict';
import {townRegions,townWorld,legacyDigest} from './town-fixture.js';
import {generateNorwaySettlements} from '../src/rendering/settlement-placement.js';
import {generateArizonaSettlements} from '../src/rendering/arizona-settlement-placement.js';
import {generateRegionalPlots} from '../src/rendering/regional-placement.js';
import {growthSlots,railMask,resolveTownPlots,listPlots,townAnchor,townPlotPlan,LARGE_RADIUS_M,PLOT_GAP_M,TRACK_CLEARANCE_M,type TownPlot} from '../src/rendering/town/plots.js';
import {readTownViews} from '../src/rendering/town/town-state.js';
import {townPlan as growthRules} from '../src/content/town-growth.js';
import {createNorwayPreviewState} from '../src/content/norway-preview.js';
import {EngineeredTerrain} from '../src/world/engineered-terrain.js';
import type {GameState} from '../src/domain/model.js';
import type {GridTerrain} from '../src/world/terrain.js';

const townPlots=(terrain:GridTerrain,state:GameState):TownPlot[]=>{const resolved=resolveTownPlots(terrain,state,{views:readTownViews(state)});return listPlots(terrain,resolved).filter(plot=>plot.ordinal!==undefined);};

test('a new company sees the towns it always saw: day-one plots are unchanged in every region',()=>{
  // Digests of the generators as they were before plots became fixed (main at 9a6a841).
  const norway=townWorld('norway');assert.equal(legacyDigest(generateNorwaySettlements(norway.terrain,norway.state)),'2d70ff863b8af9d2');
  // Tyne: the colliery moved from Newcastle to North Shields (coal beside the ore, one line from the steelworks), and the plots round both sites with it.
  const tyne=townWorld('tyne');assert.equal(legacyDigest(generateRegionalPlots(tyne.terrain,tyne.state)),'9cdec882c071b41b');
  const arizona=townWorld('arizona');assert.equal(legacyDigest(generateArizonaSettlements(arizona.terrain,arizona.state)),'7e33ac86469be28f');assert.equal(legacyDigest(generateRegionalPlots(arizona.terrain,arizona.state)),'5cdf876e74b39025');
  // Rhine: the coal wharf moved from Boppard to St. Goar in the same way.
  // Bacharach used to find room for 48 houses only. The simulation counts 54 from day one, so six stand on the next plots.
  const rhine=townWorld('rhine'),plots=generateRegionalPlots(rhine.terrain,rhine.state),added=plots.filter(plot=>/^building:town:4:(4[89]|5[0-3])$/.test(plot.id));
  assert.equal(added.length,6);assert.equal(legacyDigest(plots.filter(plot=>!added.includes(plot))),'60195679685711ad');
});

for(const region of townRegions)test(`${region}: the plan is fixed, roomy and free of overlaps`,()=>{
  const {state,terrain}=townWorld(region),plan=townPlotPlan(terrain,state),rules=growthRules(state.world.biomeId);
  assert.equal(plan.towns.length,state.towns.length);
  for(const town of plan.towns){
    assert.equal(town.initialCount,rules.startingBuildings);assert.equal(town.cap,rules.buildingCap);
    const growth=town.slots.filter(slot=>slot.slot>=town.initialCount&&!slot.spare),spares=town.slots.filter(slot=>slot.spare);
    assert.ok(growth.length>=town.cap-town.initialCount,`${town.townId} has a plot for every building up to its cap`);assert.ok(spares.length>=12,`${town.townId} keeps spare plots`);
    town.slots.forEach((slot,index)=>{assert.equal(slot.slot,index);assert.equal(slot.initialAssetId!==null,index<town.initialCount);});
  }
  // A plot that may carry an 18 x 10 m building has room for it, also beside another such building.
  for(const town of plan.towns)for(const slot of town.slots){if(!slot.roomy||slot.footprint==='large')continue;for(const other of town.slots){if(other===slot)continue;const need=LARGE_RADIUS_M+(other.slot>=town.initialCount?Math.max(LARGE_RADIUS_M,other.footprintRadiusM):other.footprintRadiusM)+PLOT_GAP_M;assert.ok(Math.hypot(slot.x-other.x,slot.z-other.z)>=need-1e-9,`${town.townId}: roomy plot ${slot.slot} is too close to ${other.slot}`);}}
  const all=plan.towns.flatMap(town=>town.slots);
  // Arizona's surveyed grid of day one was never checked for spacing; its new plots are.
  for(let i=0;i<all.length;i++)for(let j=0;j<i;j++){const a=all[i]!,b=all[j]!;if(region==='arizona'&&a.initialAssetId&&b.initialAssetId)continue;assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=a.footprintRadiusM+b.footprintRadiusM+PLOT_GAP_M-1e-9,`${a.townId}:${a.slot} overlaps ${b.townId}:${b.slot}`);}
  for(const slot of all){if(slot.initialAssetId)continue;const sample=terrain.sample(slot.x,slot.z),plane=terrain.planeAt(slot.x,slot.z);assert.ok(sample.elevationM>(sample.waterLevelM??-1e9)+1,'reserve plot above water');assert.ok(Math.hypot(plane.dx,plane.dz)<=.24,'reserve plot not on a steep slope');}
  // Same world, same plan: also through an engineered terrain and with a railway in the state.
  const again=townPlotPlan(new EngineeredTerrain(terrain,{revision:0,patchGeneratorVersion:1,operations:[]}),structuredClone(state));assert.equal(again,plan);
});

test('a railway moves only the buildings it runs over; every other building keeps plot and id',()=>{
  const {terrain}=townWorld('norway'),built=createNorwayPreviewState(terrain),empty:GameState={...structuredClone(built),railway:{nodes:[],edges:[],revision:0},stations:[],trains:[],routes:[]};
  const before=townPlots(terrain,empty),engineered=new EngineeredTerrain(terrain,built.operations.terrain),after=townPlots(engineered,built),mask=railMask(built);
  assert.deepEqual(after.map(plot=>plot.id).sort(),before.map(plot=>plot.id).sort());
  assert.equal(townPlotPlan(engineered,built),townPlotPlan(terrain,empty));
  let moved=0;
  for(const old of before){
    const now=after.find(plot=>plot.id===old.id)!,hit=mask.nearTrack(old.x,old.z,TRACK_CLEARANCE_M);
    assert.equal(now.assetId,old.assetId);assert.equal(now.scale,old.scale);
    if(hit){moved++;assert.equal(now.relocated,true);assert.notEqual(now.slot,old.slot);assert.ok(Math.hypot(now.x-old.x,now.z-old.z)<400,'a moved house stays in its neighbourhood');}
    else{assert.equal(now.x,old.x);assert.equal(now.z,old.z);assert.ok(Math.abs(now.y-old.y)<6);assert.equal(now.rotationY,old.rotationY);assert.equal(now.slot,old.slot);assert.equal(now.relocated,undefined);}
    assert.equal(mask.nearTrack(now.x,now.z,TRACK_CLEARANCE_M),false);
  }
  assert.ok(moved>0&&moved<before.length/3,`${moved} of ${before.length} houses moved`);
  assert.deepEqual(townPlots(engineered,built),after);
});

test('new buildings take the plots nearest the first station and never move the ones before them',()=>{
  const {terrain}=townWorld('norway'),state=createNorwayPreviewState(terrain),town=state.towns[1]!,plan=townPlotPlan(terrain,state).towns[1]!,anchor=townAnchor(state,town.id)!;
  assert.ok(anchor);const order=growthSlots(plan,anchor);
  for(let i=1;i<order.length;i++)assert.ok(Math.hypot(order[i]!.x-anchor.x,order[i]!.z-anchor.z)>=Math.hypot(order[i-1]!.x-anchor.x,order[i-1]!.z-anchor.z));
  const grown=(count:number)=>{const next=structuredClone(state);next.operations.townDevelopment[town.id]!.buildings=Array.from({length:count},(_,i)=>({ordinal:15+i,slot:15+i,year:1900,generation:0}));return townPlots(terrain,next).filter(plot=>plot.townId===town.id);};
  const three=grown(3),twenty=grown(20),mask=railMask(state);
  assert.equal(three.length,18);assert.equal(twenty.length,35);
  // The town fills the usable plots nearest its station: nothing is built far out while near plots are free.
  const distance=(p:{x:number;z:number})=>Math.hypot(p.x-anchor.x,p.z-anchor.z),usable=plan.slots.filter(slot=>slot.slot>=plan.initialCount&&!mask.nearTrack(slot.x,slot.z,TRACK_CLEARANCE_M)).map(distance).sort((a,b)=>a-b);
  for(const plot of twenty.filter(item=>item.ordinal!>=15)){assert.equal(mask.nearTrack(plot.x,plot.z,TRACK_CLEARANCE_M),false);assert.ok(distance(plot)<=usable[34]!+1e-6,`ordinal ${plot.ordinal} stands among the nearest plots`);}
  for(const plot of three)assert.deepEqual(twenty.find(item=>item.id===plot.id),plot);
  assert.equal(new Set(twenty.map(plot=>plot.plotId)).size,twenty.length);
  // Every sixth new building is a shop.
  assert.deepEqual(twenty.filter(plot=>plot.role==='shop').map(plot=>plot.ordinal!).sort((a,b)=>a-b),[17,23,29]);
});
