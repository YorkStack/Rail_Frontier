/** The works railway: the plant's own track along its fronts and the rake that shuttles on it.
 * Pure and deterministic, never saved, no Three.js. It is scenery: the rake is one rigid body on a
 * straight run, its place a function of the site's own work clock, which stands while the works
 * stands. Nothing here touches the player's network; the link to the loading track is drawn only. */
import type {GameState} from '../../domain/model.js';
import {sidingSpec} from '../../content/sidings.js';
import {turned} from '../../world/works-siting.js';
import type {WorksGround} from './works-placement.js';

export type WorksVehicleId='shared-works-shunter-1900'|'shared-works-ladle-car'|'shared-works-ingot-car'|'shared-works-tub-wagon';
/** Length over buffers of each vehicle, metres. From tools/blender/generate_works_railway.py. */
export const worksVehicleLengthM:Readonly<Record<WorksVehicleId,number>>={'shared-works-shunter-1900':6.74,'shared-works-ladle-car':5.84,'shared-works-ingot-car':6.44,'shared-works-tub-wagon':4.74};
/** The engine a works buys in a given year. A diesel shunter of 1960 is the next entry. */
export const worksShunters:readonly {fromYear:number;model:WorksVehicleId}[]=[{fromYear:0,model:'shared-works-shunter-1900'}];
export const worksShunterFor=(year:number):WorksVehicleId=>[...worksShunters].reverse().find(item=>year>=item.fromYear)!.model;

export interface WorksRailwaySpec {
  /** Centre line of the works track in front of the main building's origin (+z), metres. */
  readonly frontM:number;
  /** The run along the front in x of the main building, from the stock bins to the far end of the last building. */
  readonly fromM:number;readonly toM:number;
  /** Wagons behind the engine at level 1; a level adds one, four at most. */
  readonly wagons:readonly WorksVehicleId[];
  /** Planked crossings of the yard road, as x along the front. */
  readonly crossingsM:readonly number[];
  /** A passage between two buildings of the site, as x along the front: the link to a loading track behind the works
   * runs through it. Without one the link goes round the nearer end of the buildings. */
  readonly passM?:number;
  /** The model that must stand for the site to count as large enough (the rolling mill of a steelworks). */
  readonly needsModel?:string;
  /** Large enough only once the works has its private siding (stands in for level 2 until levels are simulated). */
  readonly needsSiding?:boolean;
}
export const worksRailwaySpecs:Readonly<Record<string,WorksRailwaySpec>>={
  // Hot metal from the cast house to the rolling mill, ingots back: between the building fronts and the loading track.
  steelworks:{frontM:24.6,fromM:40,toM:-111,wagons:['shared-works-ladle-car','shared-works-ingot-car','shared-works-ingot-car'],crossingsM:[14,-60],passM:-41,needsModel:'shared-steel-rolling-mill-1900'},
  // Tubs between the screens and the stock heaps.
  'coal-mine':{frontM:27.6,fromM:-40,toM:30,wagons:['shared-works-tub-wagon','shared-works-tub-wagon','shared-works-tub-wagon'],crossingsM:[6],needsSiding:true},
  'cement-works':{frontM:17.8,fromM:-46,toM:46,wagons:['shared-works-tub-wagon','shared-works-tub-wagon','shared-works-tub-wagon'],crossingsM:[0]}
};
export const WORKS_RAILWAY=Object.freeze({
  /** The rake runs at walking pace and waits at each end. */
  speedMps:2.4,dwellS:16,
  /** A run must be at least this long, on ground that is level to within `stepM` between samples `sampleM` apart. */
  minRunM:44,sampleM:4,stepM:.06,
  /** Gap between the rake and the end of its run. */
  endM:3
});

export interface WorksRailwayRun {
  readonly siteId:string;readonly definitionId:string;
  /** Ends of the track the rake runs on; `a` is the end the engine faces. Rail level. */
  readonly a:{readonly x:number;readonly y:number;readonly z:number};readonly b:{readonly x:number;readonly y:number;readonly z:number};
  readonly lengthM:number;
  /** Models of the rake from the engine backwards, and where each one's middle lies behind the head of the rake. */
  readonly rake:readonly {readonly model:WorksVehicleId;readonly offsetM:number}[];readonly rakeLengthM:number;
  /** How far the head of the rake travels between its two rests. */
  readonly travelM:number;
  /** Seconds of work for a full trip there and back, rests included. */
  readonly cycleS:number;
}
/** Track that is drawn: the run, and the link to the loading track of the private siding. Points at rail level. */
export interface WorksRailwayTrack {readonly siteId:string;readonly kind:'run'|'link';readonly points:readonly {readonly x:number;readonly y:number;readonly z:number}[]}
export interface WorksRailwayCrossing {readonly siteId:string;readonly x:number;readonly y:number;readonly z:number;readonly yaw:number}
export interface WorksRailwayPlan {readonly runs:readonly WorksRailwayRun[];readonly tracks:readonly WorksRailwayTrack[];readonly crossings:readonly WorksRailwayCrossing[];
  /** Sites that would have a works railway but whose ground is not level enough for it (an older company without graded benches). */
  readonly skipped:readonly string[]}

export interface WorksRailwayWorld {
  readonly grounds:readonly WorksGround[];
  readonly state:Readonly<Pick<GameState,'industries'|'stations'|'railway'>>;
  readonly ground:(x:number,z:number)=>number;
  readonly year:number;readonly level:(industryId:string)=>number;
  /** True when the model is in the pack. */
  readonly has:(model:string)=>boolean;
}
/** Rail head above the ground the track lies on. */
export const WORKS_RAIL_M=.32;

export function planWorksRailway(world:WorksRailwayWorld):WorksRailwayPlan {
  const runs:WorksRailwayRun[]=[],tracks:WorksRailwayTrack[]=[],crossings:WorksRailwayCrossing[]=[],skipped:string[]=[];
  for(const industry of world.state.industries) {
    const spec=worksRailwaySpecs[industry.definitionId];if(!spec||!sidingSpec(industry.definitionId)?.worksRailway)continue;
    const mine=world.grounds.filter(item=>item.siteId===industry.id),main=mine[0];if(!main)continue;
    const siding=world.state.stations.find(station=>station.layout.kind==='works-siding'&&station.layout.industryId===industry.id);
    if(spec.needsModel&&!mine.some(item=>item.model===spec.needsModel)||spec.needsSiding&&!siding)continue;
    const engine=worksShunterFor(world.year),models=[engine,...spec.wagons,...(world.level(industry.id)>1?[spec.wagons.at(-1)!]:[])].slice(0,5);if(models.some(model=>!world.has(model)))continue;
    const at=(x:number,z:number)=>{const local=turned(main.yaw,x,z),wx=main.x+local.x,wz=main.z+local.z;return {x:wx,y:world.ground(wx,wz)+WORKS_RAIL_M,z:wz};};
    // The longest level stretch of the front that holds the cast house door (x = 0): on a hillside the works steps
    // down and the track keeps to one step.
    const direction=Math.sign(spec.toM-spec.fromM)||1,count=Math.floor(Math.abs(spec.toM-spec.fromM)/WORKS_RAILWAY.sampleM),samples=Array.from({length:count+1},(_,index)=>{const lx=spec.fromM+direction*index*WORKS_RAILWAY.sampleM;return {lx,...at(lx,spec.frontM)};});
    const door=samples.reduce((best,sample,index)=>Math.abs(sample.lx)<Math.abs(samples[best]!.lx)?index:best,0);let first=door,last=door;
    while(first>0&&Math.abs(samples[first-1]!.y-samples[first]!.y)<=WORKS_RAILWAY.stepM)first--;
    while(last<count&&Math.abs(samples[last+1]!.y-samples[last]!.y)<=WORKS_RAILWAY.stepM)last++;
    const start=samples[first]!,end=samples[last]!,lengthM=(last-first)*WORKS_RAILWAY.sampleM;
    let offset=0;const rake=models.map(model=>{const length=worksVehicleLengthM[model],item={model,offsetM:offset+length/2};offset+=length;return item;}),rakeLengthM=offset;
    if(lengthM<Math.max(WORKS_RAILWAY.minRunM,rakeLengthM+2*WORKS_RAILWAY.endM+12)){skipped.push(industry.id);continue;}
    // One straight in space between the two ends: the bench is level, so it lies on the ground all along.
    const a={x:start.x,y:start.y,z:start.z},b={x:end.x,y:end.y,z:end.z},travelM=lengthM-rakeLengthM-2*WORKS_RAILWAY.endM,cycleS=2*(travelM/WORKS_RAILWAY.speedMps*1.25+WORKS_RAILWAY.dwellS/Math.max(1,world.level(industry.id)));
    runs.push({siteId:industry.id,definitionId:industry.definitionId,a:{x:a.x,y:a.y,z:a.z},b:{x:b.x,y:b.y,z:b.z},lengthM,rake,rakeLengthM,travelM,cycleS});
    tracks.push({siteId:industry.id,kind:'run',points:samples.slice(first,last+1).map(sample=>({x:sample.x,y:sample.y,z:sample.z}))});
    for(const x of spec.crossingsM){const inX=samples[first]!.lx,outX=samples[last]!.lx;if(Math.min(inX,outX)+4<x&&x<Math.max(inX,outX)-4)crossings.push({siteId:industry.id,...at(x,spec.frontM),yaw:main.yaw});}
    // The link to the loading track: a works turnout and a short curve, drawn on the ground between the two tracks.
    if(siding&&siding.layout.kind==='works-siding') {
      const edge=world.state.railway.edges.find(item=>item.id===(siding.layout as {edgeIds:string[]}).edgeIds[0]);if(!edge)continue;
      const local=(point:{x:number;z:number})=>turned(-main.yaw,point.x-main.x,point.z-main.z),p0=local(edge.curve.p0),p3=local(edge.curve.p3),trackZ=(p0.z+p3.z)/2,low=Math.min(p0.x,p3.x),high=Math.max(p0.x,p3.x);
      const xs=[samples[first]!.lx,samples[last]!.lx],runLow=Math.min(...xs),runHigh=Math.max(...xs),points:{x:number;y:number;z:number}[]=[];
      if(trackZ>spec.frontM) {
        // Loading track in front: a crossover of 24 m where both tracks run side by side.
        const from=Math.max(runLow,low)+6,to=from+24;if(to>Math.min(runHigh,high)-2)continue;
        for(let step=0;step<=6;step++){const f=step/6,ease=f*f*(3-2*f);points.push(at(from+24*f,spec.frontM+(trackZ-spec.frontM)*ease));}
      } else {
        // Loading track behind the works: through the passage between the buildings, or round the nearer end of them.
        let path:[number,number][];
        if(spec.passM!==undefined&&spec.passM>runLow+16&&spec.passM<runHigh-16) {
          const pass=spec.passM,side=Math.abs(high-pass)>=Math.abs(low-pass)?1:-1,joinX=Math.max(low+4,Math.min(high-4,pass+side*14));
          path=[[pass+14,spec.frontM],[pass+5,spec.frontM-3],[pass,spec.frontM-12],[pass,trackZ+12],[pass+side*5,trackZ+3],[joinX,trackZ]];
        } else {
          const east=Math.abs(runHigh-high)<=Math.abs(runLow-low),endX=east?runHigh:runLow,side=east?1:-1,out=endX+side*16,joinX=Math.max(low+4,Math.min(high-4,endX+side*4));
          path=[[endX,spec.frontM],[endX+side*9,spec.frontM-2.5],[out,spec.frontM-11],[out+side*2,(spec.frontM+trackZ)/2],[out,trackZ+11],[endX+side*9,trackZ+2.5],[joinX,trackZ]];
        }
        // Cut the corners twice, so the track bends instead of turning.
        for(let pass=0;pass<2;pass++){const smooth:[number,number][]=[path[0]!];for(let index=1;index<path.length;index++){const p=path[index-1]!,q=path[index]!;smooth.push([p[0]*.75+q[0]*.25,p[1]*.75+q[1]*.25],[p[0]*.25+q[0]*.75,p[1]*.25+q[1]*.75]);}smooth.push(path.at(-1)!);path=smooth;}
        for(const [x,z] of path)points.push(at(x,z));
        // Only where the ground lets a track lie.
        if(points.some((point,index)=>index>0&&Math.abs(point.y-points[index-1]!.y)>Math.hypot(point.x-points[index-1]!.x,point.z-points[index-1]!.z)*.1+.1))continue;
      }
      tracks.push({siteId:industry.id,kind:'link',points});
    }
  }
  return {runs,tracks,crossings,skipped};
}

const ease=(f:number)=>f*f*(3-2*f);
/** Where the head of the rake stands after `workS` seconds of work: metres from its rest at `a`, and whether it moves.
 * A trip there, a rest, a trip back, a rest. The same input gives the same place on every machine. */
export function rakeTravel(run:Pick<WorksRailwayRun,'travelM'|'cycleS'>,workS:number):{distanceM:number;moving:boolean;outward:boolean} {
  const cycle=run.cycleS,t=((workS%cycle)+cycle)%cycle,half=cycle/2,trip=run.travelM/WORKS_RAILWAY.speedMps*1.25,phase=t<half?t:t-half,outward=t<half;
  const f=Math.min(1,phase/trip),distanceM=run.travelM*(outward?ease(f):1-ease(f));
  return {distanceM,moving:phase<trip,outward};
}
/** Middle of one vehicle of the rake at a head position, and the heading of the run. */
export function rakeVehicle(run:WorksRailwayRun,index:number,distanceM:number):{x:number;y:number;z:number;yaw:number} {
  const along=(WORKS_RAILWAY.endM+distanceM+run.rake[index]!.offsetM)/run.lengthM,dx=run.b.x-run.a.x,dz=run.b.z-run.a.z;
  // The engine looks toward `a`; models face +z, so the heading is from b to a.
  return {x:run.a.x+dx*along,y:run.a.y+(run.b.y-run.a.y)*along,z:run.a.z+dz*along,yaw:Math.atan2(-dx,-dz)};
}
