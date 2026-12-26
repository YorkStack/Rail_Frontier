/** Lamps, fences and hedges along the streets of one town. Pure and deterministic; two merged
 * geometries per town: painted parts with vertex colours, and the glowing lamp heads. */
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {Terrain} from '../../world/terrain.js';
import type {PathPoint} from '../../world/settlement-paths.js';
import {textHash,type RoadEra,type RoadRegion} from '../../world/road-look.js';
import {pavementAt,type DressedRoad} from './roads-mesh.js';

export interface FurnitureRoad extends DressedRoad {readonly id:string;readonly era:RoadEra;readonly farm:boolean}
export interface FurnitureHouse extends PathPoint {readonly radiusM:number}
export interface LampPost extends PathPoint {readonly era:RoadEra;/** Direction toward the street. */readonly yaw:number}
export interface FenceRun {readonly a:PathPoint;readonly b:PathPoint;readonly kind:'picket'|'hedge'|'wall'}
export interface TownFurniture {readonly lamps:LampPost[];readonly fences:FenceRun[]}
export const FURNITURE_LIMITS={lamps:26,fences:22} as const;

const SPACING:Readonly<Record<RoadEra,number>>={steam:52,interwar:40,motor:34,modern:30};
interface Station extends PathPoint {tx:number;tz:number;width:number}
/** Points every `spacing` metres along a road, with direction and width. */
function stations(road:DressedRoad,spacing:number,first:number):Station[] {
 const out:Station[]=[];let next=first,along=0;
 for(let i=1;i<road.points.length;i++){const a=road.points[i-1]!,b=road.points[i]!,l=Math.hypot(b.x-a.x,b.z-a.z);if(l<1e-3)continue;const wa=road.widths?.[i-1]??road.width,wb=road.widths?.[i]??road.width;
  for(;next<=along+l;next+=spacing){const t=(next-along)/l;out.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,tx:(b.x-a.x)/l,tz:(b.z-a.z)/l,width:wa+(wb-wa)*t});}along+=l;}
 return out;
}
/** `clearance`: metres to the nearest road, wall, platform or track; negative inside one. */
export function placeFurniture(roads:readonly FurnitureRoad[],houses:readonly FurnitureHouse[],region:RoadRegion,clearance:(x:number,z:number)=>number):TownFurniture {
 const lamps:LampPost[]=[],fences:FenceRun[]=[];
 const lit=roads.filter(r=>r.role==='main'||r.role==='station'||(r.era==='modern'||r.era==='motor')&&r.role==='lane').sort((a,b)=>(a.role==='main'?0:a.role==='station'?1:2)-(b.role==='main'?0:b.role==='station'?1:2)||a.id.localeCompare(b.id));
 for(const road of lit){
  // Before 1930 only the main street and the way to the station are lit; farms and desert towns stay dark.
  if((road.farm||region==='arizona')&&road.era==='steam'||road.farm&&road.role!=='main')continue;
  let side=textHash(road.id+':lamp')<.5?-1:1;
  for(const at of stations(road,SPACING[road.era]*(road.role==='lane'?1.35:1),9)){
   if(lamps.length>=FURNITURE_LIMITS.lamps)break;
   const pave=pavementAt(at.width,road.look),offset=pave>.5?at.width/2-pave+.38:at.width/2+.55;
   for(const s of [side,-side]){
    const x=at.x-at.tz*offset*s,z=at.z+at.tx*offset*s;
    // On a pavement the lamp stands inside the road's own corridor, so only houses and other lamps count.
    if(houses.some(h=>Math.hypot(h.x-x,h.z-z)<h.radiusM*.8+.6)||lamps.some(l=>Math.hypot(l.x-x,l.z-z)<14)||pave<=.5&&clearance(x,z)<.12||clearance(x,z)<-(pave+.35))continue;
    lamps.push({x,z,era:road.era,yaw:Math.atan2(at.tz*s,-at.tx*s)});side=-s;break;
   }
  }
 }
 if(region==='arizona')return {lamps,fences};
 const kind=region==='norway'?'picket':region==='rhine'?'hedge':'wall';
 for(const road of roads){
  if(road.role==='footpath'||road.role==='track'||road.role==='station')continue;
  for(const at of stations(road,3,6))for(const s of [-1,1]){
   if(fences.length>=FURNITURE_LIMITS.fences)break;
   const offset=at.width/2+1.05,half=3.6+2.2*textHash(`${road.id}:${Math.round(at.x)}:${s}`),c={x:at.x-at.tz*offset*s,z:at.z+at.tx*offset*s};
   // A garden fence belongs to a house close behind it.
   const house=houses.find(h=>{const dx=h.x-c.x,dz=h.z-c.z,out=(-at.tz*dx+at.tx*dz)*s;return out>3&&out<19&&Math.abs(at.tx*dx+at.tz*dz)<7;});if(!house||textHash(`${Math.round(house.x)}:${Math.round(house.z)}:fence`)<.3)continue;
   const a={x:c.x-at.tx*half,z:c.z-at.tz*half},b={x:c.x+at.tx*half,z:c.z+at.tz*half};
   if(fences.some(f=>Math.hypot((f.a.x+f.b.x)/2-c.x,(f.a.z+f.b.z)/2-c.z)<half*2+1.4))continue;
   let open=true;for(let t=0;t<=1.001&&open;t+=.1)open=clearance(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t)>.28;
   if(open)fences.push({a,b,kind});
  }
 }
 return {lamps,fences};
}

const colours={iron:'#26302c',wood:'#5b4a38',concrete:'#9a978c',steel:'#8d9596',white:'#d9d6cb',leaf:'#3c5428',leafLight:'#4c6a30',brick:'#7a4a3c',cap:'#8f897b'} as const;
const heads={steam:'#e8c98c',interwar:'#f0e2bd',motor:'#e6ead8',modern:'#f2d7a0'} as const;
function painted(geometry:THREE.BufferGeometry,colour:string):THREE.BufferGeometry {
 const plain=geometry.index?geometry.toNonIndexed():geometry;plain.deleteAttribute('uv');const c=new THREE.Color(colour),count=plain.getAttribute('position').count,data=new Float32Array(count*3);for(let i=0;i<count;i++)data.set([c.r,c.g,c.b],i*3);
 plain.setAttribute('color',new THREE.BufferAttribute(data,3));if(plain!==geometry)geometry.dispose();return plain;
}
const box=(w:number,h:number,d:number,x:number,y:number,z:number,colour:string,turn=0)=>{const g=new THREE.BoxGeometry(w,h,d);if(turn)g.rotateZ(turn);g.translate(x,y,z);return painted(g,colour);};
const pole=(bottom:number,top:number,h:number,y:number,colour:string,sides=6)=>{const g=new THREE.CylinderGeometry(top,bottom,h,sides,1,true);g.translate(0,y+h/2,0);return painted(g,colour);};
/** One post, foot at the origin, lamp toward local +x. */
function post(era:RoadEra):{body:THREE.BufferGeometry[];head:THREE.BufferGeometry[]} {
 if(era==='steam'){// Cast-iron gas lantern with a four-sided glass.
  const lantern=new THREE.CylinderGeometry(.21,.12,.42,4,1);lantern.rotateY(Math.PI/4);lantern.translate(0,3.42,0);const roof=new THREE.ConeGeometry(.27,.22,4);roof.rotateY(Math.PI/4);roof.translate(0,3.74,0);
  return {body:[pole(.13,.10,.55,0,colours.iron),pole(.055,.045,2.7,.5,colours.iron),box(.5,.035,.035,0,2.86,0,colours.iron),painted(roof,colours.iron)],head:[painted(lantern,heads.steam)]};
 }
 if(era==='interwar'){// Timber or iron mast with a hanging enamel shade.
  const shade=new THREE.ConeGeometry(.30,.16,8,1,true);shade.translate(.95,4.52,0);const bulb=new THREE.SphereGeometry(.13,6,4);bulb.translate(.95,4.42,0);
  return {body:[pole(.10,.07,5.1,0,colours.wood),box(1.0,.05,.05,.5,4.72,0,colours.iron),box(.62,.035,.035,.32,4.45,0,colours.iron,.72),painted(shade,colours.iron)],head:[painted(bulb,heads.interwar)]};
 }
 if(era==='motor'){// Concrete column with a bent arm and a fluorescent trough.
  return {body:[pole(.13,.085,5.6,0,colours.concrete),box(.75,.09,.09,.32,5.72,0,colours.concrete,.35),box(.95,.09,.22,1.05,5.90,0,colours.concrete)],head:[box(.86,.06,.17,1.05,5.83,0,heads.motor)]};
 }
 return {body:[pole(.085,.055,6.6,0,colours.steel),box(1.15,.06,.06,.55,6.62,0,colours.steel,.08),box(.62,.10,.24,1.25,6.68,0,colours.steel)],head:[box(.44,.04,.18,1.27,6.62,0,heads.modern)]};
}
function fence(run:FenceRun,terrain:Terrain):THREE.BufferGeometry[] {
 const dx=run.b.x-run.a.x,dz=run.b.z-run.a.z,length=Math.hypot(dx,dz),yaw=-Math.atan2(dz,dx),parts:THREE.BufferGeometry[]=[],pieces=Math.max(2,Math.round(length/1.8)),ground=(t:number)=>terrain.sample(run.a.x+dx*t,run.a.z+dz*t).elevationM,step=length/pieces;
 // Each bay follows the ground; only a hedge has uneven height.
 for(let i=0;i<pieces;i++){
  const t=(i+.5)/pieces,x=run.a.x+dx*t,z=run.a.z+dz*t,y0=ground(i/pieces),y1=ground((i+1)/pieces),tilt=Math.atan2(y1-y0,step),wild=textHash(`${x.toFixed(1)}:${z.toFixed(1)}`),bay:THREE.BufferGeometry[]=[];
  if(run.kind==='picket'){
   bay.push(box(.09,1.12,.09,-step/2,.50,0,colours.white),box(step,.07,.035,0,.36,0,colours.white),box(step,.07,.035,0,.82,0,colours.white));
   for(let p=.18;p<step-.06;p+=.21)bay.push(box(.085,.94+.03*((p*37)%1),.022,-step/2+p,.52,.03,colours.white));
  }else if(run.kind==='hedge'){
   const height=.95+.35*wild,crown=new THREE.SphereGeometry(.62,6,4);crown.scale(step*.95,height*.8,.62);crown.translate(0,height*.52,0);bay.push(painted(crown,wild<.5?colours.leaf:colours.leafLight));
  }else bay.push(box(step+.02,1.05,.22,0,.35,0,colours.brick),box(step+.02,.09,.30,0,.90,0,colours.cap));
  for(const g of bay){g.rotateZ(tilt);g.rotateY(yaw);g.translate(x,(y0+y1)/2,z);parts.push(g);}
 }
 return parts;
}
export function furnitureGeometry(terrain:Terrain,items:TownFurniture):{body:THREE.BufferGeometry|null;heads:THREE.BufferGeometry|null} {
 const body:THREE.BufferGeometry[]=[],glowing:THREE.BufferGeometry[]=[];
 for(const lamp of items.lamps){const {body:b,head}=post(lamp.era),y=terrain.sample(lamp.x,lamp.z).elevationM;for(const [list,target] of [[b,body],[head,glowing]] as const)for(const g of list){g.rotateY(lamp.yaw);g.translate(lamp.x,y,lamp.z);target.push(g);}}
 for(const run of items.fences)body.push(...fence(run,terrain));
 const merge=(list:THREE.BufferGeometry[])=>{if(!list.length)return null;const g=mergeGeometries(list,false);list.forEach(p=>p.dispose());return g;};
 return {body:merge(body),heads:merge(glowing)};
}
