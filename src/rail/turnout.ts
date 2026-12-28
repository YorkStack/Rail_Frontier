import type {CubicCurve,GameState,Id,Traversal,Vec3} from '../domain/model.js';
import type {Terrain} from '../world/terrain.js';
import {CLEAR_SPACING_M,CLEAR_STOP_MARGIN_M,LOOP_SPACING_M,TURNOUT_RULES,turnoutFor,type TurnoutTemplate} from '../content/turnouts.js';
import {trackClass} from '../content/track-classes.js';
import {stationDefinition} from '../content/stations.js';
import {vehicleDefinition} from '../content/vehicles.js';
import {certifyCurve,derivative,type RailConstraints} from './constraints.js';
import {compileCurve,pointAt,type TrackGeometry} from './geometry.js';
import {quoteTrack,type EngineeringQuote} from './planner.js';

/** Why a turnout or passing loop cannot be built at a place. The interface turns each into one sentence. */
export type TurnoutRefusal='station'|'bridge'|'tunnel'|'curve'|'grade'|'near-station'|'near-junction'|'line-end'|'loop'|'train'|'too-short'|'terrain'|'no-line'|'crossing';
export type Geometry=ReadonlyMap<Id<'edge'>,TrackGeometry>;
type NetworkView=Pick<GameState,'railway'|'stations'>;

/** A stretch of plain line: consecutive edges joined by nodes where exactly two tracks meet. */
export interface LineChain {legs:{traversal:Traversal;startM:number;lengthM:number}[];lengthM:number;startNode:Id<'node'>;endNode:Id<'node'>}
export interface ChainPoint {position:Vec3;tangent:{x:number;z:number};grade:number;edgeId:Id<'edge'>;t:number;edgeDistanceM:number}

const stationNodes=(state:NetworkView)=>{const ports=new Set<Id<'node'>>(),internal=new Set<Id<'edge'>>();for(const station of state.stations){ports.add(station.nodeId);if(station.layout.kind==='single-platform'){station.layout.ports.forEach(port=>ports.add(port.nodeId));ports.add(station.layout.stopNodeId);station.layout.internalEdgeIds.forEach(id=>internal.add(id));}else if(station.layout.kind==='works-siding'){ports.add(station.layout.throatNodeId);station.layout.edgeIds.forEach(id=>internal.add(id));}}return {ports,internal};};

/** The plain line through `edgeId`, oriented like that edge. Null for track inside a station. */
export function lineChain(state:NetworkView,geometry:Geometry,edgeId:Id<'edge'>):LineChain|null {
  const {ports,internal}=stationNodes(state);if(internal.has(edgeId))return null;
  const edges=new Map(state.railway.edges.map(edge=>[edge.id,edge])),at=new Map<Id<'node'>,Id<'edge'>[]>();
  for(const edge of state.railway.edges)for(const node of [edge.from,edge.to]){const list=at.get(node);if(list)list.push(edge.id);else at.set(node,[edge.id]);}
  const start=edges.get(edgeId);if(!start)return null;
  const walk=(first:Traversal):Traversal[]=>{
    const result:Traversal[]=[];let current=first;
    for(let guard=0;guard<2_000;guard++) {
      const edge=edges.get(current.edgeId)!,node=current.reverse?edge.from:edge.to,incident=at.get(node)!;
      if(incident.length!==2||ports.has(node))break;
      const nextId=incident.find(id=>id!==current.edgeId);if(!nextId||nextId===edgeId||internal.has(nextId))break;
      const next=edges.get(nextId)!;current={edgeId:nextId,reverse:next.to===node};result.push(current);
    }
    return result;
  };
  const forward=walk({edgeId,reverse:false}),backward=walk({edgeId,reverse:true}).map(item=>({edgeId:item.edgeId,reverse:!item.reverse})).reverse();
  const traversals=[...backward,{edgeId,reverse:false},...forward],legs:LineChain['legs']=[];let lengthM=0;
  for(const traversal of traversals){const length=geometry.get(traversal.edgeId)!.lengthM;legs.push({traversal,startM:lengthM,lengthM:length});lengthM+=length;}
  const first=edges.get(legs[0]!.traversal.edgeId)!,last=edges.get(legs.at(-1)!.traversal.edgeId)!;
  return {legs,lengthM,startNode:legs[0]!.traversal.reverse?first.to:first.from,endNode:legs.at(-1)!.traversal.reverse?last.from:last.to};
}

const parameterAt=(geometry:TrackGeometry,distanceM:number):number=>{
  const s=Math.max(0,Math.min(geometry.lengthM,distanceM));let lo=0,hi=geometry.samples.length-1;
  while(hi-lo>1){const m=(lo+hi)>>1;if(geometry.samples[m]!.distanceM<s)lo=m;else hi=m;}
  const a=geometry.samples[lo]!,b=geometry.samples[hi]!;return b.distanceM===a.distanceM?a.t:a.t+(b.t-a.t)*(s-a.distanceM)/(b.distanceM-a.distanceM);
};
export function chainPoint(chain:LineChain,geometry:Geometry,distanceM:number):ChainPoint {
  const s=Math.max(0,Math.min(chain.lengthM,distanceM));let leg=chain.legs[0]!;for(const item of chain.legs){if(item.startM<=s)leg=item;else break;}
  const track=geometry.get(leg.traversal.edgeId)!,along=Math.min(leg.lengthM,s-leg.startM),edgeDistanceM=leg.traversal.reverse?leg.lengthM-along:along,t=parameterAt(track,edgeDistanceM);
  const d=derivative(track.curve,t),sign=leg.traversal.reverse?-1:1,horizontal=Math.hypot(d.x,d.z)||1;
  return {position:pointAt(track.curve,t),tangent:{x:d.x/horizontal*sign,z:d.z/horizontal*sign},grade:d.y/horizontal*sign,edgeId:leg.traversal.edgeId,t,edgeDistanceM};
}
/** Chain distance of the point of `edgeId` at `edgeDistanceM` (measured from the edge's own start). */
export function chainDistance(chain:LineChain,edgeId:Id<'edge'>,edgeDistanceM:number):number {
  const leg=chain.legs.find(item=>item.traversal.edgeId===edgeId);if(!leg)throw new Error('Edge is not part of the line');
  return leg.startM+(leg.traversal.reverse?leg.lengthM-edgeDistanceM:edgeDistanceM);
}

/** Nearest point of any open line to a map position, within `maxDistanceM` on the ground plan. */
export function nearestLinePoint(state:NetworkView,geometry:Geometry,point:{x:number;z:number},maxDistanceM:number=TURNOUT_RULES.snapDistanceM):{edgeId:Id<'edge'>;edgeDistanceM:number;position:Vec3;distanceM:number}|null {
  const {internal}=stationNodes(state);let best:{edgeId:Id<'edge'>;edgeDistanceM:number;position:Vec3;distanceM:number}|null=null;
  for(const edge of state.railway.edges) {
    if(internal.has(edge.id))continue;const track=geometry.get(edge.id);if(!track)continue;
    const c=edge.curve,minX=Math.min(c.p0.x,c.p1.x,c.p2.x,c.p3.x)-maxDistanceM,maxX=Math.max(c.p0.x,c.p1.x,c.p2.x,c.p3.x)+maxDistanceM,minZ=Math.min(c.p0.z,c.p1.z,c.p2.z,c.p3.z)-maxDistanceM,maxZ=Math.max(c.p0.z,c.p1.z,c.p2.z,c.p3.z)+maxDistanceM;
    if(point.x<minX||point.x>maxX||point.z<minZ||point.z>maxZ)continue;
    for(let index=1;index<track.samples.length;index++) {
      const a=track.samples[index-1]!,b=track.samples[index]!,dx=b.position.x-a.position.x,dz=b.position.z-a.position.z,f=Math.max(0,Math.min(1,((point.x-a.position.x)*dx+(point.z-a.position.z)*dz)/(dx*dx+dz*dz||1)));
      const x=a.position.x+dx*f,z=a.position.z+dz*f,distanceM=Math.hypot(point.x-x,point.z-z);
      if(distanceM<=maxDistanceM&&(!best||distanceM<best.distanceM-1e-9||Math.abs(distanceM-best.distanceM)<=1e-9&&edge.id.localeCompare(best.edgeId)<0)){const edgeDistanceM=a.distanceM+(b.distanceM-a.distanceM)*f;best={edgeId:edge.id,edgeDistanceM,position:pointAt(track.curve,parameterAt(track,edgeDistanceM)),distanceM};}
    }
  }
  return best;
}

/** Lateral offset of a diverging track `u` metres behind the toe, and its slope, for one template. */
export interface Profile {lengthM:number;offset(u:number):{o:number;slope:number};breaks:number[]}
export function branchProfile(template:TurnoutTemplate,target=LOOP_SPACING_M):Profile&{clearM:number} {
  const R=template.radiusM,a=R*Math.sin(template.angleRad),oa=R*(1-Math.cos(template.angleRad)),k=Math.tan(template.angleRad),lengthM=a+(target-oa)/k;
  return {lengthM,breaks:[0,a,lengthM],clearM:a+(CLEAR_SPACING_M-oa)/k,offset:u=>u<=a?{o:R-Math.sqrt(R*R-u*u),slope:u/Math.sqrt(R*R-u*u)}:{o:oa+(u-a)*k,slope:k}};
}
/** Leaves the line, runs parallel at LOOP_SPACING_M for `parallelM`, and returns. */
export function loopProfile(template:TurnoutTemplate,parallelM:number):Profile&{clearM:number;transitionM:number} {
  const R=template.radiusM,a=R*Math.sin(template.angleRad),oa=R*(1-Math.cos(template.angleRad)),k=Math.tan(template.angleRad),b=a+(LOOP_SPACING_M-2*oa)/k,c=a+b,lengthM=2*c+parallelM;
  const rise=(u:number)=>u<=a?{o:R-Math.sqrt(R*R-u*u),slope:u/Math.sqrt(R*R-u*u)}:u<=b?{o:oa+(u-a)*k,slope:k}:u<c?{o:LOOP_SPACING_M-(R-Math.sqrt(R*R-(c-u)**2)),slope:(c-u)/Math.sqrt(R*R-(c-u)**2)}:{o:LOOP_SPACING_M,slope:0};
  return {lengthM,transitionM:c,clearM:a+(CLEAR_SPACING_M-oa)/k,breaks:[0,a,b,c,c+parallelM,lengthM-b,lengthM-a,lengthM],offset:u=>{if(u<=lengthM/2)return rise(u);const mirrored=rise(lengthM-u);return {o:mirrored.o,slope:-mirrored.slope};}};
}

/** Cubic pieces of the track that runs beside the line from chain distance `fromM`, in chain
 * direction `direction`, on side `hand` (seen in that direction), with the given offset profile. */
export function offsetCurves(chain:LineChain,geometry:Geometry,fromM:number,direction:1|-1,hand:1|-1,profile:Profile):CubicCurve[] {
  const stations:number[]=[];
  for(let index=1;index<profile.breaks.length;index++){const a=profile.breaks[index-1]!,b=profile.breaks[index]!,pieces=Math.max(1,Math.ceil((b-a)/25));for(let piece=0;piece<pieces;piece++)stations.push(a+(b-a)*piece/pieces);}
  stations.push(profile.lengthM);
  const frames=stations.map(u=>{
    const host=chainPoint(chain,geometry,fromM+direction*u),tx=host.tangent.x*direction,tz=host.tangent.z*direction,grade=host.grade*direction,nx=-tz*hand,nz=tx*hand,{o,slope}=profile.offset(u);
    const dx=tx+nx*slope,dz=tz+nz*slope,norm=Math.hypot(dx,dz);
    return {position:{x:host.position.x+nx*o,y:host.position.y,z:host.position.z+nz*o},direction:{x:dx/norm,y:grade,z:dz/norm}};
  });
  const curves:CubicCurve[]=[];
  for(let index=1;index<frames.length;index++) {
    const a=frames[index-1]!,b=frames[index]!,h=Math.hypot(b.position.x-a.position.x,b.position.z-a.position.z)/3;
    curves.push({p0:a.position,p1:{x:a.position.x+a.direction.x*h,y:a.position.y+a.direction.y*h,z:a.position.z+a.direction.z*h},p2:{x:b.position.x-b.direction.x*h,y:b.position.y-b.direction.y*h,z:b.position.z-b.direction.z*h},p3:b.position});
  }
  return curves;
}

export const headingChange=(chain:LineChain,geometry:Geometry,aM:number,bM:number):number=>{const a=chainPoint(chain,geometry,aM).tangent,b=chainPoint(chain,geometry,bM).tangent;return Math.abs(Math.atan2(a.x*b.z-a.z*b.x,a.x*b.x+a.z*b.z));};
const consistLength=(train:GameState['trains'][number]):number=>[train.locomotiveId,...train.vehicleIds].reduce((sum,id)=>sum+(vehicleDefinition(id)?.lengthM??15),0);
export function trainHeads(state:Pick<GameState,'trains'>,geometry:Geometry):{x:number;z:number;lengthM:number}[] {
  return state.trains.flatMap(train=>{const leg=train.motion.path[train.motion.leg],track=leg&&geometry.get(leg.edgeId);if(!leg||!track)return [];const p=pointAt(track.curve,parameterAt(track,leg.reverse?track.lengthM-train.motion.distanceM:train.motion.distanceM));return [{x:p.x,z:p.z,lengthM:consistLength(train)}];});
}

/** Checks the host line between two chain distances. Returns the first reason against building there. */
function hostRefusal(state:Pick<GameState,'railway'|'stations'|'operations'|'trains'>,geometry:Geometry,chain:LineChain,fromM:number,toM:number,maxGrade:number,loop:boolean):TurnoutRefusal|null {
  const lo=Math.min(fromM,toM),hi=Math.max(fromM,toM),{ports}=stationNodes(state),edges=new Map(state.railway.edges.map(edge=>[edge.id,edge]));
  const endRule=(node:Id<'node'>)=>{const degree=state.railway.edges.filter(edge=>edge.from===node||edge.to===node).length;return ports.has(node)?{distance:TURNOUT_RULES.portDistanceM,reason:'near-station' as const}:degree>=3?{distance:TURNOUT_RULES.junctionDistanceM,reason:'near-junction' as const}:{distance:TURNOUT_RULES.openEndDistanceM,reason:'line-end' as const};};
  const startRule=endRule(chain.startNode),finishRule=endRule(chain.endNode);
  if(lo<startRule.distance)return startRule.reason;if(hi>chain.lengthM-finishRule.distance)return finishRule.reason;
  for(const leg of chain.legs) {
    if(leg.startM+leg.lengthM<lo||leg.startM>hi)continue;
    if(edges.get(leg.traversal.edgeId)?.preferred)return 'loop';
    const from=Math.max(lo,leg.startM)-leg.startM,to=Math.min(hi,leg.startM+leg.lengthM)-leg.startM,a=leg.traversal.reverse?leg.lengthM-to:from,b=leg.traversal.reverse?leg.lengthM-from:to;
    for(const span of state.operations.infrastructure[leg.traversal.edgeId]?.spans??[])if(span.kind!=='ground'&&span.endM>a+1e-6&&span.startM<b-1e-6)return span.kind;
  }
  let minGrade=Infinity,maxGradeSeen=-Infinity;
  for(let s=lo;s<=hi+1e-9;s+=5) {
    const grade=chainPoint(chain,geometry,Math.min(hi,s)).grade;minGrade=Math.min(minGrade,grade);maxGradeSeen=Math.max(maxGradeSeen,grade);
    if(Math.abs(grade)>maxGrade+1e-9)return 'grade';
    if(s+10<=hi+1e-9&&headingChange(chain,geometry,s,s+10)>10/TURNOUT_RULES.minHostRadiusM)return 'curve';
  }
  if(!loop&&maxGradeSeen-minGrade>TURNOUT_RULES.maxGradeChange)return 'grade';
  const crossings=state.operations.network?.crossings??[];
  if(crossings.length)for(let s=lo;s<=hi+1e-9;s+=5){const p=chainPoint(chain,geometry,Math.min(hi,s)).position;if(crossings.some(crossing=>Math.hypot(crossing.position.x-p.x,crossing.position.z-p.z)<12))return 'crossing';}
  const heads=trainHeads(state,geometry);
  if(heads.length)for(let s=lo;s<=hi+1e-9;s+=10){const p=chainPoint(chain,geometry,Math.min(hi,s)).position;if(heads.some(head=>Math.hypot(head.x-p.x,head.z-p.z)<TURNOUT_RULES.trainDistanceM+head.lengthM))return 'train';}
  return null;
}

export interface BranchPlan {
  ok:true;template:TurnoutTemplate;hand:'left'|'right';toe:Vec3;edgeId:Id<'edge'>;edgeDistanceM:number;clearM:number;
  /** From the toe outward. Reverse them when the new line ends on the existing one. */
  curves:CubicCurve[];
  /** Where the planned line continues, heading away from the existing one. */
  end:{position:Vec3;direction:{x:number;z:number};grade:number};
  /** Metres the toe was moved along the line from the requested point, and why. */
  movedM:number;movedBecause:TurnoutRefusal|null;
}
export type BranchResult=BranchPlan|{ok:false;reason:TurnoutRefusal};

/** A turnout on an open line at `edgeDistanceM` of `edgeId`, leaving toward `toward`. The toe
 * slides up to 60 m along the line when the exact place is not allowed. */
export function planBranch(state:Pick<GameState,'railway'|'stations'|'operations'|'trains'>,geometry:Geometry,anchor:{edgeId:Id<'edge'>;edgeDistanceM:number},toward:{x:number;z:number},trackClassId?:string):BranchResult {
  const chain=lineChain(state,geometry,anchor.edgeId);if(!chain)return {ok:false,reason:'station'};
  const template=turnoutFor(trackClassId),profile=branchProfile(template),wanted=chainDistance(chain,anchor.edgeId,anchor.edgeDistanceM);
  let first:TurnoutRefusal|null=null;
  const offsets=[0];for(let step=TURNOUT_RULES.slideStepM;step<=TURNOUT_RULES.slideM;step+=TURNOUT_RULES.slideStepM)offsets.push(step,-step);
  for(const offset of offsets) {
    const s=wanted+offset;if(s<=0||s>=chain.lengthM)continue;
    const host=chainPoint(chain,geometry,s),along=(toward.x-host.position.x)*host.tangent.x+(toward.z-host.position.z)*host.tangent.z,direction:1|-1=along>=0?1:-1;
    const side=(toward.x-host.position.x)*-host.tangent.z+(toward.z-host.position.z)*host.tangent.x,hand:1|-1=side*direction>=0?1:-1;
    const zoneEnd=s+direction*(profile.lengthM+10),refusal=zoneEnd<0||zoneEnd>chain.lengthM?'line-end':hostRefusal(state,geometry,chain,s,zoneEnd,TURNOUT_RULES.maxBranchGrade,false);
    if(refusal){first??=refusal;continue;}
    const curves=offsetCurves(chain,geometry,s,direction,hand,profile),last=curves.at(-1)!,d=derivative(last,1),horizontal=Math.hypot(d.x,d.z);
    // Seen along the direction of travel, +hand is to the right in map coordinates (x east, z south).
    return {ok:true,template,hand:hand>0?'right':'left',toe:host.position,edgeId:host.edgeId,edgeDistanceM:host.edgeDistanceM,clearM:profile.clearM,curves,end:{position:last.p3,direction:{x:d.x/horizontal,z:d.z/horizontal},grade:d.y/horizontal},movedM:offset,movedBecause:offset===0?null:first};
  }
  return {ok:false,reason:first??'line-end'};
}
/** Limits a turnout or loop piece is certified against: the class's grade, the template's radius. */
export function turnoutConstraints(template:TurnoutTemplate,trackClassId?:string):RailConstraints {
  const limits=trackClass(trackClassId).constraints;return {maxGrade:Math.max(limits.maxGrade,TURNOUT_RULES.maxBranchGrade)+.002,minRadiusM:Math.min(limits.minRadiusM,template.radiusM*.9),minVerticalRadiusM:Math.min(limits.minVerticalRadiusM,400),minHorizontalDerivative:limits.minHorizontalDerivative};
}

export interface LoopPlan {
  ok:true;template:TurnoutTemplate;side:1|-1;curves:CubicCurve[];quotes:EngineeringQuote[];cost:number;turnoutCost:number;
  nodeA:{edgeId:Id<'edge'>;edgeDistanceM:number;position:Vec3};nodeB:{edgeId:Id<'edge'>;edgeDistanceM:number;position:Vec3};
  usableLengthM:number;clearM:number;centre:Vec3;
  /** The loop's centre as an edge position: a build command with this anchor needs no sliding. */
  anchor:{edgeId:Id<'edge'>;edgeDistanceM:number};
  /** Metres the centre was moved along the line from the requested point. */
  movedM:number;
}
export type LoopResult=LoopPlan|{ok:false;reason:TurnoutRefusal};

/** A passing loop centred at `edgeDistanceM` of `edgeId`. `side` null picks the cheaper side.
 * The centre slides along the line in 25 m steps until the whole loop fits. */
export function planPassingLoop(state:Pick<GameState,'railway'|'stations'|'operations'|'trains'>,geometry:Geometry,terrain:Terrain,anchor:{edgeId:Id<'edge'>;edgeDistanceM:number},side:1|-1|null,usableLengthM:number,trackClassId?:string,slideM=400):LoopResult {
  const chain=lineChain(state,geometry,anchor.edgeId);if(!chain)return {ok:false,reason:'station'};
  if(!Number.isFinite(usableLengthM)||usableLengthM<40||usableLengthM>1_000)return {ok:false,reason:'too-short'};
  const template=turnoutFor(trackClassId),clear=branchProfile(template).clearM,total=usableLengthM+2*clear+CLEAR_STOP_MARGIN_M,probe=loopProfile(template,0),parallelM=Math.max(0,total-2*probe.transitionM),profile=loopProfile(template,parallelM);
  const wanted=chainDistance(chain,anchor.edgeId,anchor.edgeDistanceM),limits=turnoutConstraints(template,trackClassId),definition=trackClass(trackClassId);
  if(chain.lengthM<profile.lengthM+2*TURNOUT_RULES.openEndDistanceM)return {ok:false,reason:'too-short'};
  let first:TurnoutRefusal|null=null;const offsets=[0];for(let step=25;step<=slideM;step+=25)offsets.push(step,-step);
  for(const offset of offsets) {
    const from=wanted+offset-profile.lengthM/2,to=from+profile.lengthM;if(from<0||to>chain.lengthM){first??='line-end';continue;}
    const refusal=hostRefusal(state,geometry,chain,from,to,TURNOUT_RULES.maxLoopGrade,true);if(refusal){first??=refusal;continue;}
    let best:LoopPlan|null=null;
    for(const hand of (side===null?[1,-1]:[side]) as (1|-1)[]) {
      const curves=offsetCurves(chain,geometry,from,1,hand,profile);
      if(curves.some(curve=>!certifyCurve(curve,limits).valid)){first??='curve';continue;}
      const quotes=curves.map(curve=>quoteTrack(compileCurve(curve),terrain,limits,definition.costMultiplier));
      if(quotes.some(quote=>!quote.valid||quote.intervals.some(interval=>interval.kind!=='ground'))){first??='terrain';continue;}
      const track=quotes.reduce((sum,quote)=>sum+quote.cost,0),a=chainPoint(chain,geometry,from),b=chainPoint(chain,geometry,to),middle=chainPoint(chain,geometry,(from+to)/2);
      const plan:LoopPlan={ok:true,template,side:hand,curves,quotes,turnoutCost:2*template.price,cost:track+2*template.price,nodeA:{edgeId:a.edgeId,edgeDistanceM:a.edgeDistanceM,position:a.position},nodeB:{edgeId:b.edgeId,edgeDistanceM:b.edgeDistanceM,position:b.position},usableLengthM:profile.lengthM-2*clear-CLEAR_STOP_MARGIN_M,clearM:clear,centre:middle.position,anchor:{edgeId:middle.edgeId,edgeDistanceM:middle.edgeDistanceM},movedM:offset};
      if(!best||plan.cost<best.cost)best=plan;
    }
    if(best)return best;
  }
  return {ok:false,reason:first??'too-short'};
}

/** Usable length a loop needs so every train of the routes over this line fits: the shortest
 * platform of each route bounds its trains. */
export function loopLengthFor(state:Pick<GameState,'routes'|'stations'>,routeIds:readonly Id<'route'>[]):number {
  let longest=0;
  for(const route of state.routes.filter(item=>routeIds.includes(item.id))){const lengths=route.stops.map(id=>stationDefinition(state.stations.find(station=>station.id===id)?.classId??'')?.platformLengthM??0).filter(length=>length>0);if(lengths.length)longest=Math.max(longest,Math.min(...lengths));}
  return Math.max(TURNOUT_RULES.minLoopUsableM,longest+TURNOUT_RULES.loopLengthReserveM);
}
