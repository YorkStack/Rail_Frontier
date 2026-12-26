import {test} from 'node:test';
import assert from 'node:assert/strict';
import {RailFrontierGame} from '../src/application/game.js';
import type {GameCommand} from '../src/application/ports.js';
import {europeCampaigns} from '../src/content/europe.js';
import {addRegionalIndustries,createNorwayGameState} from '../src/content/industries.js';
import {createInitialState,norway} from '../src/content/norway.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {starterLineTarget} from '../src/content/starter-aid.js';
import {stationDefinition} from '../src/content/stations.js';
import {trackClasses} from '../src/content/track-classes.js';
import type {CampaignDefinition,GameState} from '../src/domain/model.js';
import {companyReport} from '../src/simulation/accounting.js';
import {createSimulationSystems} from '../src/simulation/systems.js';
import {evaluateCorridorAlternatives} from '../src/rail/corridor-alternatives.js';
import {suggestedStationOrientation,surveyStationSite} from '../src/rail/station-layout.js';
import {generateWishCandidates} from '../src/rail/wish-corridor.js';
import {quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {suggestRoute,suggestSketch} from '../src/ui/suggest-route.js';
import {captureTerrainWindow,hydrateTerrainWindow} from '../src/rail/terrain-window.js';

/**
 * Plays the beginner's opening the way the interface offers it: a halt at each of the first two towns
 * (preview direction as the station tool sets it), the suggested route with the planner's own search
 * (narrow first, wide when nothing fits), and the recommended train.
 */
function opening(campaign:CampaignDefinition,norwegian:boolean,compareStraight=false){
  const terrain=campaignContentRegistry.resolve({campaignId:campaign.id,campaignVersion:campaign.version,world:campaign.world}).worldGenerator.generate(campaign.world);
  const state=norwegian?createNorwayGameState(campaign):addRegionalIndustries(createInitialState(campaign),terrain),game=new RailFrontierGame(state,terrain,{initialSpeed:0}),halt=stationDefinition('rural-halt')!;
  const dispatch=(command:GameCommand)=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});
  for(const [index,town] of campaign.towns.slice(0,2).entries()) {
    const orientationRad=norwegian?55*Math.PI/180:suggestedStationOrientation(game.terrain,town.position,halt.platformLengthM,index===0?campaign.towns[1]!.position:game.snapshot().railway.nodes.find(node=>node.id===game.snapshot().stations[0]!.nodeId)!.position)??0,site=surveyStationSite(game.terrain,town.position,orientationRad,halt.platformLengthM);
    const built=dispatch({type:'placeStation',position:town.position,orientationRad,classId:halt.id,expectedRevision:game.snapshot().railway.revision,quotedCost:halt.purchaseCost+site.earthworkCost});assert.equal(built.ok,true,JSON.stringify(built));
  }
  const afterStations=game.snapshot(),suggestion=suggestRoute(afterStations);assert.ok(suggestion,'two stations must give a suggestion');
  // "Suggest a route": straight where that stays on the ground, along the lie of the land where it would not.
  const sketch=suggestSketch(afterStations,game.terrain,suggestion,trackClasses.local.constraints),anchors=sketch.points;
  const ports=afterStations.stations.flatMap(station=>station.layout.kind==='single-platform'?station.layout.ports:[]),outward=(point:{x:number;z:number})=>ports.find(port=>{const node=afterStations.railway.nodes.find(item=>item.id===port.nodeId)!;return Math.hypot(node.position.x-point.x,node.position.z-point.z)<.001;})!.outward;
  // The request the interface sends: worker proposals on a terrain window, live re-quote, narrow corridor first,
  // then its default: the first option unless another is more than 10 % cheaper.
  const plan=(points:typeof anchors)=>{
    const start=outward(points[0]!),end=outward(points.at(-1)!);
    for(const wide of [false,true]) {
      const window=hydrateTerrainWindow(captureTerrainWindow(game.terrain,points,wide?1400:850)),candidates=generateWishCandidates({anchors:points,terrain:window,trackClass:trackClasses.local,candidateBudget:wide?15:9,maxOffsetM:wide?300:60,searchExpansionBudget:wide?12_000:6_000,tangents:{start,end:{x:-end.x,z:-end.z}}});
      const alternatives=evaluateCorridorAlternatives(candidates,game.terrain,trackClasses.local,true);if(!alternatives.length)continue;
      const cheapest=alternatives.reduce((best,item)=>item.cost<best.cost?item:best);return {wide,choice:cheapest.cost<alternatives[0]!.cost*.9?cheapest:alternatives[0]!};
    }
    return null;
  };
  const planned=plan(anchors),choice=planned?.choice??null,straight=compareStraight&&sketch.followsTerrain?plan([suggestion.from.point,suggestion.to.point]):null;
  assert.ok(choice,'the planner must find a buildable first line');
  const line=dispatch({type:'buildAlignment',curves:choice.curves,from:{position:choice.curves[0]!.p0},to:{position:choice.curves.at(-1)!.p3},quotedCost:choice.cost,expectedRevision:afterStations.railway.revision,trackClassId:'local',rulesVersion:ENGINEERING_RULES_VERSION});assert.equal(line.ok,true,JSON.stringify(line));
  const offer=quickServicePlan(game.snapshot()) as QuickServiceOffer;assert.equal(offer.kind,'ready',JSON.stringify(offer));
  const started=runQuickService(offer,dispatch);assert.equal(started.ok,true,JSON.stringify(started));
  const end_=game.snapshot();
  return {spent:campaign.startingCash-end_.company.cash,left:end_.company.cash/campaign.startingCash,train:offer.cost,line:choice.cost,state:end_,choice,wide:planned!.wide,followsTerrain:sketch.followsTerrain,sketchPoints:anchors.length,straight:straight?.choice??null};
}

for(const [name,campaign,norwegian] of [['Norway',norway,true],['Middle Rhine',europeCampaigns.rhine,false],['Tyne & Wear',europeCampaigns.tyne,false]] as const)
test(`${name}: two halts, the suggested line and the recommended train leave at least a quarter of the starting cash`,()=>{
  const result=opening(campaign,norwegian);
  console.log(`${name}: spent ${Math.round(result.spent/100)} of ${campaign.startingCash/100}, line ${Math.round(result.line/100)}, train ${Math.round(result.train/100)}, ${(result.left*100).toFixed(1)}% left`);
  assert.ok(result.left>=.25,`${name}: only ${(result.left*100).toFixed(1)}% left after spending ${Math.round(result.spent/100)} (line ${Math.round(result.line/100)}, train ${Math.round(result.train/100)}) of ${campaign.startingCash/100}`);
  assert.equal(result.state.trains[0]!.phase,'running');assert.equal(result.state.routes.length,1);
  // The one-time starter aid for a company without a line must cover the same opening.
  assert.ok(starterLineTarget(campaign.id)>=result.spent,`${name}: starter aid target ${starterLineTarget(campaign.id)/100} is below the opening cost ${Math.round(result.spent/100)}`);
});

test('Middle Rhine: the suggestion follows the river bank instead of tunnelling straight through the gorge heights',()=>{
  const result=opening(europeCampaigns.rhine,false,true),basis=result.choice.basis!,straight=result.straight!;
  console.log(`Middle Rhine suggestion: ${Math.round(result.choice.lengthM)} m, bridge ${Math.round(basis.bridgeM)} m, tunnel ${Math.round(basis.tunnelM)} m, ${Math.round(result.line/100)}; straight line: ${Math.round(straight.lengthM)} m, tunnel ${Math.round(straight.basis!.tunnelM)} m, ${Math.round(straight.cost/100)}`);
  assert.equal(result.followsTerrain,true);assert.equal(result.wide,false,'the drawn 60 m corridor must be enough');assert.ok(result.sketchPoints<=64);
  // Boppard to St. Goar along the bank: about 15 km, short structures only.
  assert.ok(result.choice.lengthM>13_000&&result.choice.lengthM<17_000);assert.ok(basis.tunnelM<600,`tunnel ${basis.tunnelM}`);assert.ok(basis.bridgeM<2_500,`bridge ${basis.bridgeM}`);
  assert.ok(result.line<800_000_000,`riverside line costs ${result.line/100}`);
  // The straight line is what the suggestion used to be: about 8 km of tunnel for 28 million.
  assert.ok(straight.basis!.tunnelM>6_000);assert.ok(result.line<straight.cost*.4,`riverside ${result.line/100} against straight ${straight.cost/100}`);
  // Start cash and starter aid follow the opening: 20 and 15 million.
  assert.equal(europeCampaigns.rhine.startingCash,2_000_000_000);assert.equal(starterLineTarget(europeCampaigns.rhine.id),1_500_000_000);assert.ok(result.spent<1_000_000_000);
});

test('the suggested openings pay for themselves: Norway in about two game years, Rhine and Tyne in three to five',()=>{
  for(const [name,campaign,norwegian,least,most] of [['Norway',norway,true,1.4,2.2],['Middle Rhine',europeCampaigns.rhine,false,3,5],['Tyne & Wear',europeCampaigns.tyne,false,3,5]] as const){
    const result=opening(campaign,norwegian),state=structuredClone(result.state) as GameState,step=createSimulationSystems(),run=(days:number)=>{for(let i=0;i<days*1200;i++){state.tick++;step(state);}return companyReport(state).operatingProfit;};
    // The first month contains the empty approach, so measure the four months after it.
    const start=run(30),years=result.spent/((run(120)-start)/120)/360;console.log(`${name}: payback ${years.toFixed(2)} years of 360 days`);
    assert.ok(years>=least&&years<=most,`${name}: ${years}`);
  }
});
