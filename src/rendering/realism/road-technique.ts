// Streets of the towns: gives every road the surface of its era and sets street furniture.
// The road mesh belongs to FjordRenderer's town group (../settlement-roads.ts); this technique
// knows the date and the graphics tier. It works only when the world changed, never per frame.
import * as THREE from 'three';
import type {GameState} from '../../domain/model.js';
import type {SettlementAccess} from '../../world/settlement-access.js';
import {describeRoad,roadDetail,roadRole,troddenLanes} from '../../world/road-look.js';
import {currentYear} from '../../simulation/calendar.js';
import {tierAtLeast} from '../graphics-quality.js';
import {dressVillageRoads,dressedTowns,villageRoadsOf} from '../settlement-roads.js';
import {disposeRoadSurfaces} from '../town/roads-material.js';
import {furnitureGeometry,placeFurniture} from '../town/roads-furniture.js';
import {applyEmissive} from './emissive.js';
import {collectBlockedGround,type GroundPlot} from './blocked-ground.js';
import type {RealismContext,RealismShared,RealismTechnique} from './shared.js';

/** Beyond this distance lamps and fences are smaller than a pixel or two. */
const VISIBLE_M=900;

export function createRoads(context:RealismContext,shared:RealismShared):RealismTechnique {
  const {scene,camera,terrain}=context,group=new THREE.Group();group.name='street-furniture';scene.add(group);
  const paint=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.05});paint.name='RF_StreetFurniture';
  // Named like the lamps of the authored models, so the emissive pass lights it at dusk.
  const lamp=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.35});lamp.name='RF_LampStreet:rf-lamp';applyEmissive(lamp,{id:'street-lamp',kind:'building',lod:0},shared);
  let rebuilds=0,world:[Readonly<GameState>,SettlementAccess]|null=null,stale=false,lamps=0,fences=0;
  const enabled=()=>tierAtLeast(shared.quality.groundCover,'medium');
  const clear=()=>{for(const child of [...group.children]){group.remove(child);(child as THREE.Mesh).geometry.dispose();}lamps=fences=0;};
  const townPlots=()=>(scene.children.find(child=>child.userData.roadPlots)?.userData.roadPlots??[]) as (GroundPlot&{id:string;townId:string|null;underConstruction?:boolean})[];
  const furnish=()=>{
    clear();if(!world||!enabled())return;const [state,paths]=world,roads=villageRoadsOf(paths.paths);if(!roads)return;
    const plots=townPlots(),blocked=collectBlockedGround(state,paths,plots);
    for(const town of dressedTowns(roads)){
      const houses=plots.filter(plot=>plot.townId===town.townId).map(plot=>({x:plot.x,z:plot.z,radiusM:plot.footprintRadiusM*plot.scale}));
      const items=placeFurniture(town.roads,houses,town.region,(x,z)=>blocked.clearance(x,z)),{body,heads}=furnitureGeometry(terrain,items);lamps+=items.lamps.length;fences+=items.fences.length;
      if(body){const mesh=new THREE.Mesh(body,paint);mesh.name='street-furniture';mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);}
      if(heads){const mesh=new THREE.Mesh(heads,lamp);mesh.name='RF_LampStreet';group.add(mesh);}
    }
    for(const child of group.children)(child as THREE.Mesh).geometry.computeBoundingSphere();
  };
  return {
    worldChanged(state,paths){
      world=[state,paths];stale=true;
      // Paths added while a town grows come without a description; they are garden paths of their town.
      const known=paths.paths.map(path=>roadDetail(path.points)).find(Boolean);
      const sites=new Set(townPlots().filter(plot=>plot.underConstruction).map(plot=>plot.id));
      const added=paths.paths.filter(path=>!roadDetail(path.points)),lanes=troddenLanes(added);
      if(known)for(const path of added){const id=path.id??`${path.townId}:${path.kind}:${path.entranceId??''}`;describeRoad({path:sites.has(path.entranceId??'')?{...path,site:true}:path,id,role:path.role??(lanes.has(path)?'back':roadRole(id)),region:known.region,farm:paths.paths.some(p=>p.townId===path.townId&&roadDetail(p.points)?.farm),square:null});}
      const roads=villageRoadsOf(paths.paths);if(roads&&dressVillageRoads(roads,{year:currentYear(state)}))rebuilds++;
    },
    // The town group may join the scene after worldChanged; the plots are complete in the next frame.
    update(){
      if(stale){stale=false;furnish();}
      for(const child of group.children){const sphere=(child as THREE.Mesh).geometry.boundingSphere!;child.visible=camera.position.distanceTo(sphere.center)-sphere.radius<VISIBLE_M;}
    },
    qualityChanged(){stale=true;},
    diagnostics:()=>({rebuilds,lamps,fences}),
    dispose(){clear();scene.remove(group);paint.dispose();lamp.dispose();disposeRoadSurfaces();}
  };
}
