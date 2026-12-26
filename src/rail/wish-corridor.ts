import {diagnoseSketch} from './sketch-diagnostics.js';
import type {CubicCurve,Vec3} from '../domain/model.js';
import {solveHorizontalAlignment} from './alignment-solver.js';
import {solveVerticalProfile} from './vertical-profile.js';
import {compileCurve} from './geometry.js';
import {certifyCurve,derivative} from './constraints.js';
import {quoteTrack} from './planner.js';
import {fitWishPoints,horizontalDistance,distanceToSegment} from './wish-path.js';
import {followsOrderedCorridor,searchOrderedCorridor} from './ordered-corridor.js';
import type {CorridorAlternativeRequest,CorridorCurveCandidate} from './corridor-alternatives.js';

/** Longest stretch of a sketch leg without a point where the rail height may change. */
export const PROFILE_POINT_SPACING_M=250;
/** Widest corridor searched for a ground route when the drawn corridor needs a tunnel or bridge. */
export const GROUND_DETOUR_WIDTH_M=300;

/** Bounded first-pass proposals. Intermediate pointer Y never determines rail height.
 * This is candidate generation, not a guarantee of an optimal or feasible corridor.
 * Every emitted chain passes the production certificate and engineering quote.
 */
export function generateWishCandidates(request:CorridorAlternativeRequest,allowRelaxation=true):CorridorCurveCandidate[] {
  const ground=new Set<string>(),result=generateCandidates(request,allowRelaxation,0,ground),width=request.maxOffsetM??60;
  // A tunnel or bridge must not be the only thing on offer while a ground route runs
  // nearby. When the drawn corridor yields structures only, look once in the widest
  // corridor the planner ever offers and add its ground routes as explicit detours.
  // Same intent check, same certificate, one more bounded search; nothing is relaxed.
  // The pass is lean: terrain-following profiles of the closest fit and the search only.
  if(allowRelaxation&&!request.endpointGrades&&result.length&&!ground.size&&width<GROUND_DETOUR_WIDTH_M) {
    const wideGround=new Set<string>(),wide=generateCandidates({...request,maxOffsetM:GROUND_DETOUR_WIDTH_M},false,0,wideGround,true);
    result.push(...wide.filter(candidate=>wideGround.has(candidate.id)).map(candidate=>({...candidate,id:`wish:ground-detour:${candidate.id}`})));
  }
  return result;
}
function generateCandidates(request:CorridorAlternativeRequest,allowRelaxation:boolean,approachSpacingM:number,ground:Set<string>=new Set(),groundOnly=false):CorridorCurveCandidate[] {
  const {anchors,terrain,trackClass,tangents}=request;
  if(anchors.length<2||diagnoseSketch(anchors,terrain,trackClass.constraints.minRadiusM)?.blocking)return [];
  const result:CorridorCurveCandidate[]=[],signatures=new Set<string>(),baseSignatures=new Set<string>();
  const width=request.maxOffsetM??60;
  // `checked` is a horizontal chain that already passed the intent check for this corridor width.
  const addCandidate=(points:Vec3[],heights:number[],id:string,corridorWidth:number,checked?:CubicCurve[])=>{
    points=points.map((p,i)=>({...p,y:heights[i]!}));
    const horizontal=checked??solveHorizontalAlignment(points,tangents),curves=solveVerticalProfile(horizontal,heights,trackClass.constraints,{...(tangents?.start?{startGrade:request.endpointGrades?.start??0}:{}),...(tangents?.end?{endGrade:request.endpointGrades?.end??0}:{})});
    if(request.endpointGrades){const first=derivative(curves[0]!,0),last=derivative(curves.at(-1)!,1);if(Math.abs(first.y/Math.hypot(first.x,first.z)-request.endpointGrades.start)>1e-7||Math.abs(last.y/Math.hypot(last.x,last.z)-request.endpointGrades.end)>1e-7)return;}
    if(!checked&&!followsOrderedCorridor(curves,anchors,corridorWidth))return;
    const quotes=curves.map(c=>quoteTrack(compileCurve(c),terrain,trackClass.constraints,trackClass.costMultiplier));
    if(quotes.some(quote=>!quote.valid))return;
    const signature=curves.map(c=>[c.p0,c.p1,c.p2,c.p3].map(p=>[p.x,p.y,p.z].map(v=>v.toFixed(1)).join(',')).join(';')).join('|');
    if(signatures.has(signature))return;
    signatures.add(signature);result.push({id,curves});
    if(quotes.every(quote=>quote.intervals.every(interval=>interval.kind==='ground')))ground.add(id);
  };
  for(const tolerance of groundOnly?[8]:[8,22,45]){
    let fitted:Vec3[];try{fitted=fitWishPoints(anchors,tolerance);}catch{continue;}
    // Rail height can only change at fitting points. Give every long leg interior
    // points (about 250 m apart) so the profile can ramp, cut and fill along the
    // ground instead of running one straight grade through a hill. The sparse fit
    // rounds sharp sketch bends more widely; it is tried only when the dense fit
    // of this tolerance certifies nothing, so the work stays that of one fit.
    const before=result.length;
    for(let [variant,base] of fittingBases(fitted).entries()){
    if(variant&&(groundOnly||result.length>before))break;
    // A fixed 250 m fitting grid can make a perfectly feasible station departure
    // too tight. Give endpoint tangents room to turn; the original ordered wish
    // corridor and exact curve certificate still decide whether this is allowed.
    if(approachSpacingM>0) {
      const distances=[0];for(let i=1;i<base.length;i++)distances.push(distances.at(-1)!+horizontalDistance(base[i-1]!,base[i]!));
      const total=distances.at(-1)!;
      base=base.filter((_,i)=>i===0||i===base.length-1||(!tangents?.start||distances[i]!>=approachSpacingM)&&(!tangents?.end||total-distances[i]!>=approachSpacingM));
    }
    const baseKey=JSON.stringify(base.map(p=>[p.x,p.z]));if(baseSignatures.has(baseKey))continue;baseSignatures.add(baseKey);
    const lengths=[0];for(let i=1;i<base.length;i++)lengths.push(lengths.at(-1)!+horizontalDistance(base[i-1]!,base[i]!));const total=lengths.at(-1)!;
    for(const offset of [...new Set([0,-Math.min(90,width),Math.min(90,width),-width,width])]){
      // Offset is an explicitly offered whole-route detour, never a hidden edit.
      const points=base.map((p,i)=>{const before=base[Math.max(0,i-1)]!,after=base[Math.min(base.length-1,i+1)]!,dx=after.x-before.x,dz=after.z-before.z,d=Math.hypot(dx,dz)||1,f=lengths[i]!/total,bend=Math.sin(Math.PI*f)**2*offset;return {x:p.x-dz/d*bend,y:0,z:p.z+dx/d*bend};});
      const a=anchors[0]!,b=anchors.at(-1)!;points[0]={...a};points[points.length-1]={...b};
      // All height profiles of one offset share one horizontal chain. Its sketch intent and
      // its radius are settled once; a chain that fails either cannot be rescued by heights.
      // The complete 3D certificate and quote still decide every candidate that is emitted.
      let horizontal:CubicCurve[];
      try{horizontal=solveHorizontalAlignment(points,tangents);}catch{continue;}
      if(!followsOrderedCorridor(horizontal,anchors,Math.abs(offset)+60)||horizontal.some(curve=>!certifyCurve({p0:{...curve.p0,y:0},p1:{...curve.p1,y:0},p2:{...curve.p2,y:0},p3:{...curve.p3,y:0}},trackClass.constraints).valid))continue;
      for(const follow of groundOnly?[1]:[0,.5,1])for(const smoothing of follow===0?[0]:[0,2,8])try{
        let heights=points.map((p,i)=>{const t=lengths[i]!/total,level=a.y+(b.y-a.y)*t;return level*(1-follow)+terrain.sample(p.x,p.z).elevationM*follow;});heights[0]=a.y;heights[heights.length-1]=b.y;
        // Repeated grade-cone projection and smoothing of terrain-follow candidates.
        // Final curve derivatives, not these samples, remain the build certificate.
        for(let pass=0;pass<smoothing;pass++){
          for(let i=1;i<heights.length-1;i++){const delta=horizontalDistance(points[i-1]!,points[i]!)*trackClass.constraints.maxGrade*.55;heights[i]=Math.max(heights[i-1]!-delta,Math.min(heights[i-1]!+delta,heights[i]!));}
          for(let i=heights.length-2;i>0;i--){const delta=horizontalDistance(points[i+1]!,points[i]!)*trackClass.constraints.maxGrade*.55;heights[i]=Math.max(heights[i+1]!-delta,Math.min(heights[i+1]!+delta,heights[i]!));}
          heights=heights.map((h,i)=>i===0||i===heights.length-1?h:(heights[i-1]!+2*h+heights[i+1]!)/4);
        }
        addCandidate(points,heights,`wish:${offset===0?'near':offset<0?'left':'right'}:${Math.abs(offset)}:${follow}:${tolerance}:${smoothing}${variant?':sparse':''}`,Math.abs(offset)+60,horizontal);
      }catch{/* Infeasible candidates are omitted; never relax engineering checks. */}

    }
    }
  }
  // Search follows ordered cross-sections, allowing different lateral/vertical
  // decisions at successive obstacles instead of one whole-route offset.
  if(request.searchExpansionBudget!==0)for(const [index,points] of searchOrderedCorridor(request).paths.entries()){
    for(const smoothing of [0,1])try{
      // One bounded rounding pass can remove lattice corners. Intent and the
      // real curve certificate are checked again after rounding, with no wider
      // corridor or weaker engineering limits.
      const rounded=points.map((p,i)=>smoothing===0||i===0||i===points.length-1?p:{x:(points[i-1]!.x+2*p.x+points[i+1]!.x)/4,y:p.y,z:(points[i-1]!.z+2*p.z+points[i+1]!.z)/4});
      addCandidate(rounded,rounded.map(p=>p.y),`wish:search:${index}:${smoothing}`,Math.max(60,width));
    }catch{/* Search output is only a proposal, never permission to build. */}
  }

  if(allowRelaxation&&anchors.length>2&&anchors.every(p=>distanceToSegment(p,anchors[0]!,anchors.at(-1)!)<=150)){
    const relaxedGround=new Set<string>();
    for(const candidate of generateCandidates({...request,anchors:[anchors[0]!,anchors.at(-1)!],maxOffsetM:0,searchExpansionBudget:0},false,0,relaxedGround))if(followsOrderedCorridor(candidate.curves,anchors,150)){const id=`wish:relaxed:${candidate.id}`;result.push({...candidate,id});if(relaxedGround.has(candidate.id))ground.add(id);}
  }
  // Only a failed ordinary fit pays for these two bounded retries. Coarser
  // endpoint sections change fitting freedom, never the player's saved sketch.
  if(!result.length&&approachSpacingM===0&&(tangents?.start||tangents?.end)) {
    for(const factor of [4,7]) {
      const spacing=trackClass.constraints.minRadiusM*factor;
      const retryGround=new Set<string>(),retry=generateCandidates({...request,searchExpansionBudget:0},false,spacing,retryGround,groundOnly);
      for(const candidate of retry){const id=`wish:approach:${factor}:${candidate.id}`;result.push({...candidate,id});if(retryGround.has(candidate.id))ground.add(id);}
      if(result.length)break;
    }
  }
  return result;
}

/** Fitting points for one simplified sketch: dense legs first, then the sparse sketch itself. Endpoints stay exact. */
function fittingBases(fitted:Vec3[]):Vec3[][] {
  if(fitted.length===2){const [a,b]=fitted as [Vec3,Vec3],steps=Math.max(4,Math.min(16,Math.ceil(horizontalDistance(a,b)/PROFILE_POINT_SPACING_M)));return [[a,...Array.from({length:steps-1},(_,i)=>(i+1)/steps).map(t=>({x:a.x+(b.x-a.x)*t,y:0,z:a.z+(b.z-a.z)*t})),b]];}
  const dense:Vec3[]=[fitted[0]!];
  for(let i=1;i<fitted.length;i++){const a=fitted[i-1]!,b=fitted[i]!,pieces=Math.max(1,Math.round(horizontalDistance(a,b)/PROFILE_POINT_SPACING_M));for(let j=1;j<pieces;j++){const t=j/pieces;dense.push({x:a.x+(b.x-a.x)*t,y:0,z:a.z+(b.z-a.z)*t});}dense.push(b);}
  return dense.length>fitted.length&&dense.length<=64?[dense,fitted]:[fitted];
}
