/** Slopes of railway earthworks, generation 2 (terrain operations with `version: 2`).
 *
 * The bed is level across the formation. Beside it a cutting may rise and an embankment may fall
 * only as fast as the slopes below allow; natural ground inside that band stays untouched. A
 * slope therefore always runs out on the hillside instead of stopping at the edge of the patch.
 * Version 1 operations of existing saves keep their own formula in engineered-terrain.ts. */
import type {CubicCurve,Vec3} from '../domain/model.js';
import type {TerrainOperation} from '../domain/operations.js';
import {alignmentTerrainOperation} from '../rail/earthworks.js';
import {compileCurve,sampleDistance} from '../rail/geometry.js';
import type {EngineeringInterval} from '../rail/planner.js';
import {RAIL_TO_FORMATION_M} from '../rail/station-layout.js';
import type {Terrain} from './terrain.js';

export type AlignmentOperation=Extract<TerrainOperation,{kind:'alignment'}>;
/** Level on each side of the centreline. Wider than the bed, so that the 6 m surface triangles never rise above the rails. */
export const LEVEL_HALF_WIDTH_M=6;
/** No slope reaches farther than this from the level bed; the band is more than 100 m high there. */
export const SLOPE_REACH_M=48;
const SEGMENT_M=4;

/** Height a cutting may have at a distance from the level bed: 1:1 in soil, then steep rock. */
export const cutHeight=(distanceM:number):number=>distanceM<=8?distanceM:8+(distanceM-8)*2.5;
/** Height an embankment may have there: 1:1.5, then a steep stone revetment on hillsides. */
export const fillHeight=(distanceM:number):number=>distanceM<=18?distanceM/1.5:12+(distanceM-18)*2.5;

export function slopedAlignmentOperation(...input:Parameters<typeof alignmentTerrainOperation>):AlignmentOperation {
  const operation=alignmentTerrainOperation(...input);if(operation.kind!=='alignment')throw new Error('Alignment expected');
  const curve:CubicCurve=operation.curve,points=[curve.p0,curve.p1,curve.p2,curve.p3],margin=LEVEL_HALF_WIDTH_M+SLOPE_REACH_M;
  return {...operation,version:2,bounds:{minX:Math.min(...points.map(p=>p.x))-margin,minZ:Math.min(...points.map(p=>p.z))-margin,maxX:Math.max(...points.map(p=>p.x))+margin,maxZ:Math.max(...points.map(p=>p.z))+margin}};
}

/** One grid vertex as the nearest piece of the line sees it. */
export interface SlopeVertex {
  /** Formation height, metres. */
  readonly target:number;
  /** Distance from the level bed; 0 on it. */
  readonly distanceM:number;
  /** False beyond the end of a ground section: there a bridge or a tunnel begins, and rock over a tunnel must stay. */
  readonly cut:boolean;
}

export const slopedElevation=(elevation:number,vertex:SlopeVertex):number=>{
  const floor=vertex.target-fillHeight(vertex.distanceM);if(elevation<floor)return floor;
  return vertex.cut?Math.min(elevation,vertex.target+cutHeight(vertex.distanceM)):elevation;
};

/** All grid vertices a sloped alignment can reach. `key` numbers vertices of a square grid with spacing `stepM`. */
export function slopeVertices(operation:AlignmentOperation,stepM:number,columns:number,rows:number):Map<number,SlopeVertex> {
  const geometry=compileCurve(operation.curve),nearest=new Map<number,{distance2:number;vertex:SlopeVertex}>(),reach=LEVEL_HALF_WIDTH_M+SLOPE_REACH_M;
  const runs:{startM:number;endM:number}[]=[];for(const section of operation.sections){const last=runs.at(-1);if(last&&section.startM-last.endM<=1e-6)last.endM=section.endM;else runs.push({startM:section.startM,endM:section.endM});}
  for(const run of runs){
    const count=Math.max(1,Math.ceil((run.endM-run.startM)/SEGMENT_M)),points:Vec3[]=Array.from({length:count+1},(_,index)=>sampleDistance(geometry,run.startM+(run.endM-run.startM)*index/count));
    for(let index=0;index<count;index++){
      const a=points[index]!,b=points[index+1]!,dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);if(length<1e-9)continue;
      const minX=Math.max(0,Math.ceil((Math.min(a.x,b.x)-reach)/stepM)),maxX=Math.min(columns-1,Math.floor((Math.max(a.x,b.x)+reach)/stepM)),minZ=Math.max(0,Math.ceil((Math.min(a.z,b.z)-reach)/stepM)),maxZ=Math.min(rows-1,Math.floor((Math.max(a.z,b.z)+reach)/stepM));
      for(let iz=minZ;iz<=maxZ;iz++)for(let ix=minX;ix<=maxX;ix++){
        const px=ix*stepM-a.x,pz=iz*stepM-a.z,along=(px*dx+pz*dz)/length,t=Math.max(0,Math.min(1,along/length)),ox=px-dx*t,oz=pz-dz*t,distance2=ox*ox+oz*oz;if(distance2>reach*reach)continue;
        const key=iz*columns+ix,known=nearest.get(key);if(known&&known.distance2<=distance2)continue;
        const overshoot=index===0&&along<0?-along:index===count-1&&along>length?along-length:0,side=overshoot>0?Math.abs(px*dz-pz*dx)/length:Math.sqrt(distance2);
        nearest.set(key,{distance2,vertex:{target:a.y+(b.y-a.y)*t-RAIL_TO_FORMATION_M,distanceM:Math.hypot(Math.max(0,side-LEVEL_HALF_WIDTH_M),overshoot),cut:overshoot<=1e-3}});
      }
    }
  }
  return new Map([...nearest].map(([key,value])=>[key,value.vertex]));
}
