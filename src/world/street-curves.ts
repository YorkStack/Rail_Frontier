import type {PathPoint} from './settlement-paths.js';
import {textHash} from './road-look.js';

/** Does a straight corridor of this width between two points stay on open, walkable ground? */
export type CorridorCheck=(a:PathPoint,b:PathPoint,width:number)=>boolean;
const lattice=(index:number,seed:number)=>textHash(`${seed.toFixed(6)}:${index}`)*2-1;
/** Smooth value noise along a line, −1..1. */
function wander(at:number,seed:number):number {const i=Math.floor(at),t=at-i,s=t*t*(3-2*t);return lattice(i,seed)*(1-s)+lattice(i+1,seed)*s;}
const distance=(a:PathPoint,b:PathPoint)=>Math.hypot(a.x-b.x,a.z-b.z);

/** Split into short pieces without leaving the checked corridor. The check samples each piece
 * from its own start, so a sub-piece of a valid line can fail by millimetres; then the line stays whole. */
function densify(points:readonly PathPoint[],step:number,valid:(a:PathPoint,b:PathPoint)=>boolean):PathPoint[] {
 const out=[points[0]!];
 for(let i=1;i<points.length;i++){
  const a=points[i-1]!,b=points[i]!,length=distance(a,b);if(length<1e-3)continue;
  const wanted=Math.max(1,Math.round(length/step));let pieces:PathPoint[]=[b];
  for(const n of [wanted,wanted+1,Math.ceil(wanted/2)]){
   const split=Array.from({length:n},(_,j)=>j===n-1?b:{x:a.x+(b.x-a.x)*(j+1)/n,z:a.z+(b.z-a.z)*(j+1)/n});
   if(split.every((p,j)=>valid(j?split[j-1]!:a,p))){pieces=split;break;}
  }
  out.push(...pieces);
 }
 return out;
}

/** Turn a checked polyline into a grown street: it wanders by up to `bendM` and has no corners.
 * Every intermediate state is a valid corridor, so houses, rails and water stay untouched.
 * Both ends stay exactly where they are because other roads join there. */
export function growCurve(points:readonly PathPoint[],width:number,bendM:number,seed:number,check:CorridorCheck):PathPoint[] {
 if(points.length<2)return [...points];
 const valid=(a:PathPoint,b:PathPoint)=>check(a,b,width),path=densify(points,4,valid),last=path.length-1;if(last<2)return path;
 const along=[0];for(let i=1;i<=last;i++)along.push(along[i-1]!+distance(path[i-1]!,path[i]!));
 const total=along[last]!,amplitude=Math.min(bendM,total*.09);
 let target=path.map((p,i)=>{
  if(!i||i===last)return p;
  const a=path[Math.max(0,i-3)]!,b=path[Math.min(last,i+3)]!,l=distance(a,b)||1,s=along[i]!,ends=Math.min(1,Math.min(s,total-s)/16);
  // Noise alone can be flat for a while; the slow swing keeps every stretch bending.
  const offset=amplitude*ends*(Math.sin((s/84+seed)*Math.PI*2)*.62+wander(s/44+seed*97,seed)*.7+wander(s/19+seed*31,seed+.5)*.3);
  return {x:p.x-(b.z-a.z)/l*offset,z:p.z+(b.x-a.x)/l*offset};
 });
 for(let round=0;round<9;round++)target=target.map((p,i)=>!i||i===last?p:{x:(target[i-1]!.x+2*p.x+target[i+1]!.x)/4,z:(target[i-1]!.z+2*p.z+target[i+1]!.z)/4});
 const move=(i:number,p:PathPoint)=>{if(valid(path[i-1]!,p)&&valid(p,path[i+1]!))path[i]=p;};
 for(let round=0;round<6;round++)for(let i=1;i<last;i++){const p=path[i]!,t=target[i]!;if(distance(p,t)>.02)move(i,{x:p.x+(t.x-p.x)*.6,z:p.z+(t.z-p.z)*.6});}
 for(let round=0;round<5;round++)for(let i=1;i<last;i++){const a=path[i-1]!,p=path[i]!,b=path[i+1]!,q={x:(a.x+2*p.x+b.x)/4,z:(a.z+2*p.z+b.z)/4};if(distance(p,q)>.015)move(i,q);}
 // Drop points that carry no shape; straight stretches need few.
 const out=[path[0]!];
 for(let i=1;i<last;i++){const a=out.at(-1)!,p=path[i]!,b=path[i+1]!,l=distance(a,b)||1,off=Math.abs((b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x))/l;if(off<.05&&l<14&&valid(a,b))continue;out.push(p);}
 out.push(path[last]!);return out;
}

/** Longest stretch within 40 cm of a straight line, metres. */
export function straightestM(points:readonly PathPoint[]):number {
 let longest=0;
 for(let i=0;i<points.length;i++)for(let j=points.length-1;j>i;j--){
  const a=points[i]!,b=points[j]!,l=distance(a,b);if(l<=longest)break;let bent=false;
  for(let k=i+1;k<j&&!bent;k++){const p=points[k]!;bent=Math.abs((b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x))/l>.4;}
  if(!bent){longest=l;break;}
 }
 return longest;
}
/** No old street runs straight for longer than this (docs/studio/TOWN_GROWTH_DESIGN.md, 4.2). */
export const STRAIGHT_LIMIT_M=60;
/** Like `growCurve`, but tries other swings where houses leave a stretch too straight. */
export function growStreet(points:readonly PathPoint[],width:number,bendM:number,seed:number,check:CorridorCheck):PathPoint[] {
 let best=growCurve(points,width,bendM,seed,check);if(bendM<2)return best;
 let straight=straightestM(best);
 for(let attempt=1;attempt<6&&straight>STRAIGHT_LIMIT_M-4;attempt++){const other=growCurve(points,width,bendM*(1+attempt*.14),(seed+attempt*.381)%1,check),s=straightestM(other);if(s<straight){best=other;straight=s;}}
 return best;
}

/** Widest corridor at every point, up to `wanted`. A street narrows between two houses and opens again. */
export function fitWidths(points:readonly PathPoint[],wanted:number,minimum:number,check:CorridorCheck):number[] {
 const steps=[1,.88,.77,.67,.58].map(f=>wanted*f).filter(w=>w>minimum),widths=points.map(()=>wanted);
 for(let i=1;i<points.length;i++){const w=steps.find(s=>check(points[i-1]!,points[i]!,s))??minimum;widths[i-1]=Math.min(widths[i-1]!,w);widths[i]=Math.min(widths[i]!,w);}
 // Narrow gradually. On uneven ground a tapered width can fail where a wider and a narrower one pass; such a stretch falls back to the minimum.
 for(let round=0;round<8;round++){
  for(let i=1;i<points.length;i++)widths[i]=Math.min(widths[i]!,widths[i-1]!+distance(points[i-1]!,points[i]!)*.22);
  for(let i=points.length-2;i>=0;i--)widths[i]=Math.min(widths[i]!,widths[i+1]!+distance(points[i]!,points[i+1]!)*.22);
  let sound=true;for(let i=0;i<widths.length;i++)widths[i]=Math.max(minimum,Math.round(widths[i]!*100)/100);
  for(let i=1;i<points.length;i++)if(!check(points[i-1]!,points[i]!,Math.min(widths[i-1]!,widths[i]!))){widths[i-1]=widths[i]=minimum;sound=false;}
  if(sound)return widths;
 }
 return points.map(()=>minimum);
}
