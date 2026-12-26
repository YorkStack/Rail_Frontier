import { createInitialState,norway } from './norway.js';
import { allocateId,type CampaignDefinition,type CubicCurve,type GameState,type Id,type Vec3 } from '../domain/model.js';
import type { GridTerrain } from '../world/terrain.js';
import { EngineeredTerrain } from '../world/engineered-terrain.js';
import { compileCurve } from '../rail/geometry.js';
import { quoteTrack } from '../rail/planner.js';
import { findPath } from '../rail/graph.js';
import { surveyStationSite } from '../rail/station-layout.js';
import { placeStationHandler } from '../application/stations.js';
import { buildAlignmentHandler } from '../application/construction.js';
import type { CommandHandler } from '../application/commands.js';
import type { GameCommand } from '../application/ports.js';
import { addNorwayIndustries } from './industries.js';
import { granliToFjellhavn,previewPlatforms,sundvikToGranli,type AuthoredSection } from './norway-preview-line.js';
import { stationDefinition } from './stations.js';

export const straightCurve=(a:Vec3,b:Vec3):CubicCurve=>({p0:{...a},p1:{x:(2*a.x+b.x)/3,y:(2*a.y+b.y)/3,z:(2*a.z+b.z)/3},p2:{x:(a.x+2*b.x)/3,y:(a.y+2*b.y)/3,z:(a.z+2*b.z)/3},p3:{...b}});

function authoredCurves(section:AuthoredSection):CubicCurve[] {
  const point=([x,y,z]:readonly [number,number,number]):Vec3=>({x,y,z});let from=point(section.start);
  return section.curves.map(([p1,p2,p3])=>{const curve={p0:from,p1:point(p1),p2:point(p2),p3:point(p3)};from={...curve.p3};return curve;});
}

/** A commissioned first line used by the playable preview; the production campaign definition stays data-only.
 * Stations and track go through the construction commands, so they carry the same platforms, earthworks,
 * spans and certificates as anything a player builds. The line is a gift: the opening cash stays whole. */
export function createNorwayPreviewState(terrain:GridTerrain,campaign:CampaignDefinition=norway):GameState {
  const state=createInitialState(campaign),company=structuredClone(state.company),ground=new EngineeredTerrain(terrain,state.operations.terrain);
  const build=<T extends GameCommand>(handler:CommandHandler<T>,command:T)=>{state.company=structuredClone(company);handler(state,command,{terrain:ground,speed:0});ground.publish(state.operations.terrain);};
  for(const [index,{classId,directionDeg}] of previewPlatforms.entries()){
    const definition=stationDefinition(classId)!,{x,z}=state.towns[index]!.position,orientationRad=directionDeg*Math.PI/180,site=surveyStationSite(ground,{x,z},orientationRad,definition.platformLengthM);
    build(placeStationHandler,{type:'placeStation',classId,position:{x,z},orientationRad,expectedRevision:state.railway.revision,quotedCost:definition.purchaseCost+site.earthworkCost});
  }
  const port=(index:number,key:'a'|'b'):Id<'node'>=>{const layout=state.stations[index]!.layout;if(layout.kind!=='single-platform')throw new Error('Preview stations need platforms');return layout.ports.find(item=>item.key===key)!.nodeId;};
  for(const [index,section] of [sundvikToGranli,granliToFjellhavn].entries()){
    const curves=authoredCurves(section),quotes=curves.map(curve=>quoteTrack(compileCurve(curve),ground)),invalid=quotes.flatMap(quote=>quote.reasons);if(invalid.length)throw new Error(`Preview railway is invalid: ${invalid.join(' · ')}`);
    build(buildAlignmentHandler,{type:'buildAlignment',curves,from:{nodeId:port(index,'b')},to:{nodeId:port(index+1,'a')},expectedRevision:state.railway.revision,quotedCost:quotes.reduce((sum,quote)=>sum+quote.cost,0)});
  }
  state.company=company;
  const [sundvik,granli]=state.stations,routeId=allocateId(state,'route'),trainId=allocateId(state,'train');
  state.routes=[{id:routeId,stops:state.stations.map(station=>station.id),mode:'shuttle'}];
  // The first train has just left the platform at Sundvik.
  state.trains=[{id:trainId,routeId,locomotiveId:'nord-2-6-0',vehicleIds:['fjord-passenger-coach','fjord-passenger-coach'],speedMps:0,phase:'running',dwellTicks:0,cargo:[],motion:{path:findPath(state.railway,sundvik!.nodeId,granli!.nodeId)!,leg:1,distanceM:75,arrived:false}}];
  state.operations.trainServices[trainId]={nextStopIndex:1,direction:1,ageDays:0,condition:1,distanceM:0,revenue:0,operatingCosts:0,costRemainder:0};
  addNorwayIndustries(state);state.industries.find(industry=>industry.definitionId==='forest')!.inventory.timber=40;state.industries.find(industry=>industry.definitionId==='sawmill')!.inventory.lumber=14;
  return state;
}
