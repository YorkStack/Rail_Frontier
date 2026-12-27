/** A region with its opening line carried on to the third town, where the steelworks stands, and helpers for sidings. */
import {sidingProposal,type SidingProposal} from '../src/application/siding.js';
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {stationDefinition} from '../src/content/stations.js';
import {trackClasses} from '../src/content/track-classes.js';
import type {GameCommand} from '../src/application/ports.js';
import type {GameState,Id,Vec3} from '../src/domain/model.js';
import {evaluateCorridorAlternatives} from '../src/rail/corridor-alternatives.js';
import {suggestedStationOrientation,surveyStationSite} from '../src/rail/station-layout.js';
import {captureTerrainWindow,hydrateTerrainWindow} from '../src/rail/terrain-window.js';
import {generateWishCandidates} from '../src/rail/wish-corridor.js';
import {suggestRoute,suggestSketch} from '../src/ui/suggest-route.js';
import {terrainFollowingSketch} from '../src/rail/terrain-sketch.js';
import {buildCommand,type Region} from './bank-fixture.js';
import {builtOpening} from './net-fixture.js';

export const sidingCommand=(state:Readonly<GameState>,proposal:SidingProposal):Extract<GameCommand,{type:'connectSiding'}>=>({type:'connectSiding',industryId:proposal.industryId,curves:proposal.curves,from:proposal.from,quotedCost:proposal.cost,expectedRevision:state.railway.revision,rulesVersion:ENGINEERING_RULES_VERSION});

/** Adds a halt at a town and joins it to the nearest station that has a free rail end, as "Suggest a route" would. */
export function extendTo(world:ReturnType<typeof builtOpening>,townIndex:number):Id<'station'> {
  const terrain=world.game.terrain,halt=stationDefinition('rural-halt')!,before=world.snapshot(),town=before.towns[townIndex]!;
  const partner=[...before.stations].map(station=>before.railway.nodes.find(node=>node.id===station.nodeId)!.position).sort((a,b)=>Math.hypot(a.x-town.position.x,a.z-town.position.z)-Math.hypot(b.x-town.position.x,b.z-town.position.z))[0]!;
  const orientationRad=suggestedStationOrientation(terrain,town.position,halt.platformLengthM,partner)??0,site=surveyStationSite(terrain,town.position,orientationRad,halt.platformLengthM);
  const placed=world.dispatch({type:'placeStation',position:town.position,orientationRad,classId:halt.id,expectedRevision:before.railway.revision,quotedCost:halt.purchaseCost+site.earthworkCost});if(!placed.ok)throw new Error(placed.reason);
  const state=world.snapshot(),stationId=placed.createdIds[0] as Id<'station'>,suggestion=suggestRoute(state,[stationId])!;
  if(suggestion.from.stationId!==stationId&&suggestion.to.stationId!==stationId)throw new Error('The suggestion does not lead to the new halt');
  const ports=state.stations.flatMap(station=>station.layout.kind==='single-platform'?station.layout.ports:[]),outward=(point:Vec3)=>ports.find(port=>{const node=state.railway.nodes.find(item=>item.id===port.nodeId)!;return Math.hypot(node.position.x-point.x,node.position.z-point.z)<.001;})!.outward;
  const anchors=suggestSketch(state,terrain,suggestion,trackClasses.local.constraints).points,a=outward(anchors[0]!),b=outward(anchors.at(-1)!),tangents={start:a,end:{x:-b.x,z:-b.z}};
  for(const wide of [false,true]) {
    const window=hydrateTerrainWindow(captureTerrainWindow(terrain,anchors,wide?1400:850)),candidates=generateWishCandidates({anchors,tangents,terrain:window,trackClass:trackClasses.local,candidateBudget:wide?15:9,maxOffsetM:wide?300:60,searchExpansionBudget:wide?12_000:6_000});
    const alternatives=evaluateCorridorAlternatives(candidates,terrain,trackClasses.local,true);if(!alternatives.length)continue;
    const cheapest=alternatives.reduce((best,item)=>item.cost<best.cost?item:best),chosen=cheapest.cost<alternatives[0]!.cost*.9?cheapest:alternatives[0]!;
    // The fixture is about sidings, not about money: the line is paid from a grant.
    const built=world.dispatch(buildCommand(world.snapshot(),chosen));if(!built.ok)throw new Error(built.reason);return stationId;
  }
  throw new Error('No buildable line to the town');
}

/** A halt on the best ground near a point, turned toward `partner`. */
export function haltNear(world:ReturnType<typeof builtOpening>,point:{x:number;z:number},partner:{x:number;z:number},reachM=300):Id<'station'> {
  const terrain=world.game.terrain,halt=stationDefinition('rural-halt')!;
  // The platform points the way the valley route leaves, not straight at the partner.
  const from={...point,y:terrain.sample(point.x,point.z).elevationM},walk=terrainFollowingSketch({from,to:{...partner,y:terrain.sample(partner.x,partner.z).elevationM},terrain,...trackClasses.local.constraints});
  if(walk)partner=walk.points.find(item=>Math.hypot(item.x-point.x,item.z-point.z)>=500)??partner;
  let best:{position:{x:number;z:number};orientationRad:number;cost:number;relief:number}|null=null;
  for(let dz=-reachM;dz<=reachM;dz+=75)for(let dx=-reachM;dx<=reachM;dx+=75){
    const position={x:point.x+dx,z:point.z+dz},orientationRad=suggestedStationOrientation(terrain,position,halt.platformLengthM,partner);if(orientationRad===null)continue;
    try{const site=surveyStationSite(terrain,position,orientationRad,halt.platformLengthM),sample=terrain.sample(position.x,position.z);if(sample.waterLevelM!==null&&sample.elevationM<sample.waterLevelM+2)continue;const relief=site.maxReliefM+Math.hypot(dx,dz)*.004;if(!best||relief<best.relief)best={position,orientationRad,cost:halt.purchaseCost+site.earthworkCost,relief};}catch{continue;}
  }
  if(!best)throw new Error('No ground for a halt');
  const placed=world.dispatch({type:'placeStation',position:best.position,orientationRad:best.orientationRad,classId:halt.id,expectedRevision:world.snapshot().railway.revision,quotedCost:best.cost});if(!placed.ok)throw new Error(placed.reason);
  return placed.createdIds[0] as Id<'station'>;
}
/** Joins two stations by the line "Suggest a route" proposes between their free rail ends. */
export function joinStations(world:ReturnType<typeof builtOpening>,a:Id<'station'>,b:Id<'station'>):void {
  const state=world.snapshot(),terrain=world.game.terrain,suggestion=suggestRoute(state,[a,b]);if(!suggestion||![a,b].includes(suggestion.from.stationId)||![a,b].includes(suggestion.to.stationId))throw new Error('No suggestion between the two stations');
  const ports=state.stations.flatMap(station=>station.layout.kind==='single-platform'?station.layout.ports:[]),outward=(point:Vec3)=>ports.find(port=>{const node=state.railway.nodes.find(item=>item.id===port.nodeId)!;return Math.hypot(node.position.x-point.x,node.position.z-point.z)<.001;})!.outward;
  const anchors=suggestSketch(state,terrain,suggestion,trackClasses.local.constraints).points,start=outward(anchors[0]!),end=outward(anchors.at(-1)!),tangents={start,end:{x:-end.x,z:-end.z}};
  for(const wide of [false,true]) {
    const window=hydrateTerrainWindow(captureTerrainWindow(terrain,anchors,wide?1400:850)),candidates=generateWishCandidates({anchors,tangents,terrain:window,trackClass:trackClasses.local,candidateBudget:wide?15:9,maxOffsetM:wide?300:60,searchExpansionBudget:wide?12_000:6_000});
    const alternatives=evaluateCorridorAlternatives(candidates,terrain,trackClasses.local,true);if(!alternatives.length)continue;
    const cheapest=alternatives.reduce((best,item)=>item.cost<best.cost?item:best),chosen=cheapest.cost<alternatives[0]!.cost*.9?cheapest:alternatives[0]!;
    const built=world.dispatch(buildCommand(world.snapshot(),chosen));if(!built.ok)throw new Error(built.reason);return;
  }
  throw new Error('No buildable line between the stations');
}
/** Tyne: the steel line. A harbour halt beside the export harbour, a halt at Sunderland beside the steelworks, and
 * the line carried on past the works to a halt east of the town. The rail side of the steelworks looks into a gully
 * that no branch from the north crosses on the ground, so the siding leaves the continuation south of the works;
 * its trains run out toward the east halt and turn there. Not joined to the opening line. */
export function tyneSteel(){
  const world=builtOpening('tyne'),first=world.snapshot(),at=(definitionId:string)=>first.industries.find(industry=>industry.definitionId===definitionId)!,port=at('freight-port').position,mine=at('iron-mine').position,works=at('steelworks'),town=first.towns[2]!;
  const harbour=haltNear(world,{x:(port.x+mine.x)/2,z:(port.z+mine.z)/2},town.position),sunderland=haltNear(world,town.position,port,150);
  joinStations(world,harbour,sunderland);
  const east=haltNear(world,{x:works.position.x+650,z:works.position.z+380},{x:works.position.x,z:works.position.z+340},120);
  joinStations(world,sunderland,east);
  const propose=(industryId:Id<'industry'>=works.id)=>sidingProposal(world.snapshot(),world.game.terrain,industryId);
  const connect=(industryId:Id<'industry'>=works.id)=>{const proposal=propose(industryId);if(!proposal.ok)throw new Error(`No siding: ${proposal.reason}`);const built=world.dispatch(sidingCommand(world.snapshot(),proposal));if(!built.ok)throw new Error(built.reason);return {proposal,stationId:built.createdIds.at(-1) as Id<'station'>};};
  return {...world,harbour,sunderland,east,worksId:works.id,propose,connect};
}

/** The opening line of the region carried on to the third town; the steelworks stands near it. */
export function steelCountry(region:Exclude<Region,'norway'>){
  const world=builtOpening(region),stationId=extendTo(world,2),steelworks=()=>world.snapshot().industries.find(industry=>industry.definitionId==='steelworks')!;
  const propose=(industryId:Id<'industry'>=steelworks().id)=>sidingProposal(world.snapshot(),world.game.terrain,industryId);
  /** Plans and builds the siding of a works; returns the loading point. */
  const connect=(industryId:Id<'industry'>=steelworks().id)=>{const proposal=propose(industryId);if(!proposal.ok)throw new Error(`No siding: ${proposal.reason}`);const built=world.dispatch(sidingCommand(world.snapshot(),proposal));if(!built.ok)throw new Error(built.reason);return {proposal,stationId:built.createdIds.at(-1) as Id<'station'>};};
  return {...world,stationId,steelworks,propose,connect};
}
