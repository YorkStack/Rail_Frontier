import {textHash,type RoadRegion} from './road-look.js';
import {defaultTownStyle,type RoadRole,type TownStyle} from './settlement-paths.js';
import type {GameState} from '../domain/model.js';
export interface Plot {
 x:number;z:number;townId:string|null;footprintRadiusM?:number;y?:number;
 /** Built after the founding of the town. Such plots never shape the street network. */
 late?:boolean;
}
export type RoadSurface=import('./settlement-era.js').SurfaceKind;
interface Point {x:number;z:number}
export interface VillageRoad {points:Point[];width:number;surface:RoadSurface;townId?:string;id?:string;role?:RoadRole;bendM?:number}
/** Art-direction eras: paving reaches town streets first; farm access remains unpaved. */
/** Changes whenever streets may look different; the renderer compares it to decide on a rebuild. */
export {roadEraKey as streetEra} from './road-look.js';
export function roadRegion(biomeId:string|undefined,southwest=false):RoadRegion {return southwest||biomeId==='southwest'?'arizona':biomeId==='rhine'||biomeId==='tyne'?biomeId:'norway';}
/** Granli and its like: farms around yards, lanes stay unpaved. */
export const isFarmTown=(region:RoadRegion,townIndex:number):boolean=>region==='norway'&&townIndex===1;
export function townStyle(region:RoadRegion,farm:boolean):TownStyle {
 switch(region){
  case 'arizona':return {...defaultTownStyle,laneWidth:5,joinPull:[0,.14]};
  case 'rhine':return {...defaultTownStyle,bendM:3.4,laneWidth:4,serveM:27,shortcuts:5,square:'square'};
  case 'tyne':return {...defaultTownStyle,bendM:1.5,laneWidth:4.6,serveM:30,shortcuts:4,square:'square'};
  default:return farm?{...defaultTownStyle,bendM:4.6,laneWidth:3.6,serveM:44,shortcuts:3,square:'green'}:{...defaultTownStyle,bendM:4.2,laneWidth:4,serveM:27,shortcuts:3,square:'square'};
 }
}
const median=(values:readonly number[])=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)]!;

/** Middle of the houses as a line along their longest direction. The road planner later moves
 * it around walls and lets it wander; here it only has to run where people live. */
function spine(houses:readonly Plot[],centre:Point,turnRad:number,swingM:number,seed:number):{points:Point[];axis:Point} {
 let xx=0,xz=0,zz=0;for(const h of houses){const x=h.x-centre.x,z=h.z-centre.z;xx+=x*x;xz+=x*z;zz+=z*z;}
 const angle=(houses.length>2?.5*Math.atan2(2*xz,xx-zz):0)+turnRad,axis={x:Math.cos(angle),z:Math.sin(angle)};
 const local=houses.map(h=>({s:(h.x-centre.x)*axis.x+(h.z-centre.z)*axis.z,c:-(h.x-centre.x)*axis.z+(h.z-centre.z)*axis.x})).sort((a,b)=>a.s-b.s);
 // One remote farm or the church must not stretch the main street into the fields.
 const from=local[Math.floor(local.length*.04)]!.s-16,to=local[Math.ceil(local.length*.96)-1]!.s+16,count=Math.max(3,Math.min(9,Math.round((to-from)/46)+1)),reach=(to-from)/(count-1);
 const points=Array.from({length:count},(_,i)=>{
  const s=from+(to-from)*i/(count-1),near=local.filter(p=>Math.abs(p.s-s)<reach*1.3).map(p=>p.c),c=(near.length?median(near)*.75:0)+swingM*Math.sin(i*1.25+seed*6.28);
  return {x:centre.x+axis.x*s-axis.z*c,z:centre.z+axis.z*s+axis.x*c};
 });
 return {points,axis};
}

/** The streets a town wishes for: a main street through its houses and what the region adds.
 * Lanes to the remaining houses are drawn by the road planner, which knows the ground. */
export function villageRoadSeeds(state:Pick<GameState,'towns'>&Partial<Pick<GameState,'world'>>,plots:readonly Plot[],southwest:boolean,year:number):VillageRoad[]{
 const roads:VillageRoad[]=[],modern=year>=1960,region=roadRegion(state.world?.biomeId,southwest);
 for(const [index,town] of state.towns.entries()){
  const all=plots.filter(p=>p.townId===town.id),founding=all.filter(p=>!p.late),houses=founding.length?founding:all;if(!houses.length)continue;
  const {x,z}=town.position,seed=textHash(`${state.world?.seed??0}:${town.id}`);
  const add=(name:string,role:RoadRole,points:Point[],width:number,bendM?:number)=>roads.push({points,width,townId:town.id,id:`${town.id}:${name}`,role,...(bendM===undefined?{}:{bendM}),surface:modern?'asphalt':role==='main'&&!southwest?'cobbles':'dirt'});
  /** The main street goes on beyond the last house as a country road that is lost in the fields. */
  const out=(line:readonly Point[])=>{for(const [i,end,before] of [[0,line[0]!,line[1]!],[1,line.at(-1)!,line.at(-2)!]] as const){
   const l=Math.hypot(end.x-before.x,end.z-before.z)||1,dx=(end.x-before.x)/l,dz=(end.z-before.z)/l,turn=(i?1:-1)*(8+14*textHash(`${town.id}:out:${i}`));
   add(`out:${i}`,'track',[end,{x:end.x+dx*42-dz*turn*.35,z:end.z+dz*42+dx*turn*.35},{x:end.x+dx*92-dz*turn,z:end.z+dz*92+dx*turn}],3.6,6);
  }};
  if(region==='arizona'){
   // A surveyed grid with uneven blocks along a wide main street.
   const line=(at:(t:number)=>Point,from:number,to:number)=>Array.from({length:Math.round((to-from)/47)+1},(_,i)=>at(from+47*i)),cross=[[-282,-141,47,235],[-235,-94,47,188],[-235,-141,0,141]][index%3]!;
   add('main','main',line(t=>({x,z:z+t}),-305,306),11.5);
   cross.forEach((offset,i)=>add(`cross:${i}`,'lane',line(t=>({x:x+t,z:z+offset}),i===1?-235:-188,i===2?211:165),7.5));
   add('second','lane',line(t=>({x:x-81,z:z+t}),-282,283),6.5);
   add('east','lane',line(t=>({x:x+82,z:z+t}),-282,283),6.5);
   add('alley:0','back',line(t=>({x:x-142,z:z+t}),cross[0]!,283),4.2,.8);
   add('alley:1','back',line(t=>({x:x+140,z:z+t}),-282,cross[3]!+1),4.2,.8);
   // The wagon road is older than the survey and ignores it; tracks run on to the ranches.
   const side=seed<.5?-1:1;
   add('wagon','track',[{x,z:z+300},{x:x+side*44,z:z+338},{x:x+side*130,z:z+392},{x:x+side*250,z:z+430}],5,7);
   add('ranch','track',[{x:x+140,z:z+cross[1]!},{x:x+188,z:z+cross[1]!-44},{x:x+226,z:z-216},{x:x+330,z:z-262}],3.6,5);
   add('wash','track',[{x:x-142,z:z+cross[2]!},{x:x-205,z:z+cross[2]!+34},{x:x-300,z:z+cross[2]!+20},{x:x-390,z:z+cross[2]!+76}],3.6,7);
   continue;
  }
  if(isFarmTown(region,index)){
   // Farm yards share one wandering lane; it was a path between farms before it was a street.
   add('main','main',[{x:x-128,z:z-92},{x:x-82,z:z-65},{x:x-8,z:z-32},{x:x+62,z:z-8},{x:x+94,z:z+18},{x:x+68,z:z+83},{x:x-8,z:z+108},{x:x-70,z:z+150}],4.4,7);
   continue;
  }
  // Houses high above or far from the town belong to other terraces; the main street stays on one level.
  const level=houses.filter(h=>(h.y===undefined||Math.abs(h.y-town.position.y)<28)&&Math.hypot(h.x-x,h.z-z)<340),core=level.length>2?level:houses,centre={x:median(core.map(h=>h.x)),z:median(core.map(h=>h.z))};
  if(region==='tyne'){
   const {points,axis}=spine(core,centre,(seed<.5?-1:1)*(.14+.12*seed),7,seed);add('main','main',points,9);out(points);
   // Terraces built in rows: nearly straight and parallel, but not square to the old street.
   for(const [i,offset] of [-58,56].entries())add(`terrace:${i}`,'lane',Array.from({length:5},(_,j)=>{const s=-104+52*j,c=offset+s*.05*(i?1:-1);return {x:centre.x+axis.x*s-axis.z*c,z:centre.z+axis.z*s+axis.x*c};}),5,.9);
   continue;
  }
  const {points}=spine(core,centre,0,region==='rhine'?8:7,seed);add('main','main',points,region==='rhine'?7:7.8);out(points);
  // The way from the main street to the open ground where a station can stand.
  if(region==='norway'){const first=points[Math.floor(points.length/2)]!,dx=x-first.x,dz=z-first.z,l=Math.hypot(dx,dz)||1;if(l>60)add('station-road','lane',[{x:x-dx/l*34,z:z-dz/l*34},{x:first.x+dx*.45-dz/l*13,z:first.z+dz*.45+dx/l*13},first],4.2);}
 }
 return roads;
}
