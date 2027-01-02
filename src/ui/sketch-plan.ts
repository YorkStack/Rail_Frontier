import {trackClass} from '../content/track-classes.js';
import type {GameState,Vec3} from '../domain/model.js';
import type {AlignmentTangents} from '../rail/alignment-solver.js';
import {evaluateCorridorAlternatives,evaluateCorridorAlternativesInSlices,type CorridorAlternative,type CorridorCurveCandidate} from '../rail/corridor-alternatives.js';
import type {CorridorPlanningIdentity,CorridorWorkerRequest,CorridorWorkerResponse} from '../rail/corridor-worker-protocol.js';
import {captureTerrainWindow,hydrateTerrainWindow} from '../rail/terrain-window.js';
import type {Geometry} from '../rail/turnout.js';
import {generateWishCandidates} from '../rail/wish-corridor.js';
import type {Terrain} from '../world/terrain.js';
import {clearOptions,resolveBranchEnds,withJunctions,type BranchEnds} from './branch-planning.js';

/**
 * The price of a finished sketch, worked out the way the track tool works it out (blind test 3: "adapt to the
 * ground" named 1,996,000 from a forecast of the kind of ground, and the planner then charged 3,090,751). Whoever
 * names a price for a line the player has not seen yet goes through here: the same search, the same certification
 * on the live terrain, the same choice among the options. The result is handed to the planner as it stands, so the
 * price named and the price charged are one number.
 */
/** The two searches the track tool runs for a sketch: along the sketch first, then with more room to either side. */
export const SKETCH_SEARCH=Object.freeze([
  Object.freeze({paddingM:850,candidateBudget:9,maxOffsetM:60,expansionBudget:6_000}),
  Object.freeze({paddingM:1400,candidateBudget:15,maxOffsetM:300,expansionBudget:12_000})
]);
/** Which option a fresh plan shows first: the one that follows the sketch, unless another is clearly cheaper. */
export const defaultOption=(alternatives:readonly CorridorAlternative[]):CorridorAlternative=>{const cheapest=alternatives.reduce((best,item)=>item.cost<best.cost?item:best);return cheapest.cost<alternatives[0]!.cost*.9?cheapest:alternatives[0]!;};

export interface SketchPlanHost {
  state:GameState;terrain:Terrain;geometry:Geometry;trackClassId:string;
  /** The direction in which a platform end points away from its station, when `point` is one. */
  outward(point:Vec3):{x:number;z:number}|null;
}
export interface SketchPlan {
  /** The sketch that was planned, and which of the two searches found the options. */
  points:Vec3[];level:0|1;
  anchors:Vec3[];tangents:AlignmentTangents;
  alternatives:CorridorAlternative[];chosen:CorridorAlternative;
}
interface Ends {anchors:Vec3[];tangents:AlignmentTangents;ends:BranchEnds|null}
/** How the planner reads a finished sketch: its fixed points, the directions at its ends and the turnouts it needs. */
export function sketchEnds(host:SketchPlanHost,points:readonly Vec3[]):Ends {
  const ends=resolveBranchEnds(host.state,host.geometry,points,host.trackClassId);if(ends)return {anchors:ends.anchors,tangents:ends.tangents,ends};
  const start=host.outward(points[0]!),end=host.outward(points.at(-1)!);
  return {anchors:points.map(point=>({...point})),tangents:{...(start?{start}:{}),...(end?{end:{x:-end.x,z:-end.z}}:{})},ends:null};
}
/** Only options the build command takes, each with its turnouts and the price the command will charge. */
export function buildableOptions(host:SketchPlanHost,alternatives:readonly CorridorAlternative[],ends:BranchEnds|null):CorridorAlternative[] {
  if(!ends)return clearOptions(alternatives,host.state);
  return alternatives.flatMap(item=>{try{return [withJunctions(item,ends,host.state,host.terrain,host.trackClassId)];}catch{return [];}});
}
const candidatesOn=(ends:Ends,terrain:Terrain,trackClassId:string,level:0|1):CorridorCurveCandidate[]=>{const search=SKETCH_SEARCH[level]!;
  return generateWishCandidates({anchors:ends.anchors,tangents:ends.tangents,...(ends.ends?{endpointGrades:ends.ends.endpointGrades}:{}),terrain:hydrateTerrainWindow(captureTerrainWindow(terrain,ends.anchors,search.paddingM)),trackClass:trackClass(trackClassId),candidateBudget:search.candidateBudget,maxOffsetM:search.maxOffsetM,searchExpansionBudget:search.expansionBudget});};

/** The plan of a sketch in one go. `fallback` is a second sketch of the same way, tried when the first finds nothing. */
export function planSketch(host:SketchPlanHost,points:readonly Vec3[],fallback?:()=>Vec3[]):SketchPlan|null {
  for(const sketch of [()=>[...points],...(fallback?[fallback]:[])]){
    const tried=sketch();let ends:Ends;try{ends=sketchEnds(host,tried);}catch{continue;}
    for(const level of [0,1] as const){
      let candidates:CorridorCurveCandidate[];try{candidates=candidatesOn(ends,host.terrain,host.trackClassId,level);}catch{continue;}
      const alternatives=buildableOptions(host,evaluateCorridorAlternatives(candidates,host.terrain,trackClass(host.trackClassId),true),ends.ends);
      if(alternatives.length)return {points:tried.map(point=>({...point})),level,anchors:ends.anchors,tangents:ends.tangents,alternatives,chosen:defaultOption(alternatives)};
    }
  }
  return null;
}

/** The same plan without holding up the picture: the search runs in the planner's worker, the certification in slices.
 * Resolves to null when nothing can be built along the sketch or `isCurrent` turned false on the way. */
export function planSketchInWorker(host:SketchPlanHost,points:readonly Vec3[],options:{fallback?:()=>Vec3[];isCurrent:()=>boolean;worker:()=>Worker}):{cancel():void;done:Promise<SketchPlan|null>} {
  let running:Worker|null=null,cancelled=false;const current=()=>!cancelled&&options.isCurrent();
  const search=(ends:Ends,level:0|1):Promise<CorridorCurveCandidate[]|null>=>new Promise(resolve=>{
    const settings=SKETCH_SEARCH[level]!,worker=running=options.worker(),window=captureTerrainWindow(host.terrain,ends.anchors,settings.paddingM),finish=(value:CorridorCurveCandidate[]|null)=>{clearTimeout(timer);worker.terminate();if(running===worker)running=null;resolve(value);};
    const timer=setTimeout(()=>finish(null),60_000),identity:CorridorPlanningIdentity={requestId:0,railwayRevision:host.state.railway.revision,terrainRevision:host.state.operations.terrain.revision,trackClassId:trackClass(host.trackClassId).id,draftKey:'quote'};
    worker.onmessage=(event:MessageEvent<CorridorWorkerResponse>)=>finish(event.data.type==='corridors-ready'?event.data.candidates:null);worker.onerror=()=>finish(null);
    const request:CorridorWorkerRequest={type:'plan-corridors',wishPath:true,identity,anchors:ends.anchors.map(point=>({...point})),tangents:ends.tangents,...(ends.ends?{endpointGrades:ends.ends.endpointGrades}:{}),terrain:window,candidateBudget:settings.candidateBudget,maxOffsetM:settings.maxOffsetM,expansionBudget:settings.expansionBudget};
    worker.postMessage(request,[window.heights.buffer,window.forest.buffer,window.rock.buffer,window.urban.buffer]);
  });
  const done=(async():Promise<SketchPlan|null>=>{
    for(const sketch of [()=>[...points],...(options.fallback?[options.fallback]:[])]){
      const tried=sketch();let ends:Ends;try{ends=sketchEnds(host,tried);}catch{continue;}
      for(const level of [0,1] as const){
        if(!current())return null;
        const candidates=await search(ends,level);if(!current())return null;if(!candidates)continue;
        const evaluated=await evaluateCorridorAlternativesInSlices(candidates,host.terrain,trackClass(host.trackClassId),{isCurrent:current});if(!evaluated||!current())return null;
        const alternatives=buildableOptions(host,evaluated,ends.ends);
        if(alternatives.length)return {points:tried.map(point=>({...point})),level,anchors:ends.anchors,tangents:ends.tangents,alternatives,chosen:defaultOption(alternatives)};
      }
    }
    return null;
  })();
  return {cancel(){cancelled=true;running?.terminate();running=null;},done};
}
