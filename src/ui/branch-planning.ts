import {quoteAlignment,requireLineClear} from '../application/construction.js';
import {compileGraph} from '../rail/graph.js';
import type {CubicCurve,GameState,Id,Vec3} from '../domain/model.js';
import {translate} from '../i18n/index.js';
import type {AlignmentTangents} from '../rail/alignment-solver.js';
import {derivative} from '../rail/constraints.js';
import type {CorridorAlternative} from '../rail/corridor-alternatives.js';
import {compileCurve} from '../rail/geometry.js';
import {nearestLinePoint,planBranch,type BranchPlan,type Geometry,type TurnoutRefusal} from '../rail/turnout.js';
import type {Terrain} from '../world/terrain.js';

/** One sentence per reason, in the player's language. */
export const refusalMessage=(reason:TurnoutRefusal|'no-route'):string=>translate(`net.refusal.${reason}`);

type View=Pick<GameState,'railway'|'stations'|'operations'|'trains'>;
const nodeAt=(state:View,point:Vec3)=>state.railway.nodes.find(node=>Math.hypot(node.position.x-point.x,node.position.y-point.y,node.position.z-point.z)<=.001);
const portOf=(state:View,nodeId:Id<'node'>)=>state.stations.flatMap(station=>station.layout.kind==='single-platform'?station.layout.ports:[]).find(port=>port.nodeId===nodeId);
const isStationNode=(state:View,nodeId:Id<'node'>)=>state.stations.some(station=>station.nodeId===nodeId||station.layout.kind==='single-platform'&&(station.layout.stopNodeId===nodeId||station.layout.ports.some(port=>port.nodeId===nodeId)));

/** The place on an open line under the pointer where a branch can start or end, moved along
 * the line to the nearest allowed spot; or the reason why none is near. Null away from track. */
export function lineSnapAt(state:View,geometry:Geometry,point:Vec3,from:Vec3|null,trackClassId:string,/** How far from the track a click still means the track; from far above a few pixels are many metres. */reachM?:number):{point:Vec3;ok:boolean;reason:TurnoutRefusal|null;movedBecause:TurnoutRefusal|null}|null {
  const near=reachM===undefined?nearestLinePoint(state,geometry,point):nearestLinePoint(state,geometry,point,reachM);if(!near)return null;
  const edge=state.railway.edges.find(item=>item.id===near.edgeId)!,track=geometry.get(edge.id)!,d=derivative(edge.curve,near.edgeDistanceM/track.lengthM),h=Math.hypot(d.x,d.z)||1;
  // Without a sketch yet the direction is open: a place counts when a branch can leave either way.
  const targets=from?[from]:[1,-1].flatMap(direction=>[1,-1].map(side=>({x:near.position.x+d.x/h*200*direction-d.z/h*60*side,z:near.position.z+d.z/h*200*direction+d.x/h*60*side})));
  let reason:TurnoutRefusal|null=null;
  for(const target of targets){const branch=planBranch(state,geometry,near,target,trackClassId);if(branch.ok)return {point:branch.toe,ok:true,reason:null,movedBecause:branch.movedBecause};reason??=branch.reason;}
  return {point:near.position,ok:false,reason,movedBecause:null};
}

export interface BranchEnds {start:BranchPlan|null;end:BranchPlan|null;anchors:Vec3[];tangents:AlignmentTangents;endpointGrades:{start:number;end:number}}
/** How a finished sketch meets the network. Null when neither end lies on an open line: the
 * planner then works as before. Throws the reason when a turnout is needed and cannot be built. */
export function resolveBranchEnds(state:View,geometry:Geometry,points:readonly Vec3[],trackClassId:string):BranchEnds|null {
  if(points.length<2)return null;
  const describe=(point:Vec3,toward:Vec3):{branch:BranchPlan|null;direction?:{x:number;z:number};grade:number;junction:boolean} => {
    const node=nodeAt(state,point);
    if(node) {
      const port=portOf(state,node.id);if(port)return {branch:null,direction:port.outward,grade:0,junction:false};
      const incident=state.railway.edges.filter(edge=>edge.from===node.id||edge.to===node.id).sort((a,b)=>a.id.localeCompare(b.id));
      if(incident.length===1){const edge=incident[0]!,d=derivative(edge.curve,edge.to===node.id?1:0),sign=edge.to===node.id?1:-1,h=Math.hypot(d.x,d.z)||1;return {branch:null,direction:{x:d.x/h*sign,z:d.z/h*sign},grade:d.y/h*sign,junction:false};}
      if(incident.length!==2||isStationNode(state,node.id))return {branch:null,grade:0,junction:false};
      const edge=incident[0]!,branch=planBranch(state,geometry,{edgeId:edge.id,edgeDistanceM:edge.from===node.id?0:geometry.get(edge.id)!.lengthM},toward,trackClassId);
      if(!branch.ok)throw new Error(refusalMessage(branch.reason));return {branch,direction:branch.end.direction,grade:branch.end.grade,junction:true};
    }
    const near=nearestLinePoint(state,geometry,point,1);if(!near)return {branch:null,grade:0,junction:false};
    const branch=planBranch(state,geometry,near,toward,trackClassId);if(!branch.ok)throw new Error(refusalMessage(branch.reason));
    return {branch,direction:branch.end.direction,grade:branch.end.grade,junction:true};
  };
  const start=describe(points[0]!,points[1]!),end=describe(points.at(-1)!,points.at(-2)!);
  if(!start.junction&&!end.junction)return null;
  // Sketch points inside a turnout would pull the planner back onto the old line.
  const clear=(point:Vec3)=>[start.branch,end.branch].every(branch=>!branch||Math.hypot(point.x-branch.toe.x,point.z-branch.toe.z)>branch.clearM+60);
  const anchors=[start.branch?.end.position??points[0]!,...points.slice(1,-1).filter(clear),end.branch?.end.position??points.at(-1)!];
  if(Math.hypot(anchors[0]!.x-anchors.at(-1)!.x,anchors[0]!.z-anchors.at(-1)!.z)<30)throw new Error(refusalMessage('too-short'));
  return {start:start.branch,end:end.branch,anchors,
    tangents:{...(start.direction?{start:start.direction}:{}),...(end.direction?{end:{x:-end.direction.x,z:-end.direction.z}}:{})},
    endpointGrades:{start:start.grade,end:-end.grade}};
}

const sameStart=(a:CubicCurve,b:CubicCurve)=>Math.hypot(a.p0.x-b.p0.x,a.p0.y-b.p0.y,a.p0.z-b.p0.z)<=.001;
const reverseCurve=(curve:CubicCurve):CubicCurve=>({p0:curve.p3,p1:curve.p2,p2:curve.p1,p3:curve.p0});
/** The planned route with its turnouts in front and behind, priced as the build command will. */
/** Only options the build command would accept: a price for a line that is then refused helps nobody. */
export function clearOptions(alternatives:readonly CorridorAlternative[],state:GameState):CorridorAlternative[] {
  const geometry=compileGraph(state.railway);
  return alternatives.filter(item=>{try{requireLineClear(state,geometry,item.curves,null,null);return true;}catch{return false;}});
}
export function withJunctions(alternative:CorridorAlternative,ends:BranchEnds,state:GameState,terrain:Terrain,trackClassId:string):CorridorAlternative {
  const prefix=ends.start&&!sameStart(alternative.curves[0]!,ends.start.curves[0]!)?ends.start.curves:[],tail=ends.end?[...ends.end.curves].reverse().map(reverseCurve):[];
  const suffix=tail.length&&!sameStart(alternative.curves.at(-1)!,tail.at(-1)!)?tail:[],curves=[...prefix,...alternative.curves,...suffix];
  const quoted=quoteAlignment(state,terrain,curves,{position:curves[0]!.p0},{position:curves.at(-1)!.p3},trackClassId);
  if(quoted.quotes.some(quote=>!quote.valid))throw new Error(quoted.quotes.flatMap(quote=>quote.reasons).join(' · '));
  requireLineClear(state,compileGraph(state.railway),curves,quoted.start,quoted.end);
  const geometries=curves.map(curve=>compileCurve(curve));
  return {...alternative,curves,geometries,quotes:quoted.quotes,lengthM:geometries.reduce((sum,geometry)=>sum+geometry.lengthM,0),cost:quoted.cost,turnouts:quoted.turnouts,turnoutCost:quoted.turnoutCost};
}
