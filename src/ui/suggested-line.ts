import {trackClasses} from '../content/track-classes.js';
import type {GameState,Id,Vec3} from '../domain/model.js';
import {evaluateCorridorAlternatives,type CorridorAlternative} from '../rail/corridor-alternatives.js';
import {captureTerrainWindow,hydrateTerrainWindow} from '../rail/terrain-window.js';
import {generateWishCandidates} from '../rail/wish-corridor.js';
import type {Terrain} from '../world/terrain.js';
import {clearOptions} from './branch-planning.js';
import {suggestRoute,suggestSketch} from './suggest-route.js';

/**
 * The line "Suggest a route" would offer between two stations without track between them, priced by the planner:
 * the same sketch, the same search (narrow first, wide when nothing fits) and the same default as the track tool
 * (the first option, unless another is more than a tenth cheaper). Null when the two cannot be joined that way.
 * It runs the whole search in one go, so it is for a building order and for tools, not for every frame.
 */
export function suggestedLine(state:Readonly<GameState>,terrain:Terrain,stationIds:readonly [Id<'station'>,Id<'station'>],classId:keyof typeof trackClasses='local'):CorridorAlternative|null {
  const suggestion=suggestRoute(state,stationIds);if(!suggestion||!stationIds.includes(suggestion.from.stationId)||!stationIds.includes(suggestion.to.stationId))return null;
  const trackClass=trackClasses[classId],sketch=suggestSketch(state,terrain,suggestion,trackClass.constraints);
  const ports=state.stations.flatMap(station=>station.layout.kind==='single-platform'?station.layout.ports:[]),outward=(point:Vec3)=>ports.find(port=>{const node=state.railway.nodes.find(item=>item.id===port.nodeId);return node!==undefined&&Math.hypot(node.position.x-point.x,node.position.z-point.z)<.001;})?.outward;
  const attempt=(anchors:Vec3[]):CorridorAlternative|null=>{
    const a=outward(anchors[0]!),b=outward(anchors.at(-1)!);if(!a||!b)return null;
    for(const wide of [false,true]) {
      const window=hydrateTerrainWindow(captureTerrainWindow(terrain,anchors,wide?1400:850));
      const candidates=generateWishCandidates({anchors,tangents:{start:a,end:{x:-b.x,z:-b.z}},terrain:window,trackClass,candidateBudget:wide?15:9,maxOffsetM:wide?300:60,searchExpansionBudget:wide?12_000:6_000});
      const alternatives=clearOptions(evaluateCorridorAlternatives(candidates,terrain,trackClass,true),state as GameState);
      if(alternatives.length){const cheapest=alternatives.reduce((best,item)=>item.cost<best.cost?item:best);return cheapest.cost<alternatives[0]!.cost*.9?cheapest:alternatives[0]!;}
    }
    return null;
  };
  return attempt(sketch.points)??(sketch.fallback?attempt(sketch.fallback()):null);
}
