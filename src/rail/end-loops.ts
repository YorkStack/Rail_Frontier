import type {CubicCurve,Vec3} from '../domain/model.js';
import {solveHorizontalAlignment,type AlignmentTangents} from './alignment-solver.js';
import {horizontalDistance} from './wish-path.js';

interface Pose {x:number;z:number;heading:number}
type P={x:number;z:number};
const TAU=Math.PI*2,mod=(a:number)=>((a%TAU)+TAU)%TAU;

/** The drivable ways between two poses made of an arc, a straight and an arc of one radius (Dubins), sampled about every `step` metres. */
export function arcStraightArc(a:Pose,b:Pose,radius:number,step:number):P[][] {
  const result:P[][]=[];
  for(const s of [1,-1])for(const e of [1,-1]){
    // Centre of the turning circle on side `s` of the heading (heading 0 = +x, growing towards +z).
    const ca={x:a.x-Math.sin(a.heading)*radius*s,z:a.z+Math.cos(a.heading)*radius*s},cb={x:b.x-Math.sin(b.heading)*radius*e,z:b.z+Math.cos(b.heading)*radius*e};
    const dx=cb.x-ca.x,dz=cb.z-ca.z,d=Math.hypot(dx,dz);let heading:number;
    if(s===e){if(d<1e-6)continue;heading=Math.atan2(dz,dx);}
    else{if(d<2*radius)continue;heading=Math.atan2(dz,dx)+s*Math.asin(2*radius/d);}
    const turnA=mod((heading-a.heading)*s),turnB=mod((b.heading-heading)*e),near=(t:number)=>t>TAU-1e-6?0:t;
    const at=(c:P,h:number,side:number):P=>({x:c.x+Math.sin(h)*radius*side,z:c.z-Math.cos(h)*radius*side}),points:P[]=[{x:a.x,z:a.z}];
    const arc=(c:P,from:number,turn:number,side:number)=>{const n=Math.ceil(turn*radius/step);for(let i=1;i<=n;i++)points.push(at(c,from+side*turn*i/n,side));};
    arc(ca,a.heading,near(turnA),s);const leave=at(ca,heading,s),enter=at(cb,heading,e),straight=Math.hypot(enter.x-leave.x,enter.z-leave.z),n=Math.ceil(straight/(step*2.5));
    for(let i=1;i<=n;i++)points.push({x:leave.x+(enter.x-leave.x)*i/n,z:leave.z+(enter.z-leave.z)*i/n});
    arc(cb,heading,near(turnB),e);points.push({x:b.x,z:b.z});
    result.push(points.filter((p,i)=>i===0||Math.hypot(p.x-points[i-1]!.x,p.z-points[i-1]!.z)>step*.2));
  }
  return result;
}

/** A sketch that leaves a platform end the wrong way turns back within one point, which no track can follow.
 * Replace that hook by a loop a train can run. `weigh` rates a way over the ground; the cheapest loop wins. */
export function loopFromPlatform(points:readonly Vec3[],outward:P,minRadiusM:number,terrain:{widthM:number;depthM:number;sample(x:number,z:number):{elevationM:number}},weigh:(way:readonly P[])=>number):Vec3[] {
  if(points.length<4)return [...points];
  const start=points[0]!,radius=minRadiusM*1.9,heading=Math.atan2(outward.z,outward.x);
  // Only a departure that no train could run is replaced; everything drivable stays as the walk drew it.
  let along=0,hook=false;
  try{for(const [i,curve] of solveHorizontalAlignment(points,{start:outward}).entries()){if(along>=900)break;if(tightest(curve)<minRadiusM)hook=true;along+=horizontalDistance(points[i]!,points[i+1]!);}}catch{hook=true;}
  if(!hook)return [...points];
  let best:{way:P[];join:number;score:number}|null=null;along=0;
  for(let join=1;join<points.length-1&&along<3200;join++){
    along+=horizontalDistance(points[join-1]!,points[join]!);if(along<radius*2)continue;
    const p=points[join]!,before=points[join-1]!,after=points[join+1]!,pose={x:p.x,z:p.z,heading:Math.atan2(after.z-before.z,after.x-before.x)};
    let kept=0;for(let i=1;i<=join;i++)kept+=horizontalDistance(points[i-1]!,points[i]!);
    for(const way of arcStraightArc({x:start.x,z:start.z,heading},pose,radius,Math.max(60,radius*.45))){
      if(way.some(q=>q.x<0||q.z<0||q.x>terrain.widthM||q.z>terrain.depthM))continue;
      // Rate the loop against the piece of the sketch it replaces, so that later joins do not win by being longer.
      const score=weigh(way)-weigh(points.slice(0,join+1));
      if(!best||score<best.score)best={way,join,score};
    }
  }
  if(!best)return [...points];
  const loop=best.way.slice(1,-1).map(p=>({x:p.x,y:terrain.sample(p.x,p.z).elevationM,z:p.z}));
  return [start,...loop,...points.slice(best.join)];
}

const tightest=(c:CubicCurve):number=>{
  let radius=Infinity;
  for(let i=0;i<=12;i++){
    const t=i/12,u=1-t,d=(k:'x'|'z')=>3*(u*u*(c.p1[k]-c.p0[k])+2*u*t*(c.p2[k]-c.p1[k])+t*t*(c.p3[k]-c.p2[k])),e=(k:'x'|'z')=>6*(u*(c.p2[k]-2*c.p1[k]+c.p0[k])+t*(c.p3[k]-2*c.p2[k]+c.p1[k]));
    const dx=d('x'),dz=d('z'),speed=Math.hypot(dx,dz),cross=Math.abs(dx*e('z')-dz*e('x'));if(speed<1e-6)return 0;if(cross>1e-9)radius=Math.min(radius,speed**3/cross);
  }
  return radius;
};

/** Ease the corners of a sketch until every fitted curve keeps the wanted radius. Only the points next to a tight
 * curve move, ends stay. The easing that leaves the fewest tight curves is returned. */
export function easeTightCorners(points:readonly Vec3[],tangents:AlignmentTangents,minRadiusM:number,ground:(x:number,z:number)=>number,passes=40):Vec3[] {
  let line=points.map(p=>({...p})),best=line,fewest=Infinity;
  for(let pass=0;pass<=passes;pass++){
    let tight:number[];
    try{tight=solveHorizontalAlignment(line,tangents).flatMap((curve,i)=>tightest(curve)<minRadiusM*1.02?[i]:[]);}catch{break;}
    if(tight.length<fewest){fewest=tight.length;best=line;}
    if(!tight.length)break;
    const move=new Set(tight.flatMap(i=>[i-1,i,i+1,i+2]).filter(i=>i>0&&i<line.length-1));
    let next=line.map((p,i)=>{if(!move.has(i))return p;const a=line[i-1]!,b=line[i+1]!,x=(a.x+2*p.x+b.x)/4,z=(a.z+2*p.z+b.z)/4;return {x,y:ground(x,z),z};});
    // Two points close together keep a corner sharp however often they are eased.
    if(pass%4===3)next=next.filter((p,i)=>i===0||i===next.length-1||!move.has(i)||Math.min(horizontalDistance(p,next[i-1]!),horizontalDistance(p,next[i+1]!))>=minRadiusM);
    line=next;
  }
  return best;
}
