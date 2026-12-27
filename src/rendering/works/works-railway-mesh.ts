/** Meshes of the works railway: one mesh for all the track of a site, one rigid mesh for its rake.
 * The track is the game's track at a light tier: the same ballast, sleeper and rail colours as
 * track-material.ts, as flat geometry in a single draw, without bed texture or shoulders. */
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {WorksRailwayCrossing,WorksRailwayRun,WorksRailwayTrack} from './works-railway.js';

const COLOURS={ballast:new THREE.Color('#827c6e'),sleeper:new THREE.Color('#4e5145'),rail:new THREE.Color('#647474'),plank:new THREE.Color('#7d6549')};
const GAUGE_HALF_M=.7175,BED_HALF_M=1.45,SLEEPER_M=.82;

/** Track and planked crossings of one site as one mesh with vertex colours, or null when there is none. */
export function buildWorksTrack(tracks:readonly WorksRailwayTrack[],crossings:readonly WorksRailwayCrossing[]):THREE.Mesh|null {
  const positions:number[]=[],colours:number[]=[];
  const quad=(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,d:THREE.Vector3,colour:THREE.Color)=>{for(const p of [a,b,c,a,c,d]){positions.push(p.x,p.y,p.z);colours.push(colour.r,colour.g,colour.b);}};
  /** A box given by its centre line from p to q, half width and the heights of its top and bottom above the rail level of the ends. */
  const beam=(p:THREE.Vector3,q:THREE.Vector3,side:THREE.Vector3,centre:number,half:number,top:number,bottom:number,colour:THREE.Color,ends=false)=>{
    const l=side.clone().multiplyScalar(centre-half),r=side.clone().multiplyScalar(centre+half),up=(v:THREE.Vector3,y:number)=>v.clone().setY(v.y+y);
    const a=up(p.clone().add(l),top),b=up(p.clone().add(r),top),c=up(q.clone().add(r),top),d=up(q.clone().add(l),top),e=up(p.clone().add(l),bottom),f=up(p.clone().add(r),bottom),g=up(q.clone().add(r),bottom),h=up(q.clone().add(l),bottom);
    quad(a,d,c,b,colour);quad(e,h,d,a,colour);quad(b,c,g,f,colour);if(ends){quad(a,b,f,e,colour);quad(c,d,h,g,colour);}
  };
  for(const track of tracks) {
    const points=track.points.map(point=>new THREE.Vector3(point.x,point.y,point.z));let carried=0;
    for(let index=1;index<points.length;index++) {
      const p=points[index-1]!,q=points[index]!,along=q.clone().sub(p),length=Math.hypot(along.x,along.z);if(length<.05)continue;
      const forward=new THREE.Vector3(along.x/length,0,along.z/length),side=new THREE.Vector3(forward.z,0,-forward.x);
      beam(p,q,side,0,BED_HALF_M,-.2,-.42,COLOURS.ballast);
      for(const rail of [-GAUGE_HALF_M,GAUGE_HALF_M])beam(p,q,side,rail,.04,0,-.14,COLOURS.rail);
      // Sleepers keep their spacing across the joints of the polyline.
      for(let s=carried;s<length;s+=SLEEPER_M){const f=s/length,at=p.clone().lerp(q,f),from=at.clone().addScaledVector(forward,-.12).setY(at.y),to=at.clone().addScaledVector(forward,.12).setY(at.y);beam(from,to,side,0,1.15,-.13,-.24,COLOURS.sleeper,true);}
      carried=(carried-length)%SLEEPER_M;if(carried<0)carried+=SLEEPER_M;
    }
  }
  for(const crossing of crossings) {
    // Planks between and beside the rails, across the yard road; the rail heads stay free.
    const at=new THREE.Vector3(crossing.x,crossing.y,crossing.z),forward=new THREE.Vector3(Math.cos(crossing.yaw),0,-Math.sin(crossing.yaw)),side=new THREE.Vector3(forward.z,0,-forward.x),p=at.clone().addScaledVector(forward,-2.6),q=at.clone().addScaledVector(forward,2.6);
    beam(p,q,side,0,GAUGE_HALF_M-.1,-.02,-.2,COLOURS.plank,true);for(const s of [-1,1])beam(p,q,side,s*(GAUGE_HALF_M+.95),.8,-.02,-.2,COLOURS.plank,true);
  }
  if(!positions.length)return null;
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92,metalness:.05}));mesh.name='works-railway-track';mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;return mesh;
}

/** The whole rake as one geometry: the engine at the origin end, facing +z, the wagons behind it toward -z. */
export function buildRakeGeometry(run:WorksRailwayRun,meshOf:(model:string)=>THREE.Mesh|null):{geometry:THREE.BufferGeometry;material:THREE.Material}|null {
  const parts:THREE.BufferGeometry[]=[];let material:THREE.Material|null=null;
  for(const vehicle of run.rake) {
    const mesh=meshOf(vehicle.model);if(!mesh)return null;material??=mesh.material as THREE.Material;
    const part=new THREE.BufferGeometry();for(const name of ['position','normal','uv'])if(mesh.geometry.getAttribute(name))part.setAttribute(name,mesh.geometry.getAttribute(name).clone());
    if(mesh.geometry.index)part.setIndex(mesh.geometry.index.clone());
    // The models look along +z; in the rake each lies its offset behind the head.
    part.applyMatrix4(new THREE.Matrix4().makeTranslation(0,0,-vehicle.offsetM));parts.push(part.index?part.toNonIndexed():part);
  }
  const geometry=mergeGeometries(parts);for(const part of parts)part.dispose();if(!geometry||!material)return null;
  geometry.computeBoundingSphere();return {geometry,material};
}
