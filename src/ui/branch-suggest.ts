import type {CubicCurve,GameState,Id,Station,Vec3} from '../domain/model.js';
import {stationHasExternalConnection} from '../rail/station-layout.js';
import type {TrackClassDefinition} from '../content/track-classes.js';
import {evaluateCorridorAlternatives} from '../rail/corridor-alternatives.js';
import {captureTerrainWindow,hydrateTerrainWindow} from '../rail/terrain-window.js';
import {generateWishCandidates} from '../rail/wish-corridor.js';
import type {Terrain} from '../world/terrain.js';
import {resolveBranchEnds,withJunctions} from './branch-planning.js';
import {chainDistance,chainPoint,lineChain,nearestLinePoint,planBranch,type Geometry} from '../rail/turnout.js';

/** Where a station without track can be joined to a line that already lies nearby. */
export interface BranchSuggestion {
  stationId:Id<'station'>;
  /** Wish path from the station's rail end to the place on the open line where the turnout goes; the last point lies on that line. */
  points:Vec3[];
  /** Straight distance from the station to the nearest track, for the button. */
  lineDistanceM:number;
  /** Length of the wish path; the planner's certified route is what gets priced. */
  lengthM:number;
}

/** A station further than this from every track gets the ordinary station-to-station suggestion. */
export const BRANCH_REACH_M=900;
const TAU=Math.PI*2,mod=(angle:number)=>((angle%TAU)+TAU)%TAU;
interface Pose {x:number;z:number;heading:number}
type Arc=['L'|'S'|'R',number];

/** Shortest path of circular arcs and one straight between two headings (Dubins), in units of the radius. */
export function arcPath(from:Pose,to:Pose,radiusM:number):{lengthM:number;parts:Arc[]}|null {
  const dx=to.x-from.x,dz=to.z-from.z,d=Math.hypot(dx,dz)/radiusM,theta=Math.atan2(dz,dx),a=mod(from.heading-theta),b=mod(to.heading-theta),sa=Math.sin(a),sb=Math.sin(b),ca=Math.cos(a),cb=Math.cos(b),cab=Math.cos(a-b);
  const options:Arc[][]=[];
  {const p2=2+d*d-2*cab+2*d*(sa-sb);if(p2>=0){const tmp=Math.atan2(cb-ca,d+sa-sb);options.push([['L',mod(-a+tmp)],['S',Math.sqrt(p2)],['L',mod(b-tmp)]]);}}
  {const p2=2+d*d-2*cab+2*d*(sb-sa);if(p2>=0){const tmp=Math.atan2(ca-cb,d-sa+sb);options.push([['R',mod(a-tmp)],['S',Math.sqrt(p2)],['R',mod(-b+tmp)]]);}}
  {const p2=-2+d*d+2*cab+2*d*(sa+sb);if(p2>=0){const p=Math.sqrt(p2),tmp=Math.atan2(-ca-cb,d+sa+sb)-Math.atan2(-2,p);options.push([['L',mod(-a+tmp)],['S',p],['R',mod(-b+tmp)]]);}}
  {const p2=d*d-2+2*cab-2*d*(sa+sb);if(p2>=0){const p=Math.sqrt(p2),tmp=Math.atan2(ca+cb,d-sa-sb)-Math.atan2(2,p);options.push([['R',mod(a-tmp)],['S',p],['L',mod(b-tmp)]]);}}
  {const tmp=(6-d*d+2*cab+2*d*(sa-sb))/8;if(Math.abs(tmp)<=1){const p=mod(TAU-Math.acos(tmp)),t=mod(a-Math.atan2(ca-cb,d-sa+sb)+p/2);options.push([['R',t],['L',p],['R',mod(a-b-t+p)]]);}}
  {const tmp=(6-d*d+2*cab+2*d*(sb-sa))/8;if(Math.abs(tmp)<=1){const p=mod(TAU-Math.acos(tmp)),t=mod(-a-Math.atan2(ca-cb,d+sa-sb)+p/2);options.push([['L',t],['R',p],['L',mod(b-a-t+p)]]);}}
  let best:{lengthM:number;parts:Arc[]}|null=null;
  for(const parts of options){
    // Rounding can turn "no turn at all" into a full circle.
    const clean=parts.map(([kind,amount])=>[kind,kind!=='S'&&amount>TAU-1e-6?0:amount] as Arc),lengthM=clean.reduce((sum,[,amount])=>sum+amount,0)*radiusM,end=walk(from,clean,radiusM,Infinity).at(-1)!;
    if(Math.hypot(end.x-to.x,end.z-to.z)>1)continue;
    if(!best||lengthM<best.lengthM)best={lengthM,parts:clean};
  }
  return best;
}
/** Points along an arc path every `stepM` metres, start and end included. */
export function walk(from:Pose,parts:readonly Arc[],radiusM:number,stepM:number):Pose[] {
  const result:Pose[]=[{...from}];let {x,z,heading}=from;
  for(const [kind,amount] of parts){
    const lengthM=amount*radiusM,steps=Number.isFinite(stepM)?Math.max(1,Math.ceil(lengthM/stepM)):1;if(lengthM<1e-6)continue;
    for(let i=1;i<=steps;i++){
      const t=amount*i/steps;
      if(kind==='S')result.push({x:x+Math.cos(heading)*radiusM*t,z:z+Math.sin(heading)*radiusM*t,heading});
      else{const sign=kind==='L'?1:-1,h=heading+sign*t;result.push({x:x+sign*radiusM*(Math.sin(h)-Math.sin(heading)),z:z-sign*radiusM*(Math.cos(h)-Math.cos(heading)),heading:h});}
    }
    ({x,z,heading}=result.at(-1)!);
  }
  return result;
}

type View=Pick<GameState,'railway'|'stations'|'operations'|'trains'>;
const freePorts=(state:View,station:Station)=>{if(station.layout.kind!=='single-platform')return [];const used=new Map<Id<'node'>,number>();for(const edge of state.railway.edges)for(const id of [edge.from,edge.to])used.set(id,(used.get(id)??0)+1);return station.layout.ports.filter(port=>(used.get(port.nodeId)??0)<2);};

/**
 * Short branches from stations that have no track yet to the nearest open line, best first.
 * Each is a wish path with bends the track class allows, ending where a turnout fits; the planner
 * certifies and prices it like any sketch. Empty when no station is without track or no line is near.
 */
export function suggestBranches(state:View,geometry:Geometry,surface:(x:number,z:number)=>number,options:{trackClassId?:string;minRadiusM:number;only?:Id<'station'>;limit?:number;/** How far from the station a line is looked for; the short branch keeps to `BRANCH_REACH_M`. */reachM?:number}):BranchSuggestion[] {
  const found:(BranchSuggestion&{score:number})[]=[];
  for(const station of state.stations){
    if(options.only&&station.id!==options.only||station.layout.kind!=='single-platform'||stationHasExternalConnection(state,station))continue;
    const reach=options.reachM??BRANCH_REACH_M,centre=station.layout.pad.center,foot=nearestLinePoint(state,geometry,centre,reach);if(!foot)continue;
    const chain=lineChain(state,geometry,foot.edgeId);if(!chain)continue;const s0=chainDistance(chain,foot.edgeId,foot.edgeDistanceM),ports=freePorts(state,station);
    const nodes=new Map(state.railway.nodes.map(node=>[node.id,node.position]));
    for(let offset=-reach;offset<=reach;offset+=reach>BRANCH_REACH_M?90:45){
      const s=s0+offset;if(s<=5||s>=chain.lengthM-5)continue;const host=chainPoint(chain,geometry,s);
      // The station's side of the line, so that the branch never has to cross it.
      const side=Math.sign((centre.x-host.position.x)*-host.tangent.z+(centre.z-host.position.z)*host.tangent.x)||1;
      for(const direction of [1,-1]){
        const toward={x:host.position.x+host.tangent.x*200*direction-host.tangent.z*60*side,z:host.position.z+host.tangent.z*200*direction+host.tangent.x*60*side};
        const branch=planBranch(state,geometry,{edgeId:host.edgeId,edgeDistanceM:host.edgeDistanceM},toward,options.trackClassId);if(!branch.ok||branch.movedM!==0)continue;
        const arrive:Pose={x:branch.end.position.x,z:branch.end.position.z,heading:Math.atan2(-branch.end.direction.z,-branch.end.direction.x)};
        for(const port of ports)for(const radiusM of [options.minRadiusM*1.35,options.minRadiusM*1.8,options.minRadiusM*2.4]){
          const position=nodes.get(port.nodeId);if(!position)continue;
          // A straight length out of the platform and into the turnout keeps both ends buildable.
          const lead=40,start:Pose={x:position.x+port.outward.x*lead,z:position.z+port.outward.z*lead,heading:Math.atan2(port.outward.z,port.outward.x)},end:Pose={x:arrive.x-Math.cos(arrive.heading)*lead,z:arrive.z-Math.sin(arrive.heading)*lead,heading:arrive.heading};
          const path=arcPath(start,end,radiusM);if(!path)continue;
          const line=walk(start,path.parts,radiusM,45),inner=line.slice(0,-1);
          // Not across the old line, and not back through its own platform.
          if(inner.some(p=>nearestLinePoint(state,geometry,p,14))||line.slice(2).some(p=>Math.hypot(p.x-centre.x,p.z-centre.z)<50))continue;
          const turned=path.parts.reduce((sum,[kind,amount])=>sum+(kind==='S'?0:amount),0),at=(p:{x:number;z:number}):Vec3=>({x:p.x,y:surface(p.x,p.z),z:p.z});
          const points=[{...position},...line.map(at),{...branch.toe}],lengthM=path.lengthM+2*lead+branch.clearM;
          found.push({stationId:station.id,points,lineDistanceM:foot.distanceM,lengthM,score:lengthM+turned*radiusM*.5});
        }
      }
    }
  }
  // Clearly different places only: the second and third are fallbacks when the planner refuses the first.
  const result:BranchSuggestion[]=[];
  for(const item of found.sort((a,b)=>a.score-b.score||a.stationId.localeCompare(b.stationId))){
    const toe=item.points.at(-1)!;if(result.some(other=>other.stationId===item.stationId&&Math.hypot(other.points.at(-1)!.x-toe.x,other.points.at(-1)!.z-toe.z)<80&&Math.hypot(other.points[0]!.x-item.points[0]!.x,other.points[0]!.z-item.points[0]!.z)<1))continue;
    const {score:_score,...suggestion}=item;result.push(suggestion);if(result.length>=(options.limit??10))break;
  }
  return result;
}

/** A branch suggestion the planner has certified, with what the build button will charge. */
export interface BranchOffer extends BranchSuggestion {cost:number;routeLengthM:number;turnouts:number;bridgeM:number;tunnelM:number;/** The certified route with its turnout, as the build command takes it. */curves:CubicCurve[]}
/**
 * Looks for the cheapest certified short branch for a station without track, one wish path per `step()` so
 * that the interface stays alive. Each step runs the planner request the track tool sends for that sketch,
 * so the price on the button is the price of the plan that follows. `step()` returns true when done.
 */
export function branchSearch(state:GameState,terrain:Terrain,geometry:Geometry,trackClass:TrackClassDefinition,only?:Id<'station'>):{step():boolean;best():BranchOffer|null;pending():boolean} {
  let suggestions:BranchSuggestion[]|null=null,index=0,best:BranchOffer|null=null,done=false;
  const step=():boolean=>{
    if(done)return true;
    suggestions??=suggestBranches(state,geometry,(x,z)=>terrain.sample(Math.max(0,Math.min(terrain.widthM,x)),Math.max(0,Math.min(terrain.depthM,z))).elevationM,{trackClassId:trackClass.id,minRadiusM:trackClass.constraints.minRadiusM,limit:8,...(only?{only}:{})});
    const suggestion=suggestions[index++];
    // A certified branch is rarely beaten by a wish path that is far longer.
    if(!suggestion||best&&suggestion.lengthM>best.routeLengthM*1.6){done=true;return true;}
    let ends;try{ends=resolveBranchEnds(state,geometry,suggestion.points,trackClass.id);}catch{return false;}if(!ends)return false;
    for(const wide of [false,true]){
      const window=hydrateTerrainWindow(captureTerrainWindow(terrain,ends.anchors,wide?1400:850));
      const candidates=generateWishCandidates({anchors:ends.anchors,tangents:ends.tangents,endpointGrades:ends.endpointGrades,terrain:window,trackClass,candidateBudget:wide?15:9,maxOffsetM:wide?300:60,searchExpansionBudget:wide?12_000:6_000});
      const options=evaluateCorridorAlternatives(candidates,terrain,trackClass,true).flatMap(item=>{try{return [withJunctions(item,ends,state,terrain,trackClass.id)];}catch{return [];}});
      if(!options.length)continue;
      // The track tool shows the first option unless another is clearly cheaper.
      const cheapest=options.reduce((a,b)=>b.cost<a.cost?b:a),chosen=cheapest.cost<options[0]!.cost*.9?cheapest:options[0]!;
      // A branch that needs a tunnel or a long bridge is not the short connection this offer promises.
      if((chosen.basis?.tunnelM??0)>1||(chosen.basis?.bridgeM??0)>60)break;
      if(!best||chosen.cost<best.cost)best={...suggestion,cost:chosen.cost,routeLengthM:chosen.lengthM,turnouts:chosen.turnouts??0,bridgeM:chosen.basis?.bridgeM??0,tunnelM:chosen.basis?.tunnelM??0,curves:chosen.curves};
      break;
    }
    return false;
  };
  return {step,best:()=>best,pending:()=>!done};
}
/** The whole search at once, for tests and tools. */
export function bestBranch(state:GameState,terrain:Terrain,geometry:Geometry,trackClass:TrackClassDefinition,only?:Id<'station'>):BranchOffer|null {
  const search=branchSearch(state,terrain,geometry,trackClass,only);while(!search.step());return search.best();
}
/** The first station that has no track of its own while open line lies within reach: worth a search. */
export const branchCandidate=(state:View,geometry:Geometry):Id<'station'>|null=>state.stations.find(station=>station.layout.kind==='single-platform'&&!stationHasExternalConnection(state,station)&&nearestLinePoint(state,geometry,station.layout.pad.center,BRANCH_REACH_M)!==null)?.id??null;
/** What the track tool can say about a short branch right now. */
export type BranchOfferState={state:'none'}|{state:'searching'|'failed';stationId:Id<'station'>}|{state:'found';offer:BranchOffer};

/** A station without track looks for a line to join this far around it. */
export const JOIN_REACH_M=2500;
/**
 * Ways onto a line that already lies farther off than a short branch reaches (blind test 3: from a new station the
 * player clicked on his own track 1.8 km away, got a waypoint, and the planner then drew a second line beside the
 * first). Sketches with bends a train can take, ending where a turnout fits; the track tool puts the first in place
 * of the drawing and the planner prices it, bridge included, so it can be weighed against a line to a station.
 * Empty for a station that has track, and where the short branch is the offer already.
 */
export function joinSketches(state:View,geometry:Geometry,surface:(x:number,z:number)=>number,stationId:Id<'station'>,options:{trackClassId?:string;minRadiusM:number}):BranchSuggestion[] {
  const station=state.stations.find(item=>item.id===stationId);
  if(!station||station.layout.kind!=='single-platform'||stationHasExternalConnection(state,station)||nearestLinePoint(state,geometry,station.layout.pad.center,BRANCH_REACH_M))return [];
  return suggestBranches(state,geometry,surface,{...options,only:stationId,reachM:JOIN_REACH_M,limit:3});
}
