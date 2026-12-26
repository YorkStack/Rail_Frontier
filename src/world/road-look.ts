import type {PathPoint,RoadRole,SettlementPath,TownSquare} from './settlement-paths.js';

/** Stable 0..1 value of a text. The same road keeps its character in every rebuild. */
export function textHash(text:string):number {
 let h=0x811c9dc5;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),0x01000193);
 h^=h>>>15;h=Math.imul(h,0x2c1b3c6d);h^=h>>>12;return (h>>>0)/4294967296;
}
/** Presentation periods of streets, not claims about one historical conversion date. */
export const roadEras=['steam','interwar','motor','modern'] as const;
export type RoadEra=typeof roadEras[number];
export type RoadRegion='norway'|'rhine'|'tyne'|'arizona';
/** Year when the last lane of a town has reached the era. */
const COMPLETE:Readonly<Record<Exclude<RoadEra,'steam'>,number>>={interwar:1926,motor:1960,modern:1984};
/** Years a town needs for the change. The main street starts it, back lanes finish it. */
const CHANGE_YEARS=12;

/** What decides a road's era. The town simulation may drive `roadEras`; without it the year does. */
export interface TownRoadState {
 readonly year:number;
 /** Era a road has reached, by road id. Wins over the year. */
 readonly roadEras?:Readonly<Record<string,RoadEra>>;
}
/** The step at a door belongs to the path that leads to it. */
const roadOf=(id:string)=>id.replace(/:step$/,'');
export const roadRole=(roadId:string):RoadRole=>/:main\b/.test(roadId)?'main':roadId.includes(':station:')?'station':roadId.includes(':door:')||roadId.endsWith(':cut')?'footpath':'lane';
/** Position of a road in its town's works programme: 0 = first, 1 = last. */
const turn=(roadId:string,role:RoadRole)=>role==='main'?0:role==='station'?.15:.3+.7*textHash(roadId);
/** Era of one road. Streets change one at a time over several years, the main street first. */
export function roadEra(roadId:string,town:TownRoadState,role:RoadRole=roadRole(roadId)):RoadEra {
 const id=roadOf(roadId),set=town.roadEras?.[id];if(set)return set;
 let era:RoadEra='steam';for(const next of ['interwar','motor','modern'] as const)if(town.year>=COMPLETE[next]-Math.floor(CHANGE_YEARS*(1-turn(id,role))))era=next;return era;
}
/** Changes whenever a road may change its era: every third year while towns rebuild, never in between. */
export function roadEraKey(year:number):string {
 let key:string='steam';for(const next of ['interwar','motor','modern'] as const){const start=COMPLETE[next]-CHANGE_YEARS;if(year>=COMPLETE[next])key=next;else if(year>=start)key+=`>${next}@${start+Math.floor((year-start)/3)*3}`;}return key;
}

export type CarriageSurface='earth'|'gravel'|'setts'|'tar'|'asphalt';
export type FootSurface='earth'|'gravel'|'slabs'|'brick';
export interface RoadLook {
 readonly surface:CarriageSurface;
 /** Pavement on each side, inside the road's width, metres; 0 = none and no kerb. */
 readonly pavementM:number;readonly pavement:'slabs'|'brick';
 /** Unpaved strip on each side of a main street before it had pavements. */
 readonly shoulderM:number;
 /** 0 none, 1 worn centre line, 2 edge lines, cycle lane and parking bays where there is room. */
 readonly marking:0|1|2;
 /** 0..1: wheel ruts, puddles and grass between the wheels. */
 readonly ruts:number;
 /** 0 tar and first asphalt, 1 patched, 2 smooth. */
 readonly age:0|1|2;
 /** Surface where the road is a path for walkers only. */
 readonly foot:FootSurface;
}
const look=(surface:CarriageSurface,foot:FootSurface,age:RoadLook['age'],more:Partial<RoadLook>={}):RoadLook=>({surface,foot,age,pavementM:0,pavement:'slabs',shoulderM:0,marking:0,ruts:0,...more});
/** What a road looks like. `farm`: scattered hamlet whose lanes are never paved.
 * `site`: temporary access to a building site, mud in every era. */
export function roadLook(role:RoadRole,era:RoadEra,region:RoadRegion,farm=false,site=false):RoadLook {
 const main=role==='main',town=main||role==='station',desert=region==='arizona',age=era==='motor'?1:era==='modern'?2:0;
 if(site)return look('earth','earth',age,{ruts:1});
 if(farm&&!main||role==='track'){const foot=era==='steam'?'earth':'gravel';return look(era==='steam'||desert?'earth':'gravel',foot,age,{ruts:era==='steam'?1:era==='interwar'?.85:.6});}
 if(farm)return era==='steam'?look('earth','earth',0,{ruts:1}):era==='interwar'?look('gravel','earth',0,{ruts:.75}):look('gravel','gravel',age,{ruts:era==='motor'?.45:.3});
 if(era==='steam')return town&&!desert?look('setts','earth',0,{shoulderM:main?.95:.3}):look('earth','earth',0,{ruts:desert&&main?.8:1});
 if(era==='interwar')return town?look(desert?'gravel':region==='norway'?'tar':'setts','gravel',0,{pavementM:main?1.15:0,ruts:desert?.35:0}):look('gravel','gravel',0,{ruts:.5});
 if(era==='motor')return look('asphalt','slabs',1,{pavementM:main?1.4:role==='station'?.9:0,marking:main?1:0});
 return look('asphalt','brick',2,{pavementM:main?1.4:role==='station'?1:0,pavement:'brick',marking:main?2:0});
}

/** What the road mesh and the street furniture need beyond the centre line. */
export interface RoadDetail {readonly path:SettlementPath;readonly id:string;readonly role:RoadRole;readonly region:RoadRegion;readonly farm:boolean;readonly square:TownSquare|null;
 /** Streets cut off from the hub, listed once with the town's first road. */
 readonly islands?:readonly SettlementPath[]}
/** FjordRenderer hands on only points, width and surface. The rest is found again by the point
 * list itself, which planner and renderer share and never copy. */
const details=new WeakMap<readonly PathPoint[],RoadDetail>();
export const describeRoad=(detail:RoadDetail):void=>{details.set(detail.path.points,detail);};
export const roadDetail=(points:readonly PathPoint[]):RoadDetail|undefined=>details.get(points);
/** Garden paths that at least two later paths join have become lanes: everybody behind them walks here. */
export function troddenLanes(paths:readonly SettlementPath[]):Set<SettlementPath> {
 const lanes=new Set<SettlementPath>(),touches=(p:PathPoint,points:readonly PathPoint[])=>points.some((b,i)=>{if(!i)return false;const a=points[i-1]!,dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/l));return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz)<.05;});
 // The first point of the step at a door is the door itself; only real ways count.
 const ways=paths.filter(path=>path.kind==='door'&&!path.points.some((p,i)=>i>0&&path.points.length===2&&Math.hypot(p.x-path.points[0]!.x,p.z-path.points[0]!.z)<6));
 for(const way of ways){let joined=0;for(const other of ways)if(other!==way&&other.townId===way.townId&&touches(other.points.at(-1)!,way.points)&&!touches(way.points.at(-1)!,other.points))joined++;if(joined>=2)lanes.add(way);}
 return lanes;
}
