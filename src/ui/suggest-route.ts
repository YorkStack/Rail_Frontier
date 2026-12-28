import type {GameState,Id,Station,Vec3} from '../domain/model.js';
import {RailNetwork} from '../rail/graph.js';
import {railConnectionNodes} from './rail-connections.js';
import {straightLineNeedsStructure,straightLineWeightedM,terrainFollowingSketch} from '../rail/terrain-sketch.js';
import type {RailConstraints} from '../rail/constraints.js';
import type {Terrain} from '../world/terrain.js';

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

export interface SuggestedSketch {
  /** Wish path from one free rail end to the other; two points when the straight line is the suggestion. */
  points:Vec3[];
  /** True when the points follow the terrain instead of the straight line. */
  followsTerrain:boolean;
  /** Second try for a sketch along which the planner finds no buildable route. */
  fallback?:()=>Vec3[];
}

/** A terrain sketch replaces the straight line only when the shared cost model rates it this much cheaper. */
export const TERRAIN_SKETCH_ADVANTAGE=.9;

/**
 * The wish path behind "Suggest a route". A straight line that stays on the ground is kept.
 * When it would need a tunnel or bridge, the suggestion follows the lie of the land instead:
 * first a walk between the two station centres shows from which side the valley route reaches
 * each station, then the walk is repeated between the free rail ends facing that way.
 * Like every sketch this is only intent; the normal planner certifies and prices the route.
 */
export function suggestSketch(state:Readonly<GameState>,terrain:Terrain,suggestion:RouteSuggestion,limits:Pick<RailConstraints,'maxGrade'|'minRadiusM'>):SuggestedSketch {
  const straight:SuggestedSketch={points:[{...suggestion.from.point},{...suggestion.to.point}],followsTerrain:false};
  if(!straightLineNeedsStructure(suggestion.from.point,suggestion.to.point,terrain))return straight;
  const stations=[suggestion.from,suggestion.to].map(end=>state.stations.find(station=>station.id===end.stationId)),centres=stations.map(station=>station?stationCentre(state,station):null);
  if(!stations[0]||!stations[1]||!centres[0]||!centres[1])return straight;
  const survey=terrainFollowingSketch({from:centres[0],to:centres[1],terrain,...limits});if(!survey)return straight;
  // Which way does the valley route leave each station? Look a few hundred metres along the walk.
  const along=(points:readonly Vec3[],origin:Vec3)=>points.find(point=>Math.hypot(point.x-origin.x,point.z-origin.z)>=400)??points.at(-1)!;
  const free=new Set(railConnectionNodes(state).map(node=>node.id)),ends=stations.map((station,index)=>{
    const centre=centres[index]!,toward=along(index===0?survey.points:[...survey.points].reverse(),centre),fallback=index===0?suggestion.from.point:suggestion.to.point;
    if(station!.layout.kind!=='single-platform')return {point:fallback,outward:null};
    const port=[...station!.layout.ports].filter(candidate=>free.has(candidate.nodeId)).sort((a,b)=>(b.outward.x*(toward.x-centre.x)+b.outward.z*(toward.z-centre.z))-(a.outward.x*(toward.x-centre.x)+a.outward.z*(toward.z-centre.z)))[0];
    const point=port?state.railway.nodes.find(node=>node.id===port.nodeId)?.position:undefined;
    return point&&port?{point,outward:port.outward}:{point:fallback,outward:null};
  });
  const [start,end]=ends as [typeof ends[number],typeof ends[number]];
  const sketch=terrainFollowingSketch({from:start.point,to:end.point,...(start.outward?{startDirection:start.outward}:{}),...(end.outward?{endDirection:{x:-end.outward.x,z:-end.outward.z}}:{}),terrain,...limits});
  if(!sketch||sketch.weightedM>=straightLineWeightedM(suggestion.from.point,suggestion.to.point,terrain)*TERRAIN_SKETCH_ADVANTAGE)return straight;
  return {points:sketch.points,followsTerrain:true,fallback:sketch.drivable};
}
