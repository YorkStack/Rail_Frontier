import type {GameState,Id} from './model.js';

const serial=(id:string):number=>Number(id.split(':')[1]??0);
const ordinal=<T extends {id:string}>(items:readonly T[],id:string):number=>{const own=serial(id);return 1+items.filter(item=>serial(item.id)<own).length;};

/**
 * The running number a player sees for a train: 1 for the oldest train the company still owns, 2 for the
 * next. Entity ids count every object of the company and soon reach five digits, so they are never shown.
 */
export const trainNumber=(state:Pick<GameState,'trains'>,trainId:Id<'train'>|string):number=>ordinal(state.trains,trainId);
/** The running number of a line, counted like the trains. */
export const lineNumber=(state:Pick<GameState,'routes'>,routeId:Id<'route'>|string):number=>ordinal(state.routes,routeId);
/** A line is called by its two ends; lines with the same ends are told apart by a number from the second on. */
export function lineName(state:Pick<GameState,'routes'>,routeId:Id<'route'>|string,stopName:(id:Id<'station'>)=>string):string {
  const route=state.routes.find(item=>item.id===routeId);if(!route)return String(lineNumber(state,routeId));
  const ends=(item:{stops:readonly Id<'station'>[]})=>[item.stops[0],item.stops.at(-1)].join('|'),twins=state.routes.filter(item=>ends(item)===ends(route)),name=`${stopName(route.stops[0]!)}–${stopName(route.stops.at(-1)!)}`;
  return twins.length>1&&ordinal(twins,route.id)>1?`${name} (${ordinal(twins,route.id)})`:name;
}
/** A station that serves no town is called by the nearest one: the town, and a number from the second such station on. Null for a station with a town of its own, or when there is no town. */
export function stationNearTown(state:Pick<GameState,'stations'|'towns'|'railway'>,stationId:Id<'station'>|string):{townName:string;ordinal:number}|null {
  const nearest=(id:string)=>{const station=state.stations.find(item=>item.id===id),node=station&&state.railway.nodes.find(item=>item.id===station.nodeId);if(!station||station.townId||!node)return null;
    return [...state.towns].sort((a,b)=>Math.hypot(a.position.x-node.position.x,a.position.z-node.position.z)-Math.hypot(b.position.x-node.position.x,b.position.z-node.position.z)||a.id.localeCompare(b.id))[0]??null;};
  const town=nearest(stationId);if(!town)return null;
  return {townName:town.name,ordinal:ordinal(state.stations.filter(station=>station.layout.kind!=='works-siding'&&nearest(station.id)?.id===town.id),stationId)};
}

/** 1 for the first station of a town, 2 for the next one built in the same town: two stations must not carry one name. */
export function stationTownOrdinal(state:Pick<GameState,'stations'>,stationId:Id<'station'>|string):number {
  const station=state.stations.find(item=>item.id===stationId);if(!station?.townId)return 1;
  return ordinal(state.stations.filter(item=>item.townId===station.townId&&item.layout.kind!=='works-siding'),stationId);
}
