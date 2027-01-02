import type {Vec3} from '../domain/model.js';
import {horizontalDistance} from './wish-path.js';

export interface SketchIssue {
  kind:'crossing'|'overlap'|'outside'|'tight-bend';
  position:Vec3;pointIndex:number;blocking:boolean;
}
/** Horizontal sketch facts only. A bend hint is not a railway feasibility verdict:
 * elevation, fitted curvature and terrain are decided by the certified planner. */
export function diagnoseSketch(points:readonly Vec3[],bounds:{widthM:number;depthM:number},minRadiusM:number):SketchIssue|null {
  if(points.length<2||points.length>2048||points.some(p=>!Number.isFinite(p.x+p.y+p.z)))return null;
  const editable=(i:number)=>Math.max(1,Math.min(points.length-2,i));
  for(const [i,p] of points.entries())if(p.x<0||p.z<0||p.x>bounds.widthM||p.z>bounds.depthM)return {kind:'outside',position:{...p,x:Math.max(0,Math.min(bounds.widthM,p.x)),z:Math.max(0,Math.min(bounds.depthM,p.z))},pointIndex:editable(i),blocking:true};
  for(let i=0;i<points.length-1;i++)for(let j=i+1;j<points.length-1;j++){
    const a=points[i]!,b=points[i+1]!,c=points[j]!,d=points[j+1]!,rx=b.x-a.x,rz=b.z-a.z,sx=d.x-c.x,sz=d.z-c.z,qx=c.x-a.x,qz=c.z-a.z,den=rx*sz-rz*sx,r2=rx*rx+rz*rz;
    if(r2<1e-6||sx*sx+sz*sz<1e-6)continue;
    if(Math.abs(den)>1e-8){
      if(j===i+1||(horizontalDistance(b,c)<.001&&points.slice(i+1,j+1).every(p=>horizontalDistance(p,b)<.001)))continue; // Consecutive segments share a normal, editable corner.
      const t=(qx*sz-qz*sx)/den,u=(qx*rz-qz*rx)/den;
      if(t>=0&&t<=1&&u>=0&&u<=1)return {kind:'crossing',position:{x:a.x+t*rx,y:a.y+t*(b.y-a.y),z:a.z+t*rz},pointIndex:editable(j),blocking:true};
    }else if(Math.abs(qx*rz-qz*rx)/Math.sqrt(r2)<.01){
      const t0=(qx*rx+qz*rz)/r2,t1=t0+(sx*rx+sz*rz)/r2,lo=Math.max(0,Math.min(t0,t1)),hi=Math.min(1,Math.max(t0,t1));
      if((hi-lo)*Math.sqrt(r2)>1){const t=(lo+hi)/2;return {kind:'overlap',position:{x:a.x+t*rx,y:a.y+t*(b.y-a.y),z:a.z+t*rz},pointIndex:editable(j),blocking:true};}
    }
  }
  let worst:SketchIssue|null=null,score=1;
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1]!,b=points[i]!,c=points[i+1]!,ab=horizontalDistance(a,b),bc=horizontalDistance(b,c);
    if(ab<3||bc<3)continue;
    const angle=Math.acos(Math.max(-1,Math.min(1,((b.x-a.x)*(c.x-b.x)+(b.z-a.z)*(c.z-b.z))/(ab*bc))));
    // The tangent length needed for a circular bend compared with the shorter
    // adjacent segment is a location hint, not the radius of the eventual cubic.
    const severity=minRadiusM*Math.tan(angle/2)/(Math.min(ab,bc)*.65);
    if(angle>Math.PI/6&&severity>score){score=severity;worst={kind:'tight-bend',position:{...b},pointIndex:i,blocking:false};}
  }
  return worst;
}

/** Why the planner found nothing for a sketch, as far as plain geometry can tell, and where on the map. */
export interface RouteFailure {
  kind:'junction'|'start-bend'|'end-bend'|'steep'|'unknown';
  position:Vec3;pointIndex:number;
  /** Figures for the sentence: metres of height and length, the class's grade in per cent, metres of straight run a bend needs. */
  heightM:number;lengthM:number;gradePercent:number;aheadM:number;
}
/**
 * A place and a reason for "no buildable route". Checked in the order a newcomer can act on:
 * an end on a turnout, a first or last bend no railway can make, more height than the length allows.
 * `tangents` are the fixed directions of travel at the two ends (out of a platform, into a turnout).
 * Always returns something for two or more points, so that the map can show where to look.
 */
export function diagnoseRouteFailure(points:readonly Vec3[],tangents:{start?:{x:number;z:number};end?:{x:number;z:number}},limits:{maxGrade:number;minRadiusM:number},junctionEnd:'start'|'end'|null=null):RouteFailure|null {
  if(points.length<2)return null;
  const first=points[0]!,last=points.at(-1)!,lengthM=points.slice(1).reduce((sum,p,i)=>sum+horizontalDistance(points[i]!,p),0),heightM=Math.abs(last.y-first.y),radius=limits.minRadiusM;
  const base={heightM:Math.round(heightM),lengthM:Math.round(lengthM),gradePercent:Math.round(limits.maxGrade*1000)/10,aheadM:Math.ceil(radius*1.5/10)*10};
  if(junctionEnd)return {kind:'junction',position:{...(junctionEnd==='start'?first:last)},pointIndex:junctionEnd==='start'?0:points.length-1,...base};
  // The next sketch point lies inside the smallest circle the track can turn on: no bend reaches it.
  const unreachable=(from:Vec3,heading:{x:number;z:number},target:Vec3)=>{const h=Math.hypot(heading.x,heading.z)||1,dx=target.x-from.x,dz=target.z-from.z,forward=(dx*heading.x+dz*heading.z)/h,side=Math.abs(dx*heading.z-dz*heading.x)/h;return Math.hypot(forward,side-radius)<radius*1.05||forward<0&&side<radius*2;};
  if(tangents.start&&unreachable(first,tangents.start,points[1]!))return {kind:'start-bend',position:{...first},pointIndex:0,...base};
  if(tangents.end&&unreachable(last,{x:-tangents.end.x,z:-tangents.end.z},points.at(-2)!))return {kind:'end-bend',position:{...last},pointIndex:points.length-1,...base};
  if(lengthM>1&&heightM/lengthM>limits.maxGrade*.95){
    let steepest=1,worst=0;for(let i=1;i<points.length;i++){const run=horizontalDistance(points[i-1]!,points[i]!);if(run<3)continue;const grade=Math.abs(points[i]!.y-points[i-1]!.y)/run;if(grade>worst){worst=grade;steepest=i;}}
    const a=points[steepest-1]!,b=points[steepest]!;return {kind:'steep',position:{x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2},pointIndex:steepest,...base};
  }
  // Nothing plain to name: point at the shortest piece, where bends have the least room.
  let tight=1,shortest=Infinity;for(let i=1;i<points.length;i++){const run=horizontalDistance(points[i-1]!,points[i]!);if(run<shortest){shortest=run;tight=i;}}
  const a=points[tight-1]!,b=points[tight]!;return {kind:'unknown',position:{x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2},pointIndex:tight,...base};
}
