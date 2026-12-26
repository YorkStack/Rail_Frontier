import {surfaceMaterial} from './settlement-materials.js';
import * as THREE from 'three';
import type {Terrain} from '../world/terrain.js';
import type {RoadSurface,VillageRoad} from '../world/village-road-seeds.js';
import {roadDetail,roadEra,roadLook,type RoadEra,type RoadLook,type RoadRegion,type TownRoadState} from '../world/road-look.js';
import type {PathPoint} from '../world/settlement-paths.js';
import {roadGeometry} from './town/roads-mesh.js';
import type {FurnitureRoad} from './town/roads-furniture.js';
import {roadSurfaceMaterial} from './town/roads-material.js';
export {villageRoadSeeds,streetEra} from '../world/village-road-seeds.js';
export function roadMaterial(surface:RoadSurface,southwest=false):THREE.MeshStandardMaterial {
 const material=surfaceMaterial(surface,southwest);material.transparent=true;material.polygonOffset=true;material.polygonOffsetFactor=-2;material.polygonOffsetUnits=-2;
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('void main() {','varying vec2 roadUV;\nvoid main() {\nroadUV=uv;');
  shader.fragmentShader=shader.fragmentShader.replace('void main() {','varying vec2 roadUV;uniform float roadWidth;\nvoid main() {');
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\ndiffuseColor.a*=smoothstep(0.,.22,roadUV.x)*smoothstep(0.,.22,roadWidth-roadUV.x);');shader.uniforms.roadWidth={value:material.userData.width};
 };
 material.customProgramCacheKey=()=>`road-tile-${surface}`;return material;
}

/** Era that matches a plain surface name, for callers that pass no year. */
const eraOfSurface=(surface:RoadSurface):RoadEra=>surface==='asphalt'?'motor':surface==='gravel'?'interwar':'steam';
const meshSurface=(look:RoadLook):RoadSurface=>look.surface==='setts'?'cobbles':look.surface==='earth'?'dirt':look.surface==='tar'?'asphalt':look.surface;
export interface DressedTown {readonly townId:string;readonly region:RoadRegion;readonly roads:readonly FurnitureRoad[]}
interface RoadGroup {readonly terrain:Terrain;readonly roads:readonly VillageRoad[];readonly region:RoadRegion;signature:string;towns:DressedTown[]}
/** Last mesh data of each town, found by its first road. A house built in one town leaves the
 * roads of the others alone; their data goes to the GPU again without being computed again. */
const kept=new WeakMap<readonly PathPoint[],{terrain:Terrain;roads:readonly FurnitureRoad[];geometry:THREE.BufferGeometry|null}>();
function townGeometry(terrain:Terrain,roads:readonly FurnitureRoad[]):THREE.BufferGeometry|null {
 const key=roads[0]!.points,old=kept.get(key);
 if(old&&old.terrain===terrain&&old.roads.length===roads.length&&old.roads.every((road,i)=>{const now=roads[i]!;return road.points===now.points&&road.width===now.width&&road.role===now.role&&road.square===now.square&&JSON.stringify(road.look)===JSON.stringify(now.look);}))return old.geometry;
 const geometry=roadGeometry(terrain,roads);kept.set(key,{terrain,roads,geometry});return geometry;
}
const groups=new WeakMap<THREE.Object3D,RoadGroup>(),groupOf=new WeakMap<readonly PathPoint[],THREE.Group>();

/** Streets and paths of all towns, one mesh per town. Corridors come checked from the planner
 * and are drawn as they are; a curve added here could cut through a house.
 * With `town` every road gets its own era. Without it the passed surface names decide. */
export function createVillageRoads(terrain:Terrain,planned:readonly VillageRoad[],southwest=false,town?:TownRoadState):THREE.Group {
 const group=new THREE.Group();group.name='village-roads';
 const roads=planned.flatMap(road=>[road,...(roadDetail(road.points)?.islands??[]).map(i=>({points:i.points,width:i.width,surface:road.surface}))]);
 const region=roads.map(r=>roadDetail(r.points)?.region).find(r=>r!==undefined)??(southwest?'arizona':'norway');
 groups.set(group,{terrain,roads,region,signature:'',towns:[]});for(const road of roads)groupOf.set(road.points,group);
 dressVillageRoads(group,town);return group;
}
/** The drawn group a planned path belongs to. */
export const villageRoadsOf=(paths:readonly {points:readonly PathPoint[]}[]):THREE.Group|undefined=>{for(const path of paths){const group=groupOf.get(path.points);if(group)return group;}return undefined;};
export const dressedTowns=(group:THREE.Object3D):readonly DressedTown[]=>groups.get(group)?.towns??[];
/** Give every road the look of its era. Does nothing when no road looks different from before. */
export function dressVillageRoads(group:THREE.Group,town?:TownRoadState):boolean {
 const entry=groups.get(group);if(!entry)return false;
 const byTown=new Map<string,FurnitureRoad[]>(),looks:string[]=[];
 for(const road of entry.roads){
  if(road.points.length<2)continue;
  const detail=roadDetail(road.points),role=detail?.role??road.role??(road.width<=2.3?'footpath':'lane'),id=detail?.id??road.id??'';
  const era=town?roadEra(id,town,role):eraOfSurface(road.surface),look=roadLook(role,era,detail?.region??entry.region,detail?.farm??false,detail?.path.site??false),townId=detail?.path.townId??road.townId??'';
  looks.push(role+era);const list=byTown.get(townId)??[];list.push({points:road.points,width:road.width,widths:detail?.path.widths,role,look,id,era,farm:detail?.farm??false,square:detail?.square??null});byTown.set(townId,list);
 }
 const signature=looks.join();if(signature===entry.signature)return false;entry.signature=signature;
 for(const child of [...group.children]){group.remove(child);if(child instanceof THREE.Mesh)child.geometry.dispose();}
 entry.towns=[...byTown].map(([townId,list])=>({townId,region:entry.region,roads:list}));
 for(const [townId,list] of byTown){
  const geometry=townGeometry(entry.terrain,list);if(!geometry)continue;
  const principal=list.find(r=>r.role==='main')??list.find(r=>r.role!=='footpath')??list[0]!,mesh=new THREE.Mesh(geometry,roadSurfaceMaterial(entry.region==='arizona'));
  mesh.name='village-road-'+meshSurface(principal.look);mesh.userData.townId=townId;mesh.receiveShadow=true;mesh.renderOrder=-1;group.add(mesh);
 }
 return true;
}
