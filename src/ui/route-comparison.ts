import type {CubicCurve} from '../domain/model.js';
import type {CorridorAlternative,RouteBasis} from '../rail/corridor-alternatives.js';
import type {EngineeringChallenge} from '../rail/engineering-challenges.js';
import {GROUND_DETOUR_WIDTH_M} from '../rail/wish-corridor.js';
import {MAX_EMBANKMENT_HEIGHT_M} from '../content/engineering-rules.js';
import {translate} from '../i18n/index.js';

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

export interface RouteText {key:string;params:Record<string,string|number>}
export const routeText=(text:RouteText):string=>translate(text.key,text.params);
/** What the option is built from, as message keys: "cutting up to 5 m · embankment up to 2 m", "243 m tunnel". */
export function routeBasisParts(basis:RouteBasis):RouteText[] {
  const parts:RouteText[]=[],depth=Math.round(basis.maxCuttingM),height=Math.round(basis.maxEmbankmentM);
  if(basis.tunnelM>=1)parts.push({key:'route.basis.tunnel',params:{length:Math.round(basis.tunnelM)}});
  if(basis.bridgeM>=1)parts.push({key:'route.basis.bridge',params:{length:Math.round(basis.bridgeM)}});
  if(depth>=1)parts.push({key:'route.basis.cutting',params:{depth}});
  if(height>=1)parts.push({key:'route.basis.embankment',params:{height}});
  return parts.length?parts:[{key:'route.basis.level',params:{}}];
}
export interface RouteReasonContext {
  /** Steepest grade of the selected track class, as a fraction. */
  maxGrade:number;
  /** Formats a price difference in minor units for a sentence ("3,6 Mio."). */
  amount:(minor:number)=>string;
}
const structures=(basis:RouteBasis):string=>[basis.bridgeM>=1?translate('route.what.bridge',{length:Math.round(basis.bridgeM)}):'',basis.tunnelM>=1?translate('route.what.tunnel',{length:Math.round(basis.tunnelM)}):''].filter(Boolean).join(', ');
/** One sentence that says what the option is and why it is offered.
 *  - ground: its earthworks; the default ground detour says what the player's own line would have needed
 *  - tunnel or bridge beside a ground route: its length and the price difference to that route
 *  - tunnel or bridge without a ground route: which limit rules the ground out */
export function routeChoiceReason(option:Pick<CorridorAlternative,'id'|'cost'|'lengthM'|'basis'>,alternatives:readonly CorridorAlternative[],context:RouteReasonContext):RouteText|null {
  const basis=option.basis,ground=groundDefault(alternatives);if(!basis)return null;
  if(basis.kind==='ground') {
    const own=alternatives.find(item=>item.basis?.followsSketch&&item.basis.kind!=='ground')?.basis;
    if(option.id.startsWith('wish:ground-detour:')&&own&&option.id===ground?.id)return {key:`route.reason.detour.${own.kind}`,params:{width:GROUND_DETOUR_WIDTH_M}};
    const parts=routeBasisParts(basis);
    return parts[0]!.key==='route.basis.level'?{key:'route.reason.ground.level',params:{}}:{key:'route.reason.ground',params:{parts:parts.map(routeText).join(' · ')}};
  }
  // Without a ground route the first entry explains why; the others only say what they are.
  if(!ground&&alternatives[0]&&alternatives[0].id!==option.id)return {key:'route.reason.structure.plain',params:{what:structures(basis)}};
  if(!ground)return {key:`route.reason.required.${basis.kind}`,params:{grade:Math.round(context.maxGrade*10000)/100,height:MAX_EMBANKMENT_HEIGHT_M}};
  const difference=routeDifference(option,ground);
  return {key:`route.reason.structure.${difference.cost<0?'cheaper':difference.lengthM<0?'shorter-dearer':'longer-dearer'}`,params:{what:structures(basis),amount:context.amount(Math.abs(difference.cost))}};
}
/** The ground route a tunnel or bridge option is compared with: the first ground option of the list. */
export function groundDefault(alternatives:readonly CorridorAlternative[]):CorridorAlternative|undefined {
  return alternatives.find(item=>item.basis?.role==='ground-default')??alternatives.find(item=>item.basis?.kind==='ground');
}
/** The ground route to offer when the selected option carries a structure that the list shows to be avoidable. */
export function groundSwitch(selected:CorridorAlternative,alternatives:readonly CorridorAlternative[]):CorridorAlternative|null {
  const ground=groundDefault(alternatives);
  return ground&&selected.basis&&selected.basis.kind!=='ground'&&ground.id!==selected.id?ground:null;
}
