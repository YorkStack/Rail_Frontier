import type {GameState,Id,Vec3} from '../domain/model.js';
import {CLEAR_STOP_MARGIN_M} from '../content/turnouts.js';
import {derivative} from '../rail/constraints.js';
import {pointAt,type TrackGeometry} from '../rail/geometry.js';
import {loopTracks} from '../simulation/occupancy.js';

/** How one edge's plain track is drawn where a turnout or a neighbouring track changes it. */
export interface TrackOptions {
  /** Stretches (metres from the edge's start) without ordinary sleepers: turnout timbers lie there. */
  sleeperGaps:[number,number][];
  /** The ballast bed is drawn this much lower, so the neighbouring bed covers it where both overlap. */
  bedDropM:number;
}
export interface Placed {x:number;y:number;z:number;yaw:number;lengthM:number}
export interface TurnoutVisual {nodeId:Id<'node'>;hand:1|-1;timbers:Placed[];frog:Placed|null;checkRails:Placed[];stand:Placed;rods:Placed[]}
export interface SignalVisual {x:number;y:number;z:number;yaw:number;trackEdgeId:Id<'edge'>;beyondEdgeId:Id<'edge'>|null}
export interface TurnoutLayout {options:Map<Id<'edge'>,TrackOptions>;turnouts:TurnoutVisual[];signals:SignalVisual[]}

const GAUGE_HALF_M=.7175,SLEEPER_M=2.6,TIMBER_STEP_M=.6,BED_DROP_M=.03;
/** Exit signals of a station stand this far inside the throat turnout: at the clearance point of the standard turnout. */
const THROAT_SIGNAL_M=44;
type Geometry=ReadonlyMap<Id<'edge'>,TrackGeometry>;
interface Walk {lengthM:number;at(distanceM:number):{position:Vec3;tx:number;tz:number;edgeId:Id<'edge'>;edgeDistanceM:number};pieces:{edgeId:Id<'edge'>;startM:number;lengthM:number;reverse:boolean}[]}

function parameterAt(track:TrackGeometry,distanceM:number):number {
  const s=Math.max(0,Math.min(track.lengthM,distanceM));let lo=0,hi=track.samples.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(track.samples[m]!.distanceM<s)lo=m;else hi=m;}
  const a=track.samples[lo]!,b=track.samples[hi]!;return b.distanceM===a.distanceM?a.t:a.t+(b.t-a.t)*(s-a.distanceM)/(b.distanceM-a.distanceM);
}
/** Track leaving `nodeId` over `firstEdge`, followed through plain joins for up to `limitM`. */
function walkFrom(state:Pick<GameState,'railway'>,geometry:Geometry,nodeId:Id<'node'>,firstEdge:Id<'edge'>,limitM:number):Walk {
  const edges=new Map(state.railway.edges.map(edge=>[edge.id,edge])),pieces:Walk['pieces']=[];let node=nodeId,edgeId:Id<'edge'>|undefined=firstEdge,lengthM=0;
  while(edgeId&&lengthM<limitM&&pieces.length<40) {
    const edge=edges.get(edgeId)!,track=geometry.get(edgeId);if(!track)break;const reverse=edge.to===node;pieces.push({edgeId,startM:lengthM,lengthM:track.lengthM,reverse});lengthM+=track.lengthM;node=reverse?edge.from:edge.to;
    const next=state.railway.edges.filter(item=>(item.from===node||item.to===node)&&item.id!==edgeId);edgeId=next.length===1?next[0]!.id:undefined;
  }
  return {lengthM,pieces,at(distanceM){
    const s=Math.max(0,Math.min(lengthM,distanceM));let piece=pieces[0]!;for(const item of pieces){if(item.startM<=s)piece=item;else break;}
    const track=geometry.get(piece.edgeId)!,along=Math.min(piece.lengthM,s-piece.startM),edgeDistanceM=piece.reverse?piece.lengthM-along:along,t=parameterAt(track,edgeDistanceM),d=derivative(track.curve,t),h=Math.hypot(d.x,d.z)||1,sign=piece.reverse?-1:1;
    return {position:pointAt(track.curve,t),tx:d.x/h*sign,tz:d.z/h*sign,edgeId:piece.edgeId,edgeDistanceM};
  }};
}
const number=(id:string)=>Number(id.split(':')[1]);

/** Everything the renderer needs to draw turnouts and loop signals, derived from the railway alone. */
export function turnoutLayout(state:Pick<GameState,'railway'|'operations'>&Partial<Pick<GameState,'stations'>>,geometry:Geometry):TurnoutLayout {
  const options=new Map<Id<'edge'>,TrackOptions>(),option=(edgeId:Id<'edge'>)=>{let value=options.get(edgeId);if(!value){value={sleeperGaps:[],bedDropM:0};options.set(edgeId,value);}return value;};
  const gap=(walk:Walk,toM:number)=>{for(const piece of walk.pieces){if(piece.startM>=toM)break;const end=Math.min(piece.lengthM,toM-piece.startM);option(piece.edgeId).sleeperGaps.push(piece.reverse?[piece.lengthM-end,piece.lengthM]:[0,end]);}};
  const turnouts:TurnoutVisual[]=[];
  for(const node of state.railway.nodes) {
    if(!node.turnout)continue;
    const incident=state.railway.edges.filter(edge=>edge.from===node.id||edge.to===node.id);if(incident.length!==3||incident.some(edge=>!geometry.has(edge.id)))continue;
    const walks=incident.map(edge=>({edge,walk:walkFrom(state,geometry,node.id,edge.id,70)})),heading=(item:typeof walks[number])=>item.walk.at(0);
    // Two of the three tracks leave side by side: the through track and the branch.
    let legs:typeof walks|null=null;
    for(let a=0;a<3&&!legs;a++)for(let b=a+1;b<3&&!legs;b++){const p=heading(walks[a]!),q=heading(walks[b]!);if(p.tx*q.tx+p.tz*q.tz>.99)legs=[walks[a]!,walks[b]!];}
    if(!legs)continue;
    const [first,second]=legs.sort((a,b)=>number(a.edge.id)-number(b.edge.id)),through=first!.walk,branch=second!.walk,reach=Math.min(through.lengthM,branch.lengthM,60);
    const separation=(s:number)=>{const a=through.at(s).position,b=branch.at(s).position;return Math.hypot(a.x-b.x,a.z-b.z);};
    const probe=Math.min(reach,20),a=through.at(probe),b=branch.at(probe),hand:1|-1=(b.position.x-a.position.x)*-a.tz+(b.position.z-a.position.z)*a.tx>=0?1:-1;
    const timbers:Placed[]=[];let s=TIMBER_STEP_M/2,frogAt:number|null=null;
    for(;s<reach;s+=TIMBER_STEP_M) {
      const t=through.at(s),d=branch.at(s),wide=Math.hypot(t.position.x-d.position.x,t.position.z-d.position.z);if(wide>SLEEPER_M)break;
      if(frogAt===null&&wide>=2*GAUGE_HALF_M)frogAt=s;
      timbers.push({x:(t.position.x+d.position.x)/2,y:(t.position.y+d.position.y)/2,z:(t.position.z+d.position.z)/2,yaw:Math.atan2(t.tx,t.tz),lengthM:SLEEPER_M+wide});
    }
    gap(through,s);gap(branch,s);
    // The branch bed lies a little lower until the two beds no longer overlap.
    let clearAt=s;while(clearAt<reach&&separation(clearAt)<5)clearAt+=2;
    for(const piece of branch.pieces)if(piece.startM<clearAt)option(piece.edgeId).bedDropM=BED_DROP_M;
    const right=(p:{tx:number;tz:number})=>({x:-p.tz*hand,z:p.tx*hand});
    let frog:Placed|null=null;const checkRails:Placed[]=[];
    if(frogAt!==null) {
      const t=through.at(frogAt),d=branch.at(frogAt),n=right(t),m=right(d),yaw=Math.atan2(t.tx+d.tx,t.tz+d.tz);
      frog={x:t.position.x+n.x*GAUGE_HALF_M,y:t.position.y,z:t.position.z+n.z*GAUGE_HALF_M,yaw,lengthM:3.2};
      checkRails.push({x:t.position.x-n.x*(GAUGE_HALF_M-.11),y:t.position.y,z:t.position.z-n.z*(GAUGE_HALF_M-.11),yaw:Math.atan2(t.tx,t.tz),lengthM:4},{x:d.position.x+m.x*(GAUGE_HALF_M-.11),y:d.position.y,z:d.position.z+m.z*(GAUGE_HALF_M-.11),yaw:Math.atan2(d.tx,d.tz),lengthM:4});
    }
    const toe=through.at(1.2),side=right(toe),rods=[.9,1.5].map(distance=>{const p=through.at(distance);return {x:p.position.x+right(p).x*1.1,y:p.position.y,z:p.position.z+right(p).z*1.1,yaw:Math.atan2(p.tx,p.tz),lengthM:3.6};});
    turnouts.push({nodeId:node.id,hand,timbers,frog,checkRails,rods,stand:{x:toe.position.x+side.x*2.75,y:toe.position.y,z:toe.position.z+side.z*2.75,yaw:Math.atan2(toe.tx,toe.tz),lengthM:1}});
  }
  // Loop tracks: the second track's bed sits lower where it meets the first; one signal at each track's exit.
  const signals:SignalVisual[]=[],edges=new Map(state.railway.edges.map(edge=>[edge.id,edge]));
  for(const loop of state.operations.network.loops) {
    const tracks=loopTracks(state,loop),inLoop=new Set(tracks.flat());
    for(const [index,chain] of tracks.entries()) {
      const firstEdge=edges.get(chain[0]!)!,forward=firstEdge.preferred===undefined?index===0:(firstEdge.from===loop.nodeA)===(firstEdge.preferred==='forward');
      if(firstEdge.preferred==='reverse'||index===1)for(const edgeId of chain)if(edges.get(edgeId)!.preferred==='reverse')option(edgeId).bedDropM=BED_DROP_M;
      const exitNode=forward?loop.nodeB:loop.nodeA,exitEdge=forward?chain.at(-1)!:chain[0]!,walk=walkFrom(state,geometry,exitNode,exitEdge,loop.clearM+CLEAR_STOP_MARGIN_M+20);
      const at=walk.at(loop.clearM+CLEAR_STOP_MARGIN_M-3),other=tracks[1-index],otherWalk=other?walkFrom(state,geometry,exitNode,forward?other.at(-1)!:other[0]!,loop.clearM+CLEAR_STOP_MARGIN_M+20).at(loop.clearM+CLEAR_STOP_MARGIN_M-3).position:null;
      // Away from the neighbouring track, facing the train that waits here.
      let nx=-at.tz,nz=at.tx;if(otherWalk&&(otherWalk.x-at.position.x)*nx+(otherWalk.z-at.position.z)*nz>0){nx=-nx;nz=-nz;}
      const beyond=state.railway.edges.find(edge=>(edge.from===exitNode||edge.to===exitNode)&&!inLoop.has(edge.id));
      signals.push({x:at.position.x+nx*2.4,y:at.position.y,z:at.position.z+nz*2.4,yaw:Math.atan2(at.tx,at.tz),trackEdgeId:at.edgeId,beyondEdgeId:beyond?.id??null});
    }
  }
  // Stations with a second track: an exit signal for each platform track at each throat, where the tracks are clear of each other.
  for(const station of state.stations??[]) {
    if(station.layout.kind!=='single-platform')continue;
    for(const track of station.layout.tracks??[]) {
      const inTrack=new Set(track.edgeIds),ends=[track.edgeIds[0]!,track.edgeIds.at(-1)!].map(edgeId=>edges.get(edgeId)!);
      for(const [index,edge] of ends.entries()) {
        const throat=[edge.from,edge.to].find(nodeId=>state.railway.nodes.find(node=>node.id===nodeId)?.turnout&&state.railway.edges.filter(item=>(item.from===nodeId||item.to===nodeId)&&inTrack.has(item.id)).length===1);if(!throat)continue;
        const others=state.railway.edges.filter(item=>(item.from===throat||item.to===throat)&&!inTrack.has(item.id)),heading=(item:typeof others[number])=>walkFrom(state,geometry,throat,item.id,5).at(0),own=walkFrom(state,geometry,throat,index===0?track.edgeIds[0]!:track.edgeIds.at(-1)!,70),direction=own.at(0);
        // Of the two other tracks at the throat, the one that leaves beside the new track is platform track 1.
        const main=others.find(item=>{const h=heading(item);return h.tx*direction.tx+h.tz*direction.tz>.99;}),beyond=others.find(item=>item!==main);if(!main||!beyond)continue;
        const first=walkFrom(state,geometry,throat,main.id,70),distance=THROAT_SIGNAL_M;
        for(const [walk,other] of [[own,first],[first,own]] as const) {
          const at=walk.at(distance),beside=other.at(distance).position;let nx=-at.tz,nz=at.tx;if((beside.x-at.position.x)*nx+(beside.z-at.position.z)*nz>0){nx=-nx;nz=-nz;}
          signals.push({x:at.position.x+nx*2.4,y:at.position.y,z:at.position.z+nz*2.4,yaw:Math.atan2(at.tx,at.tz),trackEdgeId:at.edgeId,beyondEdgeId:beyond.id});
        }
      }
      // The branch bed of the new track lies lower along its whole length beside track 1.
      for(const edgeId of track.edgeIds)option(edgeId).bedDropM=BED_DROP_M;
    }
  }
  for(const value of options.values())value.sleeperGaps.sort((p,q)=>p[0]-q[0]);
  return {options,turnouts,signals};
}
/** True when the train standing on a loop track has been granted the line beyond it. */
export function signalClear(state:Pick<GameState,'operations'>,signal:SignalVisual):boolean {
  if(!signal.beyondEdgeId)return false;let onTrack:string|undefined,beyond:string|undefined;
  for(const item of state.operations.reservations){if(item.edgeId===signal.trackEdgeId)onTrack=item.trainId;else if(item.edgeId===signal.beyondEdgeId)beyond=item.trainId;}
  return onTrack!==undefined&&onTrack===beyond;
}
