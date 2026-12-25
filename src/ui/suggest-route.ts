import type {GameState,Id,Station,Vec3} from '../domain/model.js';
import {RailNetwork} from '../rail/graph.js';
import {railConnectionNodes} from './rail-connections.js';

export interface RouteSuggestion {
  from:{stationId:Id<'station'>;point:Vec3};
  to:{stationId:Id<'station'>;point:Vec3};
  /** Straight-line distance between the two chosen rail ends. */
  distanceM:number;
}

const stationCentre=(state:Pick<GameState,'railway'>,station:Station)=>station.layout.kind==='single-platform'?station.layout.pad.center:state.railway.nodes.find(node=>node.id===station.nodeId)?.position??null;

/** The free rail end of a station that faces the target; null when every end is already used. */
export function freeStationEnd(state:Readonly<GameState>,station:Station,target:{x:number;z:number},free:ReadonlySet<Id<'node'>>=new Set(railConnectionNodes(state).map(node=>node.id))):Vec3|null {
  const centre=stationCentre(state,station);if(!centre)return null;
  if(station.layout.kind!=='single-platform'){const node=state.railway.nodes.find(item=>item.id===station.nodeId);return node&&free.has(node.id)?node.position:null;}
  const facing=(outward:{x:number;z:number})=>outward.x*(target.x-centre.x)+outward.z*(target.z-centre.z);
  const port=[...station.layout.ports].filter(candidate=>free.has(candidate.nodeId)).sort((a,b)=>facing(b.outward)-facing(a.outward))[0];
  return port?state.railway.nodes.find(node=>node.id===port.nodeId)?.position??null:null;
}

/**
 * Picks the two stations a beginner most likely wants to join next: the preferred pair when given
 * (the two tutorial stations), otherwise the nearest pair without a track connection.
 * It only selects end points; the route itself always comes from the normal planner.
 */
export function suggestRoute(state:Readonly<GameState>,preferred:readonly Id<'station'>[]=[]):RouteSuggestion|null {
  if(state.stations.length<2)return null;
  const network=new RailNetwork(state.railway),free=new Set(railConnectionNodes(state).map(node=>node.id)),candidates:(RouteSuggestion&{preferred:boolean})[]=[];
  for(let i=0;i<state.stations.length;i++)for(let j=i+1;j<state.stations.length;j++) {
    const a=state.stations[i]!,b=state.stations[j]!,centreA=stationCentre(state,a),centreB=stationCentre(state,b);
    if(!centreA||!centreB||network.findPath(a.nodeId,b.nodeId))continue;
    const pointA=freeStationEnd(state,a,centreB,free),pointB=freeStationEnd(state,b,centreA,free);if(!pointA||!pointB)continue;
    candidates.push({from:{stationId:a.id,point:pointA},to:{stationId:b.id,point:pointB},distanceM:Math.hypot(pointA.x-pointB.x,pointA.z-pointB.z),preferred:preferred.includes(a.id)&&preferred.includes(b.id)});
  }
  const best=candidates.sort((a,b)=>Number(b.preferred)-Number(a.preferred)||a.distanceM-b.distanceM||a.from.stationId.localeCompare(b.from.stationId))[0];
  if(!best)return null;
  const ordered=preferred.length&&preferred.indexOf(best.to.stationId)>=0&&preferred.indexOf(best.to.stationId)<preferred.indexOf(best.from.stationId);
  return ordered?{from:best.to,to:best.from,distanceM:best.distanceM}:{from:best.from,to:best.to,distanceM:best.distanceM};
}
