import type { CubicCurve,GameState,Id,Station,Vec3 } from '../domain/model.js';
import type { Terrain } from '../world/terrain.js';

export const STATION_PAD_WIDTH_M=18;
/** Railhead to the prepared ground below ballast and sleepers. */
export const RAIL_TO_FORMATION_M=.55;
export const STATION_MAX_RELIEF_M=12;
export const STATION_CUT_COST_PER_M3=18_000;
export const STATION_FILL_COST_PER_M3=14_000;

export interface StationSite {
  center:Vec3;portA:Vec3;portB:Vec3;direction:{x:number;z:number};orientationRad:number;lengthM:number;widthM:number;maxReliefM:number;cutVolumeM3:number;fillVolumeM3:number;earthworkCost:number;
}

const normalizeAngle=(angle:number):number=>{
  const wrapped=angle%(Math.PI*2);
  return wrapped<0?wrapped+Math.PI*2:wrapped;
};

export function surveyStationSite(terrain:Terrain,position:{x:number;z:number},orientationRad:number,lengthM:number):StationSite {
  if(!Number.isFinite(position.x)||!Number.isFinite(position.z)||!Number.isFinite(orientationRad)||!Number.isFinite(lengthM)||lengthM<=0)throw new Error('Invalid station placement');
  const angle=normalizeAngle(orientationRad),direction={x:Math.sin(angle),z:Math.cos(angle)},side={x:direction.z,z:-direction.x},half=lengthM/2,halfWidth=STATION_PAD_WIDTH_M/2;
  const planar=[
    position,
    {x:position.x-direction.x*half,z:position.z-direction.z*half},
    {x:position.x+direction.x*half,z:position.z+direction.z*half},
    {x:position.x-direction.x*half+side.x*halfWidth,z:position.z-direction.z*half+side.z*halfWidth},
    {x:position.x-direction.x*half-side.x*halfWidth,z:position.z-direction.z*half-side.z*halfWidth},
    {x:position.x+direction.x*half+side.x*halfWidth,z:position.z+direction.z*half+side.z*halfWidth},
    {x:position.x+direction.x*half-side.x*halfWidth,z:position.z+direction.z*half-side.z*halfWidth}
  ];
  if(planar.some(point=>point.x<0||point.z<0||point.x>terrain.widthM||point.z>terrain.depthM))throw new Error('Station footprint lies outside the map');
  const alongSteps=Math.max(1,Math.ceil(lengthM/10)),acrossSteps=Math.max(1,Math.ceil(STATION_PAD_WIDTH_M/6)),cellArea=lengthM/alongSteps*STATION_PAD_WIDTH_M/acrossSteps,samples:number[]=[];
  for(let alongIndex=0;alongIndex<alongSteps;alongIndex++)for(let acrossIndex=0;acrossIndex<acrossSteps;acrossIndex++){const along=-half+(alongIndex+.5)*lengthM/alongSteps,across=-halfWidth+(acrossIndex+.5)*STATION_PAD_WIDTH_M/acrossSteps,x=position.x+direction.x*along+side.x*across,z=position.z+direction.z*along+side.z*across;samples.push(terrain.sample(x,z).elevationM);}
  const elevations=[...planar.map(point=>terrain.sample(point.x,point.z).elevationM),...samples],maxReliefM=Math.max(...elevations)-Math.min(...elevations);
  if(maxReliefM>STATION_MAX_RELIEF_M)throw new Error(`Station site is too steep (${maxReliefM.toFixed(1)} m relief; maximum ${STATION_MAX_RELIEF_M.toFixed(1)} m)`);
  // Standard track-bed preparation is included in the station price; quote additional site grading here.
  const sorted=[...samples].sort((a,b)=>a-b),y=sorted[Math.floor(sorted.length/2)]!,cutVolumeM3=samples.reduce((sum,elevation)=>sum+Math.max(0,elevation-y)*cellArea,0),fillVolumeM3=samples.reduce((sum,elevation)=>sum+Math.max(0,y-elevation)*cellArea,0),earthworkCost=Math.ceil(cutVolumeM3*STATION_CUT_COST_PER_M3+fillVolumeM3*STATION_FILL_COST_PER_M3);
  return {center:{...position,y},portA:{x:planar[1]!.x,y,z:planar[1]!.z},portB:{x:planar[2]!.x,y,z:planar[2]!.z},direction,orientationRad:angle,lengthM,widthM:STATION_PAD_WIDTH_M,maxReliefM,cutVolumeM3,fillVolumeM3,earthworkCost};
}

/** Find the lowest-relief platform direction at one location. Players can
 * still rotate the preview; this gives steep settlements a useful default. */
export function bestStationOrientation(terrain:Terrain,position:{x:number;z:number},lengthM:number,steps=16):number|null {
  let best:{orientationRad:number;reliefM:number}|null=null;
  for(let index=0;index<steps;index++) {
    const orientationRad=index*Math.PI/steps;
    try {
      const site=surveyStationSite(terrain,position,orientationRad,lengthM);
      if(best===null||site.maxReliefM<best.reliefM)best={orientationRad,reliefM:site.maxReliefM};
    } catch {
      // Other angles at the same location may still be buildable.
    }
  }
  return best?.orientationRad??null;
}

export function straightCurve(from:Vec3,to:Vec3):CubicCurve {
  return {p0:from,p1:{x:(2*from.x+to.x)/3,y:(2*from.y+to.y)/3,z:(2*from.z+to.z)/3},p2:{x:(from.x+2*to.x)/3,y:(from.y+2*to.y)/3,z:(from.z+2*to.z)/3},p3:to};
}

export function stationInternalEdges(station:Station):Set<Id<'edge'>> {
  return new Set(station.layout.kind==='single-platform'?station.layout.internalEdgeIds:station.layout.kind==='works-siding'?station.layout.edgeIds:[]);
}

export function stationHasExternalConnection(state:Pick<GameState,'railway'>,station:Station):boolean {
  // A loading point is built together with the branch that reaches it.
  if(station.layout.kind!=='single-platform')return true;
  const internal=stationInternalEdges(station),ports=new Set(station.layout.ports.map(port=>port.nodeId));
  return state.railway.edges.some(edge=>!internal.has(edge.id)&&(ports.has(edge.from)||ports.has(edge.to)));
}

/** How many metres of extra relief a platform may accept to point straight at its partner instead of across the line. */
export const STATION_PARTNER_BIAS_M=3;

/** Platform direction for a suggested station: low relief, turned toward the partner it will be
 * joined to. A platform across the connecting line forces a sharp bend right behind the station,
 * which is where suggested and reshaped routes used to fail. Every direction is rated by its
 * relief plus up to STATION_PARTNER_BIAS_M for pointing away; without a partner this is
 * bestStationOrientation. */
export function suggestedStationOrientation(terrain:Terrain,position:{x:number;z:number},lengthM:number,partner:{x:number;z:number}|null,steps=16):number|null {
  const distance=partner?Math.hypot(partner.x-position.x,partner.z-position.z):0;
  if(!partner||distance<1)return bestStationOrientation(terrain,position,lengthM,steps);
  // Station angles are compass-like: 0 = +z, 90° = +x.
  const bearing=Math.atan2(partner.x-position.x,partner.z-position.z);let best:{orientationRad:number;score:number}|null=null;
  for(let index=0;index<steps;index++) {
    const orientationRad=index*Math.PI/steps;
    try {
      const score=surveyStationSite(terrain,position,orientationRad,lengthM).maxReliefM+STATION_PARTNER_BIAS_M*(1-Math.abs(Math.cos(orientationRad-bearing)));
      if(best===null||score<best.score-1e-9)best={orientationRad,score};
    } catch {
      // Other angles at the same location may still be buildable.
    }
  }
  return best?.orientationRad??null;
}


/** Every node at which a train calls at this station: the stop of each platform track. */
export function stationStopNodes(station:Station):Id<'node'>[] {
  return station.layout.kind==='single-platform'?[station.layout.stopNodeId,...(station.layout.tracks??[]).map(track=>track.stopNodeId)]:[station.nodeId];
}

/** The loading point of a private siding: a freight stop of one works, without catchment, passengers or building. */
export const isWorksSiding=(station:Pick<Station,'layout'>):boolean=>station.layout.kind==='works-siding';
/** The works a loading point belongs to. */
export const sidingIndustryId=(station:Pick<Station,'layout'>):Id<'industry'>|null=>station.layout.kind==='works-siding'?station.layout.industryId:null;
/** The loading point of an industry's private siding, if it has one. */
export function sidingStation<S extends Pick<Station,'layout'>>(state:{stations:readonly S[]},industryId:Id<'industry'>):S|undefined {
  return state.stations.find(station=>station.layout.kind==='works-siding'&&station.layout.industryId===industryId);
}

/** How far from the town centre a suggested station may stand. */
export const STATION_SEARCH_RADIUS_M=600;
export interface SuggestedStationSite {position:{x:number;z:number};orientationRad:number;earthworkCost:number;forecourt:boolean}

/** Where a beginner's station for a town should stand: dry, nearly level ground close to the centre, with a
 * usable forecourt and room for the lines that leave in `directions` (none, one or two unit vectors). The town centre
 * itself often lies on a slope or on the river bank. Lower score is better; one point is about 10,000 in money.
 * `forecourtFits` is the survey of the world layer, passed in so that this module stays free of it. */
export function suggestedStationSite(terrain:Terrain,town:{x:number;z:number},lengthM:number,directions:readonly {x:number;z:number}[],forecourtFits:(center:Vec3,orientationRad:number)=>boolean,level:{min:number;max:number}|null=null,radiusM=STATION_SEARCH_RADIUS_M):SuggestedStationSite|null {
  const wet=(x:number,z:number)=>{const s=terrain.sample(x,z);return s.waterLevelM!==null&&s.elevationM<=s.waterLevelM+1.2;};
  const inside=(x:number,z:number)=>x>=0&&z>=0&&x<=terrain.widthM&&z<=terrain.depthM;
  const ranked:{position:{x:number;z:number};site:StationSite;score:number}[]=[];
  for(let ring=0;ring*60<=radiusM;ring++)for(let spoke=0,count=ring===0?1:Math.max(6,ring*5);spoke<count;spoke++){
    const angle=spoke/count*Math.PI*2,position={x:town.x+Math.sin(angle)*ring*60,z:town.z+Math.cos(angle)*ring*60};
    if(!inside(position.x,position.z)||wet(position.x,position.z))continue;
    if(level){const y=terrain.sample(position.x,position.z).elevationM;if(y<level.min||y>=level.max)continue;}
    for(let turn=0;turn<16;turn++){
      const orientationRad=turn*Math.PI/8;let site:StationSite;
      try{site=surveyStationSite(terrain,position,orientationRad,lengthM);}catch{continue;}
      // A platform across houses clears them away: stand beside the town, not on it.
      let approach=0,flooded=false,built=0;for(const alongM of [-lengthM/2,-lengthM/4,0,lengthM/4,lengthM/2])built+=terrain.sample(position.x+site.direction.x*alongM,position.z+site.direction.z*alongM).urban;
      // How far each platform end points along each wanted direction; two directions want one end each.
      const facing=(sign:number,to:{x:number;z:number})=>sign*(site.direction.x*to.x+site.direction.z*to.z),[one,two]=directions;
      const forward=!one?1:two?(facing(1,one)+facing(-1,two)>=facing(-1,one)+facing(1,two)?1:-1):facing(1,one)>=0?1:-1;
      const away=!one?0:10*(1-facing(forward,one))+(two?10*(1-facing(-forward,two)):0);
      for(const sign of [-1,1]){
        // An end that a line will use must be able to leave on the ground; a spare end matters less.
        const weight=!one?.5:two||sign===forward?1:.25;
        for(const alongM of [lengthM/2,lengthM/2+80,lengthM/2+180]){
          const x=position.x+site.direction.x*sign*alongM,z=position.z+site.direction.z*sign*alongM;
          if(!inside(x,z)){approach+=weight*6;continue;}
          if(wet(x,z)){if(alongM===lengthM/2)flooded=true;approach+=weight*6;continue;}
          approach+=weight*Math.max(0,Math.abs(terrain.sample(x,z).elevationM-site.center.y)-(alongM-lengthM/2)*.02);
        }
      }
      if(flooded)continue;
      ranked.push({position,site,score:site.earthworkCost/1_000_000+approach+away+built*6+Math.hypot(position.x-town.x,position.z-town.z)/50});
    }
  }
  ranked.sort((a,b)=>a.score-b.score);
  // The forecourt survey is dearer than the ground survey: only the best places are asked.
  const answer=(entry:typeof ranked[number],forecourt:boolean):SuggestedStationSite=>({position:entry.position,orientationRad:entry.site.orientationRad,earthworkCost:entry.site.earthworkCost,forecourt});
  for(const entry of ranked.slice(0,240))if(forecourtFits(entry.site.center,entry.site.orientationRad))return answer(entry,true);
  return ranked[0]?answer(ranked[0],false):null;
}
