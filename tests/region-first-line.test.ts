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
import type {CampaignDefinition} from '../src/domain/model.js';
import {evaluateCorridorAlternatives} from '../src/rail/corridor-alternatives.js';
import {bestStationOrientation,surveyStationSite} from '../src/rail/station-layout.js';
import {generateWishCandidates} from '../src/rail/wish-corridor.js';
import {quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {suggestRoute} from '../src/ui/suggest-route.js';

/**
 * Plays the beginner's opening the way the interface offers it: a halt at each of the first two towns
 * (preview direction as the station tool sets it), the suggested route with the planner's own search
 * (narrow first, wide when nothing fits), and the recommended train.
 */
function opening(campaign:CampaignDefinition,norwegian:boolean){
  const terrain=campaignContentRegistry.resolve({campaignId:campaign.id,campaignVersion:campaign.version,world:campaign.world}).worldGenerator.generate(campaign.world);
  const state=norwegian?createNorwayGameState(campaign):addRegionalIndustries(createInitialState(campaign),terrain),game=new RailFrontierGame(state,terrain,{initialSpeed:0}),halt=stationDefinition('rural-halt')!;
  const dispatch=(command:GameCommand)=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});
  for(const town of campaign.towns.slice(0,2)) {
    const orientationRad=norwegian?55*Math.PI/180:bestStationOrientation(game.terrain,town.position,halt.platformLengthM)??0,site=surveyStationSite(game.terrain,town.position,orientationRad,halt.platformLengthM);
    const built=dispatch({type:'placeStation',position:town.position,orientationRad,classId:halt.id,expectedRevision:game.snapshot().railway.revision,quotedCost:halt.purchaseCost+site.earthworkCost});assert.equal(built.ok,true,JSON.stringify(built));
  }
  const afterStations=game.snapshot(),suggestion=suggestRoute(afterStations);assert.ok(suggestion,'two stations must give a suggestion');
  const outward=(stationId:string,point:{x:number;z:number})=>{const station=afterStations.stations.find(item=>item.id===stationId)!;if(station.layout.kind!=='single-platform')throw new Error('No platform');return station.layout.ports.find(port=>{const node=afterStations.railway.nodes.find(item=>item.id===port.nodeId)!;return Math.hypot(node.position.x-point.x,node.position.z-point.z)<.001;})!.outward;};
  const start=outward(suggestion.from.stationId,suggestion.from.point),end=outward(suggestion.to.stationId,suggestion.to.point);
  let choice=null;
  for(const maxOffsetM of [60,300]) {
    const candidates=generateWishCandidates({anchors:[suggestion.from.point,suggestion.to.point],terrain:game.terrain,trackClass:trackClasses.local,maxOffsetM,tangents:{start,end:{x:-end.x,z:-end.z}}});
    choice=evaluateCorridorAlternatives(candidates,game.terrain,trackClasses.local,true)[0]??null;if(choice)break;
  }
  assert.ok(choice,'the planner must find a buildable first line');
  const line=dispatch({type:'buildAlignment',curves:choice.curves,from:{position:choice.curves[0]!.p0},to:{position:choice.curves.at(-1)!.p3},quotedCost:choice.cost,expectedRevision:afterStations.railway.revision,trackClassId:'local',rulesVersion:ENGINEERING_RULES_VERSION});assert.equal(line.ok,true,JSON.stringify(line));
  const offer=quickServicePlan(game.snapshot()) as QuickServiceOffer;assert.equal(offer.kind,'ready',JSON.stringify(offer));
  const started=runQuickService(offer,dispatch);assert.equal(started.ok,true,JSON.stringify(started));
  const end_=game.snapshot();
  return {spent:campaign.startingCash-end_.company.cash,left:end_.company.cash/campaign.startingCash,train:offer.cost,line:choice.cost,state:end_};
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
