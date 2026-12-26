/** Shape measures of a street network, for the tests of the road planner. */
import type {PathPoint,SettlementPath} from '../src/world/settlement-paths.js';
const distance=(a:PathPoint,b:PathPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
export const lengthOf=(points:readonly PathPoint[])=>points.reduce((sum,p,i)=>i?sum+distance(points[i-1]!,p):0,0);
/** Longest stretch that stays within 40 cm of a straight line, metres. */
export function longestStraight(points:readonly PathPoint[],toleranceM=.4):number {
 let longest=0;
 for(let i=0;i<points.length;i++)for(let j=points.length-1;j>i;j--){
  const a=points[i]!,b=points[j]!,l=distance(a,b);if(l<=longest)break;
  if(points.slice(i+1,j).every(p=>Math.abs((b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x))/l<=toleranceM)){longest=l;break;}
 }
 return longest;
}
export interface Junction extends PathPoint {/** 0..90 degrees between the two streets. */angleDeg:number;road:string}
/** Where the end of one street meets the middle of another. */
export function junctions(streets:readonly SettlementPath[]):Junction[] {
 const out:Junction[]=[];
 for(const street of streets)for(const [end,inner] of [[street.points[0]!,street.points[Math.min(2,street.points.length-1)]!],[street.points.at(-1)!,street.points.at(-3)??street.points[0]!]] as const)
  other:for(const road of streets)if(road!==street)for(let i=1;i<road.points.length;i++){
   const a=road.points[i-1]!,b=road.points[i]!,l=distance(a,b);if(l<.01||Math.abs(distance(a,end)+distance(end,b)-l)>.01||Math.min(distance(end,road.points[0]!),distance(end,road.points.at(-1)!))<3)continue;
   const cos=Math.abs(((b.x-a.x)*(inner.x-end.x)+(b.z-a.z)*(inner.z-end.z))/(l*(distance(inner,end)||1)));out.push({x:end.x,z:end.z,angleDeg:Math.acos(Math.min(1,cos))*180/Math.PI,road:street.id!});break other;
  }
 return out;
}
