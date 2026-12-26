/** Street surface of one town as a single draped mesh.
 *
 * All roads of a town become one distance field on a metre grid: every vertex knows how far it
 * lies from the nearest road edge. Junctions therefore merge without seams or overlapping
 * ribbons, their corners are rounded, and a new asphalt street can meet an old gravel lane. */
import * as THREE from 'three';
import type {Terrain} from '../../world/terrain.js';
import type {PathPoint,RoadRole,TownSquare} from '../../world/settlement-paths.js';
import type {CarriageSurface,FootSurface,RoadLook} from '../../world/road-look.js';

export interface DressedRoad {
 readonly points:readonly PathPoint[];readonly width:number;readonly widths?:readonly number[]|undefined;
 readonly role:RoadRole;readonly look:RoadLook;readonly square?:TownSquare|null;
}
export const ROAD_LIFT_M=.16;
/** Half width of the trodden strip inside the wider corridor that stays free around a footpath. */
const FOOT_HALF_M={door:.62,cut:.72} as const;
/** Rounding of street corners: how far two edges reach out to each other, metres. */
const FILLET_M=2.6,REACH_M=2.3;
/** Roads higher in the list pass through a junction; the others end at its edge. */
const RANK:Readonly<Record<RoadRole,number>>={main:4,station:3,lane:2,back:1,track:1,footpath:0};
const CARRIAGE:Readonly<Record<CarriageSurface,number>>={earth:0,gravel:1,setts:2,tar:3,asphalt:3};
const FOOT:Readonly<Record<FootSurface,number>>={earth:0,gravel:1,slabs:2,brick:3};

/** Room for pavements shrinks with the street, so a narrow place keeps a usable carriageway. */
export const pavementAt=(width:number,look:RoadLook):number=>Math.max(0,Math.min(look.pavementM,(width-3.3)/2));
const softMin=(a:number,b:number)=>{const h=Math.max(FILLET_M-Math.abs(a-b),0)/FILLET_M;return Math.min(a,b)-h*h*FILLET_M/4;};
/** Signed distance to a polygon, negative inside. */
function polygonDistance(p:PathPoint,corners:readonly PathPoint[]):number {
 let best=Infinity,inside=false;
 for(let i=0,j=corners.length-1;i<corners.length;j=i++){const a=corners[i]!,b=corners[j]!,dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));best=Math.min(best,Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz));if((a.z>p.z)!==(b.z>p.z)&&p.x<(b.x-a.x)*(p.z-a.z)/(b.z-a.z)+a.x)inside=!inside;}
 return inside?-best:best;
}

/** Ends that lead nowhere: start and end of each road that no other road comes near. */
function freeEnds(roads:readonly DressedRoad[]):[boolean,boolean][] {
 const near=(p:PathPoint,own:number)=>roads.some((road,r)=>r!==own&&road.role!=='footpath'&&road.points.some((b,i)=>{if(!i)return false;const a=road.points[i-1]!,dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz)<4;}));
 return roads.map((road,r)=>road.role==='footpath'?[false,false]:[!near(road.points[0]!,r),!near(road.points.at(-1)!,r)]);
}
const smooth01=(t:number)=>{const v=Math.max(0,Math.min(1,t));return v*v*(3-2*v);};

export function roadGeometry(terrain:Terrain,roads:readonly DressedRoad[]):THREE.BufferGeometry|null {
 let area=0;for(const road of roads)for(let i=1;i<road.points.length;i++)area+=Math.hypot(road.points[i]!.x-road.points[i-1]!.x,road.points[i]!.z-road.points[i-1]!.z)*(road.width+2);
 const step=area>36000?1.35:area>20000?1.15:1,columns=Math.ceil(terrain.widthM/step)+64,index=new Map<number,number>();
 const ends=freeEnds(roads),lengths=roads.map(road=>road.points.reduce((sum,p,i)=>i?sum+Math.hypot(p.x-road.points[i-1]!.x,p.z-road.points[i-1]!.z):0,0));
 // Nearest point of every road at every grid vertex near it: vertex, road, distance, side offset, distance along, width.
 const px:number[]=[],pz:number[]=[],near:number[][]=[];
 roads.forEach((road,r)=>{
  const foot=road.role==='footpath';let along=0;
  for(let i=1;i<road.points.length;i++){
   const a=road.points[i-1]!,b=road.points[i]!,dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);if(length<1e-3)continue;
   const wa=road.widths?.[i-1]??road.width,wb=road.widths?.[i]??road.width,reach=(foot?.8:Math.max(wa,wb)/2)+REACH_M;
   for(let iz=Math.floor((Math.min(a.z,b.z)-reach)/step);iz<=Math.ceil((Math.max(a.z,b.z)+reach)/step);iz++)for(let ix=Math.floor((Math.min(a.x,b.x)-reach)/step);ix<=Math.ceil((Math.max(a.x,b.x)+reach)/step);ix++){
    const x=ix*step,z=iz*step,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(length*length))),qx=x-a.x-t*dx,qz=z-a.z-t*dz,d=Math.hypot(qx,qz);if(d>reach||x<0||z<0||x>terrain.widthM||z>terrain.depthM)continue;
    const key=(iz+8)*columns+ix+8;let v=index.get(key);if(v===undefined){v=px.length;index.set(key,v);px.push(x);pz.push(z);near.push([]);}
    const list=near[v]!,last=list.length-5,entry=last>=0&&list[last]===r?last:-1;
    if(entry>=0){if(list[entry+1]!<=d)continue;}else list.push(r,0,0,0,0);
    const at=entry>=0?entry:list.length-5,side=(dx*qz-dz*qx)/length;list[at+1]=d;list[at+2]=(side<0?-1:1)*d;list[at+3]=along+t*length;list[at+4]=wa+(wb-wa)*t;
   }
   along+=length;
  }
 });
 const squares=roads.flatMap(road=>road.square?[{road,square:road.square}]:[]);
 for(const {square} of squares){const xs=square.corners.map(c=>c.x),zs=square.corners.map(c=>c.z);for(let iz=Math.floor((Math.min(...zs)-REACH_M)/step);iz<=Math.ceil((Math.max(...zs)+REACH_M)/step);iz++)for(let ix=Math.floor((Math.min(...xs)-REACH_M)/step);ix<=Math.ceil((Math.max(...xs)+REACH_M)/step);ix++){const key=(iz+8)*columns+ix+8;if(!index.has(key)&&ix>=0&&iz>=0){index.set(key,px.length);px.push(ix*step);pz.push(iz*step);near.push([]);}}}
 if(!px.length)return null;
 const count=px.length,field=new Float32Array(count*4),shape=new Float32Array(count*4),surface=new Float32Array(count*4),foot=new Float32Array(count*4),trim=new Float32Array(count*4),visible=new Uint8Array(count);
 for(let v=0;v<count;v++){
  const list=near[v]!,at={x:px[v]!,z:pz[v]!};let edge=30,pathEdge=30,outer=30,paved=0,open=8,best=-1,bestScore=Infinity;
  const carriage:{r:number;edge:number;o:number}[]=[];
  for(let o=0;o<list.length;o+=5){
   const r=list[o]!,road=roads[r]!,d=list[o+1]!,width=list[o+4]!;
   if(road.role==='footpath'){pathEdge=Math.min(pathEdge,d-(road.points.length>2?FOOT_HALF_M.door:FOOT_HALF_M.cut));foot[v*4+FOOT[road.look.foot]]!+=1/(.25+d*d);if(best<0||bestScore>90+d){best=o;bestScore=90+d;}continue;}
   // Pavements stop before a street runs out, and the street itself thins into the grass.
   const s=list[o+3]!,rest=Math.min(ends[r]![0]?s:99,ends[r]![1]?lengths[r]!-s:99),fade=1-smooth01(rest/(road.role==='track'?26:9)),pave=pavementAt(width,road.look)*smooth01((rest-4)/9),e=d-(width/2-pave-road.look.shoulderM)+fade*(road.role==='track'?2.6:1.3);carriage.push({r,edge:e,o});edge=edge>29?e:softMin(edge,e);
   if(pave>.3){outer=Math.min(outer,d-width/2);paved=Math.max(paved,pave);}
   const score=Math.max(e,-1.2)-RANK[road.role]*1.1;if(score<bestScore){bestScore=score;best=o;}
  }
  for(const {road,square} of squares){const d=polygonDistance(at,square.corners);if(d>REACH_M+1)continue;const green=square.kind==='green';if(!green){edge=edge>29?d:softMin(edge,d);open=Math.min(open,d);const w=Math.max(0,.5-d);surface[v*4+CARRIAGE[road.look.surface]]!+=w*w;}else {pathEdge=Math.min(pathEdge,Math.abs(d+1.1)-.55);foot[v*4+FOOT[road.look.foot]]!+=1;}}
  // Lower streets first, higher ones over them: the main street keeps its surface through a junction.
  carriage.sort((a,b)=>RANK[roads[a.r]!.role]-RANK[roads[b.r]!.role]||b.edge-a.edge);
  let marking=0,ruts=0,brick=0,age=0,first=true;
  for(const item of carriage){
   const {look,role}=roads[item.r]!,k=first?1:Math.max(0,Math.min(1,.5-item.edge/1.5));first=false;
   for(let c=0;c<4;c++)surface[v*4+c]!*=1-k;surface[v*4+CARRIAGE[look.surface]]!+=k;
   marking=marking*(1-k)+look.marking*k;ruts=ruts*(1-k)+look.ruts*k;age=age*(1-k)+(look.surface==='tar'?0:look.age)*k;brick=brick*(1-k)+(look.pavement==='brick'?1:0)*k;
   if(best>=0&&item.o!==best&&role!=='footpath')open=Math.min(open,item.edge);
  }
  field.set([edge,pathEdge,best>=0?list[best+2]!:0,best>=0?list[best+3]!:0],v*4);
  const main=best>=0?roads[list[best]!]!:null,width=best>=0?list[best+4]!:0,pave=main&&main.role!=='footpath'?pavementAt(width,main.look):0;
  shape.set([Math.max(.3,width/2-pave-(main?.look.shoulderM??0)),Math.max(-4,Math.min(8,open)),outer,paved],v*4);trim.set([marking,ruts,brick,age],v*4);
  if(surface[v*4]!+surface[v*4+1]!+surface[v*4+2]!+surface[v*4+3]!<.001)surface[v*4]=1;
  if(foot[v*4]!+foot[v*4+1]!+foot[v*4+2]!+foot[v*4+3]!<.001)foot[v*4]=1;
  visible[v]=edge<1.1||pathEdge<.9||outer<.25?1:0;
 }
 // Only cells that show something; unused grid vertices are left out.
 const renumber=new Int32Array(count).fill(-1),order:number[]=[],indices:number[]=[],use=(v:number)=>{if(renumber[v]!<0){renumber[v]=order.length;order.push(v);}return renumber[v]!;};
 for(const [key,a] of index){const b=index.get(key+1),c=index.get(key+columns),d=index.get(key+columns+1);if(b===undefined||c===undefined||d===undefined||!(visible[a]||visible[b]||visible[c]||visible[d]))continue;const i=use(a),j=use(b),k=use(c),l=use(d);indices.push(i,k,j,j,k,l);}
 if(!indices.length)return null;
 const positions=new Float32Array(order.length*3);order.forEach((v,i)=>{positions[i*3]=px[v]!;positions[i*3+1]=terrain.sample(px[v]!,pz[v]!).elevationM+ROAD_LIFT_M;positions[i*3+2]=pz[v]!;});
 const pick=(source:Float32Array)=>{const out=new Float32Array(order.length*4);order.forEach((v,i)=>{out.set(source.subarray(v*4,v*4+4),i*4);});return new THREE.BufferAttribute(out,4);};
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setIndex(indices);
 geometry.setAttribute('rdField',pick(field));geometry.setAttribute('rdRoad',pick(shape));geometry.setAttribute('rdSurface',pick(surface));geometry.setAttribute('rdFoot',pick(foot));geometry.setAttribute('rdTrim',pick(trim));
 geometry.computeVertexNormals();geometry.computeBoundingSphere();return geometry;
}
