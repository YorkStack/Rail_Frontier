/** Ground that decoration must leave free: formation, roads, houses, platforms, forecourts.
 * Pure data without Three.js. Rebuilt after every world change, queried per plant or figure. */
import type {GameState} from '../../domain/model.js';
import type {SettlementAccess} from '../../world/settlement-access.js';
import {compileGraph} from '../../rail/graph.js';

/** A stadium shape: all points within `radiusM` of the segment a–b. */
interface Capsule {ax:number;az:number;bx:number;bz:number;radiusM:number}
export interface GroundPlot {readonly x:number;readonly z:number;readonly footprintRadiusM:number;readonly scale:number}
export interface StationGround {readonly id:string;readonly townId:string|null;readonly x:number;readonly y:number;readonly z:number;readonly yaw:number;readonly lengthM:number}

const CELL_M=24,MARGIN_M=14;
/** Half width of the ballast bed plus the ditch beside it. */
export const TRACK_CLEARANCE_M=4.6;

export class BlockedGround {
  private readonly cells=new Map<number,Capsule[]>();
  private readonly key=(ix:number,iz:number)=>iz*100_000+ix;
  add(ax:number,az:number,bx:number,bz:number,radiusM:number):void {
    const shape={ax,az,bx,bz,radiusM},pad=radiusM+MARGIN_M;
    for(let iz=Math.floor((Math.min(az,bz)-pad)/CELL_M);iz<=Math.floor((Math.max(az,bz)+pad)/CELL_M);iz++)for(let ix=Math.floor((Math.min(ax,bx)-pad)/CELL_M);ix<=Math.floor((Math.max(ax,bx)+pad)/CELL_M);ix++){
      const key=this.key(ix,iz),cell=this.cells.get(key);if(cell)cell.push(shape);else this.cells.set(key,[shape]);
    }
  }
  /** Metres to the nearest blocked shape, negative inside one. Exact up to 14 m, then Infinity. */
  clearance(x:number,z:number):number {
    let nearest=Infinity;
    for(const {ax,az,bx,bz,radiusM} of this.cells.get(this.key(Math.floor(x/CELL_M),Math.floor(z/CELL_M)))??[]){
      const dx=bx-ax,dz=bz-az,length=dx*dx+dz*dz,t=length===0?0:Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/length));
      nearest=Math.min(nearest,Math.hypot(x-ax-dx*t,z-az-dz*t)-radiusM);
    }
    return nearest>MARGIN_M?Infinity:nearest;
  }
}

/** Built stations with the yaw FjordRenderer uses for platform and building. */
export function stationGrounds(state:Readonly<Pick<GameState,'stations'|'railway'>>):StationGround[] {
  const result:StationGround[]=[];
  for(const station of state.stations){
    // A loading point has no platform, building or forecourt.
    const node=state.railway.nodes.find(item=>item.id===station.nodeId);if(!node||station.layout.kind==='works-siding')continue;
    const edge=state.railway.edges.find(item=>item.from===node.id||item.to===node.id),other=edge?state.railway.nodes.find(item=>item.id===(edge.from===node.id?edge.to:edge.from)):undefined;
    const single=station.layout.kind==='single-platform',yaw=station.layout.kind==='single-platform'?station.layout.orientationRad:other?Math.atan2(-(other.position.x-node.position.x),-(other.position.z-node.position.z)):0;
    result.push({id:station.id,townId:station.townId??null,x:node.position.x,y:node.position.y,z:node.position.z,yaw,lengthM:single&&station.layout.kind==='single-platform'?station.layout.pad.lengthM:28});
  }
  return result;
}

export function collectBlockedGround(state:Readonly<Pick<GameState,'stations'|'railway'|'industries'>>,paths:Readonly<Pick<SettlementAccess,'paths'|'forecourts'>>,plots:readonly GroundPlot[],roads=true):BlockedGround {
  const blocked=new BlockedGround();
  for(const track of compileGraph(structuredClone(state.railway) as GameState['railway']).values())for(let i=1;i<track.samples.length;i++){const a=track.samples[i-1]!.position,b=track.samples[i]!.position;blocked.add(a.x,a.z,b.x,b.z,TRACK_CLEARANCE_M);}
  if(roads)for(const path of paths.paths)for(let i=1;i<path.points.length;i++){const a=path.points[i-1]!,b=path.points[i]!;blocked.add(a.x,a.z,b.x,b.z,path.width/2+.25);}
  for(const plot of plots)blocked.add(plot.x,plot.z,plot.x,plot.z,plot.footprintRadiusM*plot.scale*.9);
  for(const industry of state.industries)blocked.add(industry.position.x,industry.position.z,industry.position.x,industry.position.z,16);
  for(const site of stationGrounds(state)){
    // Platform and building stand on local +x; local z runs along the track.
    const cos=Math.cos(site.yaw),sin=Math.sin(site.yaw),at=(x:number,z:number):[number,number]=>[site.x+cos*x+sin*z,site.z-sin*x+cos*z];
    for(const x of [2,5,8])blocked.add(...at(x,-site.lengthM/2+1),...at(x,site.lengthM/2-1),2.6);
    blocked.add(...at(11,-7),...at(11,4),4.6);
  }
  if(roads)for(const court of paths.forecourts)if(court.valid)for(let i=1;i<court.rows.length;i++){const [a,b]=[court.rows[i-1]!,court.rows[i]!];blocked.add((a[0].x+a[1].x)/2,(a[0].z+a[1].z)/2,(b[0].x+b[1].x)/2,(b[0].z+b[1].z)/2,2.1);}
  return blocked;
}
