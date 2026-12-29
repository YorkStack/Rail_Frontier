import type {GameState,Vec3} from '../domain/model.js';
import {suggestedStationSite,type SuggestedStationSite} from '../rail/station-layout.js';
import {terrainFollowingSketch} from '../rail/terrain-sketch.js';
import {surveyStationForecourt} from '../world/station-forecourt.js';
import type {Terrain} from '../world/terrain.js';

type P={x:number;z:number};
const far=(a:P,b:P)=>Math.hypot(a.x-b.x,a.z-b.z);

/** The towns a line through this town would lead to: its neighbours in the shortest network that joins all towns. */
export function lineNeighbours(towns:readonly P[],index:number):number[] {
  const inside=new Set([0]),links:[number,number][]=[];
  while(inside.size<towns.length){let best:[number,number]|null=null;for(const a of inside)for(let b=0;b<towns.length;b++)if(!inside.has(b)&&(!best||far(towns[a]!,towns[b]!)<far(towns[best[0]]!,towns[best[1]]!)))best=[a,b];if(!best)break;inside.add(best[1]);links.push(best);}
  return links.flatMap(([a,b])=>a===index?[b]:b===index?[a]:[]).sort((a,b)=>far(towns[index]!,towns[a]!)-far(towns[index]!,towns[b]!)).slice(0,2);
}

const LEVEL_BAND_M=16,MAX_BANDS=4;
/** Metres of plain ground track that cost as much as one point of the site score (10,000 in money). */
const TRACK_M_PER_POINT=83;
const dryLevels=(terrain:Terrain,town:P,radiusM=560)=>{
  const levels:Vec3[]=[];
  for(let ring=0;ring*80<=radiusM;ring++)for(let spoke=0,count=ring===0?1:ring*6;spoke<count;spoke++){
    const angle=spoke/count*Math.PI*2,x=town.x+Math.sin(angle)*ring*80,z=town.z+Math.cos(angle)*ring*80;if(x<0||z<0||x>terrain.widthM||z>terrain.depthM)continue;
    const s=terrain.sample(x,z);if(s.waterLevelM===null||s.elevationM>s.waterLevelM+1.2)levels.push({x,y:s.elevationM,z});
  }
  return levels;
};

/** The place the station tool proposes for a town. The player may move and turn it freely.
 *
 * A town can lie high above the valley its railway will follow. So the levels around the town are compared by the
 * route each would need towards the neighbours, and only then the best spot on the winning level is taken.
 * `stationAt` names the rail level of a town that already has a station. */
export function suggestStation(terrain:Terrain,towns:readonly {position:Vec3}[],index:number,lengthM:number,limits:{maxGrade:number;minRadiusM:number},stationAt:(index:number)=>Vec3|null=()=>null):SuggestedStationSite|null {
  const town=towns[index]!.position,forecourt=(center:Vec3,yaw:number)=>surveyStationForecourt(terrain,'survey',center,yaw).valid;
  const targets=lineNeighbours(towns.map(item=>item.position),index).map(other=>{
    const built=stationAt(other);if(built)return [built];
    const levels=dryLevels(terrain,towns[other]!.position),centre=levels[0]??towns[other]!.position,low=levels.reduce((best,p)=>p.y<best.y?p:best,centre);
    return centre.y-low.y>LEVEL_BAND_M?[centre,low]:[centre];
  });
  const floor=Math.min(...dryLevels(terrain,town).map(p=>p.y)),bands=new Map<number,Vec3>();
  for(const point of dryLevels(terrain,town)){const band=Math.floor((point.y-floor)/LEVEL_BAND_M),known=bands.get(band);if(!known||far(point,town)<far(known,town))bands.set(band,point);}
  const search=(level:{min:number;max:number}|null,directions:P[])=>suggestedStationSite(terrain,town,lengthM,directions,forecourt,level);
  const routes=(from:Vec3)=>targets.map(options=>options.map(to=>({to,walk:terrainFollowingSketch({from,to,terrain,...limits})})).sort((a,b)=>(a.walk?.weightedM??Infinity)-(b.walk?.weightedM??Infinity))[0]!);
  let best:{site:SuggestedStationSite;score:number}|null=null;
  const nearest=[...bands.entries()].sort((a,b)=>far(a[1],town)-far(b[1],town)).slice(0,MAX_BANDS);
  for(const [band,point] of nearest){
    const ways=routes(point),directions=ways.map(({to,walk})=>{const toward=walk?.points.find(p=>far(p,point)>=700)??to,d=far(toward,point)||1;return {x:(toward.x-point.x)/d,z:(toward.z-point.z)/d};});
    const site=search(bands.size>1?{min:floor+band*LEVEL_BAND_M,max:floor+(band+1)*LEVEL_BAND_M}:null,directions);if(!site)continue;
    const score=site.earthworkCost/1_000_000+far(site.position,town)/50+(site.forecourt?0:15)+ways.reduce((sum,{to,walk})=>sum+(walk?walk.weightedM:far(point,to)*6)/TRACK_M_PER_POINT,0);
    if(!best||score<best.score)best={site,score};
  }
  return best?.site??search(null,[]);
}

/** A place near a works, or beside the station a town already has: level ground that keeps clear of both. */
export function suggestStationNear(terrain:Terrain,centre:Vec3,state:Pick<GameState,'stations'|'railway'|'industries'>,lengthM:number):SuggestedStationSite|null {
  const taken=[...state.stations.flatMap(station=>{const node=state.railway.nodes.find(item=>item.id===station.nodeId);return node?[{...node.position,clearM:260}]:[];}),...state.industries.map(item=>({...item.position,clearM:190}))];
  return suggestedStationSite(terrain,centre,lengthM,[],(place,yaw)=>taken.every(item=>far(item,place)>=item.clearM)&&surveyStationForecourt(terrain,'survey',place,yaw).valid);
}
