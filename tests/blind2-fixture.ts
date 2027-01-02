/** The second blind game (playtest/blind2, player A): Norway's three towns joined and served, then a halt of the
 * player's own at the forest with its short branch. */
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {RailFrontierGame} from '../src/application/game.js';
import {stationDefinition} from '../src/content/stations.js';
import {trackClasses} from '../src/content/track-classes.js';
import type {GameCommand} from '../src/application/ports.js';
import type {GameState,Id} from '../src/domain/model.js';
import {RailNetwork} from '../src/rail/graph.js';
import {suggestedStationOrientation,surveyStationSite} from '../src/rail/station-layout.js';
import {chainDistance,chainPoint,lineChain,nearestLinePoint} from '../src/rail/turnout.js';
import {bestBranch,BRANCH_REACH_M} from '../src/ui/branch-suggest.js';
import {quickServicePlan,runQuickService,type QuickServiceOffer} from '../src/ui/quick-service.js';
import {firstNetwork} from './first-network-fixture.js';

export function forestStation(trains=true){
  const {game}=firstNetwork('norway','suggested',2),terrain=game.terrain,halt=stationDefinition('rural-halt')!;
  const dispatch=(command:GameCommand)=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command}),snapshot=()=>game.snapshot() as Readonly<GameState>;
  if(trains)for(let index=0;index<2;index++){const offer=quickServicePlan(snapshot()) as QuickServiceOffer;if(offer.kind!=='ready')throw new Error(JSON.stringify(offer));const started=runQuickService(offer,dispatch);if(!started.ok)throw new Error(JSON.stringify(started));}
  const works=(definitionId:string)=>snapshot().industries.find(industry=>industry.definitionId===definitionId)!;
  const branchFor=(state:GameState,stationId:Id<'station'>)=>bestBranch(state,terrain,new RailNetwork(state.railway).geometry,trackClasses.local,stationId);
  /** A halt of the player's own near a place, with the short branch the track tool offers for it: the cheapest spot on a
   * ring around the place that can be joined to the line, as a player who tries a few clicks finds. */
  const haltNear=(place:{x:number;z:number},ringM=[120,160,200,260],accept:(position:{x:number;z:number})=>boolean=()=>true,/** A place known to work is tried first: every try plans a branch. */first:(position:{x:number;z:number})=>boolean=()=>false):Id<'station'>=>{
    const state=snapshot(),spots=ringM.flatMap(radius=>Array.from({length:12},(_,index)=>({x:place.x+Math.cos(index*Math.PI/6)*radius,z:place.z+Math.sin(index*Math.PI/6)*radius}))).filter(accept).flatMap(position=>{
      // Beside a line the station tool lays the platform along it, as the player's click did.
      const geometry=new RailNetwork(state.railway).geometry,near=nearestLinePoint(state,geometry,position,BRANCH_REACH_M),chain=near&&near.distanceM>40?lineChain(state,geometry,near.edgeId):null,tangent=near&&chain?chainPoint(chain,geometry,chainDistance(chain,near.edgeId,near.edgeDistanceM)).tangent:null;
      const orientationRad=tangent?Math.atan2(tangent.z,tangent.x):suggestedStationOrientation(terrain,position,halt.platformLengthM,place)??0;try{const site=surveyStationSite(terrain,position,orientationRad,halt.platformLengthM);return [{position,orientationRad,cost:halt.purchaseCost+site.earthworkCost}];}catch{return [];}}).sort((a,b)=>Number(!first(b.position))-Number(!first(a.position))||a.cost-b.cost);
    for(const spot of spots){
      const command:GameCommand={type:'placeStation',position:spot.position,orientationRad:spot.orientationRad,classId:halt.id,expectedRevision:state.railway.revision,quotedCost:spot.cost};
      // Tried on a copy first: a halt that cannot be joined to the line is not the situation.
      const trial=new RailFrontierGame(structuredClone(state) as GameState,terrain,{initialSpeed:0});if(!trial.dispatch({sequence:state.operations.lastCommandSequence+1,command}).ok)continue;
      const copy=trial.snapshot() as GameState;if(!branchFor(copy,copy.stations.at(-1)!.id))continue;
      if(dispatch(command).ok){if(process.env.DEBUG_FIXTURE)console.log('halt at',spot);return snapshot().stations.at(-1)!.id;}
    }
    throw new Error('no halt near the place');
  };
  const connect=(stationId:Id<'station'>):void=>{
    const state=snapshot() as GameState,offer=branchFor(state,stationId);if(!offer)throw new Error('no branch');
    const built=dispatch({type:'buildAlignment',curves:offer.curves,from:{position:offer.curves[0]!.p0},to:{position:offer.curves.at(-1)!.p3},quotedCost:offer.cost,expectedRevision:state.railway.revision,trackClassId:'local',rulesVersion:ENGINEERING_RULES_VERSION});if(!built.ok)throw new Error(JSON.stringify(built));
  };
  /** The blind player's halt at the forest sign, joined to the line by the branch the track tool offers. West of the forest the ground is flat and the branch short. */
  const forestHalt=():Id<'station'>=>{const forest=works('forest').position,id=haltNear(forest,[120,160,200,260],()=>true,position=>Math.abs(position.x-(forest.x-120))<1&&Math.abs(position.z-forest.z)<1);connect(id);return id;};
  return {forestHalt,game,terrain,dispatch,snapshot,works,haltNear,connect,network:()=>new RailNetwork(snapshot().railway)};
}
