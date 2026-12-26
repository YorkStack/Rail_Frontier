// Owner C. Cross section of the ballast bed: where the shoulder meets the real ground. Used by
// the track mesh and by the loose stones and weeds, so both agree. Picture only: the railhead
// and the terrain are inputs and never change.
import {sampleDistance,type TrackGeometry} from '../../rail/geometry.js';
import type {Terrain} from '../../world/terrain.js';
import {EngineeredTerrain} from '../../world/engineered-terrain.js';

/** Bed coordinates used by the shader: shoulder edge, toe, and the end of the strip that carries stray stones. */
export const BED_SHOULDER=1.68,BED_TOE=2.4,BED_REACH=3.9;
const CROWN=-.125,SHOULDER_DROP=-.15;

/** Above this clearance, or above water, the planner builds a bridge (src/rail/planner.ts). */
const BRIDGE_CLEARANCE_M=6,FORMATION=-.6;

export interface BedSection {
  readonly x:number;readonly y:number;readonly z:number;
  /** Unit vector to the right of the track, world XZ. */
  readonly rightX:number;readonly rightZ:number;
  /** False on bridge decks and in tunnels: bed on a structure, nothing grows or strays there. */
  readonly natural:boolean;
  /** Metres from the centre line to the foot of the stones, left and right. */
  readonly toe:readonly [number,number];
  /** Foot of the earth slope below the stones where the ground lies deeper than the formation,
   * otherwise 0. Track engineered into the terrain never needs one. */
  readonly bank:readonly [number,number];
  /** Height relative to the railhead at an offset (positive = right). */
  height(offset:number):number;
}

export function rightOf(geometry:TrackGeometry,distanceM:number):[number,number] {
  const next=sampleDistance(geometry,Math.min(geometry.lengthM,distanceM+1)),prev=sampleDistance(geometry,Math.max(0,distanceM-1)),dx=next.x-prev.x,dz=next.z-prev.z,norm=Math.hypot(dx,dz)||1;
  return [dz/norm,-dx/norm];
}

export function bedSection(geometry:TrackGeometry,terrain:Terrain,distanceM:number):BedSection {
  const p=sampleDistance(geometry,distanceM),[rightX,rightZ]=rightOf(geometry,distanceM);
  const ground=(offset:number)=>terrain.sample(p.x+rightX*offset,p.z+rightZ*offset).elevationM-p.y;
  const middle=terrain.sample(p.x,p.z),centre=middle.elevationM-p.y,wet=middle.waterLevelM!==null&&middle.elevationM<middle.waterLevelM;
  // Graded ground carries the bed at formation level. Where it lies deeper, an embankment runs out under the first metres of a bridge.
  const graded=terrain instanceof EngineeredTerrain&&Math.abs(terrain.base.sample(p.x,p.z).elevationM-middle.elevationM)>.01;
  const natural=!wet&&centre>=(graded?FORMATION-.6:-BRIDGE_CLEARANCE_M)&&centre<.6;
  const toe:[number,number]=[2.3,2.3],bank:[number,number]=[0,0];
  if(natural)for(const index of [0,1] as const){
    // Loose stone rests at about 1:1.5. Where that slope reaches the ground, or the formation, is the toe.
    const side=index===0?-1:1,near=ground(side*2.3);toe[index]=BED_SHOULDER+Math.max(.32,(SHOULDER_DROP-Math.max(FORMATION,near))*1.5);
    if(near<FORMATION-.12){let foot=toe[index];for(let i=0;i<4;i++)foot=toe[index]+Math.max(.2,Math.min(12,(FORMATION-ground(side*foot))*1.5));bank[index]=toe[index]+(foot-toe[index])*1.35;}
  }
  return {x:p.x,y:p.y,z:p.z,rightX,rightZ,natural,toe,bank,height(offset){
    const distance=Math.abs(offset),index=offset<0?0:1,side=offset<0?-1:1,end=toe[index],slope=bank[index];
    if(distance<=1.3)return CROWN-.012*Math.cos(distance*2.2);
    if(distance<=BED_SHOULDER)return CROWN+(SHOULDER_DROP-CROWN)*((distance-1.3)/(BED_SHOULDER-1.3))**2;
    const onGround=(at:number)=>Math.min(-.07,ground(side*at)+.035),foot=natural?(slope?FORMATION:onGround(Math.max(end,distance))):-.47;
    if(slope&&distance>end){if(distance>=slope)return onGround(distance);// Runs out in a hollow instead of a crease.
      const low=onGround(slope),t=(distance-end)/(slope-end);return FORMATION+(low-FORMATION)*(1-(1-t)**1.7);}
    if(distance>=end)return foot;
    // Slumped: steep below the shoulder, running out flat at the toe.
    const t=(distance-BED_SHOULDER)/(end-BED_SHOULDER);return SHOULDER_DROP+(foot-SHOULDER_DROP)*(t*(1.45-.45*t));
  }};
}

/** Offset in metres → bed coordinate, in which the toe is always at BED_TOE. */
export function bedCoordinate(section:BedSection,offset:number):number {
  const distance=Math.abs(offset),toe=section.toe[offset<0?0:1],side=offset<0?-1:1;
  if(distance<=BED_SHOULDER)return offset;
  return side*(distance<=toe?BED_SHOULDER+(distance-BED_SHOULDER)*(BED_TOE-BED_SHOULDER)/(toe-BED_SHOULDER):BED_TOE+distance-toe);
}
