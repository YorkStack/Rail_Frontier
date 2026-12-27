/** Street traffic of one town: which streets carry vehicles, the routes they drive, how many
 * vehicles of which kind, where a few stand parked, and the tram line of a large town.
 *
 * Pure and deterministic: the same town, seed, year, phase and streets give the same plan.
 * Nothing here is saved and nothing earns money. A route is a closed round trip: out along
 * one side of the streets and back along the other. At a road that leads out of town the
 * vehicle leaves and comes back later; at a dead end, a station or a shop it waits and turns.
 * Every trip has a timetable (position as a function of time); traffic-sim.ts runs it. */
import type {PathPoint,SettlementPath} from './settlement-paths.js';
import {roadEra,roadLook,roadRole,textHash,type RoadRegion,type TownRoadState} from './road-look.js';
import {paceOf,trafficMix,tramModels,tramPole,TRAM_FIXTURES,type RoadPace,type TrafficKind,type TrafficModel} from './traffic-catalogue.js';
import {buildDriveGraph,driveRoute,laneOffset,laneRun,reachable,turningLoop,type DriveEdge,type DriveGraph,type LanePoint,type LaneRun,type TrafficCrossing,type TrafficStreet,type Traversal} from './traffic-network.js';

/** Moving vehicles a town of each phase shows on average (hamlet, village, small town, town), and at most. */
export const TRAFFIC_COUNTS:Readonly<Record<1|2|3|4,{readonly usual:number;readonly most:number}>>={1:{usual:.3,most:1},2:{usual:3,most:4},3:{usual:8,most:10},4:{usual:15,most:20}};
/** Never more vehicles drawn at once, parked ones and trams included. */
export const TRAFFIC_GLOBAL_CAP=40;
/** A junction is kept clear this far around its centre. */
export const JUNCTION_BOX_M=6;
/** Vehicles stop this far before the centre of a level crossing. */
export const CROSSING_STOP_M=7.5;
const WIDE_M=1.95,NARROW_LANE_M=1.8,WIDE_LANE_M=2.7,EXIT_FADE_M=14,TRAM_MIN_LINE_M=120;

export interface TrafficTownInput {
  readonly townId:string;readonly seed:number;readonly year:number;readonly phase:1|2|3|4;
  readonly region:RoadRegion;readonly farm:boolean;
  /** Drive on the left (Tyne and Wear). */
  readonly leftHand:boolean;
  /** 1 = all vehicles, 0.5 = half of them, 0 = parked vehicles only. */
  readonly density:number;
  /** Every path of the town, footpaths included (they are kept clear, never driven). */
  readonly paths:readonly SettlementPath[];
  readonly hub?:PathPoint|undefined;
  /** The railway as built, without gaps at crossings. */
  readonly rails:readonly (readonly PathPoint[])[];
  readonly crossings:readonly TrafficCrossing[];
  /** Buildings and sites: nothing is parked or planted inside. */
  readonly obstacles:readonly {readonly x:number;readonly z:number;readonly radiusM:number}[];
  /** The town has a tram line (see `tramTowns`). */
  readonly tram:boolean;
  readonly roadEras?:TownRoadState['roadEras'];
  /** Height of the street surface. Flat ground when absent. */
  readonly heightAt?:(x:number,z:number)=>number;
}

export interface TrafficPassage {readonly node:number;readonly s:number;readonly sIn:number;readonly sOut:number;readonly priority:boolean;readonly street:string;readonly inLane:number}
export interface TrafficRoute {
  readonly id:string;readonly kind:'through'|'station'|'delivery'|'tram';
  readonly x:number[];readonly z:number[];readonly y:number[];
  /** Distance driven at each point. Points before and after a gap lie apart; the vehicle is hidden between them. */
  readonly cum:number[];readonly lengthM:number;
  readonly lane:number[];readonly lanePos:number[];readonly pace:RoadPace[];readonly paved:boolean[];
  /** Distance from the centre line of the street, and half the width between the houses. */
  readonly off:number[];readonly half:number[];
  /** Index of the first later point on another directed stretch, or -1. */
  readonly nextLane:number[];
  /** Points where the vehicle waits, seconds. */
  readonly dwells:{readonly index:number;readonly seconds:number;readonly at:'station'|'call'|'stop'|'terminus'}[];
  /** After these points the vehicle is out of sight for a while and reappears at the next point. */
  readonly gaps:{readonly index:number;readonly seconds:number;
    /** exit: it drives out of town and fades with the road · swap: a tram changes to the other track. */
    readonly kind:'exit'|'swap'}[];
  readonly passages:TrafficPassage[];
  readonly crossings:{readonly key:string;readonly s:number}[];
  readonly streets:string[];
}
export interface Timetable {
  readonly periodS:number;
  /** Key times and the distance driven at each; position is linear between them. */
  readonly t:number[];readonly s:number[];
  readonly hidden:[number,number][];readonly dwell:[number,number][];
  /** Seconds of a period the vehicle is in sight. */
  readonly visibleS:number;
}
export interface TrafficTrip {readonly id:string;readonly route:number;readonly model:string;readonly colour:number;readonly offsetS:number;readonly table:Timetable;readonly tram:boolean}
export interface TrafficFixture {readonly model:string;readonly x:number;readonly y:number;readonly z:number;readonly heading:number;readonly colour:number}
export interface TramLine {
  readonly route:number;readonly lengthM:number;
  /** Centre lines of the two tracks, one for each direction, with heights. */
  readonly tracks:{x:number;y:number;z:number}[][];
  readonly electric:boolean;
  readonly poles:TrafficFixture[];readonly stops:TrafficFixture[];
  readonly streets:string[];
}
export interface TownTrafficPlan {
  readonly townId:string;readonly year:number;readonly leftHand:boolean;
  readonly graph:DriveGraph;
  /** Ids of the streets that carry vehicles. */
  readonly streets:string[];
  readonly routes:TrafficRoute[];readonly trips:TrafficTrip[];
  readonly parked:TrafficFixture[];readonly tram:TramLine|null;
  /** Why a town that should have a tram has none. */
  readonly tramRefused:string|null;
  /** Vehicle models in use, trams and fixtures included. */
  readonly models:string[];
  readonly usual:number;readonly most:number;
  /** Buses and lorries in sight at once; 1 where the main street is too narrow for two of them to pass. */
  readonly wideAtOnce:number;
}

const hash=(seed:number,text:string)=>textHash(`${seed}:${text}`);
/** A path vehicles may use: streets, lanes, tracks out of town and the street to a station.
 * Never footpaths, the steps at a door, or the mud access of a building site. */
export function drivable(path:SettlementPath):boolean {
  if(path.site||path.width<3.3||!path.id||path.id.endsWith(':step'))return false;
  const role=path.role??roadRole(path.id);
  return role==='main'||role==='lane'||role==='back'||role==='track'||(role==='station'&&path.kind==='station');
}
export function trafficStreets(input:Pick<TrafficTownInput,'paths'|'year'|'region'|'farm'|'roadEras'>):TrafficStreet[] {
  const town:TownRoadState={year:input.year,...(input.roadEras?{roadEras:input.roadEras}:{})};
  return input.paths.filter(drivable).map(path=>{
    const role=(path.role??roadRole(path.id!)) as TrafficStreet['role'],look=roadLook(role,roadEra(path.id!,town,role),input.region,input.farm);
    return {id:path.id!,role,points:path.points,width:path.width,...(path.widths?{widths:path.widths}:{}),pavementM:look.pavementM,paved:look.surface==='setts'||look.surface==='tar'||look.surface==='asphalt'};
  });
}

/** Towns of a region that get a tram: every town of the top phase; from 1930 the largest
 * town if none has reached it, as long as it is more than a hamlet. */
export function tramTowns(towns:readonly {readonly id:string;readonly phase:number;readonly population:number}[],year:number):string[] {
  const top=towns.filter(town=>town.phase>=4).map(town=>town.id);if(top.length||year<1930)return top;
  const largest=[...towns].sort((a,b)=>b.population-a.population||a.id.localeCompare(b.id))[0];
  return largest&&largest.phase>=2?[largest.id]:[];
}

interface Ending {readonly kind:'exit'|'turn'|'tram';readonly dwellS:number;readonly at:'station'|'call'|'terminus'}
interface Template {readonly id:string;readonly kind:TrafficRoute['kind'];readonly steps:Traversal[];readonly start:Ending;readonly end:Ending;readonly wideOk:boolean;readonly weight:number;readonly stops?:number[]}

function finish(points:LanePoint[],heightAt:(x:number,z:number)=>number):Pick<TrafficRoute,'x'|'z'|'y'|'lane'|'lanePos'|'pace'|'paved'|'off'|'half'> {
  return {x:points.map(p=>p.x),z:points.map(p=>p.z),y:points.map(p=>heightAt(p.x,p.z)),lane:points.map(p=>p.lane),lanePos:points.map(p=>p.lanePos),pace:points.map(p=>p.pace),paved:points.map(p=>p.paved),off:points.map(p=>p.off),half:points.map(p=>p.half)};
}
/** Builds the closed round trip of a template for vehicles of one width. */
function buildRoute(graph:DriveGraph,template:Template,widthM:number,side:1|-1,heightAt:(x:number,z:number)=>number,seed:number,tramHalfM=0):TrafficRoute {
  const back=[...template.steps].reverse().map(step=>({edge:step.edge,forward:!step.forward})),turnTrim=(ending:Ending)=>ending.kind==='turn'?4.5:ending.kind==='tram'?2.5:0;
  const out=laneRun(graph,template.steps,widthM,side,turnTrim(template.start),turnTrim(template.end)),home=laneRun(graph,back,widthM,side,turnTrim(template.end),turnTrim(template.start));
  // A tram stops with its whole length on the track.
  const shorten=(run:LaneRun,start:number,end:number):LaneRun=>{const from=Math.min(start,Math.max(0,run.points.length-2)),to=Math.max(from+2,run.points.length-end);return {points:run.points.slice(from,to),nodes:run.nodes.filter(n=>n.index>=from&&n.index<to).map(n=>({...n,index:n.index-from})),crossings:run.crossings.filter(c=>c.index>=from&&c.index<to).map(c=>({...c,index:c.index-from}))};};
  const cut=Math.ceil(tramHalfM),a=shorten(out,template.start.kind==='tram'?cut:0,template.end.kind==='tram'?cut:0),b=shorten(home,template.end.kind==='tram'?cut:0,template.start.kind==='tram'?cut:0);
  const points:LanePoint[]=[],dwells:TrafficRoute['dwells'][number][]=[],gaps:TrafficRoute['gaps'][number][]=[],nodes:LaneRun['nodes']=[],crossings:LaneRun['crossings']=[];
  const pause=(ending:Ending,name:string)=>ending.dwellS*(.75+.5*hash(seed,`${template.id}:${name}`));
  const add=(run:LaneRun)=>{const base=points.length;points.push(...run.points);nodes.push(...run.nodes.map(n=>({...n,index:n.index+base})));crossings.push(...run.crossings.map(c=>({...c,index:c.index+base})));};
  const close=(ending:Ending,name:string,next:readonly LanePoint[]|null)=>{
    const last=points.length-1;
    if(ending.kind==='exit')gaps.push({index:last,seconds:pause(ending,name),kind:'exit'});
    else if(ending.kind==='tram'){dwells.push({index:last,seconds:pause(ending,name),at:'terminus'});gaps.push({index:last,seconds:3,kind:'swap'});}
    else{dwells.push({index:last,seconds:pause(ending,name),at:ending.at});if(next)points.push(...turningLoop(points,next));}
  };
  add(a);
  // Tram stops along the way, in both directions.
  const stopAt=(run:LaneRun,base:number,fraction:number)=>{const index=base+Math.round((run.points.length-1)*fraction);if(index>base+6&&index<base+run.points.length-7)dwells.push({index,seconds:9+5*hash(seed,`${template.id}:stop:${index}`),at:'stop'});};
  for(const fraction of template.stops??[])stopAt(a,0,fraction);
  close(template.end,'end',b.points);
  const homeBase=points.length;add(b);for(const fraction of template.stops??[])stopAt(b,homeBase,1-fraction);
  // The loop back to the first point is added last, so the route closes on itself.
  close(template.start,'start',points.slice(0,2));
  const cum=[0];for(let i=1;i<points.length;i++)cum.push(cum[i-1]!+Math.hypot(points[i]!.x-points[i-1]!.x,points[i]!.z-points[i-1]!.z));
  const gapAfter=new Set(gaps.map(gap=>gap.index)),closing=gapAfter.has(points.length-1)?1:Math.hypot(points[0]!.x-points.at(-1)!.x,points[0]!.z-points.at(-1)!.z);
  // A gap is not driven: it counts as one metre so that distances stay strictly increasing.
  for(const index of gapAfter)if(index+1<points.length){const jump=cum[index+1]!-cum[index]!-1;for(let i=index+1;i<points.length;i++)cum[i]=cum[i]!-jump;}
  const lengthM=cum.at(-1)!+closing,nextLane=new Array<number>(points.length).fill(-1);
  for(let i=points.length-2;i>=0;i--)nextLane[i]=gapAfter.has(i)?-1:points[i+1]!.lane!==points[i]!.lane?i+1:nextLane[i+1]!;
  const rank=(edge:number)=>graph.edges[edge]!.rank;
  const passages=nodes.filter(item=>graph.nodes[item.node]!.edges.length>=3).map(item=>{
    const from=graph.edges[item.from.edge]!,to=graph.edges[item.to.edge]!,others=graph.nodes[item.node]!.edges.filter(index=>index!==from.index&&index!==to.index),rest=Math.max(0,...others.map(rank)),low=Math.min(from.rank,to.rank);
    const s=cum[item.index]!,box=Math.min(JUNCTION_BOX_M,from.lengthM*.45,to.lengthM*.45);
    return {node:item.node,s,sIn:s-box,sOut:s+box,priority:low>rest||(low>=rest&&from.streetId===to.streetId),street:from.streetId,inLane:item.from.edge*2+(item.from.forward?0:1)};
  });
  return {id:template.id,kind:template.kind,...finish(points,heightAt),cum,lengthM,nextLane,dwells:dwells.sort((p,q)=>p.index-q.index),gaps:gaps.sort((p,q)=>p.index-q.index),passages,
    crossings:crossings.map(item=>({key:item.key,s:cum[item.index]!})),streets:[...new Set(template.steps.map(step=>graph.edges[step.edge]!.streetId))]};
}

const DRIVE:Readonly<Record<TrafficModel['speed'],{up:number;down:number}>>={walk:{up:.6,down:1},horse:{up:.8,down:1.2},motor:{up:1.2,down:1.8},tram:{up:.9,down:1.2}};
/** Position as a function of time for one model on one route. `padS` lengthens the first pause. */
export function timetable(route:TrafficRoute,model:TrafficModel,year:number,padS=0):Timetable {
  const n=route.cum.length,speed=route.pace.map((pace,i)=>paceOf(model,pace,year,route.paved[i]!)),stop=new Map(route.dwells.map(dwell=>[dwell.index,dwell.seconds])),gap=new Map(route.gaps.map(item=>[item.index,item]));
  // Slow down to look before joining or crossing a street with priority.
  for(const passage of route.passages)if(!passage.priority)for(let i=0;i<n;i++)if(route.cum[i]!>passage.sIn-3&&route.cum[i]!<passage.s)speed[i]=Math.min(speed[i]!,model.speed==='walk'?1.1:2.2);
  for(const index of stop.keys())speed[index]=0;
  // A tram that has changed track starts from rest.
  for(const item of route.gaps)if(item.kind==='swap')speed[(item.index+1)%n]=0;
  const {up,down}=DRIVE[model.speed],closed=!gap.has(n-1),step=(i:number,j:number)=>Math.max(.05,j>i?route.cum[j]!-route.cum[i]!:route.lengthM-route.cum[i]!);
  for(let pass=0;pass<2;pass++){
    for(let i=n-2+(closed?1:0);i>=0;i--){const j=(i+1)%n;if(gap.has(i))continue;speed[i]=Math.min(speed[i]!,Math.sqrt(speed[j]!**2+2*down*step(i,j)));}
    for(let i=0;i<n-1+(closed?1:0);i++){const j=(i+1)%n;if(gap.has(i))continue;speed[j]=Math.min(speed[j]!,Math.sqrt(speed[i]!**2+2*up*step(i,j)));}
  }
  const t:number[]=[0],s:number[]=[0],hidden:[number,number][]=[],dwell:[number,number][]=[],away=route.gaps.some(item=>item.kind==='exit');let now=0,padded=padS<=0;
  // Extra time is spent out of town where the route leaves it, otherwise at the first stop.
  const wait=(seconds:number,at:number,list:[number,number][])=>{const extra=padded||(away&&list!==hidden)?0:padS;if(extra)padded=true;list.push([now,now+seconds+extra]);now+=seconds+extra;t.push(now);s.push(at);};
  for(let i=0;i<n;i++){
    const at=route.cum[i]!;if(i>0){t.push(now);s.push(at);}
    if(stop.has(i))wait(stop.get(i)!,at,dwell);
    const leave=gap.get(i);
    if(leave){wait(leave.seconds,at,hidden);if(i+1<n){t.push(now);s.push(route.cum[i+1]!);}continue;}
    const j=(i+1)%n;if(j===0&&!closed)break;
    now+=step(i,j)/Math.max(.25,(speed[i]!+speed[j]!)/2);
  }
  t.push(now);s.push(route.lengthM);
  const out=hidden.reduce((sum,[from,to])=>sum+to-from,0);
  return {periodS:now,t,s,hidden,dwell,visibleS:now-out};
}

const lineDistance=(p:PathPoint,points:readonly PathPoint[])=>{let best=Infinity;for(let i=1;i<points.length;i++){const a=points[i-1]!,b=points[i]!,dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/l));best=Math.min(best,Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t));}return best;};
/** Rotation about the vertical that points a model (front along -z) along a direction. */
export const headingOf=(dx:number,dz:number)=>Math.atan2(-dx,-dz);

/** Plans the traffic of one town. */
export function planTownTraffic(input:TrafficTownInput):TownTrafficPlan {
  const {townId,seed,year}=input,side:1|-1=input.leftHand?-1:1,heightAt=input.heightAt??(()=>0),streets=trafficStreets(input);
  const full=buildDriveGraph(streets,input.rails,input.crossings),counts=TRAFFIC_COUNTS[input.phase],empty=(graph:DriveGraph,reason:string|null=null):TownTrafficPlan=>({townId,year,leftHand:input.leftHand,graph,streets:[],routes:[],trips:[],parked:[],tram:null,tramRefused:reason,models:[],usual:0,most:0,wideAtOnce:1});
  if(!full.nodes.length)return empty(full,input.tram?'no street a vehicle can use':null);
  // Only the streets joined to the town centre carry traffic.
  const centre=input.hub??streets.find(street=>street.role==='main')?.points[0]??full.nodes[0]!;let hubNode=0,near=Infinity;
  for(const node of full.nodes){const d=Math.hypot(node.x-centre.x,node.z-centre.z);if(d<near){near=d;hubNode=node.index;}}
  const live=reachable(full,hubNode),graph:DriveGraph={nodes:full.nodes.map(node=>live.has(node.index)?node:{...node,edges:[]}),edges:full.edges,cuts:full.cuts},used=(edge:DriveEdge)=>live.has(edge.a);
  const edgeOf=(node:number)=>graph.edges[graph.nodes[node]!.edges[0]!]!,ends=graph.nodes.filter(node=>node.edges.length===1);
  // Roads that lead out of town; a town without any is left along its main street.
  let exits=ends.filter(node=>!node.cut&&edgeOf(node.index).role==='track');if(!exits.length)exits=ends.filter(node=>!node.cut&&edgeOf(node.index).role==='main');
  const stations=ends.filter(node=>edgeOf(node.index).role==='station'),calls=ends.filter(node=>!exits.includes(node)&&!stations.includes(node)&&edgeOf(node.index).lengthM>=18);
  const order=<T extends {index:number}>(list:T[],salt:string)=>[...list].sort((a,b)=>hash(seed,`${townId}:${salt}:${a.index}`)-hash(seed,`${townId}:${salt}:${b.index}`)||a.index-b.index);
  const wideEdge=(edge:DriveEdge)=>edge.role!=='back'&&Math.min(...edge.carriage)>=3.3,templates:Template[]=[];
  const add=(id:string,kind:Template['kind'],from:number,to:number,start:Ending,end:Ending,weight:number)=>{
    if(from===to||templates.some(item=>item.id===id))return;const steps=driveRoute(graph,from,to);if(!steps||!steps.length)return;
    templates.push({id:`${townId}:${id}`,kind,steps,start,end,wideOk:steps.every(step=>wideEdge(graph.edges[step.edge]!)),weight});
  };
  const leave:Ending={kind:'exit',dwellS:40,at:'call'},station:Ending={kind:'turn',dwellS:32,at:'station'},call:Ending={kind:'turn',dwellS:input.phase===1?120:45,at:'call'};
  const gates=order(exits,'exit'),doors=order(calls,'call');
  for(let i=0;i<gates.length&&i<3;i++)for(let j=i+1;j<gates.length&&j<3;j++)add(`through:${gates[i]!.index}-${gates[j]!.index}`,'through',gates[i]!.index,gates[j]!.index,leave,leave,3);
  // Where no road leads out of town, vehicles come and go between its ends.
  const far=(from:number)=>{let best=-1,length=0;for(const node of ends){if(node.index===from)continue;const steps=driveRoute(graph,from,node.index);if(!steps)continue;const l=steps.reduce((sum,step)=>sum+graph.edges[step.edge]!.lengthM,0);if(l>length){length=l;best=node.index;}}return best;};
  stations.forEach((node,i)=>{
    const others=gates.length?gates.slice(0,2).map(gate=>gate.index):[far(node.index)].filter(index=>index>=0);
    others.forEach(other=>add(`station:${node.index}-${other}`,'station',other,node.index,gates.length?leave:call,station,i===0?2.5:1.5));
  });
  const callCount=[1,2,3,4][input.phase-1]!;
  doors.slice(0,callCount).forEach((node,i)=>{const from=gates.length?gates[i%gates.length]!.index:stations[0]?.index??far(node.index);if(from>=0)add(`call:${node.index}-${from}`,'delivery',from,node.index,gates.length?leave:call,call,1);});
  if(!templates.length&&ends.length>=2){const a=ends[0]!.index,b=far(a);if(b>=0)add(`call:${a}-${b}`,'delivery',a,b,call,call,1);}

  const routes:TrafficRoute[]=[],routeIndex=new Map<string,number>(),tables=new Map<string,Timetable>();
  const routeFor=(template:Template,wide:boolean,tramHalfM=0)=>{const key=`${template.id}:${wide?'wide':'narrow'}`;let index=routeIndex.get(key);if(index===undefined){index=routes.length;routes.push({...buildRoute(graph,template,wide?WIDE_LANE_M:NARROW_LANE_M,side,heightAt,seed,tramHalfM),id:key});routeIndex.set(key,index);}return index;};
  const tableFor=(route:number,model:TrafficModel,padS=0)=>{const key=`${route}:${model.id}:${padS.toFixed(1)}`;let table=tables.get(key);if(!table){table=timetable(routes[route]!,model,year,padS);tables.set(key,table);}return table;};
  const trips:TrafficTrip[]=[];

  // Buses and lorries cannot pass each other in most streets: one at a time, two in a town with a wide main street.
  const mainWidths=graph.edges.filter(edge=>used(edge)&&edge.role==='main').flatMap(edge=>edge.corridor).sort((a,b)=>a-b),wideAtOnce=mainWidths.length&&mainWidths[Math.floor(mainWidths.length*.3)]!>=6.2&&input.phase>=4?2:1;
  // Moving vehicles.
  const usual=counts.usual*input.density,most=Math.max(input.density>0?1:0,Math.round(counts.most*input.density)),mix=trafficMix(year,4,id=>hash(seed,`${townId}:mix:${id}`));
  const LIKES:Readonly<Record<Template['kind'],Partial<Record<TrafficKind,number>>>>={through:{handcart:.25},station:{carriage:2.5,bus:3,cart:.5,lorry:.5,handcart:.6},delivery:{cart:1.5,handcart:2,lorry:1.5,carriage:.6,bus:0},tram:{}};
  if(usual>0&&templates.length&&mix.length){
    // A hamlet is passed through; nobody calls there every few minutes.
    const offered=input.phase===1&&templates.some(item=>item.kind==='through')?templates.filter(item=>item.kind==='through'):templates;
    const given=new Map<string,number>(),share=new Map<string,number>(),picks:{template:Template;model:TrafficModel;route:number}[]=[];let expected=0,wide=0;
    for(let guard=0;guard<120&&expected<usual-.2;guard++){
      const template=[...offered].sort((a,b)=>(given.get(a.id)??0)/a.weight-(given.get(b.id)??0)/b.weight||a.id.localeCompare(b.id))[0]!;
      const options=mix.map(entry=>({model:entry.model,weight:entry.weight*(LIKES[template.kind][entry.model.kind]??1)})).filter(entry=>entry.weight>0&&(entry.model.widthM<WIDE_M||(template.wideOk&&template.start.kind==='exit'&&wide<1.3*wideAtOnce)));
      given.set(template.id,(given.get(template.id)??0)+1);if(!options.length){if(offered.every(item=>(given.get(item.id)??0)>30))break;continue;}
      const model=options.sort((a,b)=>(share.get(a.model.id)??0)/a.weight-(share.get(b.model.id)??0)/b.weight||b.weight-a.weight||a.model.id.localeCompare(b.model.id))[0]!.model;
      const route=routeFor(template,model.widthM>=WIDE_M),table=tableFor(route,model),seen=table.visibleS/table.periodS;
      share.set(model.id,(share.get(model.id)??0)+seen);expected+=seen;if(model.widthM>=WIDE_M)wide+=seen;picks.push({template,model,route});
    }
    // A hamlet sees a cart now and then: the one trip pauses longer.
    const stretch=expected>usual*1.2?expected/usual:1,perRoute=new Map<string,number>(),total=new Map<string,number>();
    for(const pick of picks){const key=`${pick.route}:${pick.model.id}`;total.set(key,(total.get(key)??0)+1);}
    for(const pick of picks){
      const key=`${pick.route}:${pick.model.id}`,k=perRoute.get(key)??0;perRoute.set(key,k+1);
      const base=tableFor(pick.route,pick.model),table=stretch>1?tableFor(pick.route,pick.model,base.periodS*(stretch-1)):base,id=`${routes[pick.route]!.id}:${pick.model.id}:${k}`;
      trips.push({id,route:pick.route,model:pick.model.id,colour:Math.floor(hash(seed,`${id}:paint`)*pick.model.colours.length),offsetS:table.periodS*((k+.15+.7*hash(seed,`${id}:time`))/total.get(key)!),table,tram:false});
    }
  }

  // Tram line: along the main street, from the station where the town has one.
  let tram:TramLine|null=null,tramRefused:string|null=null;
  if(input.tram){
    const mains=graph.edges.filter(edge=>used(edge)&&edge.role==='main');
    if(!mains.length)tramRefused='no main street';
    else{
      const onLine=(edge:DriveEdge)=>edge.role==='main'||edge.role==='station'||(edge.role==='lane'&&wideEdge(edge)),mainEnds=graph.nodes.filter(node=>node.edges.length>0&&node.edges.some(index=>graph.edges[index]!.role==='main')&&node.edges.filter(index=>graph.edges[index]!.role==='main').length===1);
      const lengthOf=(steps:Traversal[]|null)=>steps?steps.reduce((sum,step)=>sum+graph.edges[step.edge]!.lengthM,0):0;
      const starts=[...stations.filter(node=>edgeOf(node.index).carriage.every(width=>width>=2.6)).map(node=>node.index),...mainEnds.map(node=>node.index)];let best:{from:number;to:number;steps:Traversal[]}|null=null;
      for(const from of starts){
        for(const to of mainEnds){if(to.index===from)continue;const steps=driveRoute(graph,from,to.index,onLine);if(steps&&(!best||lengthOf(steps)>lengthOf(best.steps)))best={from,to:to.index,steps};}
        if(best&&stations.some(node=>node.index===from))break;
      }
      if(!best||lengthOf(best.steps)<TRAM_MIN_LINE_M)tramRefused=full.cuts.length?'the railway cuts the main street and there is no level crossing':'the main street is too short';
      else{
        const cars=tramModels(year),halfM=Math.max(...cars.map(car=>car.lengthM))/2+1.5,lineM=lengthOf(best.steps),stopCount=Math.max(0,Math.min(2,Math.round(lineM/130)-1)),terminus:Ending={kind:'tram',dwellS:18,at:'terminus'};
        const template:Template={id:`${townId}:tram`,kind:'tram',steps:best.steps,start:terminus,end:terminus,wideOk:true,weight:0,stops:Array.from({length:stopCount},(_,i)=>(i+1)/(stopCount+1))};
        const index=routeFor(template,true,halfM),route=routes[index]!,count=lineM>=320&&input.density>=1?2:1;
        for(let k=0;k<count;k++){const model=cars[Math.min(k,cars.length-1)]!,table=tableFor(index,model),id=`${route.id}:${model.id}:${k}`;trips.push({id,route:index,model:model.id,colour:Math.floor(hash(seed,`${townId}:tram:paint`)*model.colours.length),offsetS:table.periodS*(k/count+.07),table,tram:true});}
        // A track for each direction, where the cars drive: each on its own side of the street. They run the whole length of the line, past the point where the cars stop.
        const back=[...best.steps].reverse().map(step=>({edge:step.edge,forward:!step.forward})),lines=[laneRun(graph,best.steps,WIDE_LANE_M,side,1,1),laneRun(graph,back,WIDE_LANE_M,side,1,1)],pole=tramPole(year),own=new Set(route.streets);
        const others=input.paths.filter(path=>!path.id||!own.has(path.id)),free=(x:number,z:number)=>!input.obstacles.some(item=>Math.hypot(item.x-x,item.z-z)<item.radiusM*.85+.4)&&!others.some(path=>lineDistance({x,z},path.points)<path.width/2+.5);
        const poles:TrafficFixture[]=[],stops:TrafficFixture[]=[];
        lines.forEach((line,track)=>{
          const points=line.points,along=[0];for(let i=1;i<points.length;i++)along.push(along[i-1]!+Math.hypot(points[i]!.x-points[i-1]!.x,points[i]!.z-points[i-1]!.z));
          const place=(at:number,out:(point:LanePoint)=>number)=>{let i=1;while(i<points.length-1&&along[i]!<at)i++;const a=points[i-1]!,b=points[i]!,l=Math.hypot(b.x-a.x,b.z-a.z)||1,tx=(b.x-a.x)/l,tz=(b.z-a.z)/l,t=Math.max(0,Math.min(1,(at-along[i-1]!)/(along[i]!-along[i-1]!||1))),x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t,outM=out(b);return {x:x-tz*outM*side,z:z+tx*outM*side,tx,tz};};
          // The mast stands at the edge of the street on the outer side and reaches in over its own track.
          if(pole)for(let at=8+track*15;at<along.at(-1)!-4;at+=30)for(const shift of [0,5,-5,10,-10]){
            const spot=place(Math.max(2,Math.min(along.at(-1)!-2,at+shift)),point=>Math.min(pole.reachM,Math.max(1.7,point.half-point.off+.15)));if(!free(spot.x,spot.z))continue;
            poles.push({model:pole.id,x:spot.x,y:heightAt(spot.x,spot.z),z:spot.z,heading:headingOf(spot.tz*side,-spot.tx*side),colour:0});break;
          }
          // A sign at every stop, at the edge of the street beside the standing car.
          for(const dwell of route.dwells.filter(item=>track===0?item.index<route.x.length/2:item.index>=route.x.length/2)){
            const p={x:route.x[dwell.index]!,z:route.z[dwell.index]!},near=points.reduce((bestIndex,q,i)=>Math.hypot(q.x-p.x,q.z-p.z)<Math.hypot(points[bestIndex]!.x-p.x,points[bestIndex]!.z-p.z)?i:bestIndex,0);
            for(const shift of [3,0,6,-3]){const spot=place(Math.max(1,Math.min(along.at(-1)!-1,along[near]!+shift)),point=>Math.max(1.75,point.half-point.off-.3));if(!free(spot.x,spot.z))continue;stops.push({model:TRAM_FIXTURES.stop,x:spot.x,y:heightAt(spot.x,spot.z),z:spot.z,heading:headingOf(spot.tz*side,-spot.tx*side),colour:0});break;}
          }
        });
        tram={route:index,lengthM:lineM,tracks:lines.map(line=>line.points.map(p=>({x:p.x,y:heightAt(p.x,p.z),z:p.z}))),electric:pole!==null,poles,stops,streets:route.streets};
      }
    }
  }

  // Parked vehicles: beside the street to the station, and on the verge of the main street.
  const parked:TrafficFixture[]=[],standing=mix.filter(entry=>entry.model.kind!=='bus'),wanted=standing.length?[0,2,3,5][input.phase-1]!:0;
  const occupied=(x:number,z:number,radius:number)=>input.obstacles.some(item=>Math.hypot(item.x-x,item.z-z)<item.radiusM*.9+radius)||input.paths.some(path=>lineDistance({x,z},path.points)<path.width/2+radius-.35)||parked.some(item=>Math.hypot(item.x-x,item.z-z)<7)||(tram?.poles.some(item=>Math.hypot(item.x-x,item.z-z)<2.5)??false);
  const rows=[...streets.filter(street=>street.role==='station'),...streets.filter(street=>street.role==='main'),...streets.filter(street=>street.role==='lane')];
  for(const street of rows){
    const along=[0];for(let i=1;i<street.points.length;i++)along.push(along[i-1]!+Math.hypot(street.points[i]!.x-street.points[i-1]!.x,street.points[i]!.z-street.points[i-1]!.z));
    const spots:{x:number;z:number;heading:number;rank:number}[]=[];
    for(let i=1;i<street.points.length;i++){
      if(along[i]!<10||along[i]!>along.at(-1)!-6)continue;const a=street.points[i-1]!,b=street.points[i]!,l=Math.hypot(b.x-a.x,b.z-a.z)||1,tx=(b.x-a.x)/l,tz=(b.z-a.z)/l;
      for(const flank of [1,-1] as const){const out=(street.widths?.[i]??street.width)/2+1.25,x=b.x-tz*out*flank,z=b.z+tx*out*flank,forward=flank===side?1:-1;spots.push({x,z,heading:headingOf(tx*forward,tz*forward),rank:hash(seed,`${street.id}:park:${i}:${flank}`)});}
    }
    for(const spot of spots.sort((a,b)=>a.rank-b.rank)){
      if(parked.length>=wanted)break;if(occupied(spot.x,spot.z,1.5))continue;
      const pick=standing[Math.floor(hash(seed,`${townId}:parked:${parked.length}`)*standing.length)]!.model,dx=-Math.sin(spot.heading),dz=-Math.cos(spot.heading),half=pick.lengthM/2-.6;
      if(occupied(spot.x+dx*half,spot.z+dz*half,1.2)||occupied(spot.x-dx*half,spot.z-dz*half,1.2))continue;
      parked.push({model:pick.id,x:spot.x,y:heightAt(spot.x,spot.z),z:spot.z,heading:spot.heading,colour:Math.floor(hash(seed,`${townId}:parked:${parked.length}:paint`)*pick.colours.length)});
      if(street.role!=='main'&&parked.filter(item=>lineDistance(item,street.points)<street.width/2+2).length>=2)break;
    }
    if(parked.length>=wanted)break;
  }
  const models=[...new Set([...trips.map(trip=>trip.model),...parked.map(item=>item.model),...(tram?[TRAM_FIXTURES.track,...tram.poles.map(item=>item.model),...tram.stops.map(item=>item.model)]:[])])].sort();
mainWidths.length&&mainWidths[Math.floor(mainWidths.length*.3)]!>=6.2
  return {townId,year,leftHand:input.leftHand,graph,streets:[...new Set(routes.flatMap(route=>route.streets))].sort(),routes,trips,parked,tram,tramRefused,models,usual,most,wideAtOnce};
}
