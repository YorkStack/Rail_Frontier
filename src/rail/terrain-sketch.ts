import {easeTightCorners,loopFromPlatform} from './end-loops.js';
import {MAX_CUTTING_DEPTH_M,MAX_EMBANKMENT_HEIGHT_M} from '../content/engineering-rules.js';
import type {Vec3} from '../domain/model.js';
import type {Terrain} from '../world/terrain.js';
import {distanceToSegment,horizontalDistance} from './wish-path.js';

export interface TerrainSketchRequest {
  from:Vec3;to:Vec3;
  /** Direction in which the rail leaves `from` and arrives at `to` (both pointing along travel). */
  startDirection?:{x:number;z:number};endDirection?:{x:number;z:number};
  terrain:Terrain;
  /** Steepest grade and tightest radius of the track class the sketch is meant for. */
  maxGrade:number;minRadiusM:number;
  /** Points along existing track, at most about 20 m apart. */
  track?:readonly {x:number;z:number}[];
  /** A line the walk shall keep to, such as the player's own drawing: free within `freeM` of it, and beyond that each
   * metre of way weighs `perKm` more per kilometre of distance (in units of plain ground track). */
  keepNear?:{points:readonly {x:number;z:number}[];freeM:number;perKm:number};
}
export interface TerrainSketch {
  points:Vec3[];lengthM:number;
  /** Length weighted by the even-grade cost model: metres of plain ground track that would cost the same. */
  weightedM:number;
  cells:number;expansions:number;
  /** The same way with loops and corners a train can run: the second try when the planner finds no route along `points`. */
  drivable:()=>Vec3[];
}

/** Bounds of the two passes: cells of the coarse survey, cell size and grid size of the fine pass. */
const COARSE_CELLS=36_000,FINE_CELL_M=25,FINE_GRID_CELLS=400_000,MAX_GRID_CELLS=450_000,MAX_SKETCH_POINTS=48;
/** Sketch points lie about this far apart: close enough to hold a narrow bank, far enough for the track radius. */
const SKETCH_POINT_SPACING_M=300;
/** Per-metre cost of a bridge and a tunnel against plain ground track, as in the quote (120,000 and 180,000 against 12,000). */
const BRIDGE_WEIGHT=10,TUNNEL_WEIGHT=15;
/** Existing track: marked in cells of this size, free within this distance of a rail end, and this dear per metre. */
const TRACK_CELL_M=25,TRACK_FREE_M=110,TRACK_WEIGHT=80;

/** True when a straight rail on one even grade between the two points would leave the ground:
 * over water, deeper than a cutting or higher than an embankment. A trigger, not a certificate. */
export function straightLineNeedsStructure(from:Vec3,to:Vec3,terrain:Terrain):boolean {
  const length=horizontalDistance(from,to),steps=Math.max(2,Math.ceil(length/25));
  for(let i=1;i<steps;i++){
    const t=i/steps,x=from.x+(to.x-from.x)*t,z=from.z+(to.z-from.z)*t;
    if(x<0||z<0||x>terrain.widthM||z>terrain.depthM)return true;
    const sample=terrain.sample(x,z),clearance=from.y+(to.y-from.y)*t-sample.elevationM;
    if(sample.waterLevelM!==null&&sample.elevationM<sample.waterLevelM||clearance< -MAX_CUTTING_DEPTH_M||clearance>MAX_EMBANKMENT_HEIGHT_M)return true;
  }
  return false;
}

/**
 * A wish path that follows the lie of the land between two rail ends.
 *
 * Model: the rail runs on one even grade between the two ends. A grid cell is ground where that
 * rail level stays within the cutting and embankment limits of the natural ground, a bridge where
 * it is higher or over water, a tunnel where it is deeper. The walk is the cheapest path over the
 * grid at the quote's own per-metre rates, so it keeps to the valley floor or the river bank and
 * takes a structure only where going round costs more.
 *
 * Two bounded Dijkstra passes: a coarse one over the whole area (each cell judged by its best
 * sub-sample, so a narrow bank is not lost), then a fine one inside a band around the coarse path.
 *
 * The result is only a sketch. It carries no rail heights and proves nothing; the normal planner
 * fits, certifies and prices whatever is drawn from it. null when no path is found.
 */
export function terrainFollowingSketch(request:TerrainSketchRequest):TerrainSketch|null {
  const {from,to,terrain,maxGrade,minRadiusM}=request,direct=horizontalDistance(from,to);
  if(!(direct>400)||!(maxGrade>0)||!(minRadiusM>0))return null;
  // Leave and reach the stations along their platforms before the walk may turn.
  const stub=Math.min(direct/4,Math.max(200,minRadiusM*2.5)),unit=(v:{x:number;z:number}|undefined)=>{if(!v)return null;const n=Math.hypot(v.x,v.z);return n>1e-9?{x:v.x/n,z:v.z/n}:null;};
  const startDir=unit(request.startDirection),endDir=unit(request.endDirection);
  const inside=(p:{x:number;z:number})=>p.x>=0&&p.z>=0&&p.x<=terrain.widthM&&p.z<=terrain.depthM;
  let a={x:from.x,z:from.z},b={x:to.x,z:to.z};
  if(startDir){const p={x:from.x+startDir.x*stub,z:from.z+startDir.z*stub};if(inside(p))a=p;}
  if(endDir){const p={x:to.x-endDir.x*stub,z:to.z-endDir.z*stub};if(inside(p))b=p;}
  const ground=evenGradeWeight(from,to,terrain);
  // Existing track is a wall for the walk, except right at the two ends: a new line may not cross it at the same height.
  const blocked=new Set<string>(),cellOf=(v:number)=>Math.floor(v/TRACK_CELL_M);
  for(const p of request.track??[])if(Math.min(horizontalDistance({...p,y:0},from),horizontalDistance({...p,y:0},to))>TRACK_FREE_M)for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)blocked.add(`${cellOf(p.x)+dx}:${cellOf(p.z)+dz}`);
  const keep=request.keepNear&&request.keepNear.points.length>1?request.keepNear:null,guideLine=keep?keep.points.map(p=>({x:p.x,y:0,z:p.z})):[];
  const astray=(x:number,z:number):number=>{if(!keep)return 0;let nearest=Infinity;for(let i=1;i<guideLine.length&&nearest>keep.freeM;i++)nearest=Math.min(nearest,distanceToSegment({x,y:0,z},guideLine[i-1]!,guideLine[i]!));return nearest>keep.freeM?(nearest-keep.freeM)/1000*keep.perKm:0;};
  const weightAt=(x:number,z:number)=>ground(x,z)+(blocked.size&&blocked.has(`${cellOf(x)}:${cellOf(z)}`)?TRACK_WEIGHT:0)+astray(x,z);
  const margin=Math.max(1500,direct*.45),box={minX:Math.max(0,Math.min(a.x,b.x)-margin),minZ:Math.max(0,Math.min(a.z,b.z)-margin),maxX:Math.min(terrain.widthM,Math.max(a.x,b.x)+margin),maxZ:Math.min(terrain.depthM,Math.max(a.z,b.z)+margin)};
  const coarseCell=Math.max(FINE_CELL_M,Math.sqrt((box.maxX-box.minX)*(box.maxZ-box.minZ)/COARSE_CELLS)),sub=coarseCell>FINE_CELL_M*1.5?3:1;
  const coarse=walkGrid(box,coarseCell,a,b,(x,z)=>{let best=Infinity;for(let j=0;j<sub;j++)for(let i=0;i<sub;i++)best=Math.min(best,weightAt(x+((i+.5)/sub-.5)*coarseCell,z+((j+.5)/sub-.5)*coarseCell));return best;},null);
  if(!coarse)return null;
  let walk=coarse.path,cells=coarse.cells,expansions=coarse.expansions;
  if(sub>1){
    // Fine pass inside a band around the coarse path; the area stays bounded by the path length.
    const band=coarseCell*2,xs=walk.map(p=>p.x),zs=walk.map(p=>p.z),fineBox={minX:Math.max(0,Math.min(...xs)-band),minZ:Math.max(0,Math.min(...zs)-band),maxX:Math.min(terrain.widthM,Math.max(...xs)+band),maxZ:Math.min(terrain.depthM,Math.max(...zs)+band)};
    const fineCell=Math.max(FINE_CELL_M,Math.sqrt((fineBox.maxX-fineBox.minX)*(fineBox.maxZ-fineBox.minZ)/FINE_GRID_CELLS)),guide=walk;
    const fine=walkGrid(fineBox,fineCell,a,b,weightAt,(x,z)=>{for(let i=1;i<guide.length;i++)if(distanceToSegment({x,y:0,z},guide[i-1]!,guide[i]!)<=band)return true;return false;});
    if(fine){walk=fine.path;cells+=fine.cells;expansions+=fine.expansions;}
  }
  walk[0]={x:a.x,y:0,z:a.z};walk[walk.length-1]={x:b.x,y:0,z:b.z};
  // Grid steps zigzag. Average them into the line a hand would draw, ends fixed; never move a point onto dearer ground.
  for(let pass=0;pass<8;pass++)for(let i=1;i<walk.length-1;i++){const p={x:(walk[i-1]!.x+2*walk[i]!.x+walk[i+1]!.x)/4,y:0,z:(walk[i-1]!.z+2*walk[i]!.z+walk[i+1]!.z)/4};if(weightAt(p.x,p.z)<=Math.max(2.5,weightAt(walk[i]!.x,walk[i]!.z)))walk[i]=p;}
  const line=[{...from},...(horizontalDistance(from,walk[0]!)>1?walk:walk.slice(1,-1)),{...to}].filter((p,i,all)=>i===0||i===all.length-1||horizontalDistance(p,all[i-1]!)>1);
  const lengths=[0];for(let i=1;i<line.length;i++)lengths.push(lengths[i-1]!+horizontalDistance(line[i-1]!,line[i]!));
  const total=lengths.at(-1)!,pieces=Math.max(2,Math.min(MAX_SKETCH_POINTS-1,Math.round(total/Math.max(SKETCH_POINT_SPACING_M,minRadiusM*3)))),points:Vec3[]=[{...from}];
  let leg=1;
  for(let i=1;i<pieces;i++){const distance=total*i/pieces;while(leg<line.length-1&&lengths[leg]!<distance)leg++;const p=line[leg-1]!,q=line[leg]!,t=(distance-lengths[leg-1]!)/Math.max(1e-9,lengths[leg]!-lengths[leg-1]!),x=p.x+(q.x-p.x)*t,z=p.z+(q.z-p.z)*t;points.push({x,y:terrain.sample(x,z).elevationM,z});}
  points.push({...to});
  return {points,lengthM:total,weightedM:weighPath(points,weightAt),cells,expansions,drivable:()=>{
    // The walk may turn back right behind a platform or bend sharply on a narrow bank: a loop and eased corners make it drivable.
    const weigh=(way:readonly {x:number;z:number}[])=>weighPath(way.map(p=>({x:p.x,y:0,z:p.z})),weightAt);let line=points;
    if(startDir)line=loopFromPlatform(line,startDir,minRadiusM,terrain,weigh);
    if(endDir)line=loopFromPlatform([...line].reverse(),{x:-endDir.x,z:-endDir.z},minRadiusM,terrain,weigh).reverse();
    line=easeTightCorners(line,{...(startDir?{start:startDir}:{}),...(endDir?{end:endDir}:{})},minRadiusM,(x,z)=>terrain.sample(x,z).elevationM);
    return line.length<=64?line:points;
  }};
}

/** Per-metre weight of a point under one even grade from `from` to `to`, in units of plain ground track. */
function evenGradeWeight(from:Vec3,to:Vec3,terrain:Terrain):(x:number,z:number)=>number {
  const direct=horizontalDistance(from,to),axis={x:(to.x-from.x)/direct,z:(to.z-from.z)/direct};
  return (x,z)=>{
    const sample=terrain.sample(Math.max(0,Math.min(terrain.widthM,x)),Math.max(0,Math.min(terrain.depthM,z))),progress=Math.max(0,Math.min(1,((x-from.x)*axis.x+(z-from.z)*axis.z)/direct)),clearance=from.y+(to.y-from.y)*progress-sample.elevationM;
    if(sample.waterLevelM!==null&&sample.elevationM<sample.waterLevelM)return BRIDGE_WEIGHT+2;
    if(clearance>MAX_EMBANKMENT_HEIGHT_M)return BRIDGE_WEIGHT+Math.min(4,(clearance-MAX_EMBANKMENT_HEIGHT_M)*.05);
    if(clearance< -MAX_CUTTING_DEPTH_M)return TUNNEL_WEIGHT+Math.min(6,(-clearance-MAX_CUTTING_DEPTH_M)*.02);
    return 1+Math.abs(clearance)*.125+sample.rock*.6+sample.forest*.3+sample.urban*1.6;
  };
}
function weighPath(points:readonly Vec3[],weightAt:(x:number,z:number)=>number):number {
  let sum=0;
  for(let i=1;i<points.length;i++){const p=points[i-1]!,q=points[i]!,length=horizontalDistance(p,q),steps=Math.max(1,Math.ceil(length/25));for(let j=0;j<steps;j++){const t=(j+.5)/steps;sum+=length/steps*weightAt(p.x+(q.x-p.x)*t,p.z+(q.z-p.z)*t);}}
  return sum;
}
/** The straight line between two rail ends under the same cost model, for comparison with a sketch. */
export function straightLineWeightedM(from:Vec3,to:Vec3,terrain:Terrain):number {return weighPath([from,to],evenGradeWeight(from,to,terrain));}

interface Box {minX:number;minZ:number;maxX:number;maxZ:number}
/** Cheapest 8-connected walk between two points; `open` limits the cells that are sampled and entered. */
function walkGrid(box:Box,cell:number,a:{x:number;z:number},b:{x:number;z:number},weightAt:(x:number,z:number)=>number,open:((x:number,z:number)=>boolean)|null):{path:Vec3[];cells:number;expansions:number}|null {
  const nx=Math.floor((box.maxX-box.minX)/cell)+1,nz=Math.floor((box.maxZ-box.minZ)/cell)+1,count=nx*nz;if(nx<2||nz<2||count>MAX_GRID_CELLS)return null;
  const index=(p:{x:number;z:number})=>Math.max(0,Math.min(nz-1,Math.round((p.z-box.minZ)/cell)))*nx+Math.max(0,Math.min(nx-1,Math.round((p.x-box.minX)/cell)));
  const source=index(a),target=index(b);if(source===target)return null;
  const weight=new Float32Array(count),cost=new Float64Array(count).fill(Infinity),previous=new Int32Array(count).fill(-1),heap=new MinHeap();
  // 0 = not sampled yet, -1 = outside the band.
  const weightOf=(k:number)=>{let w=weight[k]!;if(w===0){const i=k%nx,j=(k-i)/nx,x=box.minX+i*cell,z=box.minZ+j*cell;w=weight[k]=k!==source&&k!==target&&open&&!open(x,z)?-1:weightAt(x,z);}return w;};
  cost[source]=0;heap.push(0,source);let expansions=0,sampled=0;
  while(heap.size){
    const [d,u]=heap.pop();if(d>cost[u]!)continue;if(u===target)break;expansions++;
    const ui=u%nx,uj=(u-ui)/nx,wu=weightOf(u);
    for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){
      if(!di&&!dj)continue;const i=ui+di,j=uj+dj;if(i<0||j<0||i>=nx||j>=nz)continue;const v=j*nx+i;if(weight[v]===0)sampled++;const wv=weightOf(v);if(wv<0)continue;
      const next=d+cell*Math.hypot(di,dj)*(wu+wv)/2;if(next<cost[v]!){cost[v]=next;previous[v]=u;heap.push(next,v);}
    }
  }
  if(!Number.isFinite(cost[target]!))return null;
  const path:Vec3[]=[];for(let k=target;k!==-1;k=previous[k]!){const i=k%nx,j=(k-i)/nx;path.push({x:box.minX+i*cell,y:0,z:box.minZ+j*cell});}
  return {path:path.reverse(),cells:sampled,expansions};
}

class MinHeap {
  private readonly keys:number[]=[];private readonly values:number[]=[];
  get size(){return this.keys.length;}
  push(key:number,value:number):void {let i=this.keys.length;this.keys.push(key);this.values.push(value);while(i>0){const parent=(i-1)>>1;if(this.keys[parent]!<=key)break;this.keys[i]=this.keys[parent]!;this.values[i]=this.values[parent]!;i=parent;}this.keys[i]=key;this.values[i]=value;}
  pop():[number,number] {
    const top:[number,number]=[this.keys[0]!,this.values[0]!],key=this.keys.pop()!,value=this.values.pop()!,size=this.keys.length;
    if(size){let i=0;for(;;){let child=2*i+1;if(child>=size)break;if(child+1<size&&this.keys[child+1]!<this.keys[child]!)child++;if(key<=this.keys[child]!)break;this.keys[i]=this.keys[child]!;this.values[i]=this.values[child]!;i=child;}this.keys[i]=key;this.values[i]=value;}
    return top;
  }
}
