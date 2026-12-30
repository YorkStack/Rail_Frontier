import type {GameState,Id} from '../domain/model.js';

/** Construction targets, excluding implementation nodes between alignment segments. */
export function railConnectionNodes(state:Readonly<GameState>) {
  const stops=new Set(state.stations.flatMap(s=>s.layout.kind==='single-platform'||s.layout.kind==='works-siding'?[s.layout.stopNodeId]:[]));
  const ports=new Set(state.stations.flatMap(s=>s.layout.kind==='single-platform'?s.layout.ports.map(p=>p.nodeId):[]));
  const degree=new Map<Id<'node'>,number>();
  for(const edge of state.railway.edges)for(const id of [edge.from,edge.to])degree.set(id,(degree.get(id)??0)+1);
  return state.railway.nodes.filter(node=>!stops.has(node.id)&&(ports.has(node.id)?(degree.get(node.id)??0)<2:degree.get(node.id)!==2));
}

export interface LabelBox {x:number;y:number;width:number;height:number;priority:number;}
/** Keep selected labels first, then station names; circle buttons remain available. */
export function visibleConnectionLabels(boxes:LabelBox[]):Set<number> {
  const accepted:number[]=[];
  for(const {index,box} of boxes.map((box,index)=>({box,index})).sort((a,b)=>b.box.priority-a.box.priority)) {
    if(accepted.every(index=>{const other=boxes[index]!;return box.x+box.width+8<=other.x||other.x+other.width+8<=box.x||box.y+box.height+8<=other.y||other.y+other.height+8<=box.y;}))accepted.push(index);
  }
  return new Set(accepted);
}

/**
 * Finds room for one map label among those already placed: its own spot, then up to `maxSteps` label
 * heights above it, then below it. Returns the signed number of steps (positive is up) and records
 * the box, or null when every slot is taken.
 */
export function placeLabel(placed:LabelBox[],box:LabelBox,maxSteps:number,gap=6):number|null {
  const steps=[0,...Array.from({length:maxSteps},(_,index)=>index+1),...Array.from({length:maxSteps},(_,index)=>-index-1)];
  for(const step of steps) {
    const candidate={...box,y:box.y-step*(box.height+gap)};
    if(placed.every(other=>candidate.x+candidate.width+gap<=other.x||other.x+other.width+gap<=candidate.x||candidate.y+candidate.height+gap<=other.y||other.y+other.height+gap<=candidate.y)){placed.push(candidate);return step;}
  }
  return null;
}

export interface NamedConnection {nodeId:Id<'node'>;kind:'loop'|'line-end'|'junction';/** The passing loop it belongs to. */loopKey:string|null;/** Nearest town, to call it by. */townId:Id<'town'>|null;/** 1 for the first connection of this kind near this town, 2 for the next. */ordinal:number}
/**
 * Names for the places on open line where new track can start: one entry per passing loop instead of one per
 * turnout, and line ends and junctions called by the nearest town, numbered where two share a name. Without
 * this the planner lists several identical "rail connection" buttons once loops exist.
 */
export function namedConnections(state:Readonly<GameState>,nodes:readonly {id:Id<'node'>;position:{x:number;z:number}}[]):NamedConnection[] {
  const degree=new Map<Id<'node'>,number>();for(const edge of state.railway.edges)for(const id of [edge.from,edge.to])degree.set(id,(degree.get(id)??0)+1);
  const loops=state.operations.network.loops,seenLoops=new Set<string>(),counts=new Map<string,number>(),result:NamedConnection[]=[];
  const nearestTown=(position:{x:number;z:number})=>[...state.towns].sort((a,b)=>Math.hypot(a.position.x-position.x,a.position.z-position.z)-Math.hypot(b.position.x-position.x,b.position.z-position.z)||a.id.localeCompare(b.id))[0]?.id??null;
  for(const node of [...nodes].sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}))) {
    const loop=loops.find(item=>item.nodeA===node.id||item.nodeB===node.id);
    if(loop){if(seenLoops.has(loop.key))continue;seenLoops.add(loop.key);}
    const kind=loop?'loop' as const:(degree.get(node.id)??0)<=1?'line-end' as const:'junction' as const,townId=loop?loop.townId:nearestTown(node.position),name=loop?`loop|${loop.townId}|${loop.direction}`:`${kind}|${townId}`,ordinal=(counts.get(name)??0)+1;
    counts.set(name,ordinal);result.push({nodeId:node.id,kind,loopKey:loop?.key??null,townId,ordinal});
  }
  return result;
}

/** The horizontal centre for a map sign of this width so that all of it stays inside the window, `margin` pixels from its edges. */
export const labelInside=(centreX:number,width:number,windowWidth:number,margin=8):number=>width+2*margin>=windowWidth?windowWidth/2:Math.max(width/2+margin,Math.min(windowWidth-width/2-margin,centreX));
