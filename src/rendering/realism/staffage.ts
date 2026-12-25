// Owner D. People, farm animals and moored boats: one BatchedMesh with one atlas, so the
// whole cast costs one draw call plus one in the shadow pass.
import * as THREE from 'three';
import {assetLevel} from './asset-lookup.js';
import {collectBlockedGround,type GroundPlot} from './blocked-ground.js';
import {placeStaffage,staffageCatalogue,type StaffagePlacement} from './staffage-placement.js';
import type {RealismContext,RealismTechnique} from './shared.js';

type World=Parameters<NonNullable<RealismTechnique['worldChanged']>>;
interface Placed {readonly position:THREE.Vector3;readonly instance:number;readonly levels:readonly [number,number];readonly rangeM:number;lod:0|1;shown:boolean}
const TILE=256,DETAIL_M=65,FIGURE_RANGE_M=420,BOAT_RANGE_M=900;

interface Part {readonly id:string;readonly lod:0|1;readonly geometry:THREE.BufferGeometry;readonly image:CanvasImageSource}
function collectParts(scene:THREE.Scene,ids:readonly string[]):Part[] {
  const parts:Part[]=[];
  for(const id of ids){
    const pair:Part[]=[];
    for(const lod of [0,1] as const){
      let mesh:THREE.Mesh|null=null;assetLevel(scene,id,lod)?.traverse(object=>{if(object instanceof THREE.Mesh)mesh??=object;});
      const found=mesh as THREE.Mesh|null,image=(found?.material as THREE.MeshStandardMaterial|undefined)?.map?.image as CanvasImageSource|undefined;
      if(found&&image&&found.geometry.getAttribute('uv'))pair.push({id,lod,geometry:found.geometry,image});
    }
    if(pair.length===2)parts.push(...pair);
  }
  return parts;
}

export class Staffage {
  private mesh:THREE.BatchedMesh|null=null;
  private atlas:THREE.CanvasTexture|null=null;
  private placed:Placed[]=[];
  private world:World|null=null;
  private stale=true;
  private readonly lastCamera=new THREE.Vector3(Infinity,0,0);
  private visibleCount=0;
  constructor(private readonly context:RealismContext){}

  worldChanged(state:World[0],paths:World[1]):void {this.world=[state,paths];this.stale=true;}

  update():void {
    if(this.stale)this.rebuild();
    if(!this.mesh)return;
    this.mesh.visible=this.context.landscape().visible&&this.visibleCount>0;
    const {position}=this.context.camera;if(this.lastCamera.distanceToSquared(position)<9)return;this.lastCamera.copy(position);
    this.visibleCount=0;
    for(const item of this.placed){
      const distance=item.position.distanceTo(position),shown=distance<item.rangeM*(item.shown?1.1:1),lod=distance<DETAIL_M*(item.lod===0?1.25:1)?0:1;
      if(shown!==item.shown){item.shown=shown;this.mesh.setVisibleAt(item.instance,shown);}
      if(lod!==item.lod){item.lod=lod;this.mesh.setGeometryIdAt(item.instance,item.levels[lod]);}
      if(shown)this.visibleCount++;
    }
    this.mesh.visible=this.context.landscape().visible&&this.visibleCount>0;
  }

  release():void {
    if(this.mesh){this.context.scene.remove(this.mesh);this.mesh.dispose();(this.mesh.material as THREE.Material).dispose();this.mesh=null;}
    this.atlas?.dispose();this.atlas=null;this.placed=[];this.visibleCount=0;this.stale=true;this.lastCamera.set(Infinity,0,0);
  }
  diagnostics():Record<string,number|boolean|string|null> {const counts:Record<string,number>={};for(const item of this.placed)counts.total=(counts.total??0)+1;return {staffage:counts.total??0,staffageVisible:this.visibleCount};}

  private rebuild():void {
    if(!this.world)return;this.release();
    const {scene,terrain}=this.context,parts=collectParts(scene,staffageCatalogue.map(entry=>entry.id));
    // Assets arrive after the scene; FjordRenderer reports a world change once they are placed.
    this.stale=false;if(!parts.length)return;
    const loaded=new Set(parts.map(part=>part.id)),[state,paths]=this.world,plots=(scene.children.find(child=>child.userData.roadPlots)?.userData.roadPlots??[]) as GroundPlot[];
    const placements=placeStaffage({terrain,state,paths,plots,blocked:collectBlockedGround(state,paths,plots),solid:collectBlockedGround(state,paths,plots,false)},staffageCatalogue.filter(entry=>loaded.has(entry.id)));
    if(placements.length)this.build(parts,placements);
  }

  private build(parts:readonly Part[],placements:readonly StaffagePlacement[]):void {
    const columns=Math.ceil(Math.sqrt(parts.length)),rows=Math.ceil(parts.length/columns),canvas=document.createElement('canvas');canvas.width=columns*TILE;canvas.height=rows*TILE;
    const paint=canvas.getContext('2d')!;let vertices=0,indices=0;
    for(const part of parts){vertices+=part.geometry.getAttribute('position').count;indices+=part.geometry.index?.count??part.geometry.getAttribute('position').count;}
    const material=new THREE.MeshStandardMaterial({roughness:.92,metalness:0});material.name='staffage';
    const mesh=new THREE.BatchedMesh(placements.length,vertices,indices,material);mesh.name='staffage';mesh.castShadow=true;mesh.receiveShadow=true;mesh.sortObjects=false;mesh.matrixAutoUpdate=false;
    const ids=new Map<string,[number,number]>();
    parts.forEach((part,index)=>{
      const column=index%columns,row=Math.floor(index/columns);paint.drawImage(part.image,column*TILE,row*TILE,TILE,TILE);
      const source=part.geometry,uv=source.getAttribute('uv'),mapped=new Float32Array(uv.count*2),inset=2/TILE;
      // glTF textures are not flipped, so v counts down from the top like the canvas does.
      for(let i=0;i<uv.count;i++){mapped[i*2]=(column+inset+Math.max(0,Math.min(1,uv.getX(i)))*(1-2*inset))/columns;mapped[i*2+1]=(row+inset+Math.max(0,Math.min(1,uv.getY(i)))*(1-2*inset))/rows;}
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',source.getAttribute('position'));geometry.setAttribute('normal',source.getAttribute('normal'));geometry.setAttribute('uv',new THREE.BufferAttribute(mapped,2));
      geometry.setIndex(source.index??Array.from({length:source.getAttribute('position').count},(_,i)=>i));
      const slot=ids.get(part.id)??[0,0];slot[part.lod]=mesh.addGeometry(geometry);ids.set(part.id,slot);
    });
    const atlas=new THREE.CanvasTexture(canvas);atlas.flipY=false;atlas.colorSpace=THREE.SRGBColorSpace;atlas.anisotropy=4;atlas.name='staffage-atlas';material.map=atlas;this.atlas=atlas;
    const dummy=new THREE.Object3D(),boats=new Set(staffageCatalogue.filter(entry=>entry.role==='mooring').map(entry=>entry.id));
    for(const item of placements){
      const levels=ids.get(item.id)!,instance=mesh.addInstance(levels[1]);dummy.position.set(item.x,item.y,item.z);dummy.rotation.set(0,item.rotationY,0);dummy.scale.setScalar(item.scale);dummy.updateMatrix();
      mesh.setMatrixAt(instance,dummy.matrix);mesh.setVisibleAt(instance,false);this.placed.push({position:dummy.position.clone(),instance,levels,rangeM:boats.has(item.id)?BOAT_RANGE_M:FIGURE_RANGE_M,lod:1,shown:false});
    }
    mesh.computeBoundingSphere();mesh.visible=false;this.mesh=mesh;this.context.scene.add(mesh);
  }
}
