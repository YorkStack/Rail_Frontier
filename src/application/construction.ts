import type { CommandHandler, CommandHandlers } from './commands.js';
import type { GameCommand, RailAnchor } from './ports.js';
import { allocateId, type CubicCurve, type GameState, type Id, type RailEdge, type Vec3 } from '../domain/model.js';
import { certifyCurve, tangentCompatible } from '../rail/constraints.js';
import { compileCurve, distance, pointAt, type TrackGeometry } from '../rail/geometry.js';
import { engineeringSpans, quoteTrack } from '../rail/planner.js';
import { postExpense } from '../simulation/finance.js';
import {trackClass,trackClasses,type TrackClassId} from '../content/track-classes.js';
import {currentYear} from '../simulation/calendar.js';
import {requireEngineeringRulesVersion} from '../content/engineering-rules.js';
import {slopedAlignmentOperation} from '../world/earthwork-surface.js';
import type {Terrain} from '../world/terrain.js';
import {compileGraph,RailNetwork} from '../rail/graph.js';
import {planBranch,planPassingLoop,turnoutConstraints,type BranchPlan,type Geometry} from '../rail/turnout.js';
import {TURNOUT_RULES,turnoutFor} from '../content/turnouts.js';
import {loopTracks} from '../simulation/occupancy.js';
import {CROSSING_RULES,LEVEL_CROSSING_PRICE,crossingSite} from '../world/level-crossings.js';

type BuildTrack=Extract<GameCommand,{type:'buildTrack'}>;
type BuildAlignment=Extract<GameCommand,{type:'buildAlignment'}>;
type BuildPassingLoop=Extract<GameCommand,{type:'buildPassingLoop'}>;
export type AnchorPlan=
  | {kind:'node';nodeId:Id<'node'>}
  | {kind:'new';position:Vec3}
  | {kind:'split';position:Vec3;edgeId:Id<'edge'>;t:number;distanceM:number};

const reverseCurve=(curve:CubicCurve):CubicCurve=>({p0:curve.p3,p1:curve.p2,p2:curve.p1,p3:curve.p0});
const squared=(a:Vec3,b:Vec3)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;
const splitCurve=(curve:CubicCurve,t:number):[CubicCurve,CubicCurve]=>{
  const mix=(a:Vec3,b:Vec3):Vec3=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
  const a=mix(curve.p0,curve.p1),b=mix(curve.p1,curve.p2),c=mix(curve.p2,curve.p3),d=mix(a,b),e=mix(b,c),p=mix(d,e);
  return [{p0:curve.p0,p1:a,p2:d,p3:p},{p0:p,p1:e,p2:c,p3:curve.p3}];
};

function nearestParameter(geometry:TrackGeometry,target:Vec3):{t:number;distanceM:number}|null {
  let bestIndex=0,best=Infinity;
  for(let i=0;i<geometry.samples.length;i++) {const value=squared(geometry.samples[i]!.position,target);if(value<best){best=value;bestIndex=i;}}
  let lo=geometry.samples[Math.max(0,bestIndex-1)]!.t,hi=geometry.samples[Math.min(geometry.samples.length-1,bestIndex+1)]!.t;
  for(let i=0;i<42;i++) {const a=lo+(hi-lo)/3,b=hi-(hi-lo)/3;if(squared(pointAt(geometry.curve,a),target)<squared(pointAt(geometry.curve,b),target))hi=b;else lo=a;}
  const t=(lo+hi)/2,position=pointAt(geometry.curve,t);
  if(distance(position,target)>.001||t<=1e-7||t>=1-1e-7)return null;
  let sampleIndex=1;while(sampleIndex<geometry.samples.length&&geometry.samples[sampleIndex]!.t<t)sampleIndex++;
  const before=geometry.samples[sampleIndex-1]!,after=geometry.samples[sampleIndex]!;
  const distanceM=before.distanceM+(after.distanceM-before.distanceM)*(t-before.t)/(after.t-before.t);
  return {t,distanceM};
}

export function planAnchor(state:GameState,anchor:RailAnchor,endpoint:Vec3):AnchorPlan {
  if('nodeId' in anchor) {
    const node=state.railway.nodes.find(candidate=>candidate.id===anchor.nodeId)!;
    if(distance(node.position,endpoint)>.001)throw new Error('Curve endpoint differs from rail anchor');
    return {kind:'node',nodeId:node.id};
  }
  if(distance(anchor.position,endpoint)>.001)throw new Error('Curve endpoint differs from rail anchor');
  const node=state.railway.nodes.find(candidate=>distance(candidate.position,anchor.position)<=.001);
  if(node)return {kind:'node',nodeId:node.id};
  for(const edge of state.railway.edges) {
    const nearest=nearestParameter(compileCurve(edge.curve),anchor.position);
    if(nearest)return {kind:'split',position:pointAt(edge.curve,nearest.t),edgeId:edge.id,t:nearest.t,distanceM:nearest.distanceM};
  }
  return {kind:'new',position:structuredClone(anchor.position)};
}

function requireTerminalTangent(state:GameState,nodeId:Id<'node'>,curve:CubicCurve,atStart:boolean):void {
  const incident=state.railway.edges.filter(edge=>edge.from===nodeId||edge.to===nodeId);
  if(incident.length!==1)return;
  const edge=incident[0]!;
  if(atStart) {
    const incoming=edge.from===nodeId?reverseCurve(edge.curve):edge.curve;
    if(!tangentCompatible(incoming,curve))throw new Error('Track is not tangent-compatible at its start');
  } else {
    const outgoing=edge.from===nodeId?edge.curve:reverseCurve(edge.curve);
    if(!tangentCompatible(curve,outgoing))throw new Error('Track is not tangent-compatible at its end');
  }
}

function splitInfrastructure(state:GameState,oldEdge:RailEdge,left:RailEdge,right:RailEdge,t:number):void {
  const infrastructure=state.operations.infrastructure[oldEdge.id];
  if(!infrastructure)return;
  const original=compileCurve(oldEdge.curve),leftLength=compileCurve(left.curve).lengthM,rightLength=compileCurve(right.curve).lengthM;
  let index=1;while(index<original.samples.length&&original.samples[index]!.t<t)index++;
  const before=original.samples[index-1]!,after=original.samples[index]!;
  const splitAt=before.distanceM+(after.distanceM-before.distanceM)*(t-before.t)/(after.t-before.t),total=original.lengthM;
  const map=(side:'left'|'right')=>infrastructure.spans.flatMap(span=>{
    const start=side==='left'?span.startM:Math.max(span.startM,splitAt),end=side==='left'?Math.min(span.endM,splitAt):span.endM;
    if(end-start<=1e-7)return [];
    const length=side==='left'?leftLength:rightLength,base=side==='left'?0:splitAt,range=side==='left'?splitAt:total-splitAt;
    return [{startM:(start-base)/range*length,endM:(end-base)/range*length,kind:span.kind}];
  });
  const leftCost=Math.round(infrastructure.constructionCost*leftLength/(leftLength+rightLength));
  const leftUpkeep=Math.round(infrastructure.maintenancePerDay*leftLength/(leftLength+rightLength));
  const leftElectrificationCost=Math.round(infrastructure.electrificationCost*leftLength/(leftLength+rightLength));
  const leftElectrificationUpkeep=Math.round(infrastructure.electrificationMaintenancePerDay*leftLength/(leftLength+rightLength));
  delete state.operations.infrastructure[oldEdge.id];
  state.operations.infrastructure[left.id]={spans:map('left'),constructionCost:leftCost,maintenancePerDay:leftUpkeep,electrified:infrastructure.electrified,electrificationCost:leftElectrificationCost,electrificationMaintenancePerDay:leftElectrificationUpkeep};
  state.operations.infrastructure[right.id]={spans:map('right'),constructionCost:infrastructure.constructionCost-leftCost,maintenancePerDay:infrastructure.maintenancePerDay-leftUpkeep,electrified:infrastructure.electrified,electrificationCost:infrastructure.electrificationCost-leftElectrificationCost,electrificationMaintenancePerDay:infrastructure.electrificationMaintenancePerDay-leftElectrificationUpkeep};
}

export function commitAnchor(state:GameState,plan:AnchorPlan,createdIds:string[]):Id<'node'> {
  if(plan.kind==='node')return plan.nodeId;
  const nodeId=allocateId(state,'node');state.railway.nodes.push({id:nodeId,position:structuredClone(plan.position)});createdIds.push(nodeId);
  if(plan.kind==='new')return nodeId;
  const edgeIndex=state.railway.edges.findIndex(edge=>edge.id===plan.edgeId),oldEdge=state.railway.edges[edgeIndex]!;
  const [leftCurve,rightCurve]=splitCurve(oldEdge.curve,plan.t),leftId=allocateId(state,'edge'),rightId=allocateId(state,'edge');
  const left={...oldEdge,id:leftId,to:nodeId,curve:leftCurve},right={...oldEdge,id:rightId,from:nodeId,curve:rightCurve};
  state.railway.edges.splice(edgeIndex,1,left,right);splitInfrastructure(state,oldEdge,left,right,plan.t);rewriteSplitEdge(state,oldEdge.id,left,right);createdIds.push(leftId,rightId);
  return nodeId;
}

/** Trains and grants that used the split edge now use its two halves, at the same place on the ground. */
export function rewriteSplitEdge(state:GameState,oldId:Id<'edge'>,left:RailEdge,right:RailEdge):void {
  const leftLength=compileCurve(left.curve).lengthM,rightLength=compileCurve(right.curve).lengthM;
  for(const train of state.trains) {
    const motion=train.motion,service=state.operations.trainServices[train.id];
    for(let index=motion.path.length-1;index>=0;index--) {
      const leg=motion.path[index]!;if(leg.edgeId!==oldId)continue;
      const first=leg.reverse?right:left,second=leg.reverse?left:right,firstLength=leg.reverse?rightLength:leftLength,secondLength=leg.reverse?leftLength:rightLength;
      motion.path.splice(index,1,{edgeId:first.id,reverse:leg.reverse},{edgeId:second.id,reverse:leg.reverse});
      if(index<motion.leg)motion.leg++;
      else if(index===motion.leg) {
        if(motion.distanceM>=firstLength){motion.leg++;motion.distanceM=Math.min(secondLength,motion.distanceM-firstLength);}
        else motion.distanceM=Math.min(firstLength,motion.distanceM);
      }
      if(service?.passUntilLeg!=null&&service.passUntilLeg>=index)service.passUntilLeg++;
    }
  }
  state.operations.reservations=state.operations.reservations.flatMap(item=>item.edgeId===oldId?[{edgeId:left.id,trainId:item.trainId},{edgeId:right.id,trainId:item.trainId}]:[item]).sort((a,b)=>a.edgeId.localeCompare(b.edgeId));
}

const reversed=(curves:readonly CubicCurve[]):CubicCurve[]=>[...curves].reverse().map(reverseCurve);
const sameCurve=(a:CubicCurve,b:CubicCurve)=>distance(a.p0,b.p0)<=.001&&distance(a.p1,b.p1)<=.001&&distance(a.p2,b.p2)<=.001&&distance(a.p3,b.p3)<=.001;
const stationTrackNodes=(state:GameState)=>new Set(state.stations.flatMap(station=>station.layout.kind==='single-platform'?[station.nodeId,station.layout.stopNodeId,...station.layout.ports.map(port=>port.nodeId)]:station.layout.kind==='works-siding'?[station.nodeId,station.layout.throatNodeId]:[station.nodeId]));

/** The turnout a new line needs where it meets an open line: at a point inside an edge, or at a
 * node where two pieces of plain line join. Null when the anchor is a rail end, a station port or
 * an older junction. Throws when a turnout is needed and cannot be built there. */
export function junctionAt(state:GameState,geometry:Geometry,plan:AnchorPlan,curves:readonly CubicCurve[],atStart:boolean,trackClassId:string|undefined):BranchPlan|null {
  let anchor:{edgeId:Id<'edge'>;edgeDistanceM:number};
  if(plan.kind==='split')anchor={edgeId:plan.edgeId,edgeDistanceM:plan.distanceM};
  else if(plan.kind==='node') {
    const incident=state.railway.edges.filter(edge=>edge.from===plan.nodeId||edge.to===plan.nodeId).sort((a,b)=>a.id.localeCompare(b.id));
    if(incident.length!==2||stationTrackNodes(state).has(plan.nodeId))return null;
    const edge=incident[0]!;anchor={edgeId:edge.id,edgeDistanceM:edge.from===plan.nodeId?0:geometry.get(edge.id)!.lengthM};
  } else return null;
  const outward=atStart?[...curves]:reversed(curves),probe=outward[Math.min(outward.length-1,2)]!.p3,branch=planBranch(state,geometry,anchor,probe,trackClassId);
  if(!branch.ok)throw new Error(`A turnout cannot be built here (${branch.reason})`);
  // A train on the spot makes the planner slide the turnout along: that is no change of the plan, it passes in a moment.
  if(branch.movedM!==0&&branch.movedBecause==='train')throw new Error('A train is passing where the turnout goes');
  if(branch.movedM!==0||outward.length<branch.curves.length||!branch.curves.every((curve,index)=>sameCurve(curve,outward[index]!)))throw new Error('Turnout geometry has changed');
  return branch;
}

/** Refuses a new line that crosses existing track at the same height, or runs beside it closer
 * than two tracks can lie. `exempt` are places where the new line joins the old one. */
export function requireClearOfTrack(state:GameState,geometry:Geometry,curves:readonly CubicCurve[],exempt:readonly {point:Vec3;radiusM:number}[]):void {
  const cell=20,buckets=new Map<string,Vec3[]>();
  for(const track of geometry.values())for(const sample of track.samples){const key=`${Math.floor(sample.position.x/cell)}:${Math.floor(sample.position.z/cell)}`,list=buckets.get(key);if(list)list.push(sample.position);else buckets.set(key,[sample.position]);}
  if(!buckets.size)return;
  let run=0;
  for(const curve of curves) {
    const track=compileCurve(curve);
    for(let s=0;s<=track.lengthM;s+=2.5) {
      const p=pointAt(curve,parameterAtDistance(track,s));
      if(exempt.some(item=>Math.hypot(item.point.x-p.x,item.point.z-p.z)<item.radiusM)){run=0;continue;}
      let nearest=Infinity;const cx=Math.floor(p.x/cell),cz=Math.floor(p.z/cell);
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(const other of buckets.get(`${cx+dx}:${cz+dz}`)??[])if(Math.abs(other.y-p.y)<TURNOUT_RULES.gradeSeparationM)nearest=Math.min(nearest,Math.hypot(other.x-p.x,other.z-p.z));
      if(nearest<2.6)throw new Error('The new line crosses existing track at the same height. Branch off it, or pass over or under it with at least 6.5 m between the rails.');
      run=nearest<TURNOUT_RULES.parallelClearanceM?run+2.5:0;
      if(run>TURNOUT_RULES.parallelToleranceM)throw new Error('The new line runs too close beside existing track.');
    }
  }
}
/** The same rule for a whole line with its joints; the planner asks it before a price is shown, the build command again. */
export function requireLineClear(state:GameState,geometry:Geometry,curves:readonly CubicCurve[],start:BranchPlan|null,end:BranchPlan|null):void {
  const joinRadius=(branch:BranchPlan|null)=>branch?branch.clearM+25:25;
  requireClearOfTrack(state,geometry,curves,[{point:curves[0]!.p0,radiusM:joinRadius(start)},{point:curves.at(-1)!.p3,radiusM:joinRadius(end)}]);
}
function parameterAtDistance(track:TrackGeometry,distanceM:number):number {
  let lo=0,hi=track.samples.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(track.samples[m]!.distanceM<distanceM)lo=m;else hi=m;}
  const a=track.samples[lo]!,b=track.samples[hi]!;return b.distanceM===a.distanceM?a.t:a.t+(b.t-a.t)*Math.max(0,Math.min(1,(distanceM-a.distanceM)/(b.distanceM-a.distanceM)));
}
export const markTurnout=(state:GameState,nodeId:Id<'node'>,branch:{template:{id:'T190'|'T300';price:number};hand:'left'|'right'},year:number):void=>{
  state.railway.nodes.find(node=>node.id===nodeId)!.turnout=true;state.operations.network.turnouts[nodeId]={template:branch.template.id,hand:branch.hand,builtYear:year,constructionCost:branch.template.price};
};

/** Price and validity of a planned line, with a turnout at each end that meets an open line. The
 * interface shows this figure; the build command charges exactly the same. */
export function quoteAlignment(state:GameState,terrain:Terrain,curves:readonly CubicCurve[],from:RailAnchor,to:RailAnchor,trackClassId:string|undefined):{cost:number;turnouts:number;turnoutCost:number;start:BranchPlan|null;end:BranchPlan|null;quotes:ReturnType<typeof quoteTrack>[];limits:ReturnType<typeof turnoutConstraints>[]} {
  const definition=trackClass(trackClassId),geometry=compileGraph(state.railway),fromPlan=planAnchor(state,from,curves[0]!.p0),toPlan=planAnchor(state,to,curves.at(-1)!.p3);
  const start=junctionAt(state,geometry,fromPlan,curves,true,trackClassId),end=junctionAt(state,geometry,toPlan,curves,false,trackClassId);
  if(start&&end&&start.curves.length+end.curves.length>curves.length)throw new Error('The line is too short for a turnout at each end');
  const limits=curves.map((_,index)=>start&&index<start.curves.length?turnoutConstraints(start.template,trackClassId):end&&index>=curves.length-end.curves.length?turnoutConstraints(end.template,trackClassId):definition.constraints);
  const quotes=curves.map((curve,index)=>quoteTrack(compileCurve(curve),terrain,limits[index]!,definition.costMultiplier));
  const turnoutCost=(start?.template.price??0)+(end?.template.price??0);
  return {cost:quotes.reduce((sum,quote)=>sum+quote.cost,0)+turnoutCost,turnouts:(start?1:0)+(end?1:0),turnoutCost,start,end,quotes,limits};
}

export const buildTrackHandler:CommandHandler<BuildTrack>=(state,command,context)=>{
  requireEngineeringRulesVersion(command.rulesVersion);const definition=trackClass(command.trackClassId);
  const geometry=compileCurve(command.curve),certificate=certifyCurve(command.curve,definition.constraints),quote=quoteTrack(geometry,context.terrain,definition.constraints,definition.costMultiplier);
  if(!certificate.valid||!quote.valid)throw new Error([...certificate.reasons,...quote.reasons].join(' · '));
  if(quote.cost!==command.quotedCost)throw new Error('Track quote has changed');
  if(state.company.cash<quote.cost)throw new Error('Insufficient funds');
  const fromPlan=planAnchor(state,command.from,command.curve.p0),toPlan=planAnchor(state,command.to,command.curve.p3);
  if(fromPlan.kind==='node')requireTerminalTangent(state,fromPlan.nodeId,command.curve,true);
  if(toPlan.kind==='node')requireTerminalTangent(state,toPlan.nodeId,command.curve,false);
  if(fromPlan.kind==='split'&&toPlan.kind==='split'&&fromPlan.edgeId===toPlan.edgeId)throw new Error('Both anchors cannot split the same edge');
  if(state.trains.some(train=>train.motion.path.some(leg=>(fromPlan.kind==='split'&&leg.edgeId===fromPlan.edgeId)||(toPlan.kind==='split'&&leg.edgeId===toPlan.edgeId))))throw new Error('Cannot split track used by a train path');
  if(state.operations.reservations.some(item=>(fromPlan.kind==='split'&&item.edgeId===fromPlan.edgeId)||(toPlan.kind==='split'&&item.edgeId===toPlan.edgeId)))throw new Error('Cannot split reserved track');
  const allocations=1+(fromPlan.kind==='node'?0:1)+(toPlan.kind==='node'?0:1)+(fromPlan.kind==='split'?2:0)+(toPlan.kind==='split'?2:0)+1;
  if(state.nextEntityId+allocations>Number.MAX_SAFE_INTEGER)throw new Error('Invalid ID counter');
  const createdIds:string[]=[],from=commitAnchor(state,fromPlan,createdIds),to=commitAnchor(state,toPlan,createdIds);
  if(from===to)throw new Error('Track endpoints must be different nodes');
  const edgeId=allocateId(state,'edge');
  state.railway.edges.push({id:edgeId,from,to,curve:structuredClone(command.curve),speedLimitMps:definition.speedLimitMps,ownerId:state.company.id});
  const spans=engineeringSpans(quote).map(({startM,endM,kind})=>({startM,endM,kind}));
  state.operations.infrastructure[edgeId]={spans,constructionCost:quote.cost,maintenancePerDay:Math.max(1,Math.round(quote.cost*.00005)),electrified:false,electrificationCost:0,electrificationMaintenancePerDay:0};
  const terrainSequence=state.operations.terrain.revision+1;state.operations.terrain.operations.push(slopedAlignmentOperation(edgeId,command.curve,context.terrain,quote.intervals,terrainSequence));state.operations.terrain.revision=terrainSequence;
  postExpense(state,'construction',quote.cost,edgeId,'Track construction');
  state.railway.revision++;
  createdIds.push(edgeId);
  return {createdIds};
};

export const buildAlignmentHandler:CommandHandler<BuildAlignment>=(state,command,context)=>{
  requireEngineeringRulesVersion(command.rulesVersion);
  return {createdIds:buildAlignment(state,context.terrain,{...command,description:'Railway alignment construction'}).createdIds};
};
/** Lays a certified line with its turnouts, earthworks and cost records, and charges it. Used by the track tool's
 * command and by the private siding. `nodes` are the nodes along the line, `edgeIds` its pieces in order. */
export function buildAlignment(state:GameState,terrain:Terrain,command:{curves:readonly CubicCurve[];from:RailAnchor;to:RailAnchor;trackClassId?:TrackClassId|undefined;quotedCost:number;description:string;/** Lays the line on a copy of the state without charging it, to read the network as it would be. */trial?:boolean}):{createdIds:string[];nodes:Id<'node'>[];edgeIds:Id<'edge'>[];cost:number} {
  const definition=trackClass(command.trackClassId),context={terrain};
  const curves=command.curves.map(curve=>structuredClone(curve));if(!curves.length)throw new Error('Alignment needs at least one section');
  for(let index=0;index<curves.length-1;index++) {
    const current=curves[index]!,next=curves[index+1]!;
    if(distance(current.p3,next.p0)>.001)throw new Error('Alignment sections must be contiguous');
    if(!tangentCompatible(current,next))throw new Error('Alignment sections must join smoothly');
  }
  const quoted=quoteAlignment(state,context.terrain,curves,command.from,command.to,command.trackClassId),{quotes,start,end}=quoted;
  const certificates=curves.map((curve,index)=>certifyCurve(curve,quoted.limits[index]!));
  const reasons=[...certificates.flatMap(certificate=>certificate.reasons),...quotes.flatMap(quote=>quote.reasons)];
  if(certificates.some(certificate=>!certificate.valid)||quotes.some(quote=>!quote.valid))throw new Error(reasons.join(' · '));
  const cost=quoted.cost;
  if(!Number.isSafeInteger(cost)||cost!==command.quotedCost)throw new Error('Track quote has changed');
  if(!command.trial&&state.company.cash<cost)throw new Error('Insufficient funds');
  const fromPlan=planAnchor(state,command.from,curves[0]!.p0),toPlan=planAnchor(state,command.to,curves.at(-1)!.p3);
  if(fromPlan.kind==='node'&&!start)requireTerminalTangent(state,fromPlan.nodeId,curves[0]!,true);
  if(toPlan.kind==='node'&&!end)requireTerminalTangent(state,toPlan.nodeId,curves.at(-1)!,false);
  if(fromPlan.kind==='split'&&toPlan.kind==='split'&&fromPlan.edgeId===toPlan.edgeId)throw new Error('A line cannot leave and rejoin the same piece of track. Build a passing loop instead.');
  const geometry=compileGraph(state.railway);requireLineClear(state,geometry,curves,start,end);
  const allocations=curves.length*2+10+(fromPlan.kind==='split'?2:0)+(toPlan.kind==='split'?2:0);
  if(state.nextEntityId+allocations>Number.MAX_SAFE_INTEGER)throw new Error('Invalid ID counter');
  const createdIds:string[]=[],from=commitAnchor(state,fromPlan,createdIds),to=commitAnchor(state,toPlan,createdIds),nodes:[Id<'node'>,...Id<'node'>[]]=[from];
  for(let index=0;index<curves.length-1;index++) {const nodeId=allocateId(state,'node');state.railway.nodes.push({id:nodeId,position:structuredClone(curves[index]!.p3)});createdIds.push(nodeId);nodes.push(nodeId);}
  nodes.push(to);
  if(new Set(nodes).size!==nodes.length)throw new Error('Alignment nodes must be distinct');
  let firstEdgeId:Id<'edge'>|null=null;const terrainSequence=state.operations.terrain.revision+1,year=currentYear(state),edgeIds:Id<'edge'>[]=[];
  for(let index=0;index<curves.length;index++) {
    const edgeId=allocateId(state,'edge'),quote=quotes[index]!;firstEdgeId??=edgeId;edgeIds.push(edgeId);
    const branch=start&&index<start.curves.length?start:end&&index>=curves.length-end.curves.length?end:null,price=branch&&(index===0&&branch===start||index===curves.length-1&&branch===end)?branch.template.price:0;
    state.railway.edges.push({id:edgeId,from:nodes[index]!,to:nodes[index+1]!,curve:curves[index]!,speedLimitMps:branch?Math.min(definition.speedLimitMps,branch.template.branchSpeedMps):definition.speedLimitMps,ownerId:state.company.id});
    state.operations.infrastructure[edgeId]={spans:engineeringSpans(quote).map(({startM,endM,kind})=>({startM,endM,kind})),constructionCost:quote.cost+price,maintenancePerDay:Math.max(1,Math.round((quote.cost+price)*.00005)),electrified:false,electrificationCost:0,electrificationMaintenancePerDay:0};
    state.operations.terrain.operations.push(slopedAlignmentOperation(edgeId,curves[index]!,context.terrain,quote.intervals,terrainSequence));
    createdIds.push(edgeId);
  }
  if(start)markTurnout(state,from,start,year);
  if(end)markTurnout(state,to,end,year);
  if(!command.trial)postExpense(state,'construction',cost,firstEdgeId!,command.description);
  state.operations.terrain.revision=terrainSequence;
  state.railway.revision++;
  return {createdIds,nodes,edgeIds,cost};
}

const classOfEdge=(speedLimitMps:number):TrackClassId=>(Object.values(trackClasses).find(item=>Math.abs(item.speedLimitMps-speedLimitMps)<.01)?.id??'local');
const compass=(dx:number,dz:number)=>(['e','se','s','sw','w','nw','n','ne'] as const)[((Math.round(Math.atan2(dz,dx)/(Math.PI/4))%8)+8)%8]!;

/** Price and geometry of a passing loop at a place, for the preview and for the build command. */
export function quotePassingLoop(state:GameState,terrain:Terrain,request:{edgeId:Id<'edge'>;edgeDistanceM:number;side:1|-1|null;usableLengthM:number;trackClassId?:string|undefined},slideM=0) {
  const edge=state.railway.edges.find(item=>item.id===request.edgeId);if(!edge)return {ok:false as const,reason:'no-line' as const};
  return planPassingLoop(state,compileGraph(state.railway),terrain,request,request.side,request.usableLengthM,request.trackClassId??classOfEdge(edge.speedLimitMps),slideM);
}

/** Routes whose trains run over an edge between two of their stops. */
export function routesOver(state:GameState,edgeId:Id<'edge'>):Id<'route'>[] {
  const network=new RailNetwork(state.railway),node=(id:Id<'station'>)=>state.stations.find(station=>station.id===id)?.nodeId;
  return state.routes.filter(route=>route.stops.some((stop,index)=>{const from=node(stop),to=node(route.stops[(index+1)%route.stops.length]!);return from!==undefined&&to!==undefined&&from!==to&&Boolean(network.findPath(from,to)?.some(leg=>leg.edgeId===edgeId));})).map(route=>route.id);
}
/** What the trains of these routes waited before a passing loop or a second platform track was built says nothing
 * about the line as it is now (blind test 3: "trains wait 678 hours" right after the purchase, and the next loop offered
 * the moment the first was paid). The count starts again; offers wait until there is waiting on the new layout. */
export function forgetWaiting(state:GameState,routeIds:readonly Id<'route'>[]):void {for(const routeId of routeIds)delete state.operations.lineStats[routeId];}

export const buildPassingLoopHandler:CommandHandler<BuildPassingLoop>=(state,command,context)=>{
  requireEngineeringRulesVersion(command.rulesVersion);
  const host=state.railway.edges.find(edge=>edge.id===command.edgeId);if(!host)throw new Error('Unknown track');
  const trackClassId=command.trackClassId??classOfEdge(host.speedLimitMps),definition=trackClass(trackClassId);
  const plan=quotePassingLoop(state,context.terrain,{...command,trackClassId});
  if(!plan.ok)throw new Error(`A passing loop cannot be built here (${plan.reason})`);
  if(plan.movedM!==0)throw new Error('Passing loop geometry has changed');
  if(plan.cost!==command.quotedCost)throw new Error('Track quote has changed');
  if(state.company.cash<plan.cost)throw new Error('Insufficient funds');
  if(state.nextEntityId+plan.curves.length*2+12>Number.MAX_SAFE_INTEGER)throw new Error('Invalid ID counter');
  forgetWaiting(state,routesOver(state,command.edgeId));
  const createdIds:string[]=[],year=currentYear(state);
  const nodeA=commitAnchor(state,planAnchor(state,{position:plan.nodeA.position},plan.nodeA.position),createdIds),nodeB=commitAnchor(state,planAnchor(state,{position:plan.nodeB.position},plan.nodeB.position),createdIds);
  if(nodeA===nodeB)throw new Error('Passing loop is too short');
  // The main track keeps A→B; the new track carries the other direction.
  const [main]=loopTracks(state,{nodeA,nodeB});if(!main)throw new Error('Passing loop needs one continuous piece of line');
  let cursor=nodeA;for(const edgeId of main){const edge=state.railway.edges.find(item=>item.id===edgeId)!;edge.preferred=edge.from===cursor?'forward':'reverse';cursor=edge.from===cursor?edge.to:edge.from;}
  const nodes:Id<'node'>[]=[nodeA];for(let index=0;index<plan.curves.length-1;index++){const nodeId=allocateId(state,'node');state.railway.nodes.push({id:nodeId,position:structuredClone(plan.curves[index]!.p3)});createdIds.push(nodeId);nodes.push(nodeId);}nodes.push(nodeB);
  const terrainSequence=state.operations.terrain.revision+1;let firstEdgeId:Id<'edge'>|null=null;
  plan.curves.forEach((curve,index)=>{
    const edgeId=allocateId(state,'edge'),quote=plan.quotes[index]!,price=index===0||index===plan.curves.length-1?plan.template.price:0;firstEdgeId??=edgeId;
    state.railway.edges.push({id:edgeId,from:nodes[index]!,to:nodes[index+1]!,curve:structuredClone(curve),speedLimitMps:Math.min(definition.speedLimitMps,plan.template.branchSpeedMps),ownerId:state.company.id,preferred:'reverse'});
    state.operations.infrastructure[edgeId]={spans:engineeringSpans(quote).map(({startM,endM,kind})=>({startM,endM,kind})),constructionCost:quote.cost+price,maintenancePerDay:Math.max(1,Math.round((quote.cost+price)*.00005)),electrified:false,electrificationCost:0,electrificationMaintenancePerDay:0};
    state.operations.terrain.operations.push(slopedAlignmentOperation(edgeId,curve,context.terrain,quote.intervals,terrainSequence));createdIds.push(edgeId);
  });
  const hand=plan.side>0?'right' as const:'left' as const;markTurnout(state,nodeA,{template:plan.template,hand},year);markTurnout(state,nodeB,{template:plan.template,hand:hand==='right'?'left':'right'},year);
  const town=[...state.towns].sort((a,b)=>Math.hypot(a.position.x-plan.centre.x,a.position.z-plan.centre.z)-Math.hypot(b.position.x-plan.centre.x,b.position.z-plan.centre.z)||a.id.localeCompare(b.id))[0]??null;
  const key=`loop-${nodeA.split(':')[1]}-${nodeB.split(':')[1]}`;
  state.operations.network.loops.push({key,nodeA,nodeB,usableLengthM:plan.usableLengthM,clearM:plan.clearM,townId:town?.id??null,direction:town?compass(plan.centre.x-town.position.x,plan.centre.z-town.position.z):'n'});
  postExpense(state,'construction',plan.cost,firstEdgeId!,'Passing loop construction');
  state.operations.terrain.revision=terrainSequence;state.railway.revision++;
  return {createdIds};
};

/** A managed level crossing at a place where a town street meets ground-level track. Streets and
 * paths may pass there afterwards; trains keep priority and nothing about their running changes. */
export const buildLevelCrossingHandler:CommandHandler<Extract<GameCommand,{type:'buildLevelCrossing'}>>=(state,command)=>{
  const site=crossingSite(state,compileGraph(state.railway),command.position);
  if(!site.ok)throw new Error(`A level crossing cannot be built here (${site.reason})`);
  if(command.quotedCost!==LEVEL_CROSSING_PRICE)throw new Error('Track quote has changed');
  if(state.company.cash<LEVEL_CROSSING_PRICE)throw new Error('Insufficient funds');
  const road=command.roadHeadingRad,across=site.trackHeadingRad+Math.PI/2,turn=road===undefined||!Number.isFinite(road)?Math.PI:Math.abs(Math.atan2(Math.sin(road-site.trackHeadingRad),Math.cos(road-site.trackHeadingRad)));
  // A street that meets the rails too flatly is drawn square across them.
  const roadHeadingRad=Math.min(turn,Math.PI-turn)>=CROSSING_RULES.minAngleRad?road!:across;
  const key=`crossing-${Math.round(site.position.x)}-${Math.round(site.position.z)}`;
  state.operations.network.crossings.push({key,position:structuredClone(site.position),roadHeadingRad,townId:site.townId,builtYear:currentYear(state),constructionCost:LEVEL_CROSSING_PRICE});
  postExpense(state,'construction',LEVEL_CROSSING_PRICE,site.edgeId,'Level crossing');
  // Streets, paths and plots are derived from the railway: a new revision makes them follow.
  state.railway.revision++;
  return {createdIds:[]};
};

export const constructionCommandHandlers:CommandHandlers={buildTrack:buildTrackHandler,buildAlignment:buildAlignmentHandler,buildPassingLoop:buildPassingLoopHandler,buildLevelCrossing:buildLevelCrossingHandler};
