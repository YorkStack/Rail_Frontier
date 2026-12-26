/** Which parts of the railway and of a running train lie inside a tunnel. No Three.js here:
 * tunnel-view.ts draws what these functions report, tests/tunnel-view.test.ts pins them. */
import type {Id,Traversal,Vec3} from '../domain/model.js';
import type {OperationsState} from '../domain/operations.js';

export type TunnelViewMode='auto'|'always'|'off';
export const tunnelViewModes:readonly TunnelViewMode[]=['auto','always','off'];
export const resolveTunnelViewMode=(value:unknown):TunnelViewMode=>tunnelViewModes.includes(value as TunnelViewMode)?value as TunnelViewMode:'auto';
export const nextTunnelViewMode=(mode:TunnelViewMode):TunnelViewMode=>tunnelViewModes[(tunnelViewModes.indexOf(mode)+1)%tunnelViewModes.length]!;

/** One saved tunnel span, listed in the running direction of its run. */
export interface TunnelSection {readonly edgeId:Id<'edge'>;readonly startM:number;readonly endM:number;readonly reverse:boolean}
/** A tunnel as the player sees it: portal to portal, across as many track edges as it takes. */
export interface TunnelRun {readonly id:string;readonly sections:readonly TunnelSection[];readonly lengthM:number;readonly portalStart:boolean;readonly portalEnd:boolean}
export interface TunnelEdge {readonly id:Id<'edge'>;readonly from:Id<'node'>;readonly to:Id<'node'>}

const TOUCH_M=.05;

/** Joins the saved tunnel spans of neighbouring edges. A drawn line is split into many curves, so
 * one mountain often holds several spans; only its outer ends are portals. */
export function collectTunnelRuns(edges:readonly TunnelEdge[],lengthOf:(id:Id<'edge'>)=>number|undefined,infrastructure:OperationsState['infrastructure']):TunnelRun[] {
  interface Piece {edgeId:Id<'edge'>;startM:number;endM:number;ends:[string|null,string|null]}
  const pieces:Piece[]=[];
  for(const edge of [...edges].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)){
    const lengthM=lengthOf(edge.id),spans=infrastructure[edge.id]?.spans;if(lengthM===undefined||!spans)continue;
    let open:Piece|null=null;
    for(const span of [...spans].sort((a,b)=>a.startM-b.startM)){
      if(span.kind!=='tunnel'){open=null;continue;}
      const startM=Math.max(0,span.startM),endM=Math.min(lengthM,span.endM);if(endM-startM<=1e-6)continue;
      if(open&&startM-open.endM<=TOUCH_M)open.endM=endM;
      else{open={edgeId:edge.id,startM,endM,ends:[null,null]};pieces.push(open);}
    }
    for(const piece of pieces)if(piece.edgeId===edge.id){if(piece.startM<=TOUCH_M)piece.ends[0]=edge.from;if(piece.endM>=lengthM-TOUCH_M)piece.ends[1]=edge.to;}
  }
  const atNode=new Map<string,Piece[]>();
  for(const piece of pieces)for(const node of piece.ends)if(node!==null)atNode.set(node,[...(atNode.get(node)??[]),piece]);
  // Underground junctions end a run without a portal; two pieces meeting at a node are one tunnel.
  const partner=(piece:Piece,node:string|null)=>{const list=node===null?[]:atNode.get(node)!;return list.length===2?list.find(other=>other!==piece):undefined;};
  const used=new Set<Piece>(),runs:TunnelRun[]=[];
  for(const seed of pieces){
    if(used.has(seed))continue;
    let first=seed,entry:0|1=0;const seen=new Set([seed]);
    for(let previous=partner(first,first.ends[entry]);previous&&!seen.has(previous);previous=partner(first,first.ends[entry])){const node:string|null=first.ends[entry];seen.add(previous);first=previous;entry=first.ends[0]===node?1:0;}
    const sections:TunnelSection[]=[],portalAt=(node:string|null)=>node===null||atNode.get(node)!.length===1;
    const portalStart=portalAt(first.ends[entry]);let lengthM=0,portalEnd=true;
    for(let piece:Piece|undefined=first,from=entry;piece&&!used.has(piece);){
      used.add(piece);sections.push({edgeId:piece.edgeId,startM:piece.startM,endM:piece.endM,reverse:from===1});lengthM+=piece.endM-piece.startM;
      const exit:string|null=piece.ends[from===0?1:0];portalEnd=portalAt(exit);const next=partner(piece,exit);if(next)from=next.ends[0]===exit?0:1;piece=next;
    }
    runs.push({id:`${sections[0]!.edgeId}@${Math.round(sections[0]!.startM)}`,sections,lengthM,portalStart,portalEnd});
  }
  return runs;
}

/** A tunnel along the path of one train, in metres from the start of that path. */
export interface PathTunnel {startM:number;endM:number;runId:string}

export function tunnelsOnPath(path:readonly Traversal[],lengthOf:(id:Id<'edge'>)=>number|undefined,runs:readonly TunnelRun[]):PathTunnel[] {
  const result:PathTunnel[]=[];let offset=0;
  for(const leg of path){
    const lengthM=lengthOf(leg.edgeId);if(lengthM===undefined)return [];
    const here:PathTunnel[]=[];
    for(const run of runs)for(const section of run.sections)if(section.edgeId===leg.edgeId)here.push(leg.reverse?{startM:offset+lengthM-section.endM,endM:offset+lengthM-section.startM,runId:run.id}:{startM:offset+section.startM,endM:offset+section.endM,runId:run.id});
    for(const next of here.sort((a,b)=>a.startM-b.startM)){const last=result.at(-1);if(last&&next.startM-last.endM<=TOUCH_M*2)last.endM=next.endM;else result.push(next);}
    offset+=lengthM;
  }
  return result;
}

/** Vehicles this close to a portal are cut at the portal plane; farther in, the bend of the track could put them on its wrong side. */
export const PORTAL_CUT_M=40;
export interface VehicleCover {
  readonly state:'open'|'portal'|'underground';
  readonly runId:string|null;
  /** Nearest portal, when it matters for this vehicle: its path chainage and the direction (+1/-1) into the rock. */
  readonly cut:{readonly atM:number;readonly inward:1|-1}|null;
}
const OPEN:VehicleCover={state:'open',runId:null,cut:null};

export function vehicleCover(tunnels:readonly PathTunnel[],centreM:number,lengthM:number):VehicleCover {
  const rear=centreM-lengthM/2,front=centreM+lengthM/2;
  for(const tunnel of tunnels){
    if(front<=tunnel.startM||rear>=tunnel.endM)continue;
    const fromStart=centreM-tunnel.startM,fromEnd=tunnel.endM-centreM,near=Math.min(fromStart,fromEnd);
    return {state:rear>=tunnel.startM&&front<=tunnel.endM?'underground':'portal',runId:tunnel.runId,cut:near>PORTAL_CUT_M?null:fromStart<=fromEnd?{atM:tunnel.startM,inward:1}:{atM:tunnel.endM,inward:-1}};
  }
  return OPEN;
}

/** The tunnel the head of a train is in, or the next one within `aheadM`. */
export function headTunnel(tunnels:readonly PathTunnel[],headM:number,aheadM=0):{runId:string;inside:boolean;remainingM:number;lengthM:number}|null {
  const tunnel=tunnels.find(item=>headM<item.endM&&headM>item.startM-aheadM);
  return tunnel?{runId:tunnel.runId,inside:headM>=tunnel.startM,remainingM:tunnel.endM-headM,lengthM:tunnel.endM-tunnel.startM}:null;
}

/** Distance left as shown to the player: calm steps instead of a running counter. */
export const roundedRemainingM=(remainingM:number):number=>{const step=remainingM>200?20:10;return Math.max(step,Math.ceil(remainingM/step)*step);};

/** Extra camera height that carries the follow camera over the mountain and back down again.
 * It eases with the distance travelled, so it looks the same at every game speed and stands still in a pause. */
export function followLift(currentM:number,neededM:number,floorM:number,travelledM:number):number {
  const eased=currentM+(Math.max(0,neededM)-currentM)*(1-Math.exp(-Math.max(0,travelledM)/28));
  return Math.max(0,floorM,eased);
}

/** Vertical plane through a portal as (nx,nz,d): nx*x+nz*z+d is the distance into the rock in metres. */
export function portalPlane(at:Vec3,before:Vec3,after:Vec3,inward:1|-1):{x:number;z:number;d:number} {
  const dx=(after.x-before.x)*inward,dz=(after.z-before.z)*inward,length=Math.hypot(dx,dz)||1,x=dx/length,z=dz/length;
  return {x,z,d:-(x*at.x+z*at.z)};
}
