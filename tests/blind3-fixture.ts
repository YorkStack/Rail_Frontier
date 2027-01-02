/** The third pair of blind games (playtest/blind3): player E's goods railway on the Tyne, built by hand, and the
 * situations of the guided Norwegian game of player F. */
import {RailFrontierGame} from '../src/application/game.js';
import type {GameCommand} from '../src/application/ports.js';
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {europeCampaigns} from '../src/content/europe.js';
import {addRegionalIndustries} from '../src/content/industries.js';
import {createInitialState} from '../src/content/norway.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {stationDefinition} from '../src/content/stations.js';
import type {GameState,Id,Vec3} from '../src/domain/model.js';
import {RailNetwork} from '../src/rail/graph.js';
import {suggestedStationOrientation,surveyStationSite} from '../src/rail/station-layout.js';
import {planSketch,type SketchPlan,type SketchPlanHost} from '../src/ui/sketch-plan.js';

export function tyneByHand(){
  const campaign=europeCampaigns.tyne,base=campaignContentRegistry.resolve({campaignId:campaign.id,campaignVersion:campaign.version,world:campaign.world}).worldGenerator.generate(campaign.world);
  const game=new RailFrontierGame(addRegionalIndustries(createInitialState(campaign),base),base,{initialSpeed:0}),halt=stationDefinition('rural-halt')!;
  const snapshot=()=>game.snapshot() as GameState,dispatch=(command:GameCommand)=>game.dispatch({sequence:snapshot().operations.lastCommandSequence+1,command});
  const works=(definitionId:string)=>snapshot().industries.find(industry=>industry.definitionId===definitionId)!;
  /** A halt where the player clicked: the platform turned towards `toward`, as the station tool does. */
  const stationAt=(position:{x:number;z:number},toward:{x:number;z:number}):Id<'station'>=>{
    const orientationRad=suggestedStationOrientation(game.terrain,position,halt.platformLengthM,toward)??0,site=surveyStationSite(game.terrain,position,orientationRad,halt.platformLengthM);
    const built=dispatch({type:'placeStation',position,orientationRad,classId:halt.id,expectedRevision:snapshot().railway.revision,quotedCost:halt.purchaseCost+site.earthworkCost});if(!built.ok)throw new Error(JSON.stringify(built));
    return snapshot().stations.at(-1)!.id;
  };
  /** The cheapest site on a ring around a place, as a player who tries a few clicks finds. */
  const stationNear=(place:{x:number;z:number},toward:{x:number;z:number},ringM:readonly number[]=[200,300,400]):Id<'station'>=>{
    const spots=ringM.flatMap(radius=>Array.from({length:12},(_,index)=>({x:place.x+Math.cos(index*Math.PI/6)*radius,z:place.z+Math.sin(index*Math.PI/6)*radius}))).flatMap(position=>{try{const orientationRad=suggestedStationOrientation(game.terrain,position,halt.platformLengthM,toward)??0;return [{position,cost:surveyStationSite(game.terrain,position,orientationRad,halt.platformLengthM).earthworkCost}];}catch{return [];}}).sort((a,b)=>a.cost-b.cost);
    for(const spot of spots){try{return stationAt(spot.position,toward);}catch{continue;}}
    throw new Error('no site near the place');
  };
  const ports=(stationId:Id<'station'>)=>{const state=snapshot(),station=state.stations.find(item=>item.id===stationId)!;if(station.layout.kind!=='single-platform')throw new Error('no platform');return station.layout.ports.map(port=>({position:state.railway.nodes.find(node=>node.id===port.nodeId)!.position,outward:port.outward}));};
  /** The rail end of a station that faces a place. */
  const portFacing=(stationId:Id<'station'>,place:{x:number;z:number}):Vec3=>ports(stationId).sort((a,b)=>Math.hypot(a.position.x-place.x,a.position.z-place.z)-Math.hypot(b.position.x-place.x,b.position.z-place.z))[0]!.position;
  const planHost=():SketchPlanHost=>{const state=snapshot(),all=state.stations.flatMap(station=>ports(station.id));
    return {state,terrain:game.terrain,geometry:new RailNetwork(state.railway).geometry,trackClassId:'local',outward:point=>all.find(port=>Math.hypot(port.position.x-point.x,port.position.y-point.y,port.position.z-point.z)<=.001)?.outward??null};};
  const plan=(points:readonly Vec3[],fallback?:()=>Vec3[]):SketchPlan|null=>planSketch(planHost(),points,fallback);
  /** Builds an option of a plan as the track tool's "build" button does. */
  const build=(option:SketchPlan['chosen'])=>dispatch({type:'buildAlignment',curves:option.curves,from:{position:option.curves[0]!.p0},to:{position:option.curves.at(-1)!.p3},quotedCost:option.cost,expectedRevision:snapshot().railway.revision,trackClassId:'local',rulesVersion:ENGINEERING_RULES_VERSION});
  const ground=(x:number,z:number):Vec3=>({x,y:game.terrain.sample(x,z).elevationM,z});
  return {game,get terrain(){return game.terrain;},snapshot,dispatch,works,stationAt,stationNear,ports,portFacing,planHost,plan,build,ground};
}
