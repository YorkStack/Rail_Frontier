import type { Id, RailGraph, Traversal } from '../domain/model.js';
import { compileCurve, distance, type TrackGeometry } from './geometry.js';
import { derivative } from './constraints.js';
export function compileGraph(graph: RailGraph): Map<Id<'edge'>, TrackGeometry> {
  const nodes=new Map(graph.nodes.map(n=>[n.id,n]));
  if(nodes.size!==graph.nodes.length) throw new Error('Duplicate rail node');
  const result=new Map<Id<'edge'>,TrackGeometry>();
  for(const edge of graph.edges) {
    const from=nodes.get(edge.from),to=nodes.get(edge.to);
    if(!from || !to || result.has(edge.id) || edge.from===edge.to || !Number.isFinite(edge.speedLimitMps) || edge.speedLimitMps<=0) throw new Error('Invalid rail edge');
    if(distance(from.position,edge.curve.p0)>0.001 || distance(to.position,edge.curve.p3)>0.001) throw new Error('Edge endpoint differs from graph node');
    result.set(edge.id,compileCurve(edge.curve));
  }
  return result;
}
type Candidate={node:string;cost:number;state:number};
class MinHeap {
  private values:Candidate[]=[];
  private less(a:Candidate,b:Candidate):boolean {return a.cost<b.cost||a.cost===b.cost&&a.node.localeCompare(b.node)<0;}
  push(item:Candidate):void {let i=this.values.push(item)-1;while(i>0){const parent=(i-1)>>1;if(!this.less(item,this.values[parent]!))break;this.values[i]=this.values[parent]!;i=parent;}this.values[i]=item;}
  pop():Candidate|undefined {
    const first=this.values[0],last=this.values.pop();if(!last||this.values.length===0)return first;
    let i=0;while(i*2+1<this.values.length){let child=i*2+1;if(child+1<this.values.length&&this.less(this.values[child+1]!,this.values[child]!))child++;if(!this.less(this.values[child]!,last))break;this.values[i]=this.values[child]!;i=child;}this.values[i]=last;return first;
  }
}
/** Two track ends continue each other when their directions differ by less than this. */
export const SMOOTH_JOIN_COS=Math.cos(.02);
/** Extra running time for using a passing-loop track against its direction; a path still exists. */
export const WRONG_DIRECTION_PENALTY_S=3600;
interface Leg {key:string;traversal:Traversal;from:Id<'node'>;to:Id<'node'>;cost:number;startDirection:[number,number,number];endDirection:[number,number,number]}
const unit=(v:{x:number;y:number;z:number},sign:number):[number,number,number]=>{const l=Math.hypot(v.x,v.y,v.z)||1;return [v.x/l*sign,v.y/l*sign,v.z/l*sign];};
/** Immutable network snapshot; rebuild once per graph revision, reuse for all train queries.
 * Paths follow the rails: at a node a train continues only onto track that leaves in its own
 * direction. A node marked `turnout` never lets a train pass from one leg into the other. Joins
 * without that mark keep the older, looser rule as a fallback, so lines built before turnouts
 * existed stay usable. */
export class RailNetwork {
  readonly geometry:ReadonlyMap<Id<'edge'>,TrackGeometry>;
  readonly revision:number;
  private readonly legs:Leg[]=[];
  private readonly leaving=new Map<Id<'node'>,number[]>();
  private readonly turnouts=new Set<Id<'node'>>();
  /** Per pass (0 strict, 1 legacy): the legs a train may take after each leg. */
  private readonly next:[(number[]|undefined)[],(number[]|undefined)[]]=[[],[]];
  constructor(graph:RailGraph) {
    this.revision=graph.revision;this.geometry=compileGraph(structuredClone(graph));
    for(const node of graph.nodes){this.leaving.set(node.id,[]);if(node.turnout)this.turnouts.add(node.id);}
    for(const edge of [...graph.edges].sort((a,b)=>a.id.localeCompare(b.id))) {
      const cost=this.geometry.get(edge.id)!.lengthM/edge.speedLimitMps,d0=derivative(edge.curve,0),d1=derivative(edge.curve,1);
      const add=(reverse:boolean)=>{
        const wrong=edge.preferred!==undefined&&(edge.preferred==='forward')===reverse;
        this.leaving.get(reverse?edge.to:edge.from)!.push(this.legs.push({key:`${edge.id}${reverse?'-':'+'}`,traversal:{edgeId:edge.id,reverse},from:reverse?edge.to:edge.from,to:reverse?edge.from:edge.to,cost:cost+(wrong?WRONG_DIRECTION_PENALTY_S:0),startDirection:reverse?unit(d1,-1):unit(d0,1),endDirection:reverse?unit(d0,-1):unit(d1,1)})-1);
      };
      add(false);add(true);
    }
  }
  private continuations(index:number,pass:0|1):number[] {
    const cached=this.next[pass][index];if(cached)return cached;
    const leg=this.legs[index]!,options=(this.leaving.get(leg.to)??[]).filter(other=>this.legs[other]!.traversal.edgeId!==leg.traversal.edgeId);
    const dot=(other:number)=>{const b=this.legs[other]!.startDirection,a=leg.endDirection;return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];};
    let result=options.filter(other=>dot(other)>=SMOOTH_JOIN_COS);
    if(!this.turnouts.has(leg.to)) {
      if(pass===1)result=options;
      else if(result.length===0)result=options.filter(other=>dot(other)>0);
    }
    this.next[pass][index]=result;return result;
  }
  private search(from:Id<'node'>,to:Id<'node'>,pass:0|1):Traversal[]|null {
    const costs=new Map<number,number>(),previous=new Map<number,number>(),queue=new MinHeap();
    for(const index of this.leaving.get(from)!){const leg=this.legs[index]!;costs.set(index,leg.cost);queue.push({node:leg.key,cost:leg.cost,state:index});}
    let item;
    while((item=queue.pop())) {
      if(item.cost!==costs.get(item.state))continue;
      const leg=this.legs[item.state]!;
      if(leg.to===to){const path:Traversal[]=[];let cursor:number|undefined=item.state;while(cursor!==undefined){path.push({...this.legs[cursor]!.traversal});cursor=previous.get(cursor);}return path.reverse();}
      for(const other of this.continuations(item.state,pass)) {const candidate=item.cost+this.legs[other]!.cost;if(candidate<(costs.get(other)??Infinity)){costs.set(other,candidate);previous.set(other,item.state);queue.push({node:this.legs[other]!.key,cost:candidate,state:other});}}
    }
    return null;
  }
  /** The fastest way to `to` that begins with the given piece of track in the given direction:
   * for a train that is already on its way and must end somewhere else. Null when the rails do not lead there. */
  findPathVia(first:Traversal,to:Id<'node'>):Traversal[]|null {
    const start=this.legs.findIndex(leg=>leg.traversal.edgeId===first.edgeId&&leg.traversal.reverse===first.reverse);if(start<0||!this.leaving.has(to))return null;
    for(const pass of [0,1] as const) {
      const costs=new Map<number,number>([[start,0]]),previous=new Map<number,number>(),queue=new MinHeap();queue.push({node:this.legs[start]!.key,cost:0,state:start});let item;
      while((item=queue.pop())) {
        if(item.cost!==costs.get(item.state))continue;
        if(this.legs[item.state]!.to===to){const path:Traversal[]=[];let cursor:number|undefined=item.state;while(cursor!==undefined){path.push({...this.legs[cursor]!.traversal});cursor=previous.get(cursor);}return path.reverse();}
        for(const other of this.continuations(item.state,pass)){const candidate=item.cost+this.legs[other]!.cost;if(candidate<(costs.get(other)??Infinity)){costs.set(other,candidate);previous.set(other,item.state);queue.push({node:this.legs[other]!.key,cost:candidate,state:other});}}
      }
    }
    return null;
  }
  findPath(from:Id<'node'>,to:Id<'node'>):Traversal[]|null {
    if(!this.leaving.has(from)||!this.leaving.has(to))throw new Error('Unknown path endpoint');
    if(from===to)return [];
    return this.search(from,to,0)??this.search(from,to,1);
  }
}
export function findPath(graph:RailGraph,from:Id<'node'>,to:Id<'node'>):Traversal[]|null {return new RailNetwork(graph).findPath(from,to);}
