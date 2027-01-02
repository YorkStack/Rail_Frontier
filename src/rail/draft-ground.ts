import {groundRegime,type GroundRegime} from '../content/engineering-rules.js';
import type {Vec3} from '../domain/model.js';
import type {Terrain} from '../world/terrain.js';
import {terrainFollowingSketch} from './terrain-sketch.js';
import {distanceToSegment,horizontalDistance} from './wish-path.js';

/**
 * A cheap look at a line while it is being drawn (blind test 2: twice 25 million with kilometres of bridge, known
 * only after the last click). Between two drawn points the rail is taken to run on one even grade; where that level
 * is over water or too high above the ground it will be a bridge, where it is too deep a tunnel. The planner's own
 * line bends and climbs more cleverly, so this is a forecast of the kind of ground, not a quote.
 */
export interface DraftPiece {points:Vec3[];kind:GroundRegime;lengthM:number;/** Minor units at the quote's rates, before the class multiplier. */cost:number}
export interface DraftEstimate {groundM:number;bridgeM:number;tunnelM:number;
  /** Minor units, at the quote's own rates per metre for the kind of ground. */
  cost:number}

const STEP_M=25;
/** Per-metre rates of the quote (planner.ts) for ground, bridge and tunnel, before what the ground itself adds. */
export const DRAFT_RATES=Object.freeze({ground:12_000,bridge:120_000,tunnel:180_000});
/** On a drawn point the rail lies on the ground; on water it lies this far above it, as the quote demands. */
const WATER_CLEARANCE_M=2;

const railLevel=(point:{x:number;z:number},terrain:Terrain):number=>{const sample=terrain.sample(Math.max(0,Math.min(terrain.widthM,point.x)),Math.max(0,Math.min(terrain.depthM,point.z)));return sample.waterLevelM!==null&&sample.elevationM<sample.waterLevelM?sample.waterLevelM+WATER_CLEARANCE_M:sample.elevationM;};
/** The drawn line cut into runs of one kind of ground. `endHeights` holds the rail height at a fixed first and last point (a platform end). */
export function draftPieces(points:readonly Vec3[],terrain:Terrain,ends:{start?:number;end?:number}={}):DraftPiece[] {
  const pieces:DraftPiece[]=[];if(points.length<2)return pieces;
  const levels=points.map((point,index)=>index===0&&ends.start!==undefined?ends.start:index===points.length-1&&ends.end!==undefined?ends.end:railLevel(point,terrain));
  for(let index=1;index<points.length;index++) {
    const a=points[index-1]!,b=points[index]!,length=horizontalDistance(a,b);if(length<1)continue;
    const steps=Math.max(1,Math.ceil(length/STEP_M));
    for(let step=0;step<steps;step++) {
      const at=(t:number):Vec3=>({x:a.x+(b.x-a.x)*t,y:levels[index-1]!+(levels[index]!-levels[index-1]!)*t,z:a.z+(b.z-a.z)*t}),from=at(step/steps),to=at((step+1)/steps),middle=at((step+.5)/steps);
      const inside=middle.x>=0&&middle.z>=0&&middle.x<=terrain.widthM&&middle.z<=terrain.depthM,sample=terrain.sample(Math.max(0,Math.min(terrain.widthM,middle.x)),Math.max(0,Math.min(terrain.depthM,middle.z)));
      const kind=inside?groundRegime(middle.y-sample.elevationM,sample.waterLevelM!==null&&sample.elevationM<sample.waterLevelM):'bridge',last=pieces.at(-1);
      // The quote's own terms: the rate of the kind of ground, plus height above or below it, forest, rock and houses.
      const cost=length/steps*(DRAFT_RATES[kind]+Math.abs(middle.y-sample.elevationM)*1500+sample.forest*4000+sample.rock*8000+sample.urban*20000);
      if(last&&last.kind===kind){last.points.push(to);last.lengthM+=length/steps;last.cost+=cost;}else pieces.push({points:[from,to],kind,lengthM:length/steps,cost});
    }
  }
  return pieces;
}
export function draftEstimate(pieces:readonly DraftPiece[],costMultiplier=1):DraftEstimate {
  const sum=(kind:GroundRegime)=>pieces.reduce((total,piece)=>total+(piece.kind===kind?piece.lengthM:0),0),groundM=sum('ground'),bridgeM=sum('bridge'),tunnelM=sum('tunnel');
  return {groundM,bridgeM,tunnelM,cost:Math.round(pieces.reduce((total,piece)=>total+piece.cost,0)*costMultiplier)};
}

export interface FitRequest {
  points:readonly Vec3[];terrain:Terrain;maxGrade:number;minRadiusM:number;
  startDirection?:{x:number;z:number};endDirection?:{x:number;z:number};
  track?:readonly {x:number;z:number}[];
}
export interface FitResult {points:Vec3[];
  /** The same way with loops and eased corners, for a second try when the planner finds no route along `points`. */
  drivable:()=>Vec3[];
  /** The farthest the adapted line lies from the drawn one, in metres. */
  offM:number;
  before:DraftEstimate;after:DraftEstimate}
/** The adapted line may leave the drawn one by this much for nothing; beyond it every metre of way costs more. */
export const FIT_REACH_M=350;
/** Weight per kilometre of distance beyond the reach: at 1 km away a metre of ground track weighs like a metre of bridge. */
const FIT_STRAY_PER_KM=14;
/**
 * "Adapt to the ground": keeps the way the player drew (which bank, which side of the hill) and moves it onto ground
 * a railway can be built on. It is the walk of the suggested lines, held to a corridor around the drawn line: within
 * `FIT_REACH_M` it is free to find the valley floor or the bank, farther away it pays, so it leaves the corridor only
 * where staying would mean a long bridge or tunnel. Null when there is nothing to adapt or no way is found.
 */
export function fitToGround(request:FitRequest):FitResult|null {
  const {points,terrain}=request;if(points.length<2||horizontalDistance(points[0]!,points.at(-1)!)<=400)return null;
  const first=points[0]!,last=points.at(-1)!;
  const sketch=terrainFollowingSketch({from:first,to:last,terrain,maxGrade:request.maxGrade,minRadiusM:request.minRadiusM,...(request.startDirection?{startDirection:request.startDirection}:{}),...(request.endDirection?{endDirection:request.endDirection}:{}),...(request.track?{track:request.track}:{}),keepNear:{points,freeM:FIT_REACH_M,perKm:FIT_STRAY_PER_KM}});
  if(!sketch)return null;
  const offM=sketch.points.reduce((worst,point)=>{let nearest=Infinity;for(let index=1;index<points.length;index++)nearest=Math.min(nearest,distanceToSegment(point,points[index-1]!,points[index]!));return Math.max(worst,nearest);},0);
  const ends={start:first.y,end:last.y};
  return {points:sketch.points,drivable:sketch.drivable,offM,before:draftEstimate(draftPieces(points,terrain,ends)),after:draftEstimate(draftPieces(sketch.points,terrain,ends))};
}
