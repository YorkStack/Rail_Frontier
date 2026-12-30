import type {GameState,Id,Traversal} from '../domain/model.js';
import type {RailNetwork} from '../rail/graph.js';
import {stationStopNodes} from '../rail/station-layout.js';

/**
 * The way out of a station for a standing train. It leaves from the platform track it stands on where that
 * track leads to the destination. A bay track joins the line on one side only, so from there the other side
 * of the station cannot be reached: the train is then shunted to a platform track of the same station that does
 * lead there, a free one first. Null when no track of the station leads to the destination.
 */
export function departurePath(state:Pick<GameState,'stations'|'trains'|'railway'>,network:Pick<RailNetwork,'findPath'>,here:Id<'node'>,destination:Id<'node'>):Traversal[]|null {
  const direct=network.findPath(here,destination);if(direct)return direct;
  const station=state.stations.find(item=>stationStopNodes(item).includes(here));if(!station)return null;
  const edges=new Map(state.railway.edges.map(edge=>[edge.id,edge]));
  const occupied=(node:Id<'node'>)=>state.trains.some(train=>{const leg=train.motion.path[train.motion.leg],edge=leg&&edges.get(leg.edgeId);return edge!==undefined&&(train.motion.distanceM===0||train.motion.arrived)&&(edge.from===node||edge.to===node);});
  const ways=stationStopNodes(station).filter(node=>node!==here).flatMap(node=>{const path=network.findPath(node,destination);return path?[{path,taken:occupied(node)}]:[];});
  return (ways.find(way=>!way.taken)??ways[0])?.path??null;
}
