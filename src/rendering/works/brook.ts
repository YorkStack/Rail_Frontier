/** A brook for a water mill, derived from the terrain. Pure and deterministic: no Three.js, never
 * saved, and it changes nothing in the height model.
 *
 * The headwater is found by climbing: from the culvert of the mill race the line follows the
 * steepest ascent until the ground stops rising, the map ends, or something stands in the way.
 * Read from its far end it is the course water takes down to the mill. The tailwater follows
 * the steepest descent from the tailrace until it meets open water, or until the ground lies
 * flat or a railway is near; there it ends in a small pond. A brook never enters the clearance
 * of a track: the game has no culvert piece for it, so the course stops short instead. */
import {turned} from '../../world/works-siting.js';

/** Height of the drawn water above the ground it runs on. */
export const BROOK_LIFT_M=.14;
/** Where `norway-mill-race-1900` stands in the coordinates of the water mill (audit, siting table). */
export const MILL_RACE_AT:readonly [number,number,number]=[8.75,0,-21.2];
/** Water level in the culvert mouth of the race and at the end of the mill's tailrace, above the floor. */
export const CULVERT_WATER_M=3.95,TAILRACE_WATER_M=.1;
/** The rim of a pond may stand this far above the ground on its downhill side. */
export const POND_RIM_M=.2;
/** The culvert arch takes water this far below and above `CULVERT_WATER_M`. */
export const CULVERT_BELOW_M=.35,CULVERT_ABOVE_M=.2;

export interface BrookPoint {
  readonly x:number;readonly y:number;readonly z:number;
  /** Metres the water runs above the ground here, in a timber launder on trestles; absent on the ground. */
  readonly raisedM?:number;
}
export interface BrookPond {readonly x:number;readonly y:number;readonly z:number;readonly radiusM:number}
export interface BrookWorld {
  /** Ground height; only asked inside the map. */
  ground(x:number,z:number):number;
  /** Depth of open water at a point, negative on dry land. */
  depth(x:number,z:number):number;
  inside(x:number,z:number):boolean;
  /** Track clearance, houses, other buildings: no water runs here. */
  blocked(x:number,z:number):boolean;
}
export interface BrookLimits {readonly stepM:number;readonly maxHeadM:number;readonly minHeadM:number;readonly minRiseM:number;readonly maxTailM:number;readonly flatSlope:number;readonly pondRadiusM:number;
  /** The last stretch to the culvert may run in a launder this long and this high above the ground, falling by `launderFall`. */
  readonly maxLaunderM:number;readonly maxLaunderHeightM:number;readonly launderFall:number}
export const BROOK_LIMITS:BrookLimits=Object.freeze({stepM:4,maxHeadM:280,minHeadM:40,minRiseM:1.5,maxTailM:420,flatSlope:.006,pondRadiusM:4.5,maxLaunderM:32,maxLaunderHeightM:2.6,launderFall:.01});

export interface Tailwater {
  /** From the tailrace downstream; water heights never rise. */
  readonly points:readonly BrookPoint[];
  readonly end:'water'|'pond';
  readonly pond:BrookPond|null;
}
export interface Brook {
  readonly siteId:string;
  /** From the spring down to the culvert of the mill race. */
  readonly head:readonly BrookPoint[];
  readonly tail:readonly BrookPoint[];
  readonly end:'water'|'pond';
  readonly pond:BrookPond|null;
}

const gradient=(world:BrookWorld,x:number,z:number,h=3):{dx:number;dz:number;steep:number}=>{
  const at=(px:number,pz:number)=>world.inside(px,pz)?world.ground(px,pz):world.ground(x,z),dx=(at(x+h,z)-at(x-h,z))/(2*h),dz=(at(x,z+h)-at(x,z-h))/(2*h);
  return {dx,dz,steep:Math.hypot(dx,dz)};
};

/** The course of the water down to a culvert at (x, z) whose water stands at `culvert.y`, spring
 * first; null when no ground rises far enough behind the culvert to feed a brook. The last point
 * lies on the culvert. Where the ground at the culvert lies below its water, the brook leaves the
 * ground further up and crosses the last metres in a timber launder: those points carry `raisedM`. */
export function deriveHeadwater(world:BrookWorld,culvert:BrookPoint,limits:BrookLimits=BROOK_LIMITS):BrookPoint[]|null {
  if(!world.inside(culvert.x,culvert.z))return null;
  const raised=(y:number,x:number,z:number)=>y-world.ground(x,z)-BROOK_LIFT_M,first=raised(culvert.y,culvert.x,culvert.z);
  // Ground above the culvert's water would drown the arch; a launder higher than its trestles can carry is no launder.
  if(first<-CULVERT_ABOVE_M||first>limits.maxLaunderHeightM)return null;
  const climb:BrookPoint[]=[first>.05?{...culvert,raisedM:first}:{x:culvert.x,y:culvert.y,z:culvert.z}];let x=culvert.x,z=culvert.z,length=0,aloft=first>.05,launderM=0;
  while(length<limits.maxHeadM){
    const slope=gradient(world,x,z);if(slope.steep<.02)break;
    const nx=x+slope.dx/slope.steep*limits.stepM,nz=z+slope.dz/slope.steep*limits.stepM;if(!world.inside(nx,nz)||world.blocked(nx,nz)||world.depth(nx,nz)>0)break;
    const last=climb[climb.length-1]!,onGround=world.ground(nx,nz)+BROOK_LIFT_M;
    if(aloft){
      launderM+=limits.stepM;const level=last.y+limits.launderFall*limits.stepM,gap=level-onGround;
      if(gap>limits.maxLaunderHeightM||launderM>limits.maxLaunderM)return null;
      if(gap>.05){climb.push({x:nx,y:level,z:nz,raisedM:gap});x=nx;z=nz;length+=limits.stepM;continue;}
      aloft=false;
    }
    if(onGround<=last.y+.02)break;
    climb.push({x:nx,y:onGround,z:nz});x=nx;z=nz;length+=limits.stepM;
  }
  if(aloft||length<limits.minHeadM||climb[climb.length-1]!.y-climb[0]!.y<limits.minRiseM)return null;
  return climb.reverse();
}

/** The course from the tailrace on. `outlet.y` is the water level the mill hands over; `forward`
 * is the direction the tailrace points, used where the ground gives none. */
export function deriveTailwater(world:BrookWorld,outlet:BrookPoint,forward:{x:number;z:number},limits:BrookLimits=BROOK_LIMITS):Tailwater|null {
  if(!world.inside(outlet.x,outlet.z)||world.blocked(outlet.x,outlet.z))return null;
  const points:BrookPoint[]=[outlet];let x=outlet.x,z=outlet.z,y=outlet.y,length=0,dirX=forward.x,dirZ=forward.z,end:'water'|'pond'='pond';
  // The first step leaves the stone channel the way it points, whatever the ground does there.
  for(let step=0;length<limits.maxTailM;step++){
    const slope=gradient(world,x,z);
    if(step>0){if(slope.steep<limits.flatSlope)break;dirX=-slope.dx/slope.steep;dirZ=-slope.dz/slope.steep;}
    const nx=x+dirX*limits.stepM,nz=z+dirZ*limits.stepM;if(!world.inside(nx,nz)||world.blocked(nx,nz))break;
    if(world.depth(nx,nz)>.15){points.push({x:nx,y:Math.min(y,world.ground(nx,nz)+world.depth(nx,nz)+BROOK_LIFT_M),z:nz});end='water';break;}
    const ny=world.ground(nx,nz)+BROOK_LIFT_M;if(ny>y+1e-9)break;
    points.push({x:nx,y:ny,z:nz});x=nx;z=nz;y=ny;length+=limits.stepM;
  }
  if(end==='water')return {points,end,pond:null};
  // A pond where the water comes to rest, level with the brook that fills it. Uphill the ground rises through
  // it and makes its shore; downhill its rim may stand no more than a hand above the ground. Where something
  // stands in the way the pond moves back up the course, by three steps at most.
  for(let back=0;back<Math.min(3,points.length);back++){
    const centre=points[points.length-1-back]!;
    for(const radiusM of [limits.pondRadiusM,limits.pondRadiusM*.7,limits.pondRadiusM*.4]){
      let low=world.ground(centre.x,centre.z),free=true;
      for(let index=0;index<8&&free;index++){const px=centre.x+Math.cos(index*Math.PI/4)*radiusM,pz=centre.z+Math.sin(index*Math.PI/4)*radiusM;if(!world.inside(px,pz)||world.blocked(px,pz))free=false;else low=Math.min(low,world.ground(px,pz));}
      if(!free||centre.y-low>BROOK_LIFT_M+POND_RIM_M)continue;
      return {points:points.slice(0,points.length-back),end,pond:{x:centre.x,y:centre.y,z:centre.z,radiusM}};
    }
  }
  return points.length>=2?{points,end,pond:null}:null;
}

/** Where the mill race stands for a mill at `mill`, and the two points where the brook meets the
 * buildings. Derived from the empties of both models; `gapM` is the distance between the race's
 * `stream_out` and the mill's `stream_in`, zero when the models are built to the audit. */
export function millRaceJoint(mill:{x:number;y:number;z:number;yaw:number},millAnchors:Readonly<Record<string,readonly [number,number,number]>>,raceAnchors:Readonly<Record<string,readonly [number,number,number]>>):{race:{x:number;y:number;z:number;yaw:number};raceLocal:readonly [number,number,number];culvert:BrookPoint;outlet:BrookPoint;gapM:number}|null {
  const into=millAnchors.stream_in,out=millAnchors.stream_out,raceIn=raceAnchors.stream_in,raceOut=raceAnchors.stream_out;if(!into||!out||!raceIn||!raceOut)return null;
  const raceLocal=[into[0]-raceOut[0],into[1]-raceOut[1],into[2]-raceOut[2]] as const,world=(lx:number,lz:number)=>{const offset=turned(mill.yaw,lx,lz);return {x:mill.x+offset.x,z:mill.z+offset.z};};
  const race=world(raceLocal[0],raceLocal[2]),culvert=world(raceLocal[0]+raceIn[0],raceLocal[2]+raceIn[2]),outlet=world(out[0],out[2]);
  return {race:{...race,y:mill.y+raceLocal[1],yaw:mill.yaw},raceLocal,culvert:{...culvert,y:mill.y+raceLocal[1]+CULVERT_WATER_M},outlet:{...outlet,y:mill.y+TAILRACE_WATER_M},
    gapM:Math.hypot(raceLocal[0]-MILL_RACE_AT[0],raceLocal[1]-MILL_RACE_AT[1],raceLocal[2]-MILL_RACE_AT[2])};
}
