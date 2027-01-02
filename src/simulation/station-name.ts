import {stationDefinition,worksReachM} from '../content/stations.js';
import {stationNearTown,stationTownOrdinal} from '../domain/names.js';
import type {GameState,Id,Industry} from '../domain/model.js';

/**
 * What a station is called after: its town, else the works it stands at, else the nearest town (blind test 3: the
 * colliery station and the harbour station were "station near North Shields" and "station near North Shields 2",
 * and texts that had no name at all said "Bahnhof–Bahnhof" or "town:0–town:0"). One rule for the map, the office
 * and the adviser. Null for a private siding, which is named after its works elsewhere, and for an unknown station.
 */
export type StationPlace=
  | {kind:'town';name:string;ordinal:number}
  | {kind:'works';definitionId:string;ordinal:number}
  | {kind:'near';townName:string;ordinal:number};

const serial=(id:string):number=>Number(id.split(':')[1]??0);
type View=Pick<GameState,'stations'|'towns'|'railway'|'industries'>;
/** The works nearest a station that serves no town, within the reach a works loads at. */
function worksAt(state:View,stationId:string):Industry|null {
  const station=state.stations.find(item=>item.id===stationId),node=station&&state.railway.nodes.find(item=>item.id===station.nodeId),definition=station&&stationDefinition(station.classId);
  if(!station||!node||!definition||station.townId||station.layout.kind==='works-siding')return null;
  const reach=worksReachM(definition),far=(industry:Industry)=>Math.hypot(industry.position.x-node.position.x,industry.position.z-node.position.z);
  return [...state.industries].filter(industry=>far(industry)<=reach).sort((a,b)=>far(a)-far(b)||a.id.localeCompare(b.id))[0]??null;
}
export function stationPlace(state:View,stationId:Id<'station'>|string):StationPlace|null {
  const station=state.stations.find(item=>item.id===stationId);if(!station||station.layout.kind==='works-siding')return null;
  const town=state.towns.find(item=>item.id===station.townId);if(town)return {kind:'town',name:town.name,ordinal:stationTownOrdinal(state,stationId)};
  const works=worksAt(state,stationId);
  if(works)return {kind:'works',definitionId:works.definitionId,ordinal:1+state.stations.filter(other=>serial(other.id)<serial(station.id)&&worksAt(state,other.id)?.id===works.id).length};
  const near=stationNearTown(state,stationId);return near?{kind:'near',townName:near.townName,ordinal:near.ordinal}:null;
}
