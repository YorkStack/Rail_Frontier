import type {CubicCurve} from '../domain/model.js';
import type {CorridorAlternative,RouteBasis} from '../rail/corridor-alternatives.js';
import type {EngineeringChallenge} from '../rail/engineering-challenges.js';

/** A comparison has a stable reference; selecting an option must not move its price baseline. */
export function comparisonBaseline(alternatives:readonly CorridorAlternative[]):CorridorAlternative|undefined {
  return alternatives.find(item=>item.id==='engineering:current')??alternatives[0];
}
export function routeDifference(candidate:Pick<CorridorAlternative,'cost'|'lengthM'>,baseline:Pick<CorridorAlternative,'cost'|'lengthM'>){
  return {cost:candidate.cost-baseline.cost,lengthM:candidate.lengthM-baseline.lengthM};
}
const sameCurve=(a:CubicCurve,b:CubicCurve)=>[a.p0,a.p1,a.p2,a.p3].every((p,i)=>{const q=[b.p0,b.p1,b.p2,b.p3][i]!;return p.x===q.x&&p.y===q.y&&p.z===q.z;});
/** Splice lengths may change. Only label outside sections as retained when their
 * actual control points match the baseline, not merely because scope says local. */
export function comparisonRange(curves:readonly CubicCurve[],baseline:readonly CubicCurve[],scope:Pick<EngineeringChallenge,'fromCurve'|'toCurve'>){
  const from=scope.fromCurve,suffix=baseline.length-scope.toCurve-1,to=curves.length-suffix;
  const verified=Number.isInteger(from)&&Number.isInteger(scope.toCurve)&&from>=0&&scope.toCurve>=from&&suffix>=0&&to>from&&curves.length>0&&
    curves.slice(0,from).every((curve,i)=>sameCurve(curve,baseline[i]!))&&curves.slice(to).every((curve,i)=>sameCurve(curve,baseline[scope.toCurve+1+i]!));
  return verified?{from,to,retainsOutside:from>0||suffix>0}:{from:0,to:curves.length,retainsOutside:false};
}

export interface RouteText {key:string;params:Record<string,number>}
/** What the option is built from, as message keys: "cutting up to 5 m · embankment up to 2 m", "243 m tunnel". */
export function routeBasisParts(basis:RouteBasis):RouteText[] {
  const parts:RouteText[]=[],depth=Math.round(basis.maxCuttingM),height=Math.round(basis.maxEmbankmentM);
  if(basis.tunnelM>=1)parts.push({key:'route.basis.tunnel',params:{length:Math.round(basis.tunnelM)}});
  if(basis.bridgeM>=1)parts.push({key:'route.basis.bridge',params:{length:Math.round(basis.bridgeM)}});
  if(depth>=1)parts.push({key:'route.basis.cutting',params:{depth}});
  if(height>=1)parts.push({key:'route.basis.embankment',params:{height}});
  return parts.length?parts:[{key:'route.basis.level',params:{}}];
}
/** One line that says why the option is offered. A tunnel or bridge beside a ground route is compared with that route. */
export function routeChoiceReason(option:Pick<CorridorAlternative,'cost'|'lengthM'|'basis'>,alternatives:readonly CorridorAlternative[]):RouteText|null {
  const basis=option.basis,ground=groundDefault(alternatives);if(!basis)return null;
  if(basis.kind==='ground')return {key:`route.reason.${basis.role==='ground-default'?'ground-default':'ground-alternative'}`,params:{}};
  if(!ground)return {key:'route.reason.structure-required',params:{}};
  const difference=routeDifference(option,ground);
  return {key:`route.reason.${basis.kind}.${difference.cost<0?'cheaper':difference.lengthM<0?'shorter-dearer':'longer-dearer'}`,params:{}};
}
/** The ground route a tunnel or bridge option is compared with: the first ground option of the list. */
export function groundDefault(alternatives:readonly CorridorAlternative[]):CorridorAlternative|undefined {
  return alternatives.find(item=>item.basis?.role==='ground-default')??alternatives.find(item=>item.basis?.kind==='ground');
}
