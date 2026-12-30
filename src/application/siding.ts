/** Private sidings (Anschlussgleise): where the loading track of a works lies, the branch the game
 * plans to it from the player's network, its price, and the command that builds both in one step.
 * The loading point is a station of its own kind (see `works-siding` in domain/model.ts). */
import type {CommandHandler,CommandHandlers} from './commands.js';
import type {GameCommand,RailAnchor} from './ports.js';
import {buildAlignment,quoteAlignment} from './construction.js';
import {ENGINEERING_RULES_VERSION} from '../content/engineering-rules.js';
import {campaignContentRegistry} from '../content/registry.js';
import {SIDING_RULES,WORKS_SIDING_CLASS,sidingSpec} from '../content/sidings.js';
import {FREIGHT_PER_STOP} from '../content/station-modules.js';
import {trackClasses} from '../content/track-classes.js';
import {allocateId,type CargoKind,type CubicCurve,type GameState,type Id,type Industry,type Money,type Vec3} from '../domain/model.js';
import {certifyCurve,derivative,tangentCompatible} from '../rail/constraints.js';
import {solveHorizontalAlignment} from '../rail/alignment-solver.js';
import {solveVerticalProfile} from '../rail/vertical-profile.js';
import {compileCurve,pointAt} from '../rail/geometry.js';
import {RailNetwork,compileGraph} from '../rail/graph.js';
import {straightCurve,sidingStation} from '../rail/station-layout.js';
import {chainDistance,chainPoint,lineChain,nearestLinePoint,planBranch,type BranchPlan,type Geometry,type TurnoutRefusal} from '../rail/turnout.js';
import {townPlotPlan} from '../rendering/town/plots.js';
import {worksSiteFor,worksVariant,variantHalf,type WorksRegion} from '../rendering/works/works-catalogue.js';
import {planWorks} from '../rendering/works/works-placement.js';
import {currentYear} from '../simulation/calendar.js';
import {industryCoverage,townCoverage} from '../simulation/coverage.js';
import {industryDefinition} from '../content/industries.js';
import {townPlan} from '../content/town-growth.js';
import type {GridTerrain,Terrain} from '../world/terrain.js';
import {benchSeat} from '../world/works-ground.js';
import {turned} from '../world/works-siting.js';

/** Why a siding cannot be offered. The interface turns each into one sentence (`siding.refusal.*`). */
export type SidingRefusal=TurnoutRefusal|'not-heavy'|'connected'|'no-site'|'no-track'|'no-route'|'steep'|'guided';
export interface SidingSeat {x:number;z:number;yaw:number}
/** A place for the loading track of a works: a straight from `a` to `b` along its rail side, or behind it. */
export interface SidingTrack {a:Vec3;b:Vec3;side:'front'|'back'}
export interface SidingSite {industryId:Id<'industry'>;seat:SidingSeat;/** The front first; at least one. */tracks:SidingTrack[];/** Half size of the main building, for the interface. */halfM:readonly [number,number]}
export interface SidingProposal {
  ok:true;industryId:Id<'industry'>;seat:SidingSeat;
  /** Turnout pieces, branch and loading track, from the network to the buffer stop. */
  curves:CubicCurve[];from:RailAnchor;
  lengthM:number;loadingLengthM:number;turnouts:number;turnoutCost:Money;trackCost:Money;cost:Money;
  limitPerStop:number;
  /** Stations a train can run to from the loading point without turning on the line, nearest first. */
  reaches:Id<'station'>[];
}
export type SidingResult=SidingProposal|{ok:false;reason:SidingRefusal};

type View=Pick<GameState,'campaignId'|'campaignVersion'|'world'|'industries'|'towns'|'railway'|'stations'|'operations'|'tick'|'startingYear'|'daysPerYear'>;
export const worksRegion=(state:Pick<GameState,'campaignId'|'campaignVersion'|'world'>):WorksRegion|null=>{
  const scenery=campaignContentRegistry.resolve(state).presentation.proceduralScenery;return scenery==='norway-fallback'?'norway':scenery==='rhine'||scenery==='tyne'?scenery:null;
};
/** True for a works that may get a private siding. A sawmill counts from level 2 in the design; levels are
 * not simulated yet, so every sawmill counts. */
export const sidingEligible=(industry:Pick<Industry,'definitionId'>):boolean=>sidingSpec(industry.definitionId)!==undefined;

const obstaclesOf=(state:View,terrain:GridTerrain)=>{
  const plan=townPlotPlan(terrain,state as GameState);
  return [...plan.towns.flatMap(town=>town.slots.map(slot=>({x:slot.x,z:slot.z,radiusM:Math.max(slot.footprintRadiusM,10.5)}))),...plan.fixtures.filter(fixture=>fixture.townId!==null).map(fixture=>({x:fixture.x,z:fixture.z,radiusM:fixture.footprintRadiusM*fixture.scale}))];
};

/** Where the works stands and where its loading track lies. A works on a graded bench stands where the bench was
 * made; any other is seated by the placement rules of the works, which need no model for this. */
export function sidingSite(state:View,terrain:Terrain,industryId:Id<'industry'>):SidingSite|{reason:SidingRefusal} {
  const industry=state.industries.find(item=>item.id===industryId),spec=industry&&sidingSpec(industry.definitionId);if(!industry||!spec)return {reason:'not-heavy'};
  const region=worksRegion(state),year=currentYear(state),site=worksSiteFor(industry.definitionId,region,year),group=site?.groups.find(item=>item.ground==='land');if(!site||!group)return {reason:'no-site'};
  const ground=terrain as GridTerrain,built=sidingStation(state,industryId);
  let seat:SidingSeat|null=built&&built.layout.kind==='works-siding'?built.layout.seat:null,half=variantHalf(group,worksVariant(group.main,year,2));
  if(!seat) {
    const bench=state.operations.terrain.operations.find(operation=>operation.kind==='works-bench'&&operation.industryId===industryId&&operation.part===0);
    if(bench&&bench.kind==='works-bench'){const at=benchSeat(bench);seat={x:at.x,z:at.z,yaw:at.yaw};}
    else {
      // The placement of the works with empty models: buildings are seated, piles and men are ignored.
      const plan=planWorks({terrain:ground,state:{...state,industries:[industry]},region,year,level:()=>1,anchors:()=>({}),obstacles:obstaclesOf(state,ground)}),found=plan.grounds.find(item=>item.siteId===industryId);
      if(!found)return {reason:'no-site'};seat={x:found.x,z:found.z,yaw:found.yaw};half=[found.halfX,found.halfZ];
    }
  }
  const halfLength=SIDING_RULES.loadingLengthM/2,tracks:SidingTrack[]=[];let steep=false;
  for(const [side,line] of [['front',spec],['back',spec.back]] as const) {
    if(!line)continue;
    const at=(along:number):Vec3=>{const local=turned(seat!.yaw,line.alongM+along,line.railSideM);return {x:seat!.x+local.x,y:0,z:seat!.z+local.z};},a=at(-halfLength),b=at(halfLength);
    if([a,b].some(point=>point.x<20||point.z<20||point.x>terrain.widthM-20||point.z>terrain.depthM-20))continue;
    // The track lies on the ground as it is at both ends; on a hillside it may fall gently, never more than wagons can stand on.
    const heights=Array.from({length:15},(_,index)=>{const p=at(-halfLength+index*SIDING_RULES.loadingLengthM/14),sample=terrain.sample(p.x,p.z);return sample.waterLevelM!==null&&sample.elevationM<sample.waterLevelM+.5?NaN:sample.elevationM;});
    if(heights.some(Number.isNaN)||Math.max(...heights)-Math.min(...heights)>SIDING_RULES.maxReliefM){steep=true;continue;}
    const mean=(heights[0]!+heights.at(-1)!)/2,limit=SIDING_RULES.loadingLengthM*SIDING_RULES.maxLoadingGrade,fall=Math.max(-limit,Math.min(limit,heights.at(-1)!-heights[0]!))/2;
    a.y=mean-fall;b.y=mean+fall;tracks.push({a,b,side});
  }
  // A track that is built stays where it is.
  if(built&&built.layout.kind==='works-siding'){const edge=state.railway.edges.find(item=>item.id===(built.layout as {edgeIds:Id<'edge'>[]}).edgeIds[0]);if(edge)return {industryId,seat,tracks:[{a:edge.curve.p0,b:edge.curve.p3,side:'front'}],halfM:half};}
  if(!tracks.length)return {reason:steep?'steep':'no-site'};
  return {industryId,seat,tracks,halfM:half};
}

const unit=(from:{x:number;z:number},to:{x:number;z:number})=>{const dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz)||1;return {x:dx/length,z:dz/length};};
interface Start {from:RailAnchor;branch:BranchPlan|null;position:Vec3;direction:{x:number;z:number};grade:number}

/** A smooth line from one pose to another: an arc, a straight and an arc of the given radius, as a railwayman
 * would stake it out. Returned as sketch points some 70 m apart; null when the two poses lie too close for it.
 * The planner fits, certifies and prices the route along this sketch exactly as it does a drawn one. */
export function guidePath(from:{x:number;z:number},fromDirection:{x:number;z:number},to:{x:number;z:number},toDirection:{x:number;z:number},radiusM:number):{points:{x:number;z:number}[];lengthM:number;turnRad:number}|null {
  const a0=Math.atan2(fromDirection.z,fromDirection.x),a1=Math.atan2(toDirection.z,toDirection.x),wrap=(value:number)=>{const full=Math.PI*2,result=value%full;return result<0?result+full:result;};
  let best:{points:{x:number;z:number}[];lengthM:number;turnRad:number}|null=null;
  for(const first of [1,-1] as const)for(const second of [1,-1] as const) {
    // Circle centres to the left (+1) or right (-1) of each pose.
    const c0={x:from.x-Math.sin(a0)*radiusM*first,z:from.z+Math.cos(a0)*radiusM*first},c1={x:to.x-Math.sin(a1)*radiusM*second,z:to.z+Math.cos(a1)*radiusM*second},dx=c1.x-c0.x,dz=c1.z-c0.z,span=Math.hypot(dx,dz),base=Math.atan2(dz,dx);
    let heading:number;
    if(first===second)heading=base;
    else {if(span<2*radiusM+1e-6)continue;heading=base+first*Math.asin(2*radiusM/span);}
    const turn0=wrap(first*(heading-a0)),turn1=wrap(second*(a1-heading));if(turn0>2.4||turn1>2.4)continue;
    const leave={x:c0.x+Math.sin(heading)*radiusM*first,z:c0.z-Math.cos(heading)*radiusM*first},join={x:c1.x+Math.sin(heading)*radiusM*second,z:c1.z-Math.cos(heading)*radiusM*second},straight=Math.hypot(join.x-leave.x,join.z-leave.z);
    // The straight must run the way the first arc leaves.
    if(straight>1e-6&&((join.x-leave.x)*Math.cos(heading)+(join.z-leave.z)*Math.sin(heading))/straight<.999)continue;
    const lengthM=radiusM*(turn0+turn1)+straight;if(best&&best.lengthM<=lengthM)continue;
    const points:{x:number;z:number}[]=[{x:from.x,z:from.z}],step=70;
    const arc=(centre:{x:number;z:number},start:number,turn:number,side:1|-1)=>{const pieces=Math.max(1,Math.ceil(radiusM*turn/step));for(let index=1;index<=pieces;index++){const angle=start+side*turn*index/pieces;points.push({x:centre.x+Math.sin(angle)*radiusM*side,z:centre.z-Math.cos(angle)*radiusM*side});}};
    if(turn0>.02)arc(c0,a0,turn0,first);
    const pieces=Math.max(1,Math.ceil(straight/step));for(let index=1;index<=pieces;index++)points.push({x:leave.x+(join.x-leave.x)*index/pieces,z:leave.z+(join.z-leave.z)*index/pieces});
    if(turn1>.02)arc(c1,heading,turn1,second);
    points[points.length-1]={x:to.x,z:to.z};
    // Points closer than a rail length to their neighbour only disturb the fit.
    best={points:points.filter((point,index)=>index===0||index===points.length-1||Math.hypot(point.x-points[index-1]!.x,point.z-points[index-1]!.z)>25),lengthM,turnRad:turn0+turn1};
  }
  return best;
}

/** One easy bend where the two poses nearly face each other: the planner's own curve between them, as sketch points. */
function directPath(from:{x:number;z:number},fromDirection:{x:number;z:number},to:{x:number;z:number},toDirection:{x:number;z:number},minRadiusM:number):{points:{x:number;z:number}[];lengthM:number;turnRad:number}|null {
  const reach=Math.hypot(to.x-from.x,to.z-from.z),toward=unit(from,to),bend=(a:{x:number;z:number},b:{x:number;z:number})=>Math.acos(Math.max(-1,Math.min(1,a.x*b.x+a.z*b.z))),first=bend(fromDirection,toward),second=bend(toward,toDirection);
  if(reach<50||first>1.05||second>1.05||reach<minRadiusM*1.5*(Math.tan(first/2)+Math.tan(second/2)))return null;
  let curve:CubicCurve;try{curve=solveHorizontalAlignment([{...from,y:0},{...to,y:0}],{start:fromDirection,end:toDirection})[0]!;}catch{return null;}
  const lengthM=compileCurve(curve).lengthM,pieces=Math.max(2,Math.ceil(lengthM/70));
  return {points:Array.from({length:pieces+1},(_,index)=>{const p=pointAt(curve,index/pieces);return {x:p.x,z:p.z};}),lengthM,turnRad:first+second};
}
/** The ways a branch may be staked out between two poses, gentlest first. */
function guides(from:{x:number;z:number},fromDirection:{x:number;z:number},to:{x:number;z:number},toDirection:{x:number;z:number}) {
  const direct=directPath(from,fromDirection,to,toDirection,trackClasses.local.constraints.minRadiusM);
  return [...(direct?[direct]:[]),...SIDING_RULES.guideRadiiM.flatMap(radiusM=>{const guide=guidePath(from,fromDirection,to,toDirection,radiusM);return guide?[guide]:[];})];
}

/** The certified ground route from a start on the network to one end of the loading track. The line is staked
 * out with a wide and then a tighter bend, fitted by the planner's alignment solver, given a profile that follows
 * the ground as far as the grade allows, and then certified and priced like any line. The cheapest wins. */
function connect(state:GameState,terrain:Terrain,start:Start,entry:Vec3,exit:Vec3):{curves:CubicCurve[];cost:number;turnouts:number;turnoutCost:number}|null {
  const direction=unit(entry,exit),loadGrade=(exit.y-entry.y)/Math.hypot(exit.x-entry.x,exit.z-entry.z),loading=straightCurve(entry,exit),prefix=start.branch?.curves??[],limits=trackClasses.local.constraints;
  let best:{curves:CubicCurve[];cost:number;turnouts:number;turnoutCost:number}|null=null;
  for(const guide of guides(start.position,start.direction,entry,direction)) {
    if(guide.lengthM>SIDING_RULES.maxLengthM)continue;
    const points:Vec3[]=guide.points.map((point,index)=>index===0?start.position:index===guide.points.length-1?entry:{...point,y:0});
    let horizontal:CubicCurve[];try{horizontal=solveHorizontalAlignment(points,{start:start.direction,end:direction});}catch{continue;}
    const lengths=[0];for(let index=1;index<points.length;index++)lengths.push(lengths.at(-1)!+Math.hypot(points[index]!.x-points[index-1]!.x,points[index]!.z-points[index-1]!.z));const total=lengths.at(-1)!;
    for(const follow of [1,.5,0])for(const smoothing of follow===0?[0]:[8,2,0]) {
      let heights=points.map((point,index)=>{const level=start.position.y+(entry.y-start.position.y)*lengths[index]!/total;return level*(1-follow)+terrain.sample(point.x,point.z).elevationM*follow;});
      // The line leaves the network at the grade of the turnout and meets the loading track at its grade:
      // the first and the last piece carry those grades on, so the profile bends in between.
      const last=heights.length-1,fixed=new Set([0,last]);heights[0]=start.position.y;heights[last]=entry.y;
      if(last>=2){heights[1]=start.position.y+start.grade*lengths[1]!;fixed.add(1);}
      if(last>=3){heights[last-1]=entry.y-loadGrade*(total-lengths[last-1]!);fixed.add(last-1);}
      // Keep the profile within the grade from both ends, then round it.
      for(let pass=0;pass<smoothing;pass++) {
        for(let index=1;index<last;index++){if(fixed.has(index))continue;const delta=(lengths[index]!-lengths[index-1]!)*limits.maxGrade*.55;heights[index]=Math.max(heights[index-1]!-delta,Math.min(heights[index-1]!+delta,heights[index]!));}
        for(let index=last-1;index>0;index--){if(fixed.has(index))continue;const delta=(lengths[index+1]!-lengths[index]!)*limits.maxGrade*.55;heights[index]=Math.max(heights[index+1]!-delta,Math.min(heights[index+1]!+delta,heights[index]!));}
        heights=heights.map((height,index)=>fixed.has(index)?height:(heights[index-1]!+2*height+heights[index+1]!)/4);
      }
      try {
        const curves=[...prefix,...solveVerticalProfile(horizontal,heights,limits,{startGrade:start.grade,endGrade:loadGrade}),loading];
        if(!tangentCompatible(curves.at(-2)!,loading)||prefix.length&&!tangentCompatible(prefix.at(-1)!,curves[prefix.length]!))throw new Error('The pieces do not join smoothly');
        const quoted=quoteSiding(state,terrain,curves,start.from);
        if(!best||quoted.cost<best.cost)best={curves,cost:quoted.cost,turnouts:quoted.turnouts,turnoutCost:quoted.turnoutCost};
      } catch {/* this profile does not certify; the next one may */}
    }
    if(best)return best;
  }
  return null;
}

/** Price and validity of a siding, as the card shows it and the command charges it: turnout, track and loading
 * track at the normal rates, on the ground all the way. Throws the reason when it cannot be built. */
export function quoteSiding(state:GameState,terrain:Terrain,curves:readonly CubicCurve[],from:RailAnchor) {
  const quoted=quoteAlignment(state,terrain,curves,from,{position:curves.at(-1)!.p3},'local');
  const reasons=[...curves.flatMap((curve,index)=>certifyCurve(curve,quoted.limits[index]!).reasons),...quoted.quotes.flatMap(quote=>quote.reasons)];
  if(reasons.length)throw new Error(reasons.join(' · '));
  if(quoted.quotes.some(quote=>quote.intervals.some(interval=>interval.kind!=='ground')))throw new Error('A siding stays on the ground');
  const lengthM=curves.reduce((sum,curve)=>sum+compileCurve(curve).lengthM,0);if(lengthM>SIDING_RULES.maxLengthM)throw new Error('The siding would be too long');
  return {...quoted,lengthM,trackCost:quoted.cost-quoted.turnoutCost};
}

const proposalCache=new Map<string,SidingResult>();
/** The siding the game would build for a works today, or the reason why none is offered. It tries the nearest
 * stretch of open line on both sides of the works and the free rail ends nearby, lets the planner lay each
 * branch on the ground, and takes the one that reaches a station the works trades with, then the cheapest.
 * Takes tens to hundreds of milliseconds; the result is kept per committed state. */
export function sidingProposal(state:Readonly<GameState>,terrain:Terrain,industryId:Id<'industry'>):SidingResult {
  // The same railway on the same ground gives the same answer, whichever snapshot of the company asks.
  const edges=state.railway.edges,mark=edges.slice(-3).map(edge=>`${edge.id}@${edge.curve.p3.x.toFixed(2)},${edge.curve.p3.z.toFixed(2)}`).join(';');
  const key=`${state.campaignId}:${state.world.seed}:${industryId}:${state.railway.revision}:${state.operations.terrain.revision}:${edges.length}:${state.stations.length}:${state.learning?.status??'-'}:${mark}`,known=proposalCache.get(key);if(known)return known;
  const result=planSiding(state as GameState,terrain,industryId);
  // A train in the way is gone a minute later: that answer is not kept.
  if(result.ok||result.reason!=='train'){if(proposalCache.size>=96)proposalCache.delete(proposalCache.keys().next().value!);proposalCache.set(key,result);}
  return result;
}
function planSiding(state:GameState,terrain:Terrain,industryId:Id<'industry'>):SidingResult {
  const industry=state.industries.find(item=>item.id===industryId);if(!industry||!sidingEligible(industry))return {ok:false,reason:'not-heavy'};
  if(sidingStation(state,industryId))return {ok:false,reason:'connected'};
  if(state.learning?.status==='active')return {ok:false,reason:'guided'};
  const site=sidingSite(state,terrain,industryId);if('reason' in site)return {ok:false,reason:site.reason};
  const geometry=compileGraph(state.railway),front=site.tracks[0]!,centre={x:(front.a.x+front.b.x)/2,z:(front.a.z+front.b.z)/2},ends=site.tracks.flatMap((track,index)=>[[track.a,track.b,index],[track.b,track.a,index]] as const);
  // The front is where the works loads; the back costs a little in the ranking.
  const BACK_PENALTY_M=150;
  const starts:{start:Start|null;anchor:{edgeId:Id<'edge'>;edgeDistanceM:number}|null;entry:Vec3;exit:Vec3;score:number}[]=[];let refusal:SidingRefusal|null=null,steep=false;
  // How well a start suits an end of the loading track: the length of the staked-out line, and how much it turns.
  const rate=(position:{x:number;y:number;z:number},direction:{x:number;z:number},entry:Vec3,exit:Vec3):number|null=>{
    // A works high above or far below the line is out of reach of a short branch.
    if(Math.abs(entry.y-position.y)>Math.hypot(entry.x-position.x,entry.z-position.z)*SIDING_RULES.maxMeanGrade){steep=true;return null;}
    const guide=guides(position,direction,entry,unit(entry,exit)).sort((x,y)=>x.lengthM-y.lengthM)[0];if(!guide||guide.lengthM>SIDING_RULES.maxLengthM-SIDING_RULES.loadingLengthM-60||guide.lengthM<40)return null;
    return guide.lengthM*(1+.35*guide.turnRad);
  };
  const near=nearestLinePoint(state,geometry,centre,SIDING_RULES.searchM),chain=near&&lineChain(state,geometry,near.edgeId);
  /** Branch points on the open line, so many steps of 90 m to either side of the point nearest the works. */
  const fromLine=(steps:readonly number[])=>{if(!near||!chain)return;

    const s0=chainDistance(chain,near.edgeId,near.edgeDistanceM);
    for(const step of steps) {
      const s=s0+step*90;if(s<=5||s>=chain.lengthM-5)continue;const host=chainPoint(chain,geometry,s);
      for(const [entry,exit,track] of ends) {
        // The turnout leaves in the direction of the end it is meant for.
        const along=(entry.x-host.position.x)*host.tangent.x+(entry.z-host.position.z)*host.tangent.z,forward=along>=0?1:-1,direction={x:host.tangent.x*forward,z:host.tangent.z*forward};
        const score=rate({x:host.position.x+direction.x*55,y:host.position.y,z:host.position.z+direction.z*55},direction,entry,exit);if(score===null)continue;
        starts.push({start:null,anchor:{edgeId:host.edgeId,edgeDistanceM:host.edgeDistanceM},entry,exit,score:score+track*BACK_PENALTY_M});
      }
    }
  };
  const NEAR_STEPS=Array.from({length:15},(_,index)=>index-7),FAR_STEPS=Array.from({length:8},(_,index)=>index+8).flatMap(step=>[step,-step]);
  fromLine(NEAR_STEPS);
  // Free rail ends: the end of a line, or the unused end of a station.
  const degree=new Map<Id<'node'>,number>();for(const edge of state.railway.edges)for(const id of [edge.from,edge.to])degree.set(id,(degree.get(id)??0)+1);
  const stops=new Set(state.stations.map(station=>station.nodeId));
  for(const node of state.railway.nodes) {
    if(degree.get(node.id)!==1||stops.has(node.id)||Math.hypot(node.position.x-centre.x,node.position.z-centre.z)>SIDING_RULES.searchM)continue;
    const edge=state.railway.edges.find(item=>item.from===node.id||item.to===node.id)!,d=derivative(edge.curve,edge.to===node.id?1:0),sign=edge.to===node.id?1:-1,h=Math.hypot(d.x,d.z)||1,direction={x:d.x/h*sign,z:d.z/h*sign};
    for(const [entry,exit,track] of ends){const score=rate(node.position,direction,entry,exit);if(score!==null)starts.push({start:{from:{nodeId:node.id},branch:null,position:node.position,direction,grade:d.y/h*sign},anchor:null,entry,exit,score:score+track*BACK_PENALTY_M});}
  }
  if(!near&&!starts.length)return {ok:false,reason:'no-track'};
  const found:SidingProposal[]=[];let triedAll=0;
  // Where a bridge, a tunnel or a curve of the line takes every branch point near the works, the game looks further
  // along the line by itself: the player has no way to name another point.
  for(const round of [0,1]) {
  if(round===1){if(found.length||!near)break;starts.length=0;fromLine(FAR_STEPS);}
  starts.sort((x,y)=>x.score-y.score);let tried=0;
  for(const item of starts) {
    if(tried>=SIDING_RULES.maxAttempts||found.length>=2)break;
    let start:Start;
    if(!item.start) {
      const branch=planBranch(state,geometry,item.anchor!,item.entry,'local');
      if(!branch.ok){refusal??=branch.reason;continue;}
      // Two toes that slid to the same place are one candidate.
      if(found.some(other=>'position' in other.from&&Math.hypot(other.from.position.x-branch.toe.x,other.from.position.z-branch.toe.z)<1))continue;
      start={from:{position:branch.toe},branch,position:branch.end.position,direction:branch.end.direction,grade:branch.end.grade};
    } else start=item.start;
    tried++;triedAll++;
    const route=connect(state,terrain,start,item.entry,item.exit);if(!route)continue;
    const lengthM=route.curves.reduce((sum,curve)=>sum+compileCurve(curve).lengthM,0);
    const proposal:SidingProposal={ok:true,industryId,seat:site.seat,curves:route.curves,from:start.from,lengthM,loadingLengthM:SIDING_RULES.loadingLengthM,turnouts:route.turnouts,turnoutCost:route.turnoutCost,trackCost:route.cost-route.turnoutCost,cost:route.cost,limitPerStop:FREIGHT_PER_STOP.siding,reaches:[]};
    // Which stations the loading point reaches is read from the network as it would be. A branch the build command
    // would refuse, because it runs too close beside other track, is no offer.
    const reaches=reachedStations(state,terrain,proposal);if(reaches===null)continue;
    proposal.reaches=reaches;found.push(proposal);
  }
  }
  if(!found.length)return {ok:false,reason:triedAll===0&&steep?'steep':refusal??'no-route'};
  const partners=tradePartners(state,industry),useful=(proposal:SidingProposal)=>proposal.reaches.some(id=>partners.has(id))?0:proposal.reaches.length?1:2;
  return found.sort((x,y)=>useful(x)-useful(y)||x.cost-y.cost)[0]!;
}

/** Stations whose catchment or own siding holds a works that takes this works' products or supplies its inputs,
 * and stations of towns that take its product as building material. */
function tradePartners(state:GameState,industry:Industry):Set<Id<'station'>> {
  const recipe=industryDefinition(industry.definitionId),result=new Set<Id<'station'>>(),coverage=industryCoverage(state);if(!recipe)return result;
  const outputs=Object.keys(recipe.outputs) as CargoKind[],inputs=Object.keys(recipe.inputs) as CargoKind[];
  for(const other of state.industries) {
    const theirs=other.id===industry.id?undefined:industryDefinition(other.definitionId);if(!theirs)continue;
    if(!outputs.some(kind=>(theirs.inputs[kind]??0)>0)&&!inputs.some(kind=>(theirs.outputs[kind]??0)>0))continue;
    const station=coverage.get(other.id),siding=sidingStation(state,other.id);if(station)result.add(station);if(siding)result.add(siding.id);
  }
  if(outputs.includes(townPlan(state.world.biomeId).material))for(const stationId of townCoverage(state).values())result.add(stationId);
  return result;
}

function reachedStations(state:GameState,terrain:Terrain,proposal:SidingProposal):Id<'station'>[]|null {
  const trial=structuredClone(state) as GameState;
  try {
    const built=connectSiding(trial,terrain,{type:'connectSiding',industryId:proposal.industryId,curves:proposal.curves,from:proposal.from,quotedCost:proposal.cost,expectedRevision:trial.railway.revision,rulesVersion:ENGINEERING_RULES_VERSION},true);
    const network=new RailNetwork(trial.railway),stop=trial.stations.find(station=>station.id===built.stationId)!.nodeId;
    return trial.stations.filter(station=>station.id!==built.stationId).flatMap(station=>{const out=network.findPath(stop,station.nodeId),back=out&&network.findPath(station.nodeId,stop);if(!out||!back)return [];return [{id:station.id,lengthM:out.reduce((sum,leg)=>sum+network.geometry.get(leg.edgeId)!.lengthM,0)}];}).sort((x,y)=>x.lengthM-y.lengthM||x.id.localeCompare(y.id)).map(item=>item.id);
  } catch {return null;}
}

type ConnectSiding=Extract<GameCommand,{type:'connectSiding'}>;
const samePoint=(a:Vec3,b:Vec3)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<=.01;
/** Builds turnout, branch, loading track and loading point. Everything or nothing: the caller works on a copy. */
export function connectSiding(state:GameState,terrain:Terrain,command:ConnectSiding,trial=false):{createdIds:string[];stationId:Id<'station'>} {
  const industry=state.industries.find(item=>item.id===command.industryId);
  if(!industry||!sidingEligible(industry))throw new Error('This works takes no private siding');
  if(sidingStation(state,industry.id))throw new Error('This works already has its siding');
  if(state.learning?.status==='active')throw new Error('The introduction comes first');
  const site=sidingSite(state,terrain,industry.id);if('reason' in site)throw new Error(`No loading track can be laid here (${site.reason})`);
  const curves=command.curves.map(curve=>structuredClone(curve)),loading=curves.at(-1)!;
  if(curves.length<2)throw new Error('A siding needs a branch and a loading track');
  // The last piece is the loading track of this works, in one direction or the other; nothing else is accepted.
  if(!site.tracks.some(track=>samePoint(loading.p0,track.a)&&samePoint(loading.p3,track.b)||samePoint(loading.p0,track.b)&&samePoint(loading.p3,track.a)))throw new Error('The loading track is not at the works');
  const quoted=quoteSiding(state,terrain,curves,command.from);
  if(!Number.isSafeInteger(quoted.cost)||quoted.cost!==command.quotedCost)throw new Error('Siding quote has changed');
  const built=buildAlignment(state,terrain,{curves,from:command.from,to:{position:loading.p3},trackClassId:'local',quotedCost:command.quotedCost,description:'Private siding',trial});
  const loadingEdgeId=built.edgeIds.at(-1)!,loadingEdge=state.railway.edges.find(edge=>edge.id===loadingEdgeId)!,stationId=allocateId(state,'station');
  loadingEdge.speedLimitMps=Math.min(loadingEdge.speedLimitMps,SIDING_RULES.loadingSpeedMps);
  state.stations.push({id:stationId,nodeId:loadingEdge.to,townId:null,classId:WORKS_SIDING_CLASS,storage:[],constructionCost:quoted.cost,
    layout:{kind:'works-siding',version:1,industryId:industry.id,stopNodeId:loadingEdge.to,throatNodeId:loadingEdge.from,edgeIds:[loadingEdgeId],usableLengthM:compileCurve(loadingEdge.curve).lengthM,turnoutNodeId:quoted.start?built.nodes[0]!:null,seat:{...site.seat},builtYear:currentYear(state)}});
  return {createdIds:[...built.createdIds,stationId],stationId};
}
export const connectSidingHandler:CommandHandler<ConnectSiding>=(state,command,context)=>({createdIds:connectSiding(state,context.terrain,command).createdIds});
export const sidingCommandHandlers:CommandHandlers={connectSiding:connectSidingHandler};

/** The stops of a freight service for a loading point, in order: the loading point, then the nearest station the works
 * trades with. Where a train from the loading point cannot run there without turning, the station it can reach comes
 * in between and the train turns there. Null when the rails lead to no such station. */
export function sidingServiceStops(state:Readonly<GameState>,stationId:Id<'station'>):Id<'station'>[]|null {
  const siding=state.stations.find(station=>station.id===stationId),industryId=siding?.layout.kind==='works-siding'?siding.layout.industryId:null,industry=industryId?state.industries.find(item=>item.id===industryId):undefined;if(!siding||!industry)return null;
  const network=new RailNetwork(state.railway),partners=tradePartners(state as GameState,industry),linked=new Map<string,number|null>();
  const run=(from:Id<'station'>,to:Id<'station'>):number|null=>{
    const key=`${from}>${to}`;if(linked.has(key))return linked.get(key)!;
    const a=state.stations.find(station=>station.id===from)!.nodeId,b=state.stations.find(station=>station.id===to)!.nodeId,out=network.findPath(a,b),back=out&&network.findPath(b,a),length=out&&back?out.reduce((sum,leg)=>sum+network.geometry.get(leg.edgeId)!.lengthM,0):null;
    linked.set(key,length);return length;
  };
  const others=state.stations.filter(station=>station.id!==stationId).map(station=>station.id).sort();let best:{stops:Id<'station'>[];lengthM:number}|null=null;
  for(const partner of others.filter(id=>partners.has(id))) {
    const direct=run(stationId,partner);if(direct!==null&&(!best||direct<best.lengthM))best={stops:[stationId,partner],lengthM:direct};
    for(const turn of others){if(turn===partner)continue;const first=run(stationId,turn),second=first===null?null:run(turn,partner);if(first!==null&&second!==null&&(!best||first+second<best.lengthM))best={stops:[stationId,turn,partner],lengthM:first+second};}
  }
  return best?.stops??null;
}
