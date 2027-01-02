import * as THREE from 'three';
import {siteCostShade,type SiteField} from '../rail/station-siting.js';
import type {Terrain} from '../world/terrain.js';

/** What the station tool lays on the ground while a place is chosen: the tint of what the ground costs around the
 * pointer, and the rings within which a town boards and a works loads at the previewed site. */
export interface StationSiting {
  field:SiteField|null;purchaseCost:number;
  rings:{center:{x:number;z:number};radiusM:number;kind:'town'|'works';
    /** A station that stands already: its rings are white, the previewed site's gold and green. */
    existing?:boolean}[];
}
const CHEAP=new THREE.Color('#58c46b'),MIDDLE=new THREE.Color('#e8cf5a'),DEAR=new THREE.Color('#e0603f'),BLOCKED=new THREE.Color('#5a2a22');
export function createStationSiting(data:StationSiting,terrain:Pick<Terrain,'sample'|'widthM'|'depthM'>):THREE.Group {
  const group=new THREE.Group();group.name='station-siting';
  const height=(x:number,z:number)=>terrain.sample(Math.max(0,Math.min(terrain.widthM,x)),Math.max(0,Math.min(terrain.depthM,z))).elevationM;
  if(data.field&&data.field.cells.length) {
    const positions:number[]=[],colors:number[]=[],half=data.field.cellM*.46,color=new THREE.Color();
    for(const cell of data.field.cells) {
      if(cell.earthworkCost===null)color.copy(BLOCKED);else{const shade=siteCostShade(cell.earthworkCost,data.purchaseCost);if(shade<.5)color.copy(CHEAP).lerp(MIDDLE,shade*2);else color.copy(MIDDLE).lerp(DEAR,(shade-.5)*2);}
      const corners=[[-half,-half],[half,-half],[half,half],[-half,half]].map(([dx,dz])=>{const x=cell.x+dx!,z=cell.z+dz!;return [x,height(x,z)+1.2,z] as const;});
      for(const index of [0,1,2,0,2,3]){positions.push(...corners[index]!);colors.push(color.r,color.g,color.b);}
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.3,depthTest:false,side:THREE.DoubleSide}));mesh.renderOrder=6;mesh.name='station-siting-tint';group.add(mesh);
  }
  for(const ring of data.rings) {
    const points=Array.from({length:97},(_,index)=>{const angle=index/96*Math.PI*2,x=ring.center.x+Math.cos(angle)*ring.radiusM,z=ring.center.z+Math.sin(angle)*ring.radiusM;return new THREE.Vector3(x,height(x,z)+3,z);});
    const material=ring.kind==='town'?new THREE.LineBasicMaterial({color:ring.existing?'#ffffff':'#f6dc8c',depthTest:false,transparent:true,opacity:ring.existing?.8:1}):new THREE.LineDashedMaterial({color:ring.existing?'#ffffff':'#9fd8c8',dashSize:40,gapSize:30,depthTest:false,transparent:true,opacity:ring.existing?.7:.85});
    const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),material);line.computeLineDistances();line.renderOrder=9;line.name=`station-siting-ring-${ring.existing?'existing-':''}${ring.kind}`;group.add(line);
  }
  return group;
}
