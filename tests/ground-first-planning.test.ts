import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createConstructionPractice} from '../src/application/construction-practice.js';
import {RailFrontierGame} from '../src/application/game.js';
import {MAX_CUTTING_DEPTH_M,MAX_EMBANKMENT_HEIGHT_M,MIN_TUNNEL_COVER_M,groundRegime} from '../src/content/engineering-rules.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {trackClasses} from '../src/content/track-classes.js';
import {languages,setLanguage} from '../src/i18n/index.js';
import {evaluateCorridorAlternatives,type CorridorAlternative} from '../src/rail/corridor-alternatives.js';
import {followsOrderedCorridor,searchOrderedCorridor} from '../src/rail/ordered-corridor.js';
import {GROUND_DETOUR_WIDTH_M,generateWishCandidates} from '../src/rail/wish-corridor.js';
import {Heightfield} from '../src/world/terrain.js';
import {groundDefault,groundSwitch,routeBasisParts,routeChoiceReason,routeText} from '../src/ui/route-comparison.js';
import {openingWorld,planLikeInterface,shiftedSketch} from './opening-fixture.js';

const norwayOpening=openingWorld('norway');
const reasons={maxGrade:trackClasses.local.constraints.maxGrade,amount:(minor:number)=>`${(minor/100_000_000).toFixed(1)} M`};
const tunnelM=(item:CorridorAlternative)=>item.basis!.tunnelM,bridgeM=(item:CorridorAlternative)=>item.basis!.bridgeM;

test('the ground limits are the classification the certified quote uses',()=>{
  assert.equal(MAX_CUTTING_DEPTH_M,MIN_TUNNEL_COVER_M);assert.equal(MAX_CUTTING_DEPTH_M,9);assert.equal(MAX_EMBANKMENT_HEIGHT_M,6);
  assert.equal(groundRegime(-9,false),'ground');assert.equal(groundRegime(-9.01,false),'tunnel');assert.equal(groundRegime(6,false),'ground');assert.equal(groundRegime(6.01,false),'bridge');assert.equal(groundRegime(1,true),'bridge');
  assert.deepEqual([trackClasses.local,trackClasses.regional,trackClasses.mainline].map(item=>item.constraints.maxGrade),[.04,.03,.0225]);
});

// Sundvik ↔ Granli, the guided first line: 2,934 m, 1.9 %, about 524,000 on the ground when drawn straight.
// Dragging the middle of the sketch sideways used to turn it into a 500–1,700 m tunnel for 1.5–4.1 million.
for(const shift of [0,60,-150,250,-250])
test(`Norway first line dragged ${shift} m sideways still defaults to a ground route`,()=>{
  const sketch=shiftedSketch(norwayOpening,shift),plan=planLikeInterface(norwayOpening,sketch),first=plan.alternatives[0]!;
  assert.equal(plan.wide,false,'the drawn 60 m corridor must be enough');
  assert.equal(plan.chosen,first,'the interface default is the first option');
  assert.equal(first.basis!.kind,'ground');assert.equal(first.basis!.role,'ground-default');assert.ok(tunnelM(first)<1&&bridgeM(first)<1);
  assert.ok(first.basis!.maxCuttingM<=MAX_CUTTING_DEPTH_M&&first.basis!.maxEmbankmentM<=MAX_EMBANKMENT_HEIGHT_M);
  assert.ok(first.maxGrade<=trackClasses.local.constraints.maxGrade);
  assert.ok(first.cost<600_000_00,`ground route costs ${first.cost/100}`);
  assert.ok(followsOrderedCorridor(first.curves,sketch,60),'the default still follows the drawn line in order');
  // A tunnel may be offered, but only as a marked alternative beside the ground route.
  for(const item of plan.alternatives.slice(1))assert.ok(item.basis!.kind==='ground'?item.basis!.role==='ground-alternative':item.basis!.role==='structure-alternative');
});

test('a sketch on the hillside offers the valley floor as a ground detour before its own tunnel',()=>{
  const sketch=shiftedSketch(norwayOpening,350),plan=planLikeInterface(norwayOpening,sketch),[first,second]=plan.alternatives;
  assert.equal(plan.wide,false);assert.equal(plan.chosen,first);
  assert.ok(first!.id.startsWith('wish:ground-detour:'));assert.equal(first!.basis!.role,'ground-default');assert.ok(tunnelM(first!)<1);assert.ok(first!.cost<600_000_00);
  assert.ok(followsOrderedCorridor(first!.curves,sketch,GROUND_DETOUR_WIDTH_M+60),'the detour stays inside the widest corridor on offer');
  assert.ok(!followsOrderedCorridor(first!.curves,sketch,60),'and is a real detour, labelled as one');
  // The player's own line remains selectable, with its tunnel stated.
  assert.ok(second!.basis!.followsSketch);assert.equal(second!.basis!.role,'structure-alternative');assert.ok(tunnelM(second!)>500);
  // The list says so in plain words, in both languages.
  setLanguage('de');
  assert.equal(routeText(routeChoiceReason(first!,plan.alternatives,reasons)!),'Deine Linie bräuchte einen Tunnel. Dieser Weg über Land liegt bis zu 300 m daneben.');
  assert.match(routeText(routeChoiceReason(second!,plan.alternatives,reasons)!),/^Tunnel 1\.5\d\d m · 3\.2 M teurer als über Land$/);
  setLanguage('en');
  assert.match(routeText(routeChoiceReason(second!,plan.alternatives,reasons)!),/^Tunnel 1,5\d\d m · 3\.2 M more than over land$/);
  // Selecting the tunnel offers the way back to the ground route; the ground route itself offers nothing.
  assert.equal(groundSwitch(second!,plan.alternatives),first);assert.equal(groundSwitch(first!,plan.alternatives),null);
});

test('a ridge that is too high for ramp and cutting still returns its tunnel',()=>{
  // 800 m up the hillside no ground route exists within 300 m: the climb exceeds 4 %.
  const far=planLikeInterface(norwayOpening,shiftedSketch(norwayOpening,800));
  assert.ok(far.alternatives.length>0);assert.ok(far.alternatives.every(item=>item.basis!.role==='structure-required'&&tunnelM(item)>1000));
  assert.equal(far.chosen,far.alternatives[0]);assert.ok(far.chosen!.basis!.followsSketch,'without a ground route the sketch comes first');
  assert.equal(groundDefault(far.alternatives),undefined);assert.equal(groundSwitch(far.chosen!,far.alternatives),null);
  setLanguage('de');assert.equal(routeText(routeChoiceReason(far.chosen!,far.alternatives,reasons)!),'Hier geht es nur mit Tunnel: der Anstieg wäre steiler als 4 %');assert.match(routeText(routeChoiceReason(far.alternatives[1]!,far.alternatives,reasons)!),/^Tunnel 2\.\d{3} m$/);setLanguage('en');
  // The ridge practice lesson exists to teach the tunnel; it must stay one.
  const state=createConstructionPractice('ridge'),game=new RailFrontierGame(state,campaignContentRegistry.resolve(state).worldGenerator.generate(state.world));
  const ports=state.stations.map((station,index)=>{if(station.layout.kind!=='single-platform')throw new Error('No platform');const port=station.layout.ports[index===0?1:0]!;return {point:state.railway.nodes.find(node=>node.id===port.nodeId)!.position,outward:port.outward};});
  const lesson=evaluateCorridorAlternatives(generateWishCandidates({anchors:ports.map(port=>port.point),terrain:game.terrain,trackClass:trackClasses.local,maxOffsetM:60,tangents:{start:ports[0]!.outward,end:{x:-ports[1]!.outward.x,z:-ports[1]!.outward.z}}}),game.terrain,trackClasses.local,true);
  assert.ok(lesson.length>0&&lesson.every(item=>tunnelM(item)>100&&item.basis!.role==='structure-required'));
});

test('a low hill is crossed by ramp and cutting, a high one by a tunnel that says so',()=>{
  const hill=(heightM:number)=>{const size=161,spacing=25,heights=new Float64Array(size*size);for(let z=0;z<size;z++)for(let x=0;x<size;x++)heights[z*size+x]=10+heightM*Math.exp(-(((x*spacing-2000)/350)**2));return new Heightfield(size,size,spacing,heights);};
  const sketch=[{x:500,y:10,z:2000},{x:2000,y:0,z:2120},{x:3500,y:10,z:2000}];
  const plan=(terrain:Heightfield)=>evaluateCorridorAlternatives(generateWishCandidates({anchors:sketch,terrain,trackClass:trackClasses.local,maxOffsetM:60}),terrain,trackClasses.local,true);
  const low=plan(hill(24)),first=low[0]!;
  assert.equal(first.basis!.role,'ground-default');assert.ok(tunnelM(first)<1&&bridgeM(first)<1);assert.ok(first.basis!.maxCuttingM>1&&first.basis!.maxCuttingM<=MAX_CUTTING_DEPTH_M);
  assert.ok(routeBasisParts(first.basis!).some(part=>part.key==='route.basis.cutting'&&Number(part.params.depth)>=1));
  assert.match(routeText(routeChoiceReason(first,low,reasons)!),/^Earthworks: cutting up to \d m/);
  const tunnelled=low.find(item=>item.basis!.kind==='tunnel');
  if(tunnelled){assert.equal(tunnelled.basis!.role,'structure-alternative');assert.match(routeChoiceReason(tunnelled,low,reasons)!.key,/^route\.reason\.structure\./);}
  // 120 m of ridge within 1.5 km of a level start needs more than 4 %: only a tunnel fits, wide corridor or not.
  const high=plan(hill(120));
  assert.ok(high.length>0&&high.every(item=>item.basis!.role==='structure-required'&&tunnelM(item)>200));
  assert.deepEqual(routeBasisParts(high[0]!.basis!)[0],{key:'route.basis.tunnel',params:{length:Math.round(tunnelM(high[0]!))}});
  // Every message key the helpers can return exists in every language.
  for(const pack of Object.values(languages))for(const key of ['route.basis.level','route.basis.cutting','route.basis.embankment','route.basis.tunnel','route.basis.bridge','route.what.tunnel','route.what.bridge','route.reason.ground','route.reason.ground.level','route.reason.structure.plain','route.hint.ground','route.hint.ground.action',...['tunnel','bridge','mixed'].flatMap(kind=>[`route.reason.detour.${kind}`,`route.reason.required.${kind}`]),...['shorter-dearer','longer-dearer','cheaper'].map(reason=>`route.reason.structure.${reason}`)])assert.ok(key in pack.messages,`${pack.code}: ${key}`);
});

test('ground-first planning stays inside its search budget and the interface timeout',()=>{
  const sketch=shiftedSketch(norwayOpening,250),terrain=norwayOpening.game.terrain,request={anchors:sketch,tangents:norwayOpening.tangents,terrain,trackClass:trackClasses.local,maxOffsetM:60,searchExpansionBudget:6_000};
  const search=searchOrderedCorridor(request);assert.ok(search.expansions<=6_000&&!search.exhausted);
  // Zero budget is still honoured: no search, only fitted proposals.
  assert.ok(generateWishCandidates({...request,searchExpansionBudget:0}).every(item=>!item.id.includes('wish:search:')));
  // Proposal count is bounded by construction: 3 tolerances × 2 fittings × 5 offsets × 7 profiles, 12 search
  // fits, the same again for one ground-detour pass. The slowest opening case (hillside sketch, extra wide
  // pass) must stay far below the 8 s the interface waits; it measures about 1.2 s on the reference machine.
  const started=performance.now(),hillside=planLikeInterface(norwayOpening,shiftedSketch(norwayOpening,350)),elapsedMs=performance.now()-started;
  assert.ok(hillside.candidates<=2*(3*2*5*7+12)+70,`${hillside.candidates} proposals`);
  assert.ok(elapsedMs<6_000,`planning took ${Math.round(elapsedMs)} ms`);
});
