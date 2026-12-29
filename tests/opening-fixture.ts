/** Headless replay of the guided opening and of the planning request the interface sends.
 * Shared by the ground-first regression tests and tools/probe-shifted-sketch.ts. */
import {RailFrontierGame} from '../src/application/game.js';
import type {GameCommand} from '../src/application/ports.js';
import {europeCampaigns} from '../src/content/europe.js';
import {addRegionalIndustries,createNorwayGameState} from '../src/content/industries.js';
import {createInitialState,norway} from '../src/content/norway.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {stationDefinition} from '../src/content/stations.js';
import {trackClasses} from '../src/content/track-classes.js';
import type {GameState,Vec3} from '../src/domain/model.js';
import {clearOptions} from '../src/ui/branch-planning.js';
import {evaluateCorridorAlternatives,type CorridorAlternative} from '../src/rail/corridor-alternatives.js';
import {deriveEarthworkSections} from '../src/rail/earthworks.js';
import {suggestedStationOrientation,surveyStationSite} from '../src/rail/station-layout.js';
import {captureTerrainWindow,hydrateTerrainWindow} from '../src/rail/terrain-window.js';
import {generateWishCandidates} from '../src/rail/wish-corridor.js';
import {suggestRoute} from '../src/ui/suggest-route.js';

/** Two halts at the first two towns and the straight suggestion between their facing rail ends. */
export function openingWorld(name:'norway'|'rhine'|'tyne'){
  const norwegian=name==='norway',campaign=norwegian?norway:europeCampaigns[name],terrain=campaignContentRegistry.resolve({campaignId:campaign.id,campaignVersion:campaign.version,world:campaign.world}).worldGenerator.generate(campaign.world);
  const state=norwegian?createNorwayGameState(campaign):addRegionalIndustries(createInitialState(campaign),terrain),game=new RailFrontierGame(state,terrain,{initialSpeed:0}),halt=stationDefinition('rural-halt')!;
  const dispatch=(command:GameCommand)=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});
  for(const [index,town] of campaign.towns.slice(0,2).entries()){
    const orientationRad=norwegian?55*Math.PI/180:suggestedStationOrientation(game.terrain,town.position,halt.platformLengthM,index===0?campaign.towns[1]!.position:game.snapshot().railway.nodes.find(node=>node.id===game.snapshot().stations[0]!.nodeId)!.position)??0,site=surveyStationSite(game.terrain,town.position,orientationRad,halt.platformLengthM);
    const built=dispatch({type:'placeStation',position:town.position,orientationRad,classId:halt.id,expectedRevision:game.snapshot().railway.revision,quotedCost:halt.purchaseCost+site.earthworkCost});if(!built.ok)throw new Error(JSON.stringify(built));
  }
  const state2=game.snapshot(),suggestion=suggestRoute(state2)!;
  const outward=(stationId:string,point:{x:number;z:number})=>{const station=state2.stations.find(item=>item.id===stationId)!;if(station.layout.kind!=='single-platform')throw new Error('No platform');return station.layout.ports.find(port=>{const node=state2.railway.nodes.find(item=>item.id===port.nodeId)!;return Math.hypot(node.position.x-point.x,node.position.z-point.z)<.001;})!.outward;};
  const start=outward(suggestion.from.stationId,suggestion.from.point),end=outward(suggestion.to.stationId,suggestion.to.point);
  const tangentsFor=(points:readonly Vec3[])=>{const all=state2.stations.flatMap(station=>station.layout.kind==='single-platform'?station.layout.ports:[]),at=(point:Vec3)=>all.find(port=>{const node=state2.railway.nodes.find(item=>item.id===port.nodeId)!;return Math.hypot(node.position.x-point.x,node.position.z-point.z)<.001;})!.outward,a=at(points[0]!),b=at(points.at(-1)!);return {start:a,end:{x:-b.x,z:-b.z}};};
  return {game,state:state2,suggestion,from:suggestion.from.point,to:suggestion.to.point,tangents:{start,end:{x:-end.x,z:-end.z}},tangentsFor};
}

/** The request the interface sends: worker candidates on a terrain window, live re-quote, narrow search
 * first, wide only when nothing fits. `chosen` applies the interface's default rule (src/main.ts): the
 * first option, unless another one is more than 10 % cheaper. */
export function planLikeInterface(world:ReturnType<typeof openingWorld>,anchors:Vec3[],classId:keyof typeof trackClasses='local'){
  const terrain=world.game.terrain,trackClass=trackClasses[classId],tangents=world.tangentsFor(anchors);
  for(const wide of [false,true]){
    const window=hydrateTerrainWindow(captureTerrainWindow(terrain,anchors,wide?1400:850));
    const candidates=generateWishCandidates({anchors,tangents,terrain:window,trackClass,candidateBudget:wide?15:9,maxOffsetM:wide?300:60,searchExpansionBudget:wide?12_000:6_000});
    const alternatives=clearOptions(evaluateCorridorAlternatives(candidates,terrain,trackClass,true),world.game.snapshot() as GameState);
    if(alternatives.length){const cheapest=alternatives.reduce((best,item)=>item.cost<best.cost?item:best),chosen=cheapest.cost<alternatives[0]!.cost*.9?cheapest:alternatives[0]!;return {wide,candidates:candidates.length,alternatives,chosen};}
  }
  return {wide:true,candidates:0,alternatives:[] as CorridorAlternative[],chosen:null};
}

/** The straight suggestion with its middle sketch point dragged sideways, as a player reshapes the line. */
export function shiftedSketch(world:ReturnType<typeof openingWorld>,shiftM:number):Vec3[] {
  const {from,to}=world,dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz),x=(from.x+to.x)/2-dz/length*shiftM,z=(from.z+to.z)/2+dx/length*shiftM;
  return [from,{x,y:world.game.terrain.sample(x,z).elevationM,z},to];
}

export function describe(item:CorridorAlternative,terrain:ReturnType<typeof openingWorld>['game']['terrain']){
  let cut=0,fill=0,maxCut=0,maxFill=0;
  item.geometries.forEach((geometry,i)=>{for(const section of deriveEarthworkSections(geometry,terrain,item.quotes[i]!.intervals)){if(section.kind==='cut'){cut+=section.volumeM3;maxCut=Math.max(maxCut,section.maxDepthM);}else if(section.kind==='fill'){fill+=section.volumeM3;maxFill=Math.max(maxFill,section.maxDepthM);}}});
  return `${item.id.padEnd(28)} ${Math.round(item.lengthM)} m · ${(item.maxGrade*100).toFixed(1)}% · cut ${Math.round(cut/1000)}k m³ (≤${maxCut.toFixed(1)} m) · fill ${Math.round(fill/1000)}k m³ (≤${maxFill.toFixed(1)} m) · bridge ${Math.round(item.basis!.bridgeM)} m · tunnel ${Math.round(item.basis!.tunnelM)} m · ${Math.round(item.cost/100).toLocaleString('en')}`;
}

