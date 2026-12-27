import type {CubicCurve,GameState,Id,Station,Traversal,Vec3} from '../domain/model.js';
import type {Terrain} from '../world/terrain.js';
import {STATION_TRACK} from '../content/station-modules.js';
import {trackClass} from '../content/track-classes.js';
import {turnoutFor,type TurnoutTemplate} from '../content/turnouts.js';
import {certifyCurve} from './constraints.js';
import {compileCurve} from './geometry.js';
import {quoteTrack,type EngineeringQuote} from './planner.js';
import {chainPoint,headingChange,loopProfile,offsetCurves,trainHeads,turnoutConstraints,type Geometry,type LineChain,type Profile,type TurnoutRefusal} from './turnout.js';

type View=Pick<GameState,'railway'|'stations'|'operations'|'trains'>;
export type StationTrackRefusal=TurnoutRefusal|'no-platform'|'full'|'unconnected';
export interface StationTrackPlan {
  ok:true;template:TurnoutTemplate;bay:null|'a'|'b';hand:1|-1;extensionM:number;
  /** From the throat on side a (or, for a bay on b, from that throat) to the other end. */
  curves:CubicCurve[];quotes:EngineeringQuote[];
  /** `curves[stopAfter].p3` is where trains stop on the new track. */
  stopAfter:number;
  /** Where the new track leaves the approach: one point for a bay, two for a through track. */
  toes:Vec3[];clearM:number;usableLengthM:number;
  trackCost:number;turnoutCost:number;cost:number;centre:Vec3;
}
export type StationTrackResult=StationTrackPlan|{ok:false;reason:StationTrackRefusal};

/** The line through a station: approach on side a, platform track, approach on side b. Null without a built platform. */
export function stationChain(state:Pick<GameState,'railway'|'stations'>,geometry:Geometry,station:Station):{chain:LineChain;stopM:number;approachA:number;approachB:number}|null {
  if(station.layout.kind!=='single-platform')return null;
  const layout=station.layout,edges=new Map(state.railway.edges.map(edge=>[edge.id,edge])),at=new Map<Id<'node'>,Id<'edge'>[]>(),taken=new Set<Id<'node'>>();
  for(const edge of state.railway.edges)for(const node of [edge.from,edge.to]){const list=at.get(node);if(list)list.push(edge.id);else at.set(node,[edge.id]);}
  for(const other of state.stations)if(other.layout.kind==='single-platform'){taken.add(other.layout.stopNodeId);other.layout.ports.forEach(port=>taken.add(port.nodeId));}else taken.add(other.nodeId);
  // Outward from a port over plain line: joins of exactly two tracks that belong to no station.
  const walk=(port:Id<'node'>,internal:Id<'edge'>):Traversal[]=>{
    const result:Traversal[]=[];let node=port,last=internal;
    for(let guard=0;guard<400;guard++) {
      const incident=at.get(node)!;if(incident.length!==2||(node!==port&&taken.has(node)))break;
      const nextId=incident.find(id=>id!==last)!,next=edges.get(nextId)!;if(next.preferred)break;
      result.push({edgeId:nextId,reverse:next.to===node});node=next.to===node?next.from:next.to;last=nextId;
    }
    return result;
  };
  const [internalA,internalB]=layout.internalEdgeIds,[portA,portB]=layout.ports,edgeA=edges.get(internalA)!,edgeB=edges.get(internalB)!;
  const outA=walk(portA.nodeId,internalA),outB=walk(portB.nodeId,internalB);
  const traversals:Traversal[]=[...outA.map(item=>({edgeId:item.edgeId,reverse:!item.reverse})).reverse(),{edgeId:internalA,reverse:edgeA.to!==layout.stopNodeId},{edgeId:internalB,reverse:edgeB.from!==layout.stopNodeId},...outB];
  const legs:LineChain['legs']=[];let lengthM=0,approachA=0,stopM=0;
  traversals.forEach((traversal,index)=>{const length=geometry.get(traversal.edgeId)!.lengthM;legs.push({traversal,startM:lengthM,lengthM:length});lengthM+=length;if(index<outA.length)approachA=lengthM;if(index===outA.length)stopM=lengthM;});
  const first=edges.get(traversals[0]!.edgeId)!,last=edges.get(traversals.at(-1)!.edgeId)!;
  return {chain:{legs,lengthM,startNode:traversals[0]!.reverse?first.to:first.from,endNode:traversals.at(-1)!.reverse?last.from:last.to},stopM,approachA,approachB:lengthM-stopM-geometry.get(internalB)!.lengthM};
}

function approachRefusal(state:View,geometry:Geometry,chain:LineChain,fromM:number,toM:number,padFrom:number,padTo:number,toes:number[]):TurnoutRefusal|null {
  for(const leg of chain.legs) {
    if(leg.startM+leg.lengthM<fromM||leg.startM>toM)continue;
    const a=Math.max(fromM,leg.startM)-leg.startM,b=Math.min(toM,leg.startM+leg.lengthM)-leg.startM,lo=leg.traversal.reverse?leg.lengthM-b:a,hi=leg.traversal.reverse?leg.lengthM-a:b;
    for(const span of state.operations.infrastructure[leg.traversal.edgeId]?.spans??[])if(span.kind!=='ground'&&span.kind!=='station'&&span.endM>lo+1e-6&&span.startM<hi-1e-6)return span.kind;
  }
  for(let s=fromM;s<=toM+1e-9;s+=5) {
    if(s>=padFrom&&s<=padTo)continue;
    if(Math.abs(chainPoint(chain,geometry,Math.min(toM,s)).grade)>STATION_TRACK.maxApproachGrade+1e-9)return 'grade';
    if(s+10<=toM+1e-9&&headingChange(chain,geometry,s,s+10)>10/STATION_TRACK.minApproachRadiusM)return 'curve';
  }
  const heads=trainHeads(state,geometry);
  for(const toe of toes){const p=chainPoint(chain,geometry,toe).position;if(heads.some(head=>Math.hypot(head.x-p.x,head.z-p.z)<30))return 'train';}
  return null;
}

/** A second platform track beside the first: through both throats where both ends of the station
 * are connected, as a bay with a buffer stop where only one is. It lies on the side away from the
 * station building, on the pad that is already graded. */
export function planStationTrack(state:View,geometry:Geometry,terrain:Terrain,stationId:Id<'station'>,trackClassId?:string):StationTrackResult {
  const station=state.stations.find(item=>item.id===stationId);if(!station||station.layout.kind!=='single-platform')return {ok:false,reason:'no-platform'};
  if((station.layout.tracks?.length??0)>=1)return {ok:false,reason:'full'};
  const line=stationChain(state,geometry,station);if(!line)return {ok:false,reason:'no-platform'};
  const {chain,stopM}=line,half=station.layout.pad.lengthM/2,template=turnoutFor(trackClassId),transition=loopProfile(template,0).transitionM,limits={...turnoutConstraints(template,trackClassId),minRadiusM:STATION_TRACK.minTrackRadiusM},definition=trackClass(trackClassId);
  const connectedA=line.approachA>1,connectedB=line.approachB>1;if(!connectedA&&!connectedB)return {ok:false,reason:'unconnected'};
  let first:StationTrackRefusal|null=null;
  // Try a through track first, then a bay from either side; each with as much extension as fits.
  const shapes:(null|'a'|'b')[]=[...(connectedA&&connectedB?[null] as const:[]),...(connectedA?['a'] as const:[]),...(connectedB?['b'] as const:[])];
  for(const bay of shapes)for(const extensionM of STATION_TRACK.extensionsM) {
    const reach=half+extensionM+transition,needA=bay==='b'?half:reach,needB=bay==='a'?half:reach;
    if(needA>stopM-(bay==='b'?-.01:5)||needB>chain.lengthM-stopM-(bay==='a'?-.01:5)){first??='line-end';continue;}
    const full=loopProfile(template,2*(half+extensionM)),clear=full.clearM;
    // Seen from a toward b the building stands on the left; the new track goes to the right.
    let profile:Profile,fromM:number,direction:1|-1,hand:1|-1,toes:number[];
    if(bay===null){profile={...full,breaks:[...full.breaks.slice(0,4),full.lengthM/2,...full.breaks.slice(4)]};fromM=stopM-reach;direction=1;hand=1;toes=[stopM-reach,stopM+reach];}
    else {
      const lengthM=transition+extensionM+2*half;profile={lengthM,breaks:[...full.breaks.slice(0,4),transition+extensionM+half,lengthM],offset:u=>full.offset(Math.min(u,full.lengthM/2))};
      if(bay==='a'){fromM=stopM-reach;direction=1;hand=1;}else {fromM=stopM+reach;direction=-1;hand=-1;}
      toes=[fromM];
    }
    const lo=stopM-needA,hi=stopM+needB,refusal=approachRefusal(state,geometry,chain,lo,hi,stopM-half,stopM+half,toes);if(refusal){first??=refusal;continue;}
    const curves=offsetCurves(chain,geometry,fromM,direction,hand,profile);
    if(curves.some(curve=>!certifyCurve(curve,limits).valid)){first??='curve';continue;}
    const quotes=curves.map(curve=>quoteTrack(compileCurve(curve),terrain,limits,definition.costMultiplier));
    if(quotes.some(quote=>!quote.valid||quote.intervals.some(interval=>interval.kind!=='ground'))){first??='terrain';continue;}
    const stopU=bay===null?profile.lengthM/2:transition+extensionM+half;let run=0,stopAfter=-1;
    curves.forEach((curve,index)=>{run+=compileCurve(curve).lengthM;if(stopAfter<0&&run>=stopU-1)stopAfter=index;});
    const trackCost=quotes.reduce((sum,quote)=>sum+quote.cost,0),turnoutCost=toes.length*template.price;
    return {ok:true,template,bay,hand,extensionM,curves,quotes,stopAfter,toes:toes.map(s=>chainPoint(chain,geometry,s).position),clearM:clear,usableLengthM:2*half+(bay===null?2:1)*extensionM,trackCost,turnoutCost,cost:STATION_TRACK.price+trackCost+turnoutCost,centre:station.layout.pad.center};
  }
  return {ok:false,reason:first??'line-end'};
}
