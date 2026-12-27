/** Ground graded for the works of the map. Pure and deterministic: no Three.js, no rendering.
 *
 * A works whose footprint spans more relief than its foundation skirt takes gets a bench, as a
 * builder would make one: the hill is cut away above, the spoil is tipped below, and the floor
 * height is chosen so that cut and fill balance. The bench is a terrain operation like a station
 * pad. It is created with the world of a new company, stored in the save, and from then on
 * planner, picking, quotes and rendering all see the same ground. It costs the player nothing.
 * A save made before this existed has no such operation and keeps its ground. */
import type {GameState,Id} from '../domain/model.js';
import type {TerrainOperation} from '../domain/operations.js';
import {cutHeight,fillHeight} from './earthwork-surface.js';
import type {Terrain} from './terrain.js';
import {SITE_HEADINGS,SITE_RADIUS_M,SITE_WIDE_RADIUS_M,angleBetween,facing,fitFootprint,siteCandidates,turned} from './works-siting.js';

export type WorksBenchOperation=Extract<TerrainOperation,{kind:'works-bench'}>;
/** The bench is level this far beyond the footprint, so the 6 m surface triangles under the walls are level too, at every heading. */
export const BENCH_LEVEL_MARGIN_M=9;
/** No slope of a bench reaches farther from its level part. */
export const BENCH_REACH_M=40;
/** Cut and fill of a bench differ by no more than this share of the larger one (or by 40 m³ on a small bench). */
export const BENCH_BALANCE=.04;
const VOLUME_STEP_M=4;

/** One building of a site and the ground graded for it, in the axes of the main model (x to its right, z toward its rail side). */
export interface WorksBenchPart {readonly centre:readonly [number,number];readonly halfM:readonly [number,number];/** Fall toward the rail side the model takes ungraded. */readonly slope:number}
export interface WorksBenchSpec {readonly parts:readonly WorksBenchPart[];/** Always graded, also where the ground would do: a site of several buildings is built to a plan. */readonly always?:boolean}
/** Furnace and rolling mill stand side by side with their fronts in line. Between them lie 20 m, so that each can have
 * its own level and the step between the two is a slope of earth, not a wall: on a hillside the works steps down. */
export const ROLLING_MILL_AT:readonly [number,number]=[-82,8.5];
export const worksBenchSpecs:Readonly<Record<string,WorksBenchSpec>>={
  steelworks:{parts:[{centre:[0,0],halfM:[31,23],slope:.03},{centre:ROLLING_MILL_AT,halfM:[31,14.5],slope:.05}],always:true},
  brickworks:{parts:[{centre:[0,0],halfM:[24,17.5],slope:.04}]},
  'coal-mine':{parts:[{centre:[0,0],halfM:[24,26],slope:.04}]}
};
/** A bench within 160 m of its industry is taken as it is while no building there spans more relief than this. */
export const BENCH_NEAR_RELIEF_M=5;
/** Two benches of one site whose balanced levels differ by less than this share one level. */
export const BENCH_SHARED_LEVEL_M=.6;

/** Height of the ground at a point once the bench is made. Level on the bench; beside it a cutting may rise at 1:1 and an
 * embankment may fall at 1:1.5, as beside a railway; natural ground inside that band stays as it is. */
export function benchElevation(operation:WorksBenchOperation,x:number,z:number,elevation:number):number {
  const local=turned(-operation.orientationRad,x-operation.center.x,z-operation.center.z),dx=Math.max(0,Math.abs(local.x)-operation.halfXM-BENCH_LEVEL_MARGIN_M),dz=Math.max(0,Math.abs(local.z)-operation.halfZM-BENCH_LEVEL_MARGIN_M),distance=Math.hypot(dx,dz);
  if(distance>=BENCH_REACH_M)return elevation;
  return Math.max(operation.targetElevationM-fillHeight(distance),Math.min(operation.targetElevationM+cutHeight(distance),elevation));
}

/** Volumes a bench at `target` would move, on a 4 m grid over everything it can reach. */
function volumes(terrain:Terrain,operation:WorksBenchOperation):{cutM3:number;fillM3:number} {
  let cutM3=0,fillM3=0;const reach=Math.hypot(operation.halfXM,operation.halfZM)+BENCH_LEVEL_MARGIN_M+BENCH_REACH_M;
  for(let z=operation.center.z-reach;z<=operation.center.z+reach;z+=VOLUME_STEP_M)for(let x=operation.center.x-reach;x<=operation.center.x+reach;x+=VOLUME_STEP_M){
    if(x<0||z<0||x>terrain.widthM||z>terrain.depthM)continue;const natural=terrain.sample(x,z).elevationM,change=benchElevation(operation,x,z,natural)-natural;
    if(change<0)cutM3-=change*VOLUME_STEP_M*VOLUME_STEP_M;else fillM3+=change*VOLUME_STEP_M*VOLUME_STEP_M;
  }
  return {cutM3,fillM3};
}

/** The bench for a turned rectangle, with its floor at the height where cut and fill balance. */
export function worksBenchOperation(terrain:Terrain,industryId:Id<'industry'>,sequence:number,rect:{x:number;z:number;yaw:number;halfX:number;halfZ:number},part=0,level?:number):WorksBenchOperation {
  const reach=Math.hypot(rect.halfX,rect.halfZ)+BENCH_LEVEL_MARGIN_M+BENCH_REACH_M;let low=Infinity,high=-Infinity;
  for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){const at=turned(rect.yaw,i/4*(rect.halfX+BENCH_LEVEL_MARGIN_M),j/4*(rect.halfZ+BENCH_LEVEL_MARGIN_M)),height=terrain.sample(Math.max(0,Math.min(terrain.widthM,rect.x+at.x)),Math.max(0,Math.min(terrain.depthM,rect.z+at.z))).elevationM;low=Math.min(low,height);high=Math.max(high,height);}
  const at=(target:number):WorksBenchOperation=>({id:`terrain:${sequence}:${industryId}:${part}`,kind:'works-bench',version:1,sequence,industryId,part,center:{x:rect.x,y:target,z:rect.z},orientationRad:rect.yaw,halfXM:rect.halfX,halfZM:rect.halfZ,targetElevationM:target,cutM3:0,fillM3:0,bounds:{minX:rect.x-reach,minZ:rect.z-reach,maxX:rect.x+reach,maxZ:rect.z+reach}});
  // Raising the floor turns cut into fill, so the difference falls steadily and bisection finds the balance.
  for(let step=0;step<28;step++){const middle=(low+high)/2,moved=volumes(terrain,at(middle));if(moved.cutM3>moved.fillM3)low=middle;else high=middle;}
  const target=level??Math.round((low+high)/2*1000)/1000,operation=at(target),moved=volumes(terrain,operation);
  return {...operation,cutM3:Math.round(moved.cutM3),fillM3:Math.round(moved.fillM3)};
}

/** Where the building of a part stands on its bench: origin, heading and floor height. */
export const benchSeat=(operation:WorksBenchOperation):{x:number;y:number;z:number;yaw:number}=>({x:operation.center.x,y:operation.targetElevationM,z:operation.center.z,yaw:operation.orientationRad});

/** Benches for the industries of a new world that cannot stand on natural ground. Reads the state, changes nothing.
 * The search is the one the renderer uses for ungraded sites: the industry's position and a 20 m grid within 160 m,
 * sixteen headings, rail side toward the nearest town. A single building keeps to natural ground where a spot within
 * its tolerance exists; otherwise the benches go where the least height has to be made up. `obstacles` are the plots of
 * the towns, reserve plots included: no bench and no slope of one touches them. */
export function planWorksBenches(terrain:Terrain,state:Readonly<Pick<GameState,'industries'|'towns'|'operations'>>,obstacles:readonly {readonly x:number;readonly z:number;readonly radiusM:number}[]=[]):WorksBenchOperation[] {
  const benches:WorksBenchOperation[]=[],taken:{x:number;z:number;radiusM:number}[]=[...obstacles];
  const ground=(x:number,z:number)=>terrain.sample(x,z).elevationM;// One batch of operations: they share the sequence number after the current revision, as a station with its tracks does.
  const sequence=state.operations.terrain.revision+1;
  /** Room a bench needs around its footprint for the level margin and a slope of a few metres. */
  const ROOM_M=BENCH_LEVEL_MARGIN_M+14;
  const clear=(x:number,z:number,yaw:number,halfX:number,halfZ:number,own:{x:number;z:number})=>{
    const reach=Math.hypot(halfX,halfZ)+ROOM_M;if(x<reach+20||z<reach+20||x>terrain.widthM-reach-20||z>terrain.depthM-reach-20)return false;
    if(state.industries.some(industry=>(industry.position.x!==own.x||industry.position.z!==own.z)&&Math.hypot(industry.position.x-x,industry.position.z-z)<reach+60))return false;
    return taken.every(item=>{const local=turned(-yaw,item.x-x,item.z-z);return Math.abs(local.x)>=halfX+ROOM_M+item.radiusM||Math.abs(local.z)>=halfZ+ROOM_M+item.radiusM;});
  };
  for(const industry of state.industries){
    const spec=worksBenchSpecs[industry.definitionId];if(!spec)continue;
    const town=[...state.towns].sort((a,b)=>Math.hypot(a.position.x-industry.position.x,a.position.z-industry.position.z)-Math.hypot(b.position.x-industry.position.x,b.position.z-industry.position.z))[0];
    let best:{x:number;z:number;yaw:number;cost:number;ok:boolean;relief:number}|null=null;
    // Near the industry first; further out only where the ground there would need more than a storey of cut and fill.
    for(const reachM of [SITE_RADIUS_M,SITE_WIDE_RADIUS_M]){
    if(best&&best.relief<=BENCH_NEAR_RELIEF_M)break;
    for(const spot of siteCandidates(industry.position.x,industry.position.z,reachM)){
      if(reachM>SITE_RADIUS_M&&spot.distanceM<=SITE_RADIUS_M)continue;
      const wanted=town?facing(town.position.x-spot.x,town.position.z-spot.z):0;
      for(let turn=0;turn<SITE_HEADINGS;turn++){
        const raw=wanted+turn*Math.PI*2/SITE_HEADINGS,yaw=Math.atan2(Math.sin(raw),Math.cos(raw));
        let cost=spot.distanceM*.012+angleBetween(yaw,wanted)*.6,ok=true,fits=true,relief=0;
        for(const part of spec.parts){
          const offset=turned(yaw,part.centre[0],part.centre[1]),x=spot.x+offset.x,z=spot.z+offset.z,[halfX,halfZ]=part.halfM;
          if(!clear(x,z,yaw,halfX,halfZ,industry.position)){fits=false;break;}
          const fit=fitFootprint(ground,{x,z,yaw,halfX:halfX+1,halfZ:halfZ+1},part.slope),sample=terrain.sample(x,z);
          // Dry ground only, with room for the embankment above the water.
          if(sample.waterLevelM!==null&&fit.low-(fit.top-fit.low)<sample.waterLevelM+2){fits=false;break;}
          // The rail side looks downhill where it can: the cutting face then stands behind the works.
          cost+=(fit.top-fit.low)*1.2+Math.max(0,-fit.slopeZ)*halfZ*.8;ok&&=fit.ok;relief=Math.max(relief,fit.top-fit.low);
        }
        if(fits&&(!best||cost<best.cost-1e-9))best={x:spot.x,z:spot.z,yaw,cost,ok,relief};
      }
    }
    }
    if(!best||best.ok&&!spec.always)continue;
    const seat=best,made=spec.parts.map((part,index)=>{const offset=turned(seat.yaw,part.centre[0],part.centre[1]);return worksBenchOperation(terrain,industry.id,sequence,{x:seat.x+offset.x,z:seat.z+offset.z,yaw:seat.yaw,halfX:part.halfM[0],halfZ:part.halfM[1]},index);});
    // Buildings whose levels come out nearly equal share one level.
    const levels=made.map(operation=>operation.targetElevationM),shared=Math.max(...levels)-Math.min(...levels)<BENCH_SHARED_LEVEL_M&&made.length>1?Math.round(levels.reduce((sum,value)=>sum+value,0)/levels.length*1000)/1000:null;
    for(const [index,operation] of made.entries()){const part=spec.parts[index]!,bench=shared===null?operation:worksBenchOperation(terrain,industry.id,operation.sequence,{x:operation.center.x,z:operation.center.z,yaw:seat.yaw,halfX:part.halfM[0],halfZ:part.halfM[1]},index,shared);benches.push(bench);taken.push({x:bench.center.x,z:bench.center.z,radiusM:Math.hypot(bench.halfXM,bench.halfZM)+BENCH_REACH_M});}
  }
  return benches;
}

/** Grades the works grounds of a freshly created world. Call once, after the industries exist and before anything is built. */
export function gradeWorksGrounds(state:GameState,terrain:Terrain,obstacles:readonly {readonly x:number;readonly z:number;readonly radiusM:number}[]=[]):GameState {
  if(state.operations.terrain.operations.some(operation=>operation.kind==='works-bench'))return state;
  const benches=planWorksBenches(terrain,state,obstacles);if(!benches.length)return state;
  state.operations.terrain.operations.push(...benches);state.operations.terrain.revision=benches[0]!.sequence;return state;
}
