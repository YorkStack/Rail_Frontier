// Owner D. Geometry that exists only for the shadow pass: cheap stand-ins for vegetation and
// houses, and railway earthworks.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {GridTerrain} from '../../world/terrain.js';
import {assetLevel} from './asset-lookup.js';
import {EngineeredTerrain,ENGINEERED_PATCH_CELL_M} from '../../world/engineered-terrain.js';

/** Light-space square that the shadow map covers this frame. */
export interface ShadowFit {readonly center:THREE.Vector3;readonly right:THREE.Vector3;readonly up:THREE.Vector3;readonly sun:THREE.Vector3;readonly halfM:number}

interface SceneryRecord {assetId:string;category:string;x:number;y:number;z:number;scale?:number;matrix:THREE.Matrix4}
interface SceneryRuntime {records:SceneryRecord[]}
interface BuildingPlot {assetId:string;x:number;y:number;z:number;rotationY:number;scale:number}
interface Species {near:THREE.InstancedMesh|null;widthM:number;heightM:number}

const CELL_M=200,NEAR_M=360,UNDERSTOREY_M=420,NEAR_CAP=2600,FAR_CAP=9000;

/** A six-sided spindle, 1 m wide and high. Twelve triangles read as a conifer or a round
 * crown once the shadow is only a few texels wide. */
function spindle():THREE.BufferGeometry {
  const positions:number[]=[0,1,0,0,.06,0],index:number[]=[];
  for(let i=0;i<6;i++){const angle=i/6*Math.PI*2;positions.push(Math.cos(angle)*.42,.3,Math.sin(angle)*.42);}
  for(let i=0;i<6;i++){const a=2+i,b=2+(i+1)%6;index.push(0,b,a,1,a,b);}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(index);return geometry;
}

/** Replaces the shadows of detailed vegetation (3,282 triangles per tree) and houses with
 * their LOD1 shape, culled to the view, and gives trees beyond the detail distance a shadow
 * at all. One draw call per asset instead of one per material. */
export class StandInCasters {
  readonly group=new THREE.Group();
  instances=0;
  private scenery:THREE.Object3D|null=null;
  private buildings:THREE.Object3D|null=null;
  private readonly species=new Map<string,Species>();
  private readonly cells=new Map<string,SceneryRecord[]>();
  private readonly muted:THREE.Mesh[]=[];
  private far:THREE.InstancedMesh|null=null;
  private readonly material=new THREE.MeshBasicMaterial();
  private readonly lastCamera=new THREE.Vector3(Infinity,0,0);
  private readonly lastRotation=new THREE.Quaternion();
  private readonly lastCenter=new THREE.Vector3();
  private lastHalfM=0;

  constructor(private readonly scene:THREE.Scene){this.group.name='shadow-only-stand-ins';}

  update(camera:THREE.PerspectiveCamera,fit:ShadowFit):void {
    // FjordRenderer replaces these groups after track, road and asset changes.
    let scenery:THREE.Object3D|null=null,buildings:THREE.Object3D|null=null;
    for(const child of this.scene.children){if(child.userData.scenery)scenery=child;else if(child.userData.roadPlots)buildings=child;}
    if(scenery!==this.scenery||buildings!==this.buildings){this.release();this.scenery=scenery;this.buildings=buildings;this.adopt();}
    this.group.visible=this.species.size>0&&(this.scenery?.visible??this.buildings?.visible??false);if(!this.group.visible)return;
    const tolerance=Math.max(6,fit.halfM*.04);
    if(this.lastHalfM===fit.halfM&&this.lastCamera.distanceToSquared(camera.position)<tolerance*tolerance&&this.lastCenter.distanceToSquared(fit.center)<tolerance*tolerance&&this.lastRotation.angleTo(camera.quaternion)<.02)return;
    this.lastCamera.copy(camera.position);this.lastRotation.copy(camera.quaternion);this.lastCenter.copy(fit.center);this.lastHalfM=fit.halfM;
    this.select(camera,fit,tolerance);
  }

  /** Hands shadow casting back to the scenery itself (tier low, dispose). */
  release():void {
    for(const mesh of this.muted)mesh.castShadow=true;this.muted.length=0;
    for(const species of this.species.values())if(species.near){this.group.remove(species.near);species.near.geometry.dispose();species.near.dispose();}
    if(this.far){this.group.remove(this.far);this.far.geometry.dispose();this.far.dispose();this.far=null;}
    this.species.clear();this.cells.clear();this.scenery=null;this.buildings=null;this.instances=0;this.lastCamera.set(Infinity,0,0);
  }
  dispose():void {this.release();this.material.dispose();}

  private adopt():void {
    const plants=(this.scenery?.userData.scenery as SceneryRuntime|undefined)?.records??[],dummy=new THREE.Object3D();
    const houses=((this.buildings?.userData.roadPlots??[]) as BuildingPlot[]).map((plot):SceneryRecord=>{
      dummy.position.set(plot.x,plot.y,plot.z);dummy.rotation.set(0,plot.rotationY,0);dummy.scale.setScalar(plot.scale);dummy.updateMatrix();
      return {assetId:plot.assetId,category:'building',x:plot.x,y:plot.y,z:plot.z,scale:plot.scale,matrix:dummy.matrix.clone()};
    });
    const totals=new Map<string,number>();for(const record of [...plants,...houses])totals.set(record.assetId,(totals.get(record.assetId)??0)+1);
    for(const [id,total] of totals){
      const level=assetLevel(this.scene,id,1);if(!level)continue;
      const parts:THREE.BufferGeometry[]=[];
      level.traverse(object=>{if(!(object instanceof THREE.Mesh))return;const source=object.geometry as THREE.BufferGeometry,part=new THREE.BufferGeometry();part.setAttribute('position',source.getAttribute('position').clone());if(source.index)part.setIndex(source.index.clone());parts.push(part);});
      const merged=parts.length?mergeGeometries(parts,false):null;parts.forEach(part=>part.dispose());if(!merged)continue;
      merged.computeBoundingBox();const size=merged.boundingBox!.getSize(new THREE.Vector3());
      const near=new THREE.InstancedMesh(merged,this.material,Math.min(total,NEAR_CAP));near.name=`shadow-only:${id}`;this.prepare(near);
      this.species.set(id,{near,widthM:(size.x+size.z)/2,heightM:merged.boundingBox!.max.y});
    }
    if(!this.species.size)return;
    for(const record of [...plants,...houses]){if(!this.species.has(record.assetId))continue;const key=`${Math.floor(record.x/CELL_M)}:${Math.floor(record.z/CELL_M)}`,cell=this.cells.get(key);if(cell)cell.push(record);else this.cells.set(key,[record]);}
    for(const root of [this.scenery,this.buildings])root?.traverse(object=>{if(object instanceof THREE.InstancedMesh&&object.castShadow){object.castShadow=false;this.muted.push(object);}});
    this.far=new THREE.InstancedMesh(spindle(),this.material,Math.max(1,Math.min(plants.length,FAR_CAP)));this.far.name='shadow-only:distant-crowns';this.prepare(this.far);
  }
  private prepare(mesh:THREE.InstancedMesh):void {mesh.count=0;mesh.castShadow=true;mesh.receiveShadow=false;mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;mesh.userData.noReflection=true;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.group.add(mesh);}

  private select(camera:THREE.PerspectiveCamera,fit:ShadowFit,tolerance:number):void {
    camera.updateMatrixWorld();
    const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)),bound=new THREE.Sphere(),scale=new THREE.Matrix4();
    const far=this.far!,lean=Math.min(6,Math.hypot(fit.sun.x,fit.sun.z)/Math.max(.05,fit.sun.y)),flat=Math.hypot(fit.sun.x,fit.sun.z)||1,awayX=-fit.sun.x/flat,awayZ=-fit.sun.z/flat;
    const counts=new Map<string,number>();let farCount=0;
    const {x:cx,z:cz}=fit.center,reach=fit.halfM*1.5+300,offset=new THREE.Vector3();
    for(let iz=Math.floor((cz-reach)/CELL_M);iz<=Math.floor((cz+reach)/CELL_M);iz++)for(let ix=Math.floor((cx-reach)/CELL_M);ix<=Math.floor((cx+reach)/CELL_M);ix++)for(const record of this.cells.get(`${ix}:${iz}`)??[]){
      offset.set(record.x,record.y,record.z).sub(fit.center);if(Math.abs(offset.dot(fit.right))>fit.halfM+15||Math.abs(offset.dot(fit.up))>fit.halfM+25)continue;
      const distance=Math.hypot(record.x-camera.position.x,record.y-camera.position.y,record.z-camera.position.z);
      const building=record.category==='building';if(!building&&record.category!=='tree'&&distance>UNDERSTOREY_M)continue;
      const species=this.species.get(record.assetId);if(!species)continue;
      const size=record.scale??1,heightM=species.heightM*size,shadowM=heightM*lean;
      bound.center.set(record.x+awayX*shadowM*.5,record.y+heightM*.4,record.z+awayZ*shadowM*.5);bound.radius=heightM*.6+shadowM*.5+tolerance+distance*.025;
      if(!frustum.intersectsSphere(bound))continue;
      const count=counts.get(record.assetId)??0;
      if((building||distance<NEAR_M)&&species.near&&count<species.near.instanceMatrix.count){species.near.setMatrixAt(count,record.matrix);counts.set(record.assetId,count+1);}
      else if(!building&&farCount<far.instanceMatrix.count){scale.makeScale(species.widthM,species.heightM,species.widthM).premultiply(record.matrix);far.setMatrixAt(farCount++,scale);}
    }
    this.instances=farCount;
    for(const [id,species] of this.species)if(species.near){const count=counts.get(id)??0;this.instances+=count;this.commit(species.near,count);}
    this.commit(far,farCount);
  }
  private commit(mesh:THREE.InstancedMesh,count:number):void {
    // An InstancedMesh with count 0 still costs a draw call.
    mesh.count=count;mesh.visible=count>0;if(!count)return;
    mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,count*16);mesh.instanceMatrix.needsUpdate=true;
  }
}

/** Railway cuttings and embankments near the camera. Natural slopes stay out on purpose: the
 * baked mask shades them with a soft edge, and a clipped patch of hillside in the shadow map
 * would draw a hard, straight border over it. The 25 m mask cannot resolve earthworks. */
export class EarthworkCaster {
  readonly mesh=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial());
  private source:THREE.BufferGeometry|null=null;
  private range='';
  triangles=0;
  constructor(private readonly terrain:GridTerrain){this.mesh.name='shadow-only-earthworks';this.mesh.castShadow=true;this.mesh.frustumCulled=false;this.mesh.matrixAutoUpdate=false;this.mesh.userData.noReflection=true;}
  update(landscape:THREE.Mesh,fit:ShadowFit,maxHalfM:number):void {
    const wanted=landscape.visible&&fit.halfM<=maxHalfM&&this.terrain instanceof EngineeredTerrain;this.mesh.visible=wanted&&this.triangles>0;if(!wanted)return;
    const {columns,rows,cellM}=this.terrain,step=4,reachM=fit.halfM*1.5,low=(value:number)=>Math.floor((value-reachM)/cellM/step)*step,high=(value:number)=>Math.ceil((value+reachM)/cellM/step)*step;
    const x0=low(fit.center.x),x1=high(fit.center.x),z0=low(fit.center.z),z1=high(fit.center.z),source=landscape.geometry,range=`${x0}:${x1}:${z0}:${z1}`;
    if(source===this.source&&range===this.range)return;this.source=source;this.range=range;
    // Edited cells follow the base grid in the terrain's vertex buffer, one fine patch each.
    const divisions=Math.max(1,Math.ceil(cellM/ENGINEERED_PATCH_CELL_M)),index:number[]=[];let base=columns*rows;
    for(const key of (this.terrain as EngineeredTerrain).affectedCellKeys()){
      const [x,z]=key.split(':').map(Number) as [number,number];
      if(x>=x0&&x<x1&&z>=z0&&z<z1)for(let j=0;j<divisions;j++)for(let i=0;i<divisions;i++){const a=base+j*(divisions+1)+i,b=a+1,c=a+divisions+1,d=c+1;index.push(a,d,b,a,c,d);}
      base+=(divisions+1)*(divisions+1);
    }
    this.dropGeometry();const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',source.getAttribute('position'));geometry.setIndex(index);this.mesh.geometry=geometry;this.triangles=index.length/3;this.mesh.visible=this.triangles>0;
  }
  /** The position buffer belongs to the drawn terrain and must survive our geometry. */
  private dropGeometry():void {this.mesh.geometry.deleteAttribute('position');this.mesh.geometry.dispose();}
  dispose():void {this.dropGeometry();(this.mesh.material as THREE.Material).dispose();}
}
