import {RAIL_TO_FORMATION_M} from '../rail/station-layout.js';
import type {TerrainEngineeringState,TerrainOperation} from '../domain/operations.js';
import {compileCurve,sampleDistance} from '../rail/geometry.js';
import type {CubicCurve} from '../domain/model.js';
import {STATION_PAD_BLEND_M,STATION_PAD_LEVEL_MARGIN_M,TERRAIN_PATCH_GENERATOR_VERSION} from '../rail/earthworks.js';
import {slopedElevation,slopeVertices,type SlopeVertex} from './earthwork-surface.js';
import type {GridTerrain,TerrainSample} from './terrain.js';
import {benchElevation} from './works-ground.js';

interface AlignmentCache {operation:Extract<TerrainOperation,{kind:'alignment'}>;points:{x:number;y:number;z:number;distanceM:number;tx:number;tz:number}[]}
export const ENGINEERED_PATCH_CELL_M=6;
const clamp01=(value:number)=>Math.max(0,Math.min(1,value));
const smooth=(value:number)=>{const t=clamp01(value);return t*t*(3-2*t);};

/** Deterministic semantic terrain overlay. The persisted operations are authoritative; cached samples are rebuilt on load. */
export class EngineeredTerrain implements GridTerrain {
  readonly columns:number;readonly rows:number;readonly cellM:number;readonly widthM:number;readonly depthM:number;readonly waterLevelM:number|null;
  private state:TerrainEngineeringState;
  private alignments:AlignmentCache[]=[];
  private affected=new Set<string>();
  /** Slope footprint of every version 2 alignment, by operation id. */
  private slopes=new Map<string,ReadonlyMap<number,SlopeVertex>>();
  private readonly slopeCache=new Map<string,ReadonlyMap<number,SlopeVertex>>();
  /** Engineered elevation per fine grid vertex, filled on demand. */
  private vertices=new Map<number,number>();
  private readonly divisions:number;private readonly stepM:number;private readonly fineColumns:number;private readonly fineRows:number;
  constructor(readonly base:GridTerrain,state:TerrainEngineeringState){this.columns=base.columns;this.rows=base.rows;this.cellM=base.cellM;this.widthM=base.widthM;this.depthM=base.depthM;this.waterLevelM=base.waterLevelM;this.divisions=Math.max(1,Math.ceil(this.cellM/ENGINEERED_PATCH_CELL_M));this.stepM=this.cellM/this.divisions;this.fineColumns=(this.columns-1)*this.divisions+1;this.fineRows=(this.rows-1)*this.divisions+1;this.state=structuredClone(state);this.adopt(this.state.operations);}
  get revision():number{return this.state.revision;}
  affectedCellKeys():ReadonlySet<string>{return this.affected;}
  publish(state:TerrainEngineeringState):void {const previous=this.state;this.state=structuredClone(state);try{this.adopt(this.state.operations);}catch(error){this.state=previous;throw error;}}
  private adopt(operations:readonly TerrainOperation[]):void {
    const {alignments,affected}=this.compile(operations),slopes=new Map<string,ReadonlyMap<number,SlopeVertex>>(),used=new Set<string>();
    for(const operation of operations)if(operation.kind==='alignment'&&operation.version===2){const key=JSON.stringify(operation);used.add(key);let footprint=this.slopeCache.get(key);if(!footprint){footprint=slopeVertices(operation,this.stepM,this.fineColumns,this.fineRows);this.slopeCache.set(key,footprint);}slopes.set(operation.id,footprint);}
    for(const key of this.slopeCache.keys())if(!used.has(key))this.slopeCache.delete(key);
    this.alignments=alignments;this.affected=affected;this.slopes=slopes;this.vertices=new Map();
    // A cell belongs to the patch as soon as a slope moves one of its vertices. Across the patch
    // border both sides then use natural ground, so the surface closes without a step.
    const n=this.divisions,seen=new Set<number>();
    for(const footprint of slopes.values())for(const key of footprint.keys()){
      if(seen.has(key))continue;seen.add(key);const gx=key%this.fineColumns,gz=(key-gx)/this.fineColumns,shaped=this.shape(gx,gz);this.vertices.set(key,shaped.elevation);if(!shaped.sloped)continue;
      for(const iz of gz%n===0?[gz/n-1,gz/n]:[Math.floor(gz/n)])for(const ix of gx%n===0?[gx/n-1,gx/n]:[Math.floor(gx/n)])if(ix>=0&&iz>=0&&ix<this.columns-1&&iz<this.rows-1)affected.add(`${ix}:${iz}`);
    }
  }
  sample(x:number,z:number):TerrainSample {
    const original=this.base.sample(x,z),ix=Math.min(Math.floor(x/this.cellM),this.columns-2),iz=Math.min(Math.floor(z/this.cellM),this.rows-2);
    if(!this.affected.has(`${ix}:${iz}`))return original;
    return {...original,elevationM:this.elevationInCell(x,z,ix,iz)};
  }
  /** Surface height seen from inside one engineered cell, also on its border. */
  elevationInCell(x:number,z:number,ix:number,iz:number):number {const {a,b,c,d,u,v}=this.triangle(x,z,ix,iz);return u>=v?a*(1-u)+b*(u-v)+d*v:a*(1-v)+c*(v-u)+d*u;}
  /** Heights of the fine square around a point in an engineered cell, and the position in it. */
  private triangle(x:number,z:number,ix:number,iz:number) {
    const n=this.divisions,localX=(x-ix*this.cellM)/this.stepM,localZ=(z-iz*this.cellM)/this.stepM,sx=Math.min(Math.floor(localX),n-1),sz=Math.min(Math.floor(localZ),n-1),gx=ix*n+sx,gz=iz*n+sz;
    return {a:this.vertex(gx,gz),b:this.vertex(gx+1,gz),c:this.vertex(gx,gz+1),d:this.vertex(gx+1,gz+1),u:localX-sx,v:localZ-sz,x0:ix*this.cellM+sx*this.stepM,z0:iz*this.cellM+sz*this.stepM};
  }
  private vertex(gx:number,gz:number):number {const key=gz*this.fineColumns+gx;let value=this.vertices.get(key);if(value===undefined){value=this.shape(gx,gz).elevation;this.vertices.set(key,value);}return value;}
  /** Applies the saved operations in order to one fine grid vertex. */
  private shape(gx:number,gz:number):{elevation:number;sloped:boolean} {
    const x=gx*this.stepM,z=gz*this.stepM,key=gz*this.fineColumns+gx,original=this.base.sample(x,z);let elevation=original.elevationM,sloped=false;
    for(const operation of this.state.operations) {
      if(x<operation.bounds.minX||x>operation.bounds.maxX||z<operation.bounds.minZ||z>operation.bounds.maxZ)continue;
      if(operation.kind==='station-pad') {
        const sin=Math.sin(operation.orientationRad),cos=Math.cos(operation.orientationRad),dx=x-operation.center.x,dz=z-operation.center.z,along=dx*sin+dz*cos,side=dx*cos-dz*sin,innerAlong=operation.lengthM/2+STATION_PAD_LEVEL_MARGIN_M,innerSide=operation.widthM/2+STATION_PAD_LEVEL_MARGIN_M,outerAlong=innerAlong+STATION_PAD_BLEND_M,outerSide=innerSide+STATION_PAD_BLEND_M;
        if(Math.abs(along)>outerAlong||Math.abs(side)>outerSide)continue;
        const edge=Math.max(0,(Math.abs(along)-innerAlong)/STATION_PAD_BLEND_M,(Math.abs(side)-innerSide)/STATION_PAD_BLEND_M),weight=1-smooth(edge);elevation=elevation+(operation.targetElevationM-elevation)*weight;
      } else if(operation.kind==='works-bench') {
        if(original.waterLevelM!==null&&original.elevationM<original.waterLevelM)continue;
        elevation=benchElevation(operation,x,z,elevation);
      } else if(operation.version===2) {
        const vertex=this.slopes.get(operation.id)?.get(key);if(!vertex||(original.waterLevelM!==null&&original.elevationM<original.waterLevelM))continue;
        const next=slopedElevation(elevation,vertex);if(Math.abs(next-elevation)>1e-9){elevation=next;sloped=true;}
      } else {
        const cache=this.alignments.find(item=>item.operation.id===operation.id)!;let best:{distance2:number;point:AlignmentCache['points'][number]}|null=null;
        for(const point of cache.points){const dx=x-point.x,dz=z-point.z,distance2=dx*dx+dz*dz;if(best===null||distance2<best.distance2)best={distance2,point};}
        if(!best)continue;const distance=Math.sqrt(best.distance2),section=operation.sections.find(item=>best!.point.distanceM>=item.startM-1e-6&&best!.point.distanceM<=item.endM+1e-6);if(!section)continue;
        if(original.waterLevelM!==null&&original.elevationM<original.waterLevelM)continue;
        const target=best.point.y-RAIL_TO_FORMATION_M,depth=Math.abs(target-elevation),inner=operation.formationWidthM/2,outer=inner+operation.shoulderWidthM+depth*1.5;if(distance>=outer)continue;const weight=distance<=inner?1:1-smooth((distance-inner)/(outer-inner));elevation=elevation+(target-elevation)*weight;
      }
    }
    return {elevation,sloped};
  }
  planeAt(x:number,z:number):{dx:number;dz:number;constant:number} {this.sample(x,z);const ix=Math.min(Math.floor(x/this.cellM),this.columns-2),iz=Math.min(Math.floor(z/this.cellM),this.rows-2);if(!this.affected.has(`${ix}:${iz}`))return this.base.planeAt(x,z);const {a,b,c,d,u,v,x0,z0}=this.triangle(x,z,ix,iz),step=this.stepM,dx=(u>=v?b-a:d-c)/step,dz=(u>=v?d-b:c-a)/step;return {dx,dz,constant:a-dx*x0-dz*z0};}
  curveBreakpoints(curve:CubicCurve):number[]{return this.base.curveBreakpoints(curve);}
  private compile(operations:readonly TerrainOperation[]):{alignments:AlignmentCache[];affected:Set<string>} {
    if(this.state.patchGeneratorVersion!==TERRAIN_PATCH_GENERATOR_VERSION)throw new Error('Unsupported terrain patch generator');
    const ids=new Set<string>();for(const operation of operations){if(ids.has(operation.id))throw new Error('Duplicate terrain operation');ids.add(operation.id);}
    const alignments=operations.flatMap(operation=>{if(operation.kind!=='alignment'||operation.version===2)return [];const geometry=compileCurve(operation.curve),count=Math.max(1,Math.ceil(geometry.lengthM/2)),points=Array.from({length:count+1},(_,index)=>{const distanceM=geometry.lengthM*index/count,p=sampleDistance(geometry,distanceM),q=sampleDistance(geometry,Math.min(geometry.lengthM,distanceM+1));return {x:p.x,y:p.y,z:p.z,distanceM,tx:q.x-p.x,tz:q.z-p.z};});return [{operation,points}];}),affected=new Set<string>(),addCell=(ix:number,iz:number)=>{if(ix>=0&&iz>=0&&ix<this.columns-1&&iz<this.rows-1)affected.add(`${ix}:${iz}`);};
    for(const operation of operations)if(operation.kind==='station-pad'||operation.kind==='works-bench'){const minX=Math.max(0,Math.floor(operation.bounds.minX/this.cellM)),maxX=Math.min(this.columns-2,Math.floor(operation.bounds.maxX/this.cellM)),minZ=Math.max(0,Math.floor(operation.bounds.minZ/this.cellM)),maxZ=Math.min(this.rows-2,Math.floor(operation.bounds.maxZ/this.cellM));for(let iz=minZ;iz<=maxZ;iz++)for(let ix=minX;ix<=maxX;ix++)addCell(ix,iz);}else if(operation.kind==='alignment'&&operation.version===1){const cache=alignments.find(item=>item.operation.id===operation.id)!;for(const point of cache.points){const section=operation.sections.find(item=>point.distanceM>=item.startM-1e-6&&point.distanceM<=item.endM+1e-6);if(!section)continue;const influence=operation.formationWidthM/2+operation.shoulderWidthM+section.maxDepthM*1.5,range=Math.ceil(influence/this.cellM)+1,cx=Math.floor(point.x/this.cellM),cz=Math.floor(point.z/this.cellM);for(let dz=-range;dz<=range;dz++)for(let dx=-range;dx<=range;dx++){const ix=cx+dx,iz=cz+dz,nearestX=Math.max(ix*this.cellM,Math.min(point.x,(ix+1)*this.cellM)),nearestZ=Math.max(iz*this.cellM,Math.min(point.z,(iz+1)*this.cellM));if(Math.hypot(point.x-nearestX,point.z-nearestZ)<=influence)addCell(ix,iz);}}}
    return {alignments,affected};
  }
}
