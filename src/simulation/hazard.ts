import {climateFor} from '../content/weather.js';
import type {HazardAttributes} from '../domain/events.js';
import type {CubicCurve,GameState,Id,Money} from '../domain/model.js';
import {derivative} from '../rail/constraints.js';
import {compileCurve,sampleDistance} from '../rail/geometry.js';
import type {Terrain} from '../world/terrain.js';

type Span={startM:number;endM:number;kind:'ground'|'bridge'|'tunnel'|'station'};
const STEP_M=10,FOREST=.5,OPEN=.3,CUT_M=2,FIRE_GRADE=.012;

/**
 * What the natural ground does to one edge: forest beside it, open cuttings that drift shut, track low above the water,
 * grades where a hard-working engine throws sparks. Measured once from the terrain as it was before any earthwork, stored
 * with the edge, and never queried again while the game runs. `ground` must be the natural terrain, not the engineered one.
 */
export function surveyHazard(curve:CubicCurve,spans:readonly Span[],ground:Terrain,campaignId:string):HazardAttributes {
  const geometry=compileCurve(curve),climate=climateFor(campaignId),steps=Math.max(1,Math.ceil(geometry.lengthM/STEP_M)),stepM=geometry.lengthM/steps;
  const result:HazardAttributes={version:1,lengthM:geometry.lengthM,groundM:0,forestM:0,openCutM:0,cutDepthM:0,lowM:0,aboveWaterM:null,fireM:0,gradePermille:0,minRadiusM:100_000,elevationM:0};
  let height=0;
  for(let index=0;index<steps;index++) {
    const distanceM=(index+.5)*stepM,position=sampleDistance(geometry,distanceM),span=spans.find(item=>distanceM>=item.startM&&distanceM<=item.endM);
    height+=position.y;
    // Grade and radius from the curve itself, at the parameter nearest this distance.
    let sample=1;while(sample<geometry.samples.length-1&&geometry.samples[sample]!.distanceM<distanceM)sample++;
    const a=geometry.samples[sample-1]!,b=geometry.samples[sample]!,t=b.distanceM===a.distanceM?a.t:a.t+(b.t-a.t)*(distanceM-a.distanceM)/(b.distanceM-a.distanceM),d=derivative(curve,t),horizontal=Math.hypot(d.x,d.z),grade=horizontal<1e-9?0:Math.abs(d.y)/horizontal;
    result.gradePermille=Math.max(result.gradePermille,grade*1000);
    const e=.01,d2=derivative(curve,Math.min(1,t+e)),d1=derivative(curve,Math.max(0,t-e)),turn=Math.abs(Math.atan2(d1.x*d2.z-d1.z*d2.x,d1.x*d2.x+d1.z*d2.z)),arc=horizontal*(Math.min(1,t+e)-Math.max(0,t-e));
    if(turn>1e-6)result.minRadiusM=Math.min(result.minRadiusM,Math.max(1,arc/turn));
    if(!span||span.kind!=='ground')continue;
    result.groundM+=stepM;
    const x=Math.max(0,Math.min(ground.widthM,position.x)),z=Math.max(0,Math.min(ground.depthM,position.z)),natural=ground.sample(x,z),depth=natural.elevationM-position.y;
    if(natural.forest>FOREST)result.forestM+=stepM;
    if(depth>CUT_M&&natural.forest<OPEN)result.openCutM+=stepM;
    result.cutDepthM=Math.max(result.cutDepthM,depth);
    if(natural.waterLevelM!==null){const above=position.y-natural.waterLevelM;result.aboveWaterM=result.aboveWaterM===null?above:Math.min(result.aboveWaterM,above);if(above<climate.floodBenchM)result.lowM+=stepM;}
    if(grade>FIRE_GRADE&&natural.urban<.5&&natural.rock<.6)result.fireM+=stepM;
  }
  result.elevationM=height/steps;
  const round=(value:number)=>Math.round(value*10)/10;
  return {...result,lengthM:round(result.lengthM),groundM:round(result.groundM),forestM:round(result.forestM),openCutM:round(result.openCutM),cutDepthM:round(Math.max(0,result.cutDepthM)),lowM:round(result.lowM),aboveWaterM:result.aboveWaterM===null?null:round(result.aboveWaterM),fireM:round(result.fireM),gradePermille:round(result.gradePermille),minRadiusM:Math.round(result.minRadiusM),elevationM:round(result.elevationM)};
}

/** Survey every edge that has an engineering record and no hazard record yet. Returns how many were surveyed. Older
 * saves come through here once, when they are opened; new track comes through when it is built. */
export function surveyMissingHazards(state:Pick<GameState,'railway'|'operations'|'campaignId'>,ground:Terrain):number {
  let surveyed=0;const {wear,infrastructure}=state.operations;
  for(const edge of state.railway.edges){const record=infrastructure[edge.id];if(!record||wear.hazards[edge.id])continue;wear.hazards[edge.id]=surveyHazard(edge.curve,record.spans,ground,state.campaignId);surveyed++;}
  for(const edgeId of Object.keys(wear.hazards) as Id<'edge'>[])if(!infrastructure[edgeId])delete wear.hazards[edgeId];
  return surveyed;
}

export type HazardKind='forest'|'drift'|'flood'|'fire';
/** Lengths below these are not worth a line in the quote or a place in the director's list. */
export const HAZARD_MIN_M:Readonly<Record<HazardKind,number>>=Object.freeze({forest:40,drift:30,flood:20,fire:60});
/** Physical exposure X of an edge to one hazard, before weather and season: 1 for a typical exposed edge, capped at 4. */
export function exposure(kind:HazardKind,hazard:HazardAttributes,campaignId:string):number {
  const climate=climateFor(campaignId),cap=(value:number)=>Math.max(0,Math.min(4,value));
  switch(kind) {
    case 'forest':return hazard.forestM<HAZARD_MIN_M.forest?0:cap(hazard.forestM/200);
    case 'drift':return hazard.openCutM<HAZARD_MIN_M.drift||hazard.elevationM<climate.driftAboveM?0:cap(hazard.openCutM/120*(1+Math.min(1,hazard.cutDepthM/8)));
    case 'flood':return hazard.lowM<HAZARD_MIN_M.flood||hazard.aboveWaterM===null?0:cap(hazard.lowM/150*(1+Math.max(0,climate.floodBenchM-hazard.aboveWaterM)/climate.floodBenchM));
    case 'fire':return hazard.fireM<HAZARD_MIN_M.fire?0:cap(hazard.fireM/250*(1+Math.min(1,hazard.gradePermille/30)));
  }
}

export interface HazardLine {
  kind:HazardKind;lengthM:number;
  /** The figure the line names: metres of rail above the water, depth of the cutting, or the grade in per mille. */
  figure:number|null;
  exposure:number;
  /** What it costs to avoid the hazard when the line is built, and by which measure. */
  avoid:{measure:'raise'|'snow-shed'|'felled-strip'|'firebreak';cost:Money};
}
/** Share of the exposed stretch's ground cost that each measure costs when it is built with the line. */
export const AVOID_SHARE=Object.freeze({raise:.25,'snow-shed':.4,'felled-strip':.03,firebreak:.02});
/** Hazard lines for a route quote: one per hazard the planned line would have, worst first, each with the price of
 * avoiding it. `groundCostPerM` is the quoted price of a metre of ground track on this line. */
export function hazardLines(hazards:readonly HazardAttributes[],campaignId:string,groundCostPerM:Money):HazardLine[] {
  const total=(pick:(hazard:HazardAttributes)=>number,kind:HazardKind)=>hazards.reduce((sum,hazard)=>sum+(exposure(kind,hazard,campaignId)>0?pick(hazard):0),0),worst=(kind:HazardKind)=>Math.max(0,...hazards.map(hazard=>exposure(kind,hazard,campaignId)));
  const price=(lengthM:number,share:number)=>Math.round(lengthM*groundCostPerM*share),lines:HazardLine[]=[];
  const low=hazards.filter(hazard=>exposure('flood',hazard,campaignId)>0),forestM=total(hazard=>hazard.forestM,'forest'),driftM=total(hazard=>hazard.openCutM,'drift'),lowM=total(hazard=>hazard.lowM,'flood'),fireM=total(hazard=>hazard.fireM,'fire');
  if(lowM>0)lines.push({kind:'flood',lengthM:lowM,figure:Math.min(...low.map(hazard=>hazard.aboveWaterM!)),exposure:worst('flood'),avoid:{measure:'raise',cost:price(lowM,AVOID_SHARE.raise)}});
  if(driftM>0)lines.push({kind:'drift',lengthM:driftM,figure:Math.max(...hazards.map(hazard=>hazard.cutDepthM)),exposure:worst('drift'),avoid:{measure:'snow-shed',cost:price(driftM,AVOID_SHARE['snow-shed'])}});
  if(forestM>0)lines.push({kind:'forest',lengthM:forestM,figure:null,exposure:worst('forest'),avoid:{measure:'felled-strip',cost:price(forestM,AVOID_SHARE['felled-strip'])}});
  if(fireM>0)lines.push({kind:'fire',lengthM:fireM,figure:Math.max(...hazards.map(hazard=>hazard.gradePermille)),exposure:worst('fire'),avoid:{measure:'firebreak',cost:price(fireM,AVOID_SHARE.firebreak)}});
  return lines.sort((a,b)=>b.exposure-a.exposure||a.kind.localeCompare(b.kind));
}
