/** Where the vehicles of one town are.
 *
 * Every trip has a timetable: its place on the route as a function of time and a fixed
 * offset. A vehicle that nothing holds up is exactly there, so a town can be left and found
 * again, or planned anew, without anything jumping. Three things can hold a vehicle up: a
 * closed level crossing, a junction it has to give way at, and a slower vehicle ahead. It
 * then runs behind its timetable. The delay is the only thing that is remembered; it is made
 * up while the vehicle is out of town or waits at a stop, so it never grows.
 * Pure: no rendering, no game state. The caller says which crossings are closed. */
import {trafficModel,type TrafficModel} from './traffic-catalogue.js';
import {CROSSING_STOP_M,type Timetable,type TownTrafficPlan,type TrafficPassage,type TrafficRoute,type TrafficTrip} from './traffic-plan.js';

export type TrafficWait='crossing'|'junction'|'traffic';
export interface SimVehicle {
  readonly index:number;readonly trip:TrafficTrip;readonly route:TrafficRoute;readonly model:TrafficModel;
  /** Own time on the timetable, seconds; behind the clock by the delay. */
  tau:number;
  /** Distance on the route, and all metres driven (for wheels and legs). */
  s:number;odoM:number;
  visible:boolean;
  /** 0..1, for fading in and out where a road leaves town. */
  fade:number;
  x:number;y:number;z:number;heading:number;pitch:number;
  /** Place on its own line, before it pulls aside for oncoming traffic by `shiftM`. */
  cx:number;cz:number;shiftM:number;wantM:number;
  /** Angle between the two halves of an articulated tram. */
  bend:number;
  speed:number;waiting:TrafficWait|null;
  /** Seconds it has stood because of a junction. */
  stoodS:number;pushUntil:number;
  /** Left out for now, because the street was full where it should have been. */
  held:boolean;
  sample:number;lane:number;lanePos:number;key:number;
}
const EXIT_FADE_M=14,SWAP_FADE_S=1.2,LOOK_M=45,GAP_M=1.6,WIDE_M=1.95;
const wrap=(value:number,period:number)=>((value%period)+period)%period;
const BRAKE:Readonly<Record<TrafficModel['speed'],{up:number;down:number}>>={walk:{up:.6,down:1},horse:{up:.8,down:1.2},motor:{up:1.2,down:1.8},tram:{up:.9,down:1.2}};

/** Distance on the route at a time of the timetable. `hint` is the key found last time. */
export function tableDistance(table:Timetable,time:number,hint=0):{s:number;key:number} {
  const tm=wrap(time,table.periodS),t=table.t;let lo=hint<t.length-1&&t[hint]!<=tm?hint:0;
  if(t[lo+1]!==undefined&&t[lo+1]!<=tm){let hi=t.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(t[mid]!<=tm)lo=mid;else hi=mid;}}
  // Of several keys at the same time the last one counts: the vehicle has jumped.
  while(lo<t.length-2&&t[lo+1]!<=tm)lo++;
  const span=t[lo+1]!-t[lo]!,f=span>0?(tm-t[lo]!)/span:0;return {s:table.s[lo]!+(table.s[lo+1]!-table.s[lo]!)*f,key:lo};
}
const within=(list:readonly [number,number][],tm:number):[number,number]|null=>{for(const item of list)if(tm>=item[0]&&tm<item[1])return item;return null;};

/** Point of a route at a distance, kept inside the stretch between two gaps. Returns the index of the point before it. */
function locate(route:TrafficRoute,s:number,out:{x:number;y:number;z:number}):number {
  const cum=route.cum,n=cum.length,last=cum[n-1]!;
  if(s>=last){
    // The stretch that closes a loop; a route that ends in a gap stays at its last point.
    const closed=!route.gaps.some(gap=>gap.index===n-1),f=closed?Math.min(1,(s-last)/Math.max(.01,route.lengthM-last)):0;
    out.x=route.x[n-1]!+(route.x[0]!-route.x[n-1]!)*f;out.y=route.y[n-1]!+(route.y[0]!-route.y[n-1]!)*f;out.z=route.z[n-1]!+(route.z[0]!-route.z[n-1]!)*f;return n-1;
  }
  let lo=0,hi=n-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(cum[mid]!<=s)lo=mid;else hi=mid;}
  const f=Math.max(0,Math.min(1,(s-cum[lo]!)/(cum[lo+1]!-cum[lo]!||1)));
  out.x=route.x[lo]!+(route.x[lo+1]!-route.x[lo]!)*f;out.y=route.y[lo]!+(route.y[lo+1]!-route.y[lo]!)*f;out.z=route.z[lo]!+(route.z[lo+1]!-route.z[lo]!)*f;return lo;
}
/** First and last distance of the unbroken stretch around a point. */
function stretch(route:TrafficRoute,index:number):[number,number] {
  let from=0,to=route.gaps.length?route.cum.at(-1)!:Infinity;
  for(const gap of route.gaps){if(gap.index<index)from=route.cum[gap.index+1]??from;else{to=route.cum[gap.index]!;break;}}
  return [from,to];
}

export interface TrafficCounts {vehicles:number;active:number;moving:number;waitingAtCrossings:number;waitingAtJunctions:number;waitingInTraffic:number;held:number;trams:number;byModel:Record<string,number>}

export class TrafficSim {
  readonly vehicles:SimVehicle[];
  timeS=Number.NaN;
  private readonly front={x:0,y:0,z:0};private readonly rear={x:0,y:0,z:0};
  /** Narrowest width between the houses of every stretch. */
  private readonly edgeRoom:number[];
  constructor(readonly plan:TownTrafficPlan){
    this.edgeRoom=plan.graph.edges.map(edge=>[...edge.corridor].sort((a,b)=>a-b)[Math.floor(edge.corridor.length*.2)]!+.6);
    this.vehicles=plan.trips.map((trip,index)=>({index,trip,route:plan.routes[trip.route]!,model:trafficModel(trip.model),tau:0,s:0,odoM:0,visible:false,fade:0,x:0,y:0,z:0,cx:0,cz:0,shiftM:0,wantM:0,heading:0,pitch:0,bend:0,speed:0,waiting:null,stoodS:0,pushUntil:-1,held:false,sample:0,lane:-1,lanePos:0,key:0}));
  }

  /** Puts every vehicle where its timetable says. Where two would stand in each other, the later one starts a little behind its time or stays out. */
  reset(timeS:number,keep?:ReadonlyMap<string,{delayS:number;odoM:number}>):void {
    this.timeS=timeS;let shown=0,wide=0;for(const v of this.vehicles)v.visible=false;
    for(const v of this.vehicles){
      const table=v.trip.table,nominal=timeS+v.trip.offsetS,kept=keep?.get(v.trip.id);v.held=false;v.waiting=null;v.speed=30;v.stoodS=0;v.pushUntil=-1;
      for(let attempt=0;;attempt++){
        v.tau=nominal-(kept?kept.delayS:0)-attempt*3;this.seat(v);
        if(!v.visible||!this.blockedSpot(v,true))break;
        if(attempt>=30){v.held=true;v.visible=false;break;}
      }
      v.odoM=kept?.odoM??Math.floor(v.tau/table.periodS)*v.route.lengthM+v.s;
      if(v.visible&&!v.trip.tram){const big=v.model.widthM>=WIDE_M;if(shown>=this.plan.most||(big&&wide>=this.plan.wideAtOnce)){v.held=true;v.visible=false;}else{shown++;if(big)wide++;}}
    }
    this.pullAside(Infinity);
  }
  /** Delay and distance driven of every vehicle, to carry over into a new plan. */
  memory():Map<string,{delayS:number;odoM:number}> {return new Map(this.vehicles.map(v=>[v.trip.id,{delayS:Math.max(0,Math.min(v.trip.table.periodS,this.timeS+v.trip.offsetS-v.tau)),odoM:v.odoM}]));}

  /** Advances to a time. `closed` holds the keys of the level crossings a train is near. */
  step(timeS:number,closed:ReadonlySet<string>):void {
    if(Number.isNaN(this.timeS)||timeS<this.timeS||timeS-this.timeS>8){this.reset(timeS);return;}
    let left=timeS-this.timeS;
    while(left>1e-6){const dt=Math.min(.2,left);left-=dt;this.advance(this.timeS+dt,dt,closed);}
  }

  private advance(timeS:number,dt:number,closed:ReadonlySet<string>):void {
    this.timeS=timeS;
    for(const v of this.vehicles){
      const table=v.trip.table,period=table.periodS,nominal=timeS+v.trip.offsetS;
      if(v.tau>nominal)v.tau=nominal;
      if(nominal-v.tau>period)v.tau+=Math.floor((nominal-v.tau)/period)*period;
      const delay=nominal-v.tau,tm=wrap(v.tau,period),out=within(table.hidden,tm);
      if(out){
        // Out of sight: the delay is made up here. It comes back in when the street is free.
        let step=Math.min(out[1]-tm,Math.max(dt,delay));
        if(tm+step>=out[1]-1e-6){v.held=false;const next=this.peek(v,v.tau+step+.02);if(this.mayEnter(v,next))step=out[1]-tm+1e-4;else step=Math.max(0,out[1]-tm-.05);}
        v.tau+=step;this.seat(v);v.speed=30;v.waiting=null;v.stoodS=0;continue;
      }
      if(v.held){v.tau=nominal;this.seat(v);v.visible=false;if(within(table.dwell,wrap(v.tau,period))&&!this.blockedSpot(v)){v.held=false;v.visible=true;}continue;}
      // `delay` counts this step as well; `late` is what the vehicle was behind before it.
      const late=Math.max(0,delay-dt),standing=within(table.dwell,tm),rate=standing?(late>.5?4:1):late>.02?1.2:1,step=Math.min(dt*rate,dt+late),want=wrap(tableDistance(table,v.tau+step,v.key).s-v.s,v.route.lengthM);
      let part=1;
      if(want>1e-5&&want<v.route.lengthM/2){
        const free=this.freeDistance(v,closed,timeS),limits=BRAKE[v.model.speed],allowed=Math.max(0,Math.min(want,free,Math.sqrt(2*limits.down*Math.max(0,free))*dt,(v.speed+(limits.up*1.5+.3)*dt)*dt+.002));
        if(allowed<want){
          // The timetable is not linear over a step: find the time that gives the allowed distance.
          let lo=0,hi=1;for(let i=0;i<7;i++){const mid=(lo+hi)/2;if(wrap(tableDistance(table,v.tau+step*mid,v.key).s-v.s,v.route.lengthM)<=allowed)lo=mid;else hi=mid;}part=lo;
        }else v.waiting=null;
      }else v.waiting=null;
      const before=v.s;v.tau+=step*part;this.seat(v);
      const moved=wrap(v.s-before,v.route.lengthM),driven=moved<v.route.lengthM/2?moved:0;v.odoM+=driven;v.speed=driven/dt;
      if(v.waiting==='junction'&&v.speed<.2)v.stoodS+=dt;else v.stoodS=0;
      // Nobody waits for ever at a junction: after a while it edges through.
      if(v.stoodS>35){v.pushUntil=timeS+6;v.stoodS=0;}
    }
    this.pullAside(dt);
  }

  /** Place, direction and visibility of a vehicle from its own time. */
  private seat(v:SimVehicle):void {
    const table=v.trip.table,route=v.route,tm=wrap(v.tau,table.periodS),found=tableDistance(table,v.tau,v.key);v.key=found.key;v.s=Math.min(found.s,route.lengthM-1e-4);
    const out=within(table.hidden,tm);v.visible=!out&&!v.held;
    const index=locate(route,v.s,this.front);v.sample=index;v.lane=route.lane[index]!;v.lanePos=route.lanePos[index]!+(v.s-route.cum[index]!);
    if(!v.visible){v.fade=0;v.x=v.cx=this.front.x;v.y=this.front.y;v.z=v.cz=this.front.z;v.shiftM=0;return;}
    // The vehicle rests on two points of the street: about its axles.
    const [from,to]=stretch(route,index),loop=to===Infinity,axle=Math.min(v.model.lengthM*.32,3.2),place=(s:number,target:{x:number;y:number;z:number})=>{locate(route,loop?wrap(s,route.lengthM):Math.max(from,Math.min(to,s)),target);};
    const span=v.model.lengthM>16?v.model.lengthM*.27:axle;place(v.s+span,this.front);place(v.s-span,this.rear);
    let dx=this.front.x-this.rear.x,dz=this.front.z-this.rear.z,flat=Math.hypot(dx,dz);
    if(flat<.05){const a=Math.max(0,index-1),b=Math.min(route.x.length-1,index+1);dx=route.x[b]!-route.x[a]!;dz=route.z[b]!-route.z[a]!;flat=Math.hypot(dx,dz)||1;v.pitch=0;}else v.pitch=Math.atan2(this.front.y-this.rear.y,flat);
    v.x=(this.front.x+this.rear.x)/2;v.y=(this.front.y+this.rear.y)/2;v.z=(this.front.z+this.rear.z)/2;v.heading=Math.atan2(-dx,-dz);v.bend=0;
    if(v.model.lengthM>16){
      // Two halves about the joint: each follows its own piece of the curve.
      const joint={x:0,y:0,z:0};place(v.s,joint);const ahead=Math.atan2(-(this.front.x-joint.x),-(this.front.z-joint.z)),behind=Math.atan2(-(joint.x-this.rear.x),-(joint.z-this.rear.z));
      let bend=ahead-behind;while(bend>Math.PI)bend-=2*Math.PI;while(bend<-Math.PI)bend+=2*Math.PI;v.bend=bend;v.heading=behind+bend/2;v.x=joint.x;v.y=joint.y;v.z=joint.z;
    }
    let fade=1;
    for(const gap of route.gaps){
      if(gap.kind==='exit'){const leaving=route.cum[gap.index]!-v.s,next=gap.index+1<route.cum.length?route.cum[gap.index+1]!:0,arriving=v.s-next;if(leaving>=0)fade=Math.min(fade,leaving/EXIT_FADE_M);if(arriving>=0)fade=Math.min(fade,arriving/EXIT_FADE_M);}
    }
    for(const [start,end] of table.hidden){const a=wrap(start-tm,table.periodS),b=wrap(tm-end,table.periodS);if(route.kind==='tram')fade=Math.min(fade,a/SWAP_FADE_S,b/SWAP_FADE_S);}
    v.fade=Math.max(0,Math.min(1,fade));v.cx=v.x;v.cz=v.z;this.shifted(v);
  }
  private shifted(v:SimVehicle):void {const side=this.plan.leftHand?-1:1;v.x=v.cx+Math.cos(v.heading)*v.shiftM*side;v.z=v.cz-Math.sin(v.heading)*v.shiftM*side;}
  /** Where a street is too narrow for two lanes, vehicles that meet pull over towards the houses,
   * each as far as it has to and has room for. A tram keeps to its rails. */
  private pullAside(dt:number):void {
    const list=this.vehicles.filter(v=>v.visible),edges=this.plan.graph.edges;for(const v of list)v.wantM=0;
    for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
      const a=list[i]!,b=list[j]!;if((a.lane^b.lane)!==1)continue;
      const gap=edges[a.lane>>1]!.lengthM-a.lanePos-b.lanePos,reach=(a.model.lengthM+b.model.lengthM)/2;if(gap>reach+16||gap<-reach-1.5)continue;
      const offA=a.route.off[a.sample]!,offB=b.route.off[b.sample]!,need=(a.model.widthM+b.model.widthM)/2+.3-offA-offB;if(need<=0)continue;
      const roomA=a.trip.tram?0:Math.max(0,a.route.half[a.sample]!+.3-a.model.widthM/2-offA),roomB=b.trip.tram?0:Math.max(0,b.route.half[b.sample]!+.3-b.model.widthM/2-offB);
      let moveA=Math.min(need/2,roomA);const moveB=Math.min(need-moveA,roomB);moveA=Math.min(need-moveB,roomA);
      a.wantM=Math.max(a.wantM,moveA);b.wantM=Math.max(b.wantM,moveB);
    }
    for(const v of list){const step=.9*dt;v.shiftM+=Math.max(-step,Math.min(step,v.wantM-v.shiftM));this.shifted(v);}
  }
  /** Where a vehicle would be at a time, without moving it. */
  private peek(v:SimVehicle,time:number):{x:number;z:number} {const point={x:0,y:0,z:0};locate(v.route,Math.min(tableDistance(v.trip.table,time).s,v.route.lengthM-1e-4),point);return point;}
  private mayEnter(v:SimVehicle,at:{x:number;z:number}):boolean {
    let shown=0,wide=0;const lane=this.entryLane(v,at);
    for(const other of this.vehicles){
      if(other===v||!other.visible)continue;if(!other.trip.tram){shown++;if(other.model.widthM>=WIDE_M)wide++;}
      // Nobody drives in along a road that is too narrow to pass the vehicle driving out on it.
      if(lane>=0&&other.lane===(lane^1)&&v.model.widthM+other.model.widthM+.3>this.edgeRoom[lane>>1]!)return false;
      if(Math.hypot(other.x-at.x,other.z-at.z)<(other.model.lengthM+v.model.lengthM)/2+4&&this.sameWay(v,other,at))return false;
    }
    return v.trip.tram||(shown<this.plan.most&&(v.model.widthM<WIDE_M||wide<this.plan.wideAtOnce));
  }
  /** Directed stretch on which a vehicle comes back into sight near a point. */
  private entryLane(v:SimVehicle,at:{x:number;z:number}):number {
    const route=v.route;let best=-1,gap=Infinity;for(const g of route.gaps){const i=(g.index+1)%route.x.length,d=Math.hypot(route.x[i]!-at.x,route.z[i]!-at.z);if(d<gap){gap=d;best=i;}}
    return best<0?-1:route.lane[best]!;
  }
  /** True when the other vehicle is on the stretch `v` is about to use, in the same direction. */
  private sameWay(v:SimVehicle,other:SimVehicle,at:{x:number;z:number}):boolean {const lane=this.entryLane(v,at);return lane<0||lane===other.lane;}
  /** True when a visible vehicle stands where this one is. */
  private blockedSpot(v:SimVehicle,earlierOnly=false):boolean {
    for(const other of this.vehicles){
      if(other===v||!other.visible||(earlierOnly&&other.index>v.index))continue;
      const reach=(other.model.lengthM+v.model.lengthM)/2+GAP_M;
      if(Math.hypot(other.x-v.x,other.z-v.z)>reach+2)continue;
      const ahead=this.gapAhead(v,other),behind=this.gapAhead(other,v);
      if((ahead>=0&&ahead<reach)||(behind>=0&&behind<reach)||Math.hypot(other.x-v.x,other.z-v.z)<1.6)return true;
    }
    return false;
  }

  /** Distance from `v` to `other` along the street when `other` is ahead on the way of `v`; otherwise -1. */
  gapAhead(v:SimVehicle,other:SimVehicle):number {
    if(other.lane===v.lane){const d=other.lanePos-v.lanePos;return d>0||(d===0&&other.index<v.index)?d:-1;}
    const route=v.route;let next=route.nextLane[v.sample]!,guard=0;
    while(next>=0&&guard++<3){
      const run=route.cum[next]!-v.s;if(run>LOOK_M)return -1;
      // A long vehicle whose front is already past the point where `v` joins is ahead as well.
      if(route.lane[next]===other.lane){const d=run+other.lanePos-route.lanePos[next]!;return d>-other.model.lengthM/2?Math.max(d,.01):-1;}
      next=route.nextLane[next]!;
    }
    return -1;
  }
  /** Position of a vehicle relative to a junction on its route: front and rear, metres past the centre. */
  private about(v:SimVehicle,passage:TrafficPassage):{front:number;rear:number} {
    let r=wrap(v.s-passage.s,v.route.lengthM);if(r>v.route.lengthM/2)r-=v.route.lengthM;return {front:r+v.model.lengthM/2,rear:r-v.model.lengthM/2};
  }

  /** Metres the vehicle may still drive before it has to stand, and why. */
  private freeDistance(v:SimVehicle,closed:ReadonlySet<string>,timeS:number):number {
    let free=Infinity,reason:TrafficWait|null=null;const half=v.model.lengthM/2,route=v.route;
    for(const other of this.vehicles){
      if(other===v||!other.visible)continue;const gap=this.gapAhead(v,other);if(gap<0)continue;
      const room=gap-half-other.model.lengthM/2-GAP_M;if(room<free){free=room;reason='traffic';}
    }
    for(const crossing of route.crossings){
      const ahead=wrap(crossing.s-v.s,route.lengthM);if(ahead>70)continue;
      const line=ahead-CROSSING_STOP_M-half;if(line<-.6)continue;
      // Closed, or no room beyond the rails: wait in front of them. Whoever is past the line clears the crossing.
      if(closed.has(crossing.key)){if(line<free){free=line;reason='crossing';}}
      else if(free<ahead+CROSSING_STOP_M+half+1&&line<free){free=line;reason='traffic';}
    }
    if(timeS>=v.pushUntil)for(const passage of route.passages){
      const mine=this.about(v,passage),box=passage.s-passage.sIn,line=-box-mine.front;if(line<-.5||line>30||line>=free)continue;
      // Nobody drives into a junction it cannot leave again.
      if(free<line+2*box+2*half+.5){free=line;reason='traffic';continue;}
      let blocked=false;
      for(const other of this.vehicles){
        if(other===v||!other.visible||blocked)continue;
        for(const theirs of other.route.passages){
          if(theirs.node!==passage.node||theirs.inLane===passage.inLane)continue;
          if(passage.priority&&theirs.priority&&passage.street===theirs.street)continue;
          const them=this.about(other,theirs),reach=theirs.s-theirs.sIn,inside=them.front>-reach+.5&&them.rear<reach;
          if(inside){blocked=true;break;}
          const far=-reach-them.front;if(far<-.5||far>30)continue;
          // Give way to the street with priority; between equals the one that is nearer goes first.
          const coming=other.waiting!=='crossing'&&(other.speed>.3||far<3);
          if(theirs.priority&&!passage.priority){if(coming&&far<Math.max(9,other.speed*3.5)){blocked=true;break;}}
          else if(theirs.priority===passage.priority&&line<9&&far<9&&(far<line-.01||(Math.abs(far-line)<=.01&&other.index<v.index))){blocked=true;break;}
        }
      }
      if(blocked){free=line;reason='junction';}
    }
    v.waiting=free<.6?reason:null;
    return Math.max(0,free);
  }

  /** Smallest distance between two vehicles behind each other on the same directed stretch, bumper to bumper. */
  minHeadwayM():number {
    let least=Infinity;
    for(const v of this.vehicles)if(v.visible)for(const other of this.vehicles){if(other===v||!other.visible||other.lane!==v.lane||other.lanePos<=v.lanePos)continue;least=Math.min(least,other.lanePos-v.lanePos-(v.model.lengthM+other.model.lengthM)/2);}
    return least;
  }
  /** Smallest free space between the bodies of any two vehicles; negative when two overlap. */
  minClearanceM():{clearanceM:number;pair:[string,string]|null} {
    let least=Infinity,pair:[string,string]|null=null;const list=this.vehicles.filter(v=>v.visible);
    const ends=(v:SimVehicle)=>{const reach=Math.max(0,(v.model.lengthM-v.model.widthM)/2),dx=-Math.sin(v.heading)*reach,dz=-Math.cos(v.heading)*reach;return [v.x-dx,v.z-dz,v.x+dx,v.z+dz] as const;};
    const toSegment=(px:number,pz:number,ax:number,az:number,bx:number,bz:number)=>{const dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((px-ax)*dx+(pz-az)*dz)/l)):0;return Math.hypot(px-ax-dx*t,pz-az-dz*t);};
    for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
      const a=list[i]!,b=list[j]!;if(Math.hypot(a.x-b.x,a.z-b.z)>(a.model.lengthM+b.model.lengthM)/2+1)continue;
      const p=ends(a),q=ends(b);let gap=Math.min(toSegment(p[0],p[1],q[0],q[1],q[2],q[3]),toSegment(p[2],p[3],q[0],q[1],q[2],q[3]),toSegment(q[0],q[1],p[0],p[1],p[2],p[3]),toSegment(q[2],q[3],p[0],p[1],p[2],p[3]));
      // Two spines that cross each other touch.
      const d=(p[2]-p[0])*(q[3]-q[1])-(p[3]-p[1])*(q[2]-q[0]);if(Math.abs(d)>1e-9){const t=((q[0]-p[0])*(q[3]-q[1])-(q[1]-p[1])*(q[2]-q[0]))/d,u=((q[0]-p[0])*(p[3]-p[1])-(q[1]-p[1])*(p[2]-p[0]))/d;if(t>=0&&t<=1&&u>=0&&u<=1)gap=0;}
      const clear=gap-(a.model.widthM+b.model.widthM)/2;if(clear<least){least=clear;pair=[a.trip.id,b.trip.id];}
    }
    return {clearanceM:least,pair};
  }
  counts():TrafficCounts {
    const counts:TrafficCounts={vehicles:this.vehicles.length,active:0,moving:0,waitingAtCrossings:0,waitingAtJunctions:0,waitingInTraffic:0,held:0,trams:0,byModel:{}};
    for(const v of this.vehicles){
      if(v.held)counts.held++;if(!v.visible)continue;counts.active++;counts.byModel[v.model.id]=(counts.byModel[v.model.id]??0)+1;if(v.trip.tram)counts.trams++;
      if(v.speed>.05)counts.moving++;if(v.waiting==='crossing')counts.waitingAtCrossings++;else if(v.waiting==='junction')counts.waitingAtJunctions++;else if(v.waiting==='traffic')counts.waitingInTraffic++;
    }
    return counts;
  }
}
