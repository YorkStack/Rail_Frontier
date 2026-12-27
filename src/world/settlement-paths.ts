import type {Terrain} from './terrain.js';
import {textHash} from './road-look.js';
import {fitWidths,growCurve,growStreet} from './street-curves.js';

export interface PathPoint {x:number;z:number}
export interface PathObstacle extends PathPoint {id:string;halfX:number;halfZ:number;rotationY:number}
export interface PathEntrance {
 id:string;townId:string;door:PathPoint;approach:PathPoint;kind:'house'|'station';
 /** Built after the town was founded: joins the streets that exist and never shapes them. */
 late?:boolean;
 /** A building site: its path is a temporary dirt access. */
 site?:boolean;
}
/** main: the high street · lane: side street · back: narrow lane behind houses · track: unpaved
 * way out of town · station: from the forecourt to the streets · footpath: doors and short cuts. */
export type RoadRole='main'|'lane'|'back'|'track'|'station'|'footpath';
export interface SettlementPath {
 points:PathPoint[];
 /** Widest corridor of this path, including pavements, metres. */
 width:number;kind:'street'|'door'|'station';townId:string;entranceId?:string;
 /** Stable name of the road; era changes and later growth refer to it. */
 id?:string;role?:RoadRole;
 /** Checked width at each point where a street narrows between houses. Never above `width`. */
 widths?:number[];
 /** Leads to a building site: drawn as churned earth in every era. */
 site?:boolean;
}
/** Open ground where streets meet: an irregular polygon around the town hub. */
export interface TownSquare {townId:string;center:PathPoint;corners:PathPoint[];kind:'square'|'green'}
export interface SettlementPaths {
 squares?:TownSquare[];
 /** Streets of a neighbourhood that a railway cuts off from the town hub. Drawn, but no access:
  * they are not part of `paths`, the navigation graph or any connection status. */
 islands?:SettlementPath[];
 paths:SettlementPath[];access:Record<string,'connected'|'blocked'|'remote'>;hubs:Record<string,PathPoint>}
/** A wished street. Points in houses, water or rails are moved, bypassed or dropped. */
export interface PathSeed {townId:string;points:PathPoint[];id?:string;role?:RoadRole;width?:number;bendM?:number}
export interface TownStyle {
 /** How far streets and lanes wander from a straight line, metres. */
 bendM:number;laneWidth:number;
 /** Houses farther than this from any street get a lane of their own. */
 serveM:number;shortcuts:number;square:TownSquare['kind']|null;
 /** How strongly paths turn toward the centre before they reach a street: 0 = straight across, .5 = at 60°. */
 joinPull:readonly [number,number];
}
export const defaultTownStyle:TownStyle={bendM:0,laneWidth:3.4,serveM:Infinity,shortcuts:0,square:null,joinPull:[.16,.5]};
/** Free width every street keeps, and the narrower one of door paths. */
export const STREET_CLEAR_M=3.4,FOOT_CLEAR_M=2.2;
export const pathDistance=(a:PathPoint,b:PathPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
export function localToWorld(origin:PathPoint,rotation:number,x:number,z:number):PathPoint {return {x:origin.x+Math.cos(rotation)*x+Math.sin(rotation)*z,z:origin.z-Math.sin(rotation)*x+Math.cos(rotation)*z};}
const segmentDistance=(p:PathPoint,a:PathPoint,b:PathPoint)=>{const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz);};

/** Conservative, terrain-aware pedestrian corridors. No implicit level crossings. */
export interface PathValidator {
 (a:PathPoint,b:PathPoint,width:number,ignore?:string):boolean;
 /** Is a disc of this radius free of buildings, rails and water? */
 point(p:PathPoint,radius:number):boolean;
 /** Same answer as the corridor check for one step of the route grid, remembered. */
 step(ix:number,iz:number,dx:number,dz:number,width:number):boolean;
 /** Walking effort per metre of a grid step: climbing and squeezing past walls cost more. */
 effort(ix:number,iz:number,dx:number,dz:number,width:number):number;
 /** Ground that failed searches have already walked: a start inside it that is not clearly
  * closer to its goal is cut off as well. */
 readonly deadEnds:{natural:boolean;margin:number;width:number;reach:number;cells:ReadonlySet<number>}[];
}
export const ROUTE_CELL_M=4;
export function pathValidator(terrain:Terrain,obstacles:readonly PathObstacle[],rails:readonly PathPoint[][]):PathValidator {
 // Buckets are keyed by number and keep each obstacle's turn: this test runs for every sample of every candidate path.
 const bucketSize=32,bucketKey=(x:number,z:number)=>(x+32768)*65536+(z+32768),buildings=new Map<number,{b:PathObstacle;c:number;s:number}[]>(),tracks=new Map<number,[PathPoint,PathPoint][]>();
 const insert=<T>(map:Map<number,T[]>,item:T,minX:number,minZ:number,maxX:number,maxZ:number)=>{for(let x=Math.floor(minX/bucketSize);x<=Math.floor(maxX/bucketSize);x++)for(let z=Math.floor(minZ/bucketSize);z<=Math.floor(maxZ/bucketSize);z++){const key=bucketKey(x,z),list=map.get(key);if(list)list.push(item);else map.set(key,[item]);}};
 for(const b of obstacles){const radius=Math.hypot(b.halfX,b.halfZ)+4;insert(buildings,{b,c:Math.cos(b.rotationY),s:Math.sin(b.rotationY)},b.x-radius,b.z-radius,b.x+radius,b.z+radius);}
 for(const line of rails)for(let i=1;i<line.length;i++){const a=line[i-1]!,b=line[i]!;insert(tracks,[a,b],Math.min(a.x,b.x)-7,Math.min(a.z,b.z)-7,Math.max(a.x,b.x)+7,Math.max(a.z,b.z)+7);}
 const insideMap=(p:PathPoint,radius:number)=>p.x>=radius&&p.z>=radius&&p.x<=terrain.widthM-radius&&p.z<=terrain.depthM-radius;
 const clearOfSolids=(p:PathPoint,radius:number,ignore?:string)=>{
  const key=bucketKey(Math.floor(p.x/bucketSize),Math.floor(p.z/bucketSize)),near=buildings.get(key);
  if(near)for(const {b,c,s} of near){if(b.id===ignore)continue;const dx=p.x-b.x,dz=p.z-b.z;if(Math.abs(c*dx-s*dz)<b.halfX+radius&&Math.abs(s*dx+c*dz)<b.halfZ+radius)return false;}
  const lines=tracks.get(key);if(lines)for(const line of lines)if(segmentDistance(p,line[0],line[1])<radius+2.8)return false;
  return true;
 };
 const dry=(sample:{elevationM:number;waterLevelM:number|null})=>sample.waterLevelM===null||sample.elevationM>sample.waterLevelM+.25;
 const point=(p:PathPoint,radius:number)=>insideMap(p,radius)&&clearOfSolids(p,radius)&&dry(terrain.sample(p.x,p.z));
 const check=(a:PathPoint,b:PathPoint,width:number,ignore?:string)=>{
  const length=pathDistance(a,b),count=Math.max(1,Math.ceil(length/1.5)),dx=(b.x-a.x)/(length||1),dz=(b.z-a.z)/(length||1),radius=width*.5+.3;let previous:number|undefined;
  for(let i=0;i<=count;i++){
   const p={x:a.x+(b.x-a.x)*i/count,z:a.z+(b.z-a.z)*i/count};
   if(!insideMap(p,radius)||!clearOfSolids(p,radius,ignore))return false;
   const sample=terrain.sample(p.x,p.z),y=sample.elevationM;if(!dry(sample)||previous!==undefined&&Math.abs(y-previous)>length/count*.32+.03)return false;previous=y;
   for(const side of [-1,1]){const edge={x:p.x-dz*width*.5*side,z:p.z+dx*width*.5*side};if(!insideMap(edge,0)||!clearOfSolids(edge,0,ignore))return false;const rim=terrain.sample(edge.x,edge.z);if(!dry(rim)||Math.abs(rim.elevationM-y)>width*.25+.15)return false;}
  }
  return true;
 };
 const steps=new Map<string,Map<number,number>>(),columns=Math.ceil(terrain.widthM/ROUTE_CELL_M)+4096;
 const memo=(kind:string,ix:number,iz:number,dx:number,dz:number,compute:()=>number)=>{
  let map=steps.get(kind);if(!map){map=new Map();steps.set(kind,map);}
  // A step and its reverse share one entry.
  if(dz<0||(dz===0&&dx<0)){ix+=dx;iz+=dz;dx=-dx;dz=-dz;}
  const key=((iz+2048)*columns+ix+2048)*16+dz*5+dx+2;let value=map.get(key);if(value===undefined){value=compute();map.set(key,value);}return value;
 };
 const cell=(ix:number,iz:number)=>({x:ix*ROUTE_CELL_M,z:iz*ROUTE_CELL_M}),heights=new Map<number,number>(),roomy=new Map<number,boolean>();
 const height=(ix:number,iz:number)=>{const key=(iz+2048)*columns+ix+2048;let y=heights.get(key);if(y===undefined){const p=cell(ix,iz);y=insideMap(p,0)?terrain.sample(p.x,p.z).elevationM:NaN;heights.set(key,y);}return y;};
 /** Rise per metre between two grid points. */
 const gradeOf=(ix:number,iz:number,dx:number,dz:number)=>Math.abs(height(ix,iz)-height(ix+dx,iz+dz))/(ROUTE_CELL_M*Math.hypot(dx,dz));
 return Object.assign(check,{
  point,deadEnds:[] as PathValidator['deadEnds'],
  step:(ix:number,iz:number,dx:number,dz:number,width:number)=>memo('step:'+width,ix,iz,dx,dz,()=>
   // Steeper overall than any chain of allowed 1.5 m steps: no need to sample the way.
   gradeOf(ix,iz,dx,dz)<=.35&&check(cell(ix,iz),cell(ix+dx,iz+dz),width)?1:0)===1,
  effort:(ix:number,iz:number,dx:number,dz:number,width:number)=>memo('effort:'+width,ix,iz,dx,dz,()=>{
   const grade=gradeOf(ix,iz,dx,dz),key=((iz+dz+2048)*columns+ix+dx+2048)*8+Math.round(width);let room=roomy.get(key);if(room===undefined){room=point(cell(ix+dx,iz+dz),width/2+2.6);roomy.set(key,room);}
   return 1+grade*3+(grade/.17)**4+(room?0:.7);
  })
 });
}
class Queue {
 private values:{id:number;score:number}[]=[];
 push(id:number,score:number){const a=this.values;let i=a.length;a.push({id,score});while(i){const p=(i-1)>>1;if(a[p]!.score<=score)break;a[i]=a[p]!;i=p;}a[i]={id,score};}
 pop(){const a=this.values,first=a[0],last=a.pop();if(a.length&&last){let i=0;while(i*2+1<a.length){let child=i*2+1;if(child+1<a.length&&a[child+1]!.score<a[child]!.score)child++;if(a[child]!.score>=last.score)break;a[i]=a[child]!;i=child;}a[i]=last;}return first;}
}
/** The plain corridor check is enough; a full validator makes the search faster and lets it follow the land. */
export type RouteCheck=((a:PathPoint,b:PathPoint,width:number)=>boolean)&Partial<Pick<PathValidator,'step'|'effort'|'deadEnds'>>;
/** A place where a path may end. `cost` counts as extra metres, for example the walk that remains to the town centre. */
export interface PathGoal extends PathPoint {cost?:number}
const EIGHT=[-1,0,1].flatMap(dz=>[-1,0,1].map(dx=>[dx,dz] as const)).filter(([dx,dz])=>dx||dz);
/** Knight's moves as well: paths across a slope can then follow it without a staircase. */
const SIXTEEN=[...EIGHT,...[-2,-1,1,2].flatMap(dz=>[-2,-1,1,2].map(dx=>[dx,dz] as const)).filter(([dx,dz])=>Math.abs(dx)!==Math.abs(dz))];
/** Bounded A* with exact checked end connectors and line-of-sight simplification.
 * `natural` keeps the line that follows the land instead of pulling it straight. */
export function routeSettlementPath(start:PathPoint,goals:readonly PathGoal[],valid:RouteCheck,width=3.4,natural=false,margin=64):PathPoint[]|null {
 const candidates=lowest(goals,g=>pathDistance(start,g)+(g.cost??0),12);if(!candidates.length)return null;
 for(const goal of candidates)if(valid(start,goal,width))return [start,{x:goal.x,z:goal.z}];
 const reach=Math.min(...candidates.map(p=>pathDistance(start,p)));if(reach>650)return null;
 const cell=ROUTE_CELL_M,minX=Math.floor((Math.min(start.x,...candidates.map(p=>p.x))-margin)/cell)*cell,minZ=Math.floor((Math.min(start.z,...candidates.map(p=>p.z))-margin)/cell)*cell;
 const cols=Math.ceil((Math.max(start.x,...candidates.map(p=>p.x))+margin-minX)/cell)+1,rows=Math.ceil((Math.max(start.z,...candidates.map(p=>p.z))+margin-minZ)/cell)+1;
 if(cols*rows>70000)return null;
 const originX=minX/cell,originZ=minZ/cell,at=(id:number)=>({x:minX+(id%cols)*cell,z:minZ+Math.floor(id/cols)*cell}),heuristic=(p:PathPoint)=>{let best=Infinity;for(const g of candidates)best=Math.min(best,pathDistance(p,g)+(g.cost??0));return best;},queue=new Queue(),cost=new Map<number,number>(),prev=new Map<number,number>(),closed=new Set<number>();
 const sx=Math.round((start.x-minX)/cell),sz=Math.round((start.z-minZ)/cell);
 for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){if(sx+dx<0||sz+dz<0||sx+dx>=cols||sz+dz>=rows)continue;const id=(sz+dz)*cols+sx+dx,p=at(id);if(valid(start,p,width)){cost.set(id,pathDistance(start,p));queue.push(id,cost.get(id)!+heuristic(p));prev.set(id,-1);}}
 const worldCell=(id:number)=>(originZ+Math.floor(id/cols)+2048)*65536+originX+id%cols+2048;
 for(const area of valid.deadEnds??[])if(area.natural===natural&&area.margin===margin&&area.width===width&&reach>area.reach-40)for(const id of cost.keys())if(area.cells.has(worldCell(id)))return null;
 const {step,effort}=valid,moves=natural&&effort?SIXTEEN:EIGHT;let iterations=0;
 for(let item=queue.pop();item&&iterations++<18000;item=queue.pop()){
  if(closed.has(item.id))continue;closed.add(item.id);const p=at(item.id);
  const goal=candidates.find(g=>pathDistance(p,g)<7&&valid(p,g,width));
  if(goal){const raw:PathPoint[]=[{x:goal.x,z:goal.z}];let id=item.id;while(id!==-1){raw.push(at(id));id=prev.get(id)!;}raw.push(start);raw.reverse();return natural?thin(raw,valid,width):pull(raw,valid,width);}
  const col=item.id%cols,row=Math.floor(item.id/cols);
  for(const [dx,dz] of moves){
   const x=col+dx,z=row+dz;if(x<0||z<0||x>=cols||z>=rows)continue;const id=z*cols+x;if(closed.has(id))continue;
   const next=cost.get(item.id)!+cell*Math.hypot(dx,dz)*(natural&&effort?effort(originX+col,originZ+row,dx,dz,width):1);if(next>=(cost.get(id)??Infinity))continue;
   if(!(step?step(originX+col,originZ+row,dx,dz,width):valid(p,at(id),width)))continue;
   cost.set(id,next);prev.set(id,item.id);queue.push(id,next+heuristic(at(id)));
  }
 }
 if(closed.size>400)valid.deadEnds?.push({natural,margin,width,reach,cells:new Set([...closed].map(worldCell))});
 return null;
}
/** The `count` items with the lowest score, best first; ties keep their order. */
function lowest<T>(items:readonly T[],score:(item:T)=>number,count:number):T[] {
 const kept:{item:T;value:number}[]=[];
 for(const item of items){const value=score(item);if(kept.length===count&&value>=kept[count-1]!.value)continue;let i=kept.length;while(i&&kept[i-1]!.value>value)i--;kept.splice(i,0,{item,value});if(kept.length>count)kept.pop();}
 return kept.map(k=>k.item);
}
/** String pulling: always the farthest point in sight. */
function pull(raw:readonly PathPoint[],valid:RouteCheck,width:number):PathPoint[] {
 const result=[raw[0]!];for(let i=0;i<raw.length-1;){let end=raw.length-1;while(end>i+1&&!valid(raw[i]!,raw[end]!,width))end--;result.push(raw[end]!);i=end;}return result;
}
/** Remove the staircase of the search grid but keep the way around hills and houses. */
function thin(raw:readonly PathPoint[],valid:RouteCheck,width:number):PathPoint[] {
 const result=[raw[0]!];
 for(let i=0;i<raw.length-1;){
  let end=i+1;
  for(let next=i+2;next<raw.length;next++){const a=raw[i]!,b=raw[next]!;if(raw.slice(i+1,next).some(p=>segmentDistance(p,a,b)>2.4))break;if(valid(a,b,width))end=next;}
  result.push(raw[end]!);i=end;
 }
 return result;
}

interface NetworkPoint extends PathPoint {
 /** Walk along the streets to the town hub, metres. */
 hubM:number;foot:boolean}
const crossingOf=(a:PathPoint,b:PathPoint,c:PathPoint,d:PathPoint):PathPoint|null=>{
 const rx=b.x-a.x,rz=b.z-a.z,sx=d.x-c.x,sz=d.z-c.z,det=rx*sz-rz*sx;if(Math.abs(det)<1e-9)return null;
 const t=((c.x-a.x)*sz-(c.z-a.z)*sx)/det,u=((c.x-a.x)*rz-(c.z-a.z)*rx)/det;return t>=0&&t<=1&&u>=0&&u<=1?{x:a.x+rx*t,z:a.z+rz*t}:null;
};
type Shape=Omit<SettlementPath,'points'|'townId'>;

/** Derived presentation corridors, never change cash, catchment or passenger demand.
 *
 * The order is a promise: seeds, lanes to outlying houses, doors in the order given, stations,
 * late houses, short cuts. A house added later therefore adds its own path and moves no street. */
/** What the streets of one town were planned from, and the result. See `connectSettlementPaths`. */
interface TownPlan {key:string;paths:SettlementPath[];access:Record<string,'connected'|'blocked'|'remote'>;hub:PathPoint|undefined;squares:TownSquare[];islands:SettlementPath[]}
/** Keeps the street plan of each town between calls. A town is planned again only when something it was planned from has changed:
 * its doors, its wished streets, its style, or any building, rail or earthwork within `TOWN_PLAN_REACH_M` of them. A railway built
 * past one town of the Rhine then leaves the other two alone (their planning was 1.3 to 1.5 s together, on every change).
 * `terrainStamp` must change whenever ground or water inside the box changes; the caller knows the terrain's edits. */
export interface TownPlanMemory {terrainStamp(box:{minX:number;minZ:number;maxX:number;maxZ:number}):string;readonly towns:Map<string,TownPlan[]>;hits:number;misses:number}
export const createTownPlanMemory=(terrainStamp:TownPlanMemory['terrainStamp']):TownPlanMemory=>({terrainStamp,towns:new Map(),hits:0,misses:0});
/** A street search starts at a door or a wished street and looks at most 650 m plus a 64 m margin beyond it; streets bend by tens of metres. */
export const TOWN_PLAN_REACH_M=900;
/** Searches that failed leave a note for later searches that start in the same cells. Two towns may share the memory only if no
 * search of one can start where the other has searched: their own boxes, one grown by the search reach, do not touch. */
const TOWN_SEARCH_REACH_M=740;

export function connectSettlementPaths(terrain:Terrain,obstacles:readonly PathObstacle[],rails:readonly PathPoint[][],entrances:readonly PathEntrance[],seeds:readonly PathSeed[],styles:Readonly<Record<string,TownStyle>>={},memory?:TownPlanMemory):SettlementPaths {
 const paths:SettlementPath[]=[],access:SettlementPaths['access']={},hubs:Record<string,PathPoint>={},squares:TownSquare[]=[],islands:SettlementPath[]=[],valid=pathValidator(terrain,obstacles,rails);
 const townIds=[...new Set(entrances.filter(e=>e.kind==='house').map(e=>e.townId))],boxes=new Map<string,{minX:number;minZ:number;maxX:number;maxZ:number}>();
 if(memory){
  for(const townId of townIds){
   const box={minX:Infinity,minZ:Infinity,maxX:-Infinity,maxZ:-Infinity},grow=(p:PathPoint)=>{if(p.x<box.minX)box.minX=p.x;if(p.x>box.maxX)box.maxX=p.x;if(p.z<box.minZ)box.minZ=p.z;if(p.z>box.maxZ)box.maxZ=p.z;};
   for(const e of entrances)if(e.townId===townId){grow(e.door);grow(e.approach);}for(const seed of seeds)if(seed.townId===townId)seed.points.forEach(grow);boxes.set(townId,box);
  }
  // Without this separation the towns are planned together every time, as before.
  const apart=townIds.every(a=>townIds.every(b=>{if(a===b)return true;const p=boxes.get(a)!,q=boxes.get(b)!,r=TOWN_SEARCH_REACH_M;return p.maxX<q.minX-r||q.maxX<p.minX-r||p.maxZ<q.minZ-r||q.maxZ<p.minZ-r;}));
  if(!apart)memory=undefined;
 }
 const townKey=(townId:string):string=>{
  const own=boxes.get(townId)!,r=TOWN_PLAN_REACH_M,box={minX:own.minX-r,minZ:own.minZ-r,maxX:own.maxX+r,maxZ:own.maxZ+r};
  const near=obstacles.filter(b=>{const reach=Math.hypot(b.halfX,b.halfZ)+4;return b.x+reach>=box.minX&&b.x-reach<=box.maxX&&b.z+reach>=box.minZ&&b.z-reach<=box.maxZ;});
  const lines:number[]=[];for(const line of rails)for(let i=1;i<line.length;i++){const a=line[i-1]!,b=line[i]!;if(Math.max(a.x,b.x)+7>=box.minX&&Math.min(a.x,b.x)-7<=box.maxX&&Math.max(a.z,b.z)+7>=box.minZ&&Math.min(a.z,b.z)-7<=box.maxZ)lines.push(a.x,a.z,b.x,b.z);}
  return JSON.stringify([entrances.filter(e=>e.townId===townId),seeds.filter(seed=>seed.townId===townId),styles[townId]??null,near,lines,memory!.terrainStamp(box)]);
 };
 for(const townId of townIds){
  const key=memory?townKey(townId):'',kept=memory?.towns.get(townId)?.find(plan=>plan.key===key);
  if(memory&&kept){
   // The same objects as last time: the road meshes and their descriptions are kept by these arrays.
   memory.hits++;paths.push(...kept.paths);Object.assign(access,kept.access);if(kept.hub)hubs[townId]=kept.hub;squares.push(...kept.squares);islands.push(...kept.islands);continue;
  }
  const firstPath=paths.length,firstSquare=squares.length,firstIsland=islands.length;
  const houses=entrances.filter(e=>e.townId===townId&&e.kind==='house'),founding=houses.some(h=>!h.late)?houses.filter(h=>!h.late):houses,style=styles[townId]??defaultTownStyle;
  const network:NetworkPoint[]=[],buckets=new Map<number,NetworkPoint[]>(),bucket=(x:number,z:number)=>(Math.floor(z/32)+4096)*65536+Math.floor(x/32)+4096;
  const middle=(values:number[])=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)]!,centre={x:middle(founding.map(h=>h.approach.x)),z:middle(founding.map(h=>h.approach.z))};
  const insert=(n:NetworkPoint)=>{network.push(n);const key=bucket(n.x,n.z),list=buckets.get(key);if(list)list.push(n);else buckets.set(key,[n]);};
  const nearest=(p:PathPoint)=>{
   let point=network[0]!,distance=Infinity;const visit=(n:NetworkPoint)=>{const d=pathDistance(p,n);if(d<distance){distance=d;point=n;}};
   for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)buckets.get(bucket(p.x+dx*32,p.z+dz*32))?.forEach(visit);
   if(distance>32)network.forEach(visit);return {point,distance};
  };
  /** Add a road whose point number `anchor` lies on the network, at a known walk from the hub. */
  const append=(points:PathPoint[],anchor:number,hubM:number,shape:Shape)=>{
   paths.push({points,townId,...shape});const along=[0];for(let i=1;i<points.length;i++)along.push(along[i-1]!+pathDistance(points[i-1]!,points[i]!));
   const foot=shape.role==='footpath',walk=(s:number)=>hubM+Math.abs(s-along[anchor]!);insert({...points[0]!,hubM:walk(0),foot});
   for(let i=1;i<points.length;i++){const a=points[i-1]!,b=points[i]!,l=along[i]!-along[i-1]!,n=Math.max(1,Math.ceil(l/5));for(let j=1;j<=n;j++)insert(j===n?{x:b.x,z:b.z,hubM:walk(along[i]!),foot}:{x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n,hubM:walk(along[i-1]!+l*j/n),foot});}
  };
  /** People turn toward the centre before they reach the street, so paths meet it at a slant.
   * They also prefer a street to a neighbour's garden path. */
  const goals=(id:string):PathGoal[]=>{const slant=style.joinPull[0]+(style.joinPull[1]-style.joinPull[0])*textHash(id+':join');return network.map(n=>({x:n.x,z:n.z,cost:n.hubM*slant+(n.foot?6:0)}));};
  const street=(points:PathPoint[],id:string,role:RoadRole,wanted:number,bendM:number):{points:PathPoint[];shape:Shape}=>{
   const curved=growStreet(points,STREET_CLEAR_M,bendM,textHash(id),valid),widths=fitWidths(curved,wanted,STREET_CLEAR_M,valid),width=Math.max(...widths);
   return {points:curved,shape:{width,kind:'street',id,role,...(widths.some(w=>w!==width)?{widths}:{})}};
  };
  const root=(p:PathPoint)=>{hubs[townId]={x:p.x,z:p.z};insert({x:p.x,z:p.z,hubM:0,foot:false});};
  const cutOff:SettlementPath[]=[],stations=entrances.filter(e=>e.townId===townId&&e.kind==='station');
  const connectRun=(run:PathPoint[],id:string,role:RoadRole,width:number,bendM:number):boolean=>{
   const own=run.length>1?street(run,id,role,width,bendM):null;
   if(!network.length){
    // The first street carries the town hub, at the point closest to the middle of the houses.
    const points=own?.points??run;let hub=0;points.forEach((p,i)=>{if(pathDistance(p,centre)<pathDistance(points[hub]!,centre))hub=i;});
    root(points[hub]!);if(own)append(points,hub,0,own.shape);return true;
   }
   if(own)for(let i=1;i<own.points.length;i++)for(const path of paths)if(path.townId===townId)for(let j=1;j<path.points.length;j++){
    // Streets that already cross need no extra link.
    const hit=crossingOf(own.points[i-1]!,own.points[i]!,path.points[j-1]!,path.points[j]!);if(hit){append(own.points,i,nearest(hit).point.hubM,own.shape);return true;}
   }
   const ends=run.length>1?[run.at(-1)!,run[0]!].sort((a,b)=>nearest(a).distance-nearest(b).distance):[run[0]!],options=goals(id);
   for(const end of ends){
    if(run.length<2&&nearest(end).distance<.05)return true;
    const link=routeSettlementPath(end,options,valid,STREET_CLEAR_M,true);if(!link)continue;
    const rest=run.length<2?[]:end===run[0]?[...run].reverse().slice(0,-1):run.slice(0,-1),built=street([...rest,...link],id,role,width,bendM);
    append(built.points,built.points.length-1,nearest(built.points.at(-1)!).point.hubM,built.shape);return true;
   }
   if(own)cutOff.push({points:own.points,townId,...own.shape});return false;
  };
  seeds.filter(s=>s.townId===townId).forEach((seed,index)=>{
   const id=seed.id??`${townId}:seed:${index}`,role=seed.role??'lane',bendM=seed.bendM??style.bendM,width=seed.width??STREET_CLEAR_M;
   if(seed.points.length===1){const p=settle(seed.points[0]!,valid);if(p)connectRun([p],id,role,width,bendM);return;}
   const runs=layStreet(seed.points,valid),away=(run:PathPoint[])=>Math.min(...run.map(p=>pathDistance(p,centre)));
   if(!network.length){
    runs.sort((a,b)=>away(a)-away(b));
    // A railway may cut the main street in two. The part on the station's side is the town centre.
    const station=role==='main'&&runs.length>1?stations[0]:undefined,served=station&&runs.findIndex(run=>routeSettlementPath(station.approach,run,valid,FOOT_CLEAR_M)!==null);if(served)runs.unshift(...runs.splice(Math.max(0,served),1));
   }
   runs.forEach((run,i)=>connectRun(run,i?`${id}:part:${i}`:id,role,width,bendM));
  });
  if(!network.length){const p=houses.find(h=>valid(h.approach,h.approach,STREET_CLEAR_M))?.approach;if(p)root(p);else {for(const h of houses)access[h.id]='blocked';continue;}}
  // Lanes to the houses the drawn streets miss, farthest first so that one lane passes several doors.
  if(Number.isFinite(style.serveM)){
   const waiting=new Set(founding);
   for(let lanes=0;lanes<14;){
    let house:PathEntrance|undefined,far=style.serveM;for(const h of waiting){const d=nearest(h.approach).distance;if(d<=style.serveM)waiting.delete(h);else if(d>far&&d<=650){far=d;house=h;}}
    if(!house)break;waiting.delete(house);
    const id=`${townId}:lane:${house.id}`,link=valid(house.approach,house.approach,STREET_CLEAR_M)?routeSettlementPath(house.approach,goals(id),valid,STREET_CLEAR_M,true):null;if(!link)continue;
    const built=street(link,id,'lane',style.laneWidth*(.86+.28*textHash(id)),style.bendM);append(built.points,built.points.length-1,nearest(built.points.at(-1)!).point.hubM,built.shape);lanes++;
   }
  }
  const attach=(e:PathEntrance,far=false)=>{
   if(nearest(e.approach).distance>650){access[e.id]='remote';return;}
   if(!valid(e.door,e.approach,FOOT_CLEAR_M,e.id)){access[e.id]='blocked';return;}
   const kind=e.kind==='station'?'station' as const:'door' as const,id=`${townId}:${kind}:${e.id}`,options=goals(id),role:RoadRole=kind==='station'?'station':'footpath',extra=e.site?{site:true}:{};
   // A station gets a street where one fits, houses a path. The pleasant way may be too long to find; any safe way still counts as access.
   const wide=kind==='station'&&style.laneWidth>STREET_CLEAR_M?routeSettlementPath(e.approach,options,valid,STREET_CLEAR_M,true):null;
   const route=wide??routeSettlementPath(e.approach,options,valid,FOOT_CLEAR_M,true)??routeSettlementPath(e.approach,network,valid,FOOT_CLEAR_M)??(far?routeSettlementPath(e.approach,network,valid,FOOT_CLEAR_M,false,190):null);if(!route){access[e.id]='blocked';return;}
   if(pathDistance(route[0]!,route.at(-1)!)>.01){
    const clear=wide?STREET_CLEAR_M:FOOT_CLEAR_M,points=growCurve(route,clear,Math.min(1.1,style.bendM),textHash(id),valid),widths=wide?fitWidths(points,4.4,clear,valid):null,width=widths?Math.max(...widths):FOOT_CLEAR_M;
    append(points,points.length-1,nearest(points.at(-1)!).point.hubM,{width,kind,id,role,entranceId:e.id,...(widths?.some(w=>w!==width)?{widths}:{}),...extra});
   }
   append([e.door,e.approach],1,nearest(e.approach).point.hubM,{width:FOOT_CLEAR_M,kind,id:id+':step',role,entranceId:e.id,...extra});access[e.id]='connected';
  };
  const order=[...founding,...stations,...houses.filter(h=>!founding.includes(h))];
  for(const e of order)attach(e);
  // A neighbour's path may have come within reach since, or the way leads around the end of a railway.
  for(const e of order)if(access[e.id]==='blocked')attach(e,true);
  if(cutOff.length){
   const ground=cutOff.flatMap(path=>path.points);islands.push(...cutOff);
   for(const e of order){
    if(access[e.id]!=='blocked'||!valid(e.door,e.approach,FOOT_CLEAR_M,e.id))continue;const id=`${townId}:door:${e.id}`,route=routeSettlementPath(e.approach,ground,valid,FOOT_CLEAR_M,true);if(!route)continue;
    islands.push({points:growCurve(route,FOOT_CLEAR_M,Math.min(1.1,style.bendM),textHash(id),valid),width:FOOT_CLEAR_M,kind:'door',townId,id,role:'footpath'},{points:[e.door,e.approach],width:FOOT_CLEAR_M,kind:'door',townId,id:id+':step',role:'footpath'});
   }
  }
  // Short cuts: where a lane ends close to another street, people wear a path across.
  let cuts=0;
  for(const path of paths.filter(p=>p.townId===townId&&p.role==='lane'))for(const end of [path.points[0]!,path.points.at(-1)!]){
   if(cuts>=style.shortcuts)break;const here=nearest(end).point;
   const options=network.filter(n=>{const d=pathDistance(n,end);return d>14&&d<62&&here.hubM+n.hubM>d*2.6+50&&Math.abs(here.hubM-n.hubM)<Math.max(here.hubM,n.hubM)*.8;}).sort((a,b)=>pathDistance(a,end)-pathDistance(b,end));
   const goal=options.find(n=>[.35,.5,.65].every(t=>nearest({x:end.x+(n.x-end.x)*t,z:end.z+(n.z-end.z)*t}).distance>7)&&valid(end,n,FOOT_CLEAR_M));if(!goal)continue;
   const id=`${path.id}:cut`;append(growCurve([end,{x:goal.x,z:goal.z}],FOOT_CLEAR_M,2.4,textHash(id),valid),0,here.hubM,{width:FOOT_CLEAR_M,kind:'street',id,role:'footpath'});cuts++;
  }
  if(style.square){const square=openSquare(terrain,townId,hubs[townId]!,style.square,valid);if(square)squares.push(square);}
  if(memory){
   const own:TownPlan['access']={};for(const e of entrances)if(e.townId===townId&&access[e.id]!==undefined)own[e.id]=access[e.id]!;
   const plans=memory.towns.get(townId)??[];plans.unshift({key,paths:paths.slice(firstPath),access:own,hub:hubs[townId],squares:squares.slice(firstSquare),islands:islands.slice(firstIsland)});
   // A preview of a station that is not built yet plans the town from other doors; keep the last three plans so it does not push out the real one.
   plans.length=Math.min(plans.length,3);memory.towns.set(townId,plans);memory.misses++;
  }
 }
 for(const e of entrances)access[e.id]??='remote';return {paths,access,hubs,...(squares.length?{squares}:{}),...(islands.length?{islands}:{})};
}

/** The wished point itself, or free ground nearby with room for a street on both sides. */
function settle(p:PathPoint,valid:PathValidator):PathPoint|null {
 for(const room of [3.8,STREET_CLEAR_M/2+.3]){
  if(valid.point(p,room)&&valid(p,p,STREET_CLEAR_M))return p;
  for(let r=2;r<=18;r+=2)for(let a=0;a<12;a++){const angle=a/12*Math.PI*2+r,q={x:p.x+Math.cos(angle)*r,z:p.z+Math.sin(angle)*r};if(valid.point(q,room)&&valid(q,q,STREET_CLEAR_M))return q;}
 }
 return null;
}
/** Draw a wished street on real ground: detour where it is blocked, break where no detour is reasonable. */
function layStreet(points:readonly PathPoint[],valid:PathValidator):PathPoint[][] {
 const runs:PathPoint[][]=[];let run:PathPoint[]=[];
 for(const wish of points){
  const p=settle(wish,valid);if(!p)continue;const a=run.at(-1);if(!a){run=[p];continue;}
  const direct=pathDistance(a,p);if(direct<4)continue;if(valid(a,p,STREET_CLEAR_M)){run.push(p);continue;}
  const route=routeSettlementPath(a,[p],valid,STREET_CLEAR_M,true);let length=0;route?.forEach((q,i)=>{if(i)length+=pathDistance(route[i-1]!,q);});
  if(route&&length<direct*1.55+24)run.push(...route.slice(1));else {runs.push(run);run=[p];}
 }
 if(run.length)runs.push(run);return runs.some(r=>r.length>1)?runs.filter(r=>r.length>1):runs;
}
/** Irregular open ground around the hub, as far as walls, water and slopes allow. */
function openSquare(terrain:Terrain,townId:string,center:PathPoint,kind:TownSquare['kind'],valid:PathValidator):TownSquare|null {
 const seed=textHash(townId+':square'),count=5+Math.floor(seed*2),corners:PathPoint[]=[],level=terrain.sample(center.x,center.z).elevationM;
 for(let i=0;i<count;i++){
  const angle=(i+.62*(textHash(`${townId}:corner:${i}`)-.5))/count*Math.PI*2+seed*7,wanted=7.5+6*textHash(`${townId}:reach:${i}`);let reach=0;
  for(let r=1;r<=wanted;r+=.75){const p={x:center.x+Math.cos(angle)*r,z:center.z+Math.sin(angle)*r};if(!valid.point(p,.9)||Math.abs(terrain.sample(p.x,p.z).elevationM-level)>.14*r+.2)break;reach=r;}
  if(reach<4)return null;corners.push({x:center.x+Math.cos(angle)*reach,z:center.z+Math.sin(angle)*reach});
 }
 // Each side must be open too, not only its two corners.
 for(let i=0;i<count;i++){const a=corners[i]!,b=corners[(i+1)%count]!;for(let j=1;j<8;j++)if(!valid.point({x:a.x+(b.x-a.x)*j/8,z:a.z+(b.z-a.z)*j/8},.5))return null;}
 return {townId,center:{...center},corners,kind};
}
