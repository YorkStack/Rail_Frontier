/** The streets of one town as vehicles use them: a graph of drivable stretches between
 * junctions, and the line a vehicle follows along a chain of them, on its own side of the road.
 * Pure geometry in the ground plane; heights are added by the caller. */
import type {PathPoint} from './settlement-paths.js';
import type {RoadPace} from './traffic-catalogue.js';

export interface TrafficStreet {
  readonly id:string;readonly role:'main'|'lane'|'back'|'track'|'station';
  readonly points:readonly PathPoint[];
  /** Corridor width including pavements, and the checked width at each point where it narrows. */
  readonly width:number;readonly widths?:readonly number[];
  /** Pavement on each side, inside the width. */
  readonly pavementM:number;readonly paved:boolean;
}
export interface TrafficCrossing {readonly key:string;readonly x:number;readonly z:number}
export interface DriveEdge {
  readonly index:number;readonly streetId:string;readonly role:TrafficStreet['role'];
  readonly a:number;readonly b:number;
  /** Centre line from node a to node b, the distance of every point from a, and the carriageway width there. */
  readonly points:PathPoint[];readonly along:number[];readonly carriage:number[];
  /** Width between the houses at each point, pavements included. */
  readonly corridor:number[];
  readonly lengthM:number;readonly paved:boolean;readonly kerb:boolean;readonly pace:Exclude<RoadPace,'turn'|'loop'>;
  /** Importance at a junction: the higher one has priority. */
  readonly rank:number;
  /** Managed level crossings on this stretch, by distance from a. */
  readonly crossings:{readonly key:string;readonly atM:number}[];
}
export interface DriveNode {readonly index:number;readonly x:number;readonly z:number;readonly edges:number[];
  /** The railway cuts the street here and no crossing exists: a dead end. */
  readonly cut:boolean}
export interface DriveGraph {readonly nodes:DriveNode[];readonly edges:DriveEdge[];
  /** Places where a street met the railway without a crossing. */
  readonly cuts:PathPoint[]}

const JOIN_M=.75,CUT_BACK_M=9,CROSSING_REACH_M=12;
const dist=(a:PathPoint,b:PathPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
const RANK:Readonly<Record<TrafficStreet['role'],number>>={main:3,station:2,lane:2,back:1,track:2};

interface Cut {at:number;kind:'node'|'break'|'crossing';key?:string}
function hit(a:PathPoint,b:PathPoint,c:PathPoint,d:PathPoint):{t:number;u:number}|null {
  const rx=b.x-a.x,rz=b.z-a.z,sx=d.x-c.x,sz=d.z-c.z,det=rx*sz-rz*sx;if(Math.abs(det)<1e-9)return null;
  const t=((c.x-a.x)*sz-(c.z-a.z)*sx)/det,u=((c.x-a.x)*rz-(c.z-a.z)*rx)/det;return t>=0&&t<=1&&u>=0&&u<=1?{t,u}:null;
}
/** Distance along a polyline of the point nearest to `p`, and how far away that is. */
function project(points:readonly PathPoint[],along:readonly number[],p:PathPoint):{at:number;gap:number} {
  let at=0,gap=Infinity;
  for(let i=1;i<points.length;i++){
    const a=points[i-1]!,b=points[i]!,dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/l)),d=Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t);
    if(d<gap){gap=d;at=along[i-1]!+(along[i]!-along[i-1]!)*t;}
  }
  return {at,gap};
}
const distances=(points:readonly PathPoint[])=>{const out=[0];for(let i=1;i<points.length;i++)out.push(out[i-1]!+dist(points[i-1]!,points[i]!));return out;};
/** Point, and index of the segment, at a distance along a polyline. */
function pointAt(points:readonly PathPoint[],along:readonly number[],at:number):{x:number;z:number;segment:number} {
  let i=1;while(i<points.length-1&&along[i]!<at)i++;
  const a=points[i-1]!,b=points[i]!,span=along[i]!-along[i-1]!||1,t=Math.max(0,Math.min(1,(at-along[i-1]!)/span));return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,segment:i-1};
}

/** Builds the graph. Streets meet where one ends on another or where two cross. A street that
 * the railway cuts without a managed crossing ends a few metres before the rails on both sides. */
export function buildDriveGraph(streets:readonly TrafficStreet[],rails:readonly (readonly PathPoint[])[],crossings:readonly TrafficCrossing[]):DriveGraph {
  const lines=streets.map(street=>{const along=distances(street.points);let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;for(const p of street.points){minX=Math.min(minX,p.x);minZ=Math.min(minZ,p.z);maxX=Math.max(maxX,p.x);maxZ=Math.max(maxZ,p.z);}return {street,along,box:[minX-1,minZ-1,maxX+1,maxZ+1] as const,cuts:[{at:0,kind:'node'},{at:along.at(-1)!,kind:'node'}] as Cut[]};});
  for(let i=0;i<lines.length;i++)for(let j=0;j<lines.length;j++){
    if(i===j)continue;const A=lines[i]!,B=lines[j]!;if(A.box[0]>B.box[2]||B.box[0]>A.box[2]||A.box[1]>B.box[3]||B.box[1]>A.box[3])continue;
    // An end of A that lies on B.
    for(const end of [A.street.points[0]!,A.street.points.at(-1)!]){const near=project(B.street.points,B.along,end);if(near.gap<JOIN_M)B.cuts.push({at:near.at,kind:'node'});}
    if(j<i)continue;
    for(let k=1;k<A.street.points.length;k++){
      const a=A.street.points[k-1]!,b=A.street.points[k]!;if(Math.min(a.x,b.x)>B.box[2]||Math.max(a.x,b.x)<B.box[0]||Math.min(a.z,b.z)>B.box[3]||Math.max(a.z,b.z)<B.box[1])continue;
      for(let m=1;m<B.street.points.length;m++){const found=hit(a,b,B.street.points[m-1]!,B.street.points[m]!);if(!found)continue;A.cuts.push({at:A.along[k-1]!+(A.along[k]!-A.along[k-1]!)*found.t,kind:'node'});B.cuts.push({at:B.along[m-1]!+(B.along[m]!-B.along[m-1]!)*found.u,kind:'node'});}
    }
  }
  const cutPoints:PathPoint[]=[];
  for(const line of lines){
    const [minX,minZ,maxX,maxZ]=line.box;
    for(const rail of rails)for(let r=1;r<rail.length;r++){
      const c=rail[r-1]!,d=rail[r]!;if(Math.min(c.x,d.x)>maxX||Math.max(c.x,d.x)<minX||Math.min(c.z,d.z)>maxZ||Math.max(c.z,d.z)<minZ)continue;
      for(let k=1;k<line.street.points.length;k++){
        const found=hit(line.street.points[k-1]!,line.street.points[k]!,c,d);if(!found)continue;
        const at=line.along[k-1]!+(line.along[k]!-line.along[k-1]!)*found.t,p=pointAt(line.street.points,line.along,at),crossing=crossings.find(item=>Math.hypot(item.x-p.x,item.z-p.z)<CROSSING_REACH_M);
        if(crossing){if(!line.cuts.some(cut=>cut.kind==='crossing'&&cut.key===crossing.key&&Math.abs(cut.at-at)<CROSSING_REACH_M))line.cuts.push({at,kind:'crossing',key:crossing.key});}
        else{line.cuts.push({at,kind:'break'});cutPoints.push({x:p.x,z:p.z});}
      }
    }
  }
  const nodes:DriveNode[]=[],edges:DriveEdge[]=[];
  const nodeAt=(p:PathPoint,cut=false):number=>{let found=nodes.findIndex(node=>!node.cut&&!cut&&Math.hypot(node.x-p.x,node.z-p.z)<JOIN_M);if(found<0){found=nodes.length;nodes.push({index:found,x:p.x,z:p.z,edges:[],cut});}return found;};
  for(const line of lines){
    const {street,along}=line,total=along.at(-1)!,breaks=line.cuts.filter(cut=>cut.kind==='break').map(cut=>cut.at).sort((a,b)=>a-b);
    // Stretches of the street that stay clear of an unmanaged railway.
    const open:[number,number,boolean,boolean][]=[];let from=0,fromCut=false;
    for(const at of breaks){if(at-CUT_BACK_M>from+2)open.push([from,at-CUT_BACK_M,fromCut,true]);from=at+CUT_BACK_M;fromCut=true;}
    if(total>from+2)open.push([from,total,fromCut,false]);
    for(const [start,end,startCut,endCut] of open){
      const stops=[...new Set([start,end,...line.cuts.filter(cut=>cut.kind==='node'&&cut.at>start+JOIN_M&&cut.at<end-JOIN_M).map(cut=>cut.at)])].sort((a,b)=>a-b),joined:number[]=[];
      for(const at of stops)if(!joined.length||at-joined.at(-1)!>JOIN_M)joined.push(at);
      for(let i=1;i<joined.length;i++){
        const s0=joined[i-1]!,s1=joined[i]!,first=pointAt(street.points,along,s0),last=pointAt(street.points,along,s1),points:PathPoint[]=[{x:first.x,z:first.z}],carriage:number[]=[],corridor:number[]=[];
        const widthAt=(segment:number,at:number)=>{const a=street.widths?.[segment]??street.width,b=street.widths?.[segment+1]??street.width,span=along[segment+1]!-along[segment]!||1;return a+(b-a)*Math.max(0,Math.min(1,(at-along[segment]!)/span));},put=(width:number)=>{corridor.push(width);carriage.push(Math.max(Math.min(width,3.4),width-2*street.pavementM));};
        put(widthAt(first.segment,s0));
        for(let k=first.segment+1;k<=last.segment;k++)if(along[k]!>s0+.05&&along[k]!<s1-.05){points.push({x:street.points[k]!.x,z:street.points[k]!.z});put(widthAt(Math.min(k,street.points.length-2),along[k]!));}
        points.push({x:last.x,z:last.z});put(widthAt(last.segment,s1));
        const a=nodeAt(points[0]!,i===1&&startCut),b=nodeAt(points.at(-1)!,i===joined.length-1&&endCut);if(a===b)continue;
        const own=distances(points),index=edges.length;
        edges.push({index,streetId:street.id,role:street.role,a,b,points,along:own,carriage,corridor,lengthM:own.at(-1)!,paved:street.paved,kerb:street.pavementM>0,pace:street.role==='main'?'main':street.role==='track'?'track':'lane',rank:RANK[street.role],
          crossings:line.cuts.filter(cut=>cut.kind==='crossing'&&cut.at>s0&&cut.at<s1).map(cut=>({key:cut.key!,atM:cut.at-s0})).sort((x,y)=>x.atM-y.atM)});
        nodes[a]!.edges.push(index);nodes[b]!.edges.push(index);
      }
    }
  }
  return {nodes,edges,cuts:cutPoints};
}

/** Nodes that can be reached from `start`. */
export function reachable(graph:DriveGraph,start:number):Set<number> {
  const seen=new Set([start]),pending=[start];
  for(let i=0;i<pending.length;i++)for(const index of graph.nodes[pending[i]!]!.edges){const edge=graph.edges[index]!,next=edge.a===pending[i]?edge.b:edge.a;if(!seen.has(next)){seen.add(next);pending.push(next);}}
  return seen;
}
export interface Traversal {readonly edge:number;readonly forward:boolean}
/** Shortest way between two nodes as a chain of stretches; `allow` may close stretches to a vehicle. */
export function driveRoute(graph:DriveGraph,from:number,to:number,allow:(edge:DriveEdge)=>boolean=()=>true):Traversal[]|null {
  const cost=new Map<number,number>([[from,0]]),back=new Map<number,{node:number;step:Traversal}>(),done=new Set<number>();
  for(;;){
    let current=-1,best=Infinity;for(const [node,value] of cost)if(!done.has(node)&&value<best){best=value;current=node;}
    if(current<0)return null;if(current===to)break;done.add(current);
    for(const index of graph.nodes[current]!.edges){
      const edge=graph.edges[index]!;if(!allow(edge))continue;const next=edge.a===current?edge.b:edge.a,value=best+edge.lengthM*(edge.role==='main'?1:1.25);
      if(value<(cost.get(next)??Infinity)){cost.set(next,value);back.set(next,{node:current,step:{edge:index,forward:edge.a===current}});}
    }
  }
  const steps:Traversal[]=[];for(let node=to;node!==from;){const entry=back.get(node)!;steps.push(entry.step);node=entry.node;}
  return steps.reverse();
}

/** A vehicle keeps this far to its side of the centre line. A narrow street leaves no room for
 * two lanes: vehicles then take the verge, so that two can still pass. */
export function laneOffset(carriageM:number,vehicleWidthM:number,kerb:boolean):number {
  const room=carriageM/2-vehicleWidthM/2+(carriageM<4.6||!kerb?.3:.05),ideal=carriageM/4;
  let offset=Math.max(.2,Math.min(ideal,room));
  if(2*offset<vehicleWidthM+.4)offset=Math.max(offset,Math.min(room,vehicleWidthM/2+.2));
  return offset;
}

export interface LanePoint {x:number;z:number;
  /** Directed stretch: edge * 2 + (0 forward, 1 backward), and the distance driven on it. */
  lane:number;lanePos:number;pace:RoadPace;paved:boolean;
  /** Distance kept from the centre line, and half the width between the houses. */
  off:number;half:number}
const SPACING_M=1;
/** The stretch of one traversal, moved to the vehicle's side and cut back at both ends. */
function offsetLine(edge:DriveEdge,forward:boolean,widthM:number,side:1|-1,trimStart:number,trimEnd:number,centre:boolean):LanePoint[] {
  const n=edge.points.length,order=forward?edge.points:[...edge.points].reverse(),carriage=forward?edge.carriage:[...edge.carriage].reverse(),corridor=forward?edge.corridor:[...edge.corridor].reverse(),along=forward?edge.along:edge.along.map(value=>edge.lengthM-value).reverse();
  // In a tight bend the two sides of the street come together: a line moved further out than the bend is wide would fold over.
  const bend=order.map((p,i)=>{if(i===0||i===n-1)return Infinity;const a=order[i-1]!,b=order[i+1]!,ax=p.x-a.x,az=p.z-a.z,bx=b.x-p.x,bz=b.z-p.z,la=Math.hypot(ax,az)||1,lb=Math.hypot(bx,bz)||1,turn=Math.abs(Math.atan2(ax*bz-az*bx,ax*bx+az*bz));return turn<.02?Infinity:(la+lb)/2/turn;});
  const offsets=carriage.map((width,i)=>centre?0:Math.min(laneOffset(width,widthM,edge.kerb),Math.max(.15,.45*Math.min(bend[Math.max(0,i-1)]!,bend[i]!,bend[Math.min(n-1,i+1)]!)))),smooth=offsets.map((_,i)=>{let sum=0,count=0;for(let k=Math.max(0,i-2);k<=Math.min(n-1,i+2);k++){sum+=offsets[k]!;count++;}return sum/count;});
  const moved:PathPoint[]=order.map((p,i)=>{const a=order[Math.max(0,i-1)]!,b=order[Math.min(n-1,i+1)]!,l=Math.hypot(b.x-a.x,b.z-a.z)||1,tx=(b.x-a.x)/l,tz=(b.z-a.z)/l;return {x:p.x-tz*smooth[i]!*side,z:p.z+tx*smooth[i]!*side};});
  const out:LanePoint[]=[],lane=edge.index*2+(forward?0:1),end=edge.lengthM-trimEnd;
  for(let at=trimStart;;at=Math.min(end,at+SPACING_M)){
    let i=1;while(i<n-1&&along[i]!<at)i++;const span=along[i]!-along[i-1]!||1,t=Math.max(0,Math.min(1,(at-along[i-1]!)/span)),a=moved[i-1]!,b=moved[i]!;
    out.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,lane,lanePos:at,pace:Math.min(bend[i-1]!,bend[i]!)<9?'turn':edge.pace,paved:edge.paved,off:smooth[i-1]!+(smooth[i]!-smooth[i-1]!)*t,half:(corridor[i-1]!+(corridor[i]!-corridor[i-1]!)*t)/2});
    if(at>=end-1e-6)break;
  }
  return out;
}
const direction=(line:readonly LanePoint[],end:boolean):PathPoint=>{const a=end?line.at(-2)??line[0]!:line[0]!,b=end?line.at(-1)!:line[1]??line[0]!,l=Math.hypot(b.x-a.x,b.z-a.z)||1;return {x:(b.x-a.x)/l,z:(b.z-a.z)/l};};
/** A smooth corner from the end of one line to the start of the next. `reach` scales how far it swings out. */
function corner(from:LanePoint,fromDir:PathPoint,to:LanePoint,toDir:PathPoint,pace:RoadPace,reach?:number):LanePoint[] {
  const gap=dist(from,to),handle=reach??gap/3,p1={x:from.x+fromDir.x*handle,z:from.z+fromDir.z*handle},p2={x:to.x-toDir.x*handle,z:to.z-toDir.z*handle};
  const length=(dist(from,p1)+dist(p1,p2)+dist(p2,to)+gap)/2,steps=Math.max(2,Math.ceil(length/SPACING_M)),out:LanePoint[]=[];
  for(let i=1;i<steps;i++){
    const t=i/steps,u=1-t,x=u*u*u*from.x+3*u*u*t*p1.x+3*u*t*t*p2.x+t*t*t*to.x,z=u*u*u*from.z+3*u*u*t*p1.z+3*u*t*t*p2.z+t*t*t*to.z,first=t<.5;
    out.push({x,z,lane:first?from.lane:to.lane,lanePos:first?from.lanePos:to.lanePos,pace,paved:from.paved,off:first?from.off:to.off,half:first?from.half:to.half});
  }
  return out;
}

export interface LaneRun {points:LanePoint[];
  /** Index into `points` of every node passed between two stretches (not the first and last node). */
  nodes:{node:number;index:number;from:Traversal;to:Traversal}[];
  /** Level crossings passed, by index of the point on the rails. */
  crossings:{key:string;index:number}[]}
/** The line a vehicle of this width follows along a chain of stretches, from the start of the
 * first to the end of the last. `side` is 1 for driving on the right, -1 on the left.
 * `trimStart` and `trimEnd` shorten it at its two ends. `centre` keeps to the middle of the street (a tram on a single track). */
export function laneRun(graph:DriveGraph,steps:readonly Traversal[],widthM:number,side:1|-1,trimStart=0,trimEnd=0,centre=false):LaneRun {
  const run:LaneRun={points:[],nodes:[],crossings:[]};
  for(let k=0;k<steps.length;k++){
    const step=steps[k]!,edge=graph.edges[step.edge]!,before=steps[k-1],after=steps[k+1];
    // Corners take up to 5 m of each stretch; a through street keeps its line.
    const cut=(other:Traversal|undefined)=>other?Math.min(5,edge.lengthM*.4,graph.edges[other.edge]!.lengthM*.4):0;
    const startTrim=before?cut(before):Math.min(trimStart,edge.lengthM*.6),endTrim=after?cut(after):Math.min(trimEnd,edge.lengthM*.6),line=offsetLine(edge,step.forward,widthM,side,startTrim,endTrim,centre),base=run.points.length;
    if(before&&run.points.length){
      const last=run.points.at(-1)!,turn=corner(last,direction(run.points,true),line[0]!,direction(line,false),'turn'),node=step.forward?edge.a:edge.b;
      // Going straight on through a node is no corner to slow down for.
      const a=direction(run.points,true),b=direction(line,false),straight=a.x*b.x+a.z*b.z>.94;if(straight)for(const p of turn)p.pace=edge.pace;
      run.nodes.push({node,index:run.points.length+Math.floor(turn.length/2),from:before,to:step});run.points.push(...turn);
    }
    const offset=run.points.length-base;
    for(const crossing of edge.crossings){
      const at=step.forward?crossing.atM:edge.lengthM-crossing.atM;let best=-1,gap=Infinity;line.forEach((p,i)=>{const d=Math.abs(p.lanePos-at);if(d<gap){gap=d;best=i;}});
      if(best>=0&&gap<3)run.crossings.push({key:crossing.key,index:base+offset+best});
    }
    run.points.push(...line);
  }
  run.crossings.sort((a,b)=>a.index-b.index);
  return run;
}
/** The loop a vehicle drives to turn round at a dead end: from the end of its way in to the start of its way out. */
export function turningLoop(from:readonly LanePoint[],to:readonly LanePoint[]):LanePoint[] {
  const a=from.at(-1)!,b=to[0]!;return corner(a,direction(from,true),b,direction(to,false),'loop',Math.max(3.2,dist(a,b)*1.6));
}
