/** Headless replay of a beginner's first network: three suggested halts, then the game's own route suggestions. */
import {RailFrontierGame} from '../src/application/game.js';
import {europeCampaigns} from '../src/content/europe.js';
import {addRegionalIndustries,createNorwayGameState} from '../src/content/industries.js';
import {createInitialState,norway} from '../src/content/norway.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import {stationDefinition} from '../src/content/stations.js';
import {trackClasses} from '../src/content/track-classes.js';
import type {GameState,Vec3} from '../src/domain/model.js';
import {suggestStation} from '../src/ui/suggest-station.js';
import {suggestedStationOrientation,surveyStationSite} from '../src/rail/station-layout.js';
import {surveyStationForecourt} from '../src/world/station-forecourt.js';
import {ENGINEERING_RULES_VERSION} from '../src/content/engineering-rules.js';
import {suggestRoute,suggestSketch} from '../src/ui/suggest-route.js';
import {planLikeInterface,type openingWorld} from './opening-fixture.js';

export type Region='norway'|'rhine'|'tyne';
export function firstNetwork(region:Region,siting:'centre'|'suggested',maxLines=2,order:'stations-first'|'one-by-one'|'none'='stations-first',/** Changes the new company before the game takes it, for example to found a career. */prepare:(state:GameState)=>void=()=>{}){
  const campaign=region==='norway'?norway:europeCampaigns[region],terrain=campaignContentRegistry.resolve({campaignId:campaign.id,campaignVersion:campaign.version,world:campaign.world}).worldGenerator.generate(campaign.world);
  const initial=region==='norway'?createNorwayGameState(campaign):addRegionalIndustries(createInitialState(campaign),terrain);prepare(initial);
  const game=new RailFrontierGame(initial,terrain,{initialSpeed:0}),halt=stationDefinition('rural-halt')!;
  const dispatch=(command:Parameters<typeof game.dispatch>[0]['command'])=>game.dispatch({sequence:game.snapshot().operations.lastCommandSequence+1,command});
  const stations:{town:string;price:number;forecourt:boolean;offM:number;ms:number}[]=[];
  const placeStation=(index:number)=>{const town=game.snapshot().towns[index]!;
    const placed=game.snapshot().stations.map(station=>game.snapshot().railway.nodes.find(node=>node.id===station.nodeId)!.position).sort((a,b)=>Math.hypot(a.x-town.position.x,a.z-town.position.z)-Math.hypot(b.x-town.position.x,b.z-town.position.z));
    const partner=placed[0]??game.snapshot().towns[(index+1)%game.snapshot().towns.length]!.position,fits=(center:Vec3,yaw:number)=>surveyStationForecourt(game.terrain,'survey',center,yaw).valid,started=performance.now();
    const found=siting==='suggested'?suggestStation(game.terrain,game.snapshot().towns,index,halt.platformLengthM,trackClasses.local.constraints,other=>{const state=game.snapshot(),station=state.stations.find(item=>item.townId===state.towns[other]!.id);return station?state.railway.nodes.find(node=>node.id===station.nodeId)!.position:null;}):null,position=found?.position??{x:town.position.x,z:town.position.z},ms=performance.now()-started;
    const orientationRad=found?.orientationRad??suggestedStationOrientation(game.terrain,position,halt.platformLengthM,partner)??0,site=surveyStationSite(game.terrain,position,orientationRad,halt.platformLengthM),price=halt.purchaseCost+site.earthworkCost;
    const built=dispatch({type:'placeStation',position,orientationRad,classId:halt.id,expectedRevision:game.snapshot().railway.revision,quotedCost:price});if(!built.ok)throw new Error(`${town.name}: ${JSON.stringify(built)}`);
    stations.push({town:town.name,price:price/100,forecourt:fits(site.center,orientationRad),offM:Math.hypot(position.x-town.position.x,position.z-town.position.z),ms});
  };
  const tangentsFor=(points:readonly Vec3[])=>{const state=game.snapshot(),all=state.stations.flatMap(station=>station.layout.kind==='single-platform'?station.layout.ports:[]),at=(point:Vec3)=>all.find(port=>{const node=state.railway.nodes.find(item=>item.id===port.nodeId)!;return Math.hypot(node.position.x-point.x,node.position.z-point.z)<.001;})!.outward,a=at(points[0]!),b=at(points.at(-1)!);return {start:a,end:{x:-b.x,z:-b.z}};};
  const lines:{pair:string;points:number;ok:boolean;price:number;lengthKm:number;bridgeM:number;tunnelM:number;ms:number}[]=[];
  const buildLine=():boolean=>{
    const state=game.snapshot(),suggestion=suggestRoute(state);if(!suggestion)return false;const name=(id:string)=>state.towns.find(town=>town.id===state.stations.find(station=>station.id===id)?.townId)?.name;
    const started=performance.now(),sketch=suggestSketch(state,game.terrain,suggestion,trackClasses.local.constraints),attempt=(points:Vec3[])=>planLikeInterface({game,tangentsFor} as unknown as ReturnType<typeof openingWorld>,points).chosen,chosen=attempt(sketch.points)??(sketch.fallback?attempt(sketch.fallback()):null);
    lines.push({pair:`${name(suggestion.from.stationId)}–${name(suggestion.to.stationId)}`,points:sketch.points.length,ok:Boolean(chosen),price:(chosen?.cost??0)/100,lengthKm:(chosen?.lengthM??0)/1000,bridgeM:chosen?.basis?.bridgeM??0,tunnelM:chosen?.basis?.tunnelM??0,ms:performance.now()-started});
    if(!chosen)return false;
    const built=dispatch({type:'buildAlignment',curves:chosen.curves,from:{position:chosen.curves[0]!.p0},to:{position:chosen.curves.at(-1)!.p3},quotedCost:chosen.cost,expectedRevision:state.railway.revision,trackClassId:'local',rulesVersion:ENGINEERING_RULES_VERSION});
    if(!built.ok){lines.at(-1)!.ok=false;lines.at(-1)!.pair+=' build: '+JSON.stringify(built);return false;}
    return true;
  };
  const towns=game.snapshot().towns.length;
  if(order==='stations-first'){for(let i=0;i<towns;i++)placeStation(i);for(let i=0;i<maxLines&&buildLine();i++);}
  else if(order==='one-by-one')for(let i=0;i<towns;i++){placeStation(i);if(i>0&&i<=maxLines&&!buildLine())break;}
  return {game,stations,lines,placeStation,buildLine,dispatch};
}
