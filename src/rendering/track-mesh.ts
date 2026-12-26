import * as THREE from 'three';
import { sampleDistance,type TrackGeometry } from '../rail/geometry.js';
import type { Terrain } from '../world/terrain.js';
import {createDetailedTrackMaterials,createTrackMaterials,detailedTrack} from './realism/track-material.js';
import {BED_REACH,BED_SHOULDER,bedCoordinate,bedSection,rightOf} from './realism/ballast-bed.js';
import type {RealismShared} from './realism/shared.js';
import type {TrackOptions} from './turnout-layout.js';

/** Track of one railway edge. The look follows the terrain detail tier: when the player moves
 * between low and medium/high the group rebuilds its own meshes, because FjordRenderer only
 * rebuilds tracks when the railway changes. */
export function createTrack(geometry:TrackGeometry,terrain:Terrain,realism?:RealismShared,options?:TrackOptions):THREE.Group {
  const group=new THREE.Group();group.name='derived-rail-track';
  if(!realism){addFlatTrack(group,geometry,undefined,options);addPiers(group,geometry,terrain,createTrackMaterials().bridge);return group;}
  let detailed=false,swapping=false,unsubscribe=()=>{};
  const build=()=>{
    detailed=detailedTrack(realism);
    if(detailed)addDetailedTrack(group,geometry,terrain,realism,options);else addFlatTrack(group,geometry,realism,options);
    // The deck is .9 m deep below the railhead; detailed piers end under it.
    addPiers(group,geometry,terrain,createTrackMaterials(realism).bridge,detailed?.9:0);
    // The owner disposes the geometries of a discarded track group; stop listening then.
    (group.children[0] as THREE.Mesh).geometry.addEventListener('dispose',()=>{if(!swapping)unsubscribe();});
  };
  build();
  unsubscribe=realism.subscribe(()=>{
    if(detailedTrack(realism)===detailed)return;
    swapping=true;for(const child of [...group.children]){group.remove(child);if(child instanceof THREE.InstancedMesh)child.dispose();if(child instanceof THREE.Mesh)child.geometry.dispose();}swapping=false;
    build();
  });
  return group;
}

function addSleepers(group:THREE.Group,geometry:TrackGeometry,material:THREE.Material,box:THREE.BoxGeometry,offsetY:number,gaps:readonly (readonly [number,number])[]=[]):THREE.InstancedMesh {
  // Turnout timbers replace the ordinary sleepers inside a gap.
  const places=Array.from({length:Math.floor(geometry.lengthM/.7)},(_,i)=>i*.7).filter(s=>!gaps.some(([from,to])=>s>=from-.2&&s<=to+.2)),count=places.length,sleepers=new THREE.InstancedMesh(box,material,count),dummy=new THREE.Object3D();
  places.forEach((s,i)=>{const p=sampleDistance(geometry,s),q=sampleDistance(geometry,s+.1);dummy.position.set(p.x,p.y+offsetY,p.z);dummy.rotation.set(0,Math.atan2(q.x-p.x,q.z-p.z),0);dummy.updateMatrix();sleepers.setMatrixAt(i,dummy.matrix);});
  sleepers.computeBoundingSphere();group.add(sleepers);return sleepers;
}

function addFlatTrack(group:THREE.Group,geometry:TrackGeometry,realism?:RealismShared,options?:TrackOptions):void {
  const materials=createTrackMaterials(realism);
  function ribbon(offset:number,width:number,height:number,material:THREE.Material):void {
    const positions:number[]=[],indices:number[]=[];
    for(let i=0;i<geometry.samples.length;i++) {
      const sample=geometry.samples[i]!,p=sample.position,[nx,nz]=rightOf(geometry,sample.distanceM);
      for(const side of [-1,1])positions.push(p.x+nx*(offset+side*width/2),p.y+height,p.z+nz*(offset+side*width/2));
      if(i>0){const a=(i-1)*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
    }
    const meshGeometry=new THREE.BufferGeometry();meshGeometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));meshGeometry.setIndex(indices);meshGeometry.computeVertexNormals();group.add(new THREE.Mesh(meshGeometry,material));
  }
  ribbon(0,4.5,-.36-(options?.bedDropM??0),materials.ballast);ribbon(-.7175,.15,0,materials.rail);ribbon(.7175,.15,0,materials.rail);
  addSleepers(group,geometry,materials.sleeper,new THREE.BoxGeometry(2.6,.16,.23),-.13,options?.sleeperGaps);
}

/** Rail cross section as [offset, height above railhead, coordinate for the shader], left to
 * right. The railhead stays at height 0, exactly where trains run. */
const RAIL_PROFILE=[[-.085,-.17,-2],[-.052,-.04,-1.1],[-.052,0,-1],[.052,0,1],[.052,-.04,1.1],[.085,-.17,2]] as const;

/** The underside lies in the ballast and is left out: thousands of sleepers, two triangles each. */
function sleeperBox():THREE.BoxGeometry {
  const box=new THREE.BoxGeometry(2.6,.2,.25),index=box.getIndex()!,normal=box.getAttribute('normal'),kept:number[]=[];
  for(let i=0;i<index.count;i+=3)if(normal.getY(index.getX(i))>-.5)kept.push(index.getX(i),index.getX(i+1),index.getX(i+2));
  box.setIndex(kept);box.clearGroups();return box;
}

/** Curve samples are at most 5 m apart. Straight track does not need them all: keep a sample
 * when the line has left the straight continuation by 8 mm, or after 25 m. */
function thinned(geometry:TrackGeometry):TrackGeometry['samples'] {
  const all=geometry.samples,kept=[all[0]!];
  for(let i=1;i<all.length-1;i++){
    const from=kept[kept.length-1]!,next=all[i+1]!,span=next.distanceM-from.distanceM;
    let straight=span<=25;
    for(let k=i;straight&&k>0&&all[k]!.distanceM>from.distanceM;k--){
      const t=(all[k]!.distanceM-from.distanceM)/span,p=all[k]!.position,a=from.position,b=next.position;
      straight=Math.hypot(a.x+(b.x-a.x)*t-p.x,a.y+(b.y-a.y)*t-p.y,a.z+(b.z-a.z)*t-p.z)<.008;
    }
    if(!straight)kept.push(all[i]!);
  }
  if(all.length>1)kept.push(all[all.length-1]!);
  return kept;
}

/** Ballast and both rails in one mesh, so an edge costs two draw calls instead of four. */
function addDetailedTrack(group:THREE.Group,geometry:TrackGeometry,terrain:Terrain,realism:RealismShared,options?:TrackOptions):void {
  const materials=createDetailedTrackMaterials(realism),samples=thinned(geometry),positions:number[]=[],normals:number[]=[],sides:number[]=[],bed:number[]=[],indices:number[]=[];
  const extrude=(profile:readonly (readonly [number,number,number])[],centre:number,rail:number):void=>{
    const segments=profile.length-1,start=positions.length/3,stride=segments*2;
    samples.forEach((sample,row)=>{
      const p=sample.position,[nx,nz]=rightOf(geometry,sample.distanceM);
      for(let s=0;s<segments;s++){
        const a=profile[s]!,b=profile[s+1]!,length=Math.hypot(b[0]-a[0],b[1]-a[1]),out=-(b[1]-a[1])/length,up=(b[0]-a[0])/length;
        for(const point of [a,b]){
          // The railhead is slightly crowned, which spreads the sun over it.
          const crown=rail===1&&Math.abs(point[2])===1&&a[2]===-1&&b[2]===1?point[2]*.22:out;
          positions.push(p.x+nx*(centre+point[0]),p.y+point[1],p.z+nz*(centre+point[0]));normals.push(nx*crown,up,nz*crown);sides.push(nx,nz,point[0],rail);bed.push(point[2],sample.distanceM,0);
        }
        if(row>0){const c=start+(row-1)*stride+s*2,d=c+stride;indices.push(c,d,c+1,c+1,d,d+1);}
      }
    });
  };
  // The bed follows the ground at every sample: a slumped shoulder, then a strip on the
  // terrain on which the shader leaves only stray stones. Normals are smooth across it.
  let previous=-1;
  for(const sample of geometry.samples){
    const section=bedSection(geometry,terrain,sample.distanceM);
    const half=(side:0|1)=>{const toe=section.toe[side],bank=section.bank[side],end=section.natural?Math.max(BED_REACH,toe+.5,bank+.8):toe;return [1.3,BED_SHOULDER,(BED_SHOULDER+toe)/2,toe,...(bank?[toe+(bank-toe)*.33,toe+(bank-toe)*.68,bank]:[toe+(end-toe)*.25,toe+(end-toe)*.5,toe+(end-toe)*.75]),end];};
    // How much earth shows where no stone lies: only on the slope of an embankment.
    const earth=(side:0|1)=>section.bank[side]?[0,0,.4,1,1,1,.55,0]:[0,0,0,0,0,0,0,0],soil=[...earth(0).reverse(),0,...earth(1)];
    const offsets=[...half(0).reverse().map(value=>-value),0,...half(1)],heights=offsets.map(offset=>section.height(offset)),start=positions.length/3;
    offsets.forEach((offset,column)=>{
      const a=Math.max(0,column-1),b=Math.min(offsets.length-1,column+1),run=offsets[b]!-offsets[a]!,slope=run>.01?(heights[b]!-heights[a]!)/run:0,length=Math.hypot(slope,1);
      positions.push(section.x+section.rightX*offset,section.y+heights[column]!-(options?.bedDropM??0),section.z+section.rightZ*offset);normals.push(-section.rightX*slope/length,1/length,-section.rightZ*slope/length);
      sides.push(section.rightX,section.rightZ,offset,section.natural?0:-1);bed.push(bedCoordinate(section,offset),sample.distanceM,soil[column]!);
      if(previous>=0&&column>0){const c=previous+column-1,d=start+column-1;indices.push(c,d,c+1,c+1,d,d+1);}
    });
    previous=start;
  }
  extrude(RAIL_PROFILE,-.7175,1);extrude(RAIL_PROFILE,.7175,1);
  const mesh=new THREE.BufferGeometry();mesh.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));mesh.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));mesh.setAttribute('rtSide',new THREE.Float32BufferAttribute(sides,4));mesh.setAttribute('rtBed',new THREE.Float32BufferAttribute(bed,3));mesh.setIndex(indices);
  // The shader widens the ribbon at a distance, so culling needs some slack.
  mesh.computeBoundingSphere();mesh.boundingSphere!.radius+=40;
  const way=new THREE.Mesh(mesh,materials.way);way.name='track-permanent-way';way.receiveShadow=true;group.add(way);
  addSleepers(group,geometry,materials.sleeper,sleeperBox(),-.17,options?.sleeperGaps).receiveShadow=true;
}

function addPiers(group:THREE.Group,geometry:TrackGeometry,terrain:Terrain,material:THREE.Material,below=0):void {
  const box=new THREE.BoxGeometry(1,1,1),supports:THREE.Matrix4[]=[],dummy=new THREE.Object3D();
  for(let s=12;s<geometry.lengthM;s+=18){const p=sampleDistance(geometry,s),ground=terrain.sample(p.x,p.z).elevationM;
    if(p.y-ground>7){dummy.position.set(p.x,(p.y-below+ground)/2,p.z);dummy.rotation.set(0,0,0);dummy.scale.set(2.4,p.y-below-ground,2.4);dummy.updateMatrix();supports.push(dummy.matrix.clone());}
  }
  // Most track stands on the ground; an empty mesh would still hold a geometry per edge.
  if(!supports.length){box.dispose();return;}
  const piers=new THREE.InstancedMesh(box,material,supports.length);supports.forEach((matrix,i)=>piers.setMatrixAt(i,matrix));piers.computeBoundingSphere();group.add(piers);
}

/** Lightweight derived catenary for authoritative electrified edges. */
/** `_realism` is passed by the renderer so mast and wire materials can be shared per scene. */
export function createElectrification(geometry:TrackGeometry,_realism?:RealismShared):THREE.Group {
  const group=new THREE.Group();group.name='derived-route-electrification';
  const contactHeight=6.94,messengerHeight=7.27;
  const steel=new THREE.MeshStandardMaterial({color:'#57645f',roughness:.72,metalness:.45}),wireMaterial=new THREE.LineBasicMaterial({color:'#343d3a'}),mastGeometry=new THREE.BoxGeometry(1,1,1),beamGeometry=new THREE.BoxGeometry(1,1,1),supportDistances:number[]=[];
  for(let distance=18;distance<geometry.lengthM-8;distance+=48)supportDistances.push(distance);
  const masts=new THREE.InstancedMesh(mastGeometry,steel,supportDistances.length*2),beams=new THREE.InstancedMesh(beamGeometry,steel,supportDistances.length),dummy=new THREE.Object3D();
  supportDistances.forEach((distance,index)=>{
    const p=sampleDistance(geometry,distance),q=sampleDistance(geometry,Math.min(geometry.lengthM,distance+1)),heading=Math.atan2(q.x-p.x,q.z-p.z),nx=Math.cos(heading),nz=-Math.sin(heading);
    for(const side of [-1,1]){dummy.position.set(p.x+nx*side*2.35,p.y+3.81,p.z+nz*side*2.35);dummy.rotation.set(0,heading,0);dummy.scale.set(.16,7.62,.16);dummy.updateMatrix();masts.setMatrixAt(index*2+(side===1?1:0),dummy.matrix);}
    dummy.position.set(p.x,p.y+messengerHeight,p.z);dummy.rotation.set(0,heading,0);dummy.scale.set(4.86,.13,.13);dummy.updateMatrix();beams.setMatrixAt(index,dummy.matrix);
  });
  masts.computeBoundingSphere();beams.computeBoundingSphere();group.add(masts,beams);
  const points:number[]=[],step=Math.max(4,Math.min(12,geometry.lengthM/16));let previous=sampleDistance(geometry,0);
  for(let distance=step;distance<geometry.lengthM+step;distance+=step){const p=sampleDistance(geometry,Math.min(distance,geometry.lengthM));points.push(previous.x,previous.y+contactHeight,previous.z,p.x,p.y+contactHeight,p.z,previous.x,previous.y+messengerHeight,previous.z,p.x,p.y+messengerHeight,p.z);previous=p;}
  for(let distance=18;distance<geometry.lengthM-8;distance+=24){const p=sampleDistance(geometry,distance);points.push(p.x,p.y+contactHeight,p.z,p.x,p.y+messengerHeight,p.z);}
  const wires=new THREE.BufferGeometry();wires.setAttribute('position',new THREE.Float32BufferAttribute(points,3));group.add(new THREE.LineSegments(wires,wireMaterial));
  return group;
}
