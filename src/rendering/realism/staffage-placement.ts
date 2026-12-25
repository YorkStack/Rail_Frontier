/** Where people, animals and boats stand. Pure and deterministic: derived from terrain and
 * railway, never saved, and independent of every simulation RNG stream. */
import type {GameState} from '../../domain/model.js';
import type {GridTerrain} from '../../world/terrain.js';
import type {SettlementAccess} from '../../world/settlement-access.js';
import {BlockedGround,stationGrounds,type GroundPlot} from './blocked-ground.js';

/** platform: waiting beside the track or on the forecourt · staff: one per station ·
 * street: beside village streets · pasture: groups on meadows near houses · shore: on the
 * bank below a settlement · mooring: afloat just off that bank. */
export type StaffageRole='platform'|'staff'|'street'|'pasture'|'shore'|'mooring';
export interface StaffageEntry {
  readonly id:string;readonly role:StaffageRole;
  /** Members per group (pasture) or copies per site (all others), inclusive. */
  readonly count:readonly [number,number];
  /** Free radius each member needs, metres. */
  readonly spaceM:number;
  /** Height of the water surface above the model origin; matches the GLB node `waterline`. */
  readonly waterlineM?:number;
}

/** Adding a figure is one line here once its GLB is in the asset pack. Entries whose asset is
 * not loaded are skipped, so the table is shared by all regions. */
export const staffageCatalogue:readonly StaffageEntry[]=[
  {id:'staffage-traveller',role:'platform',count:[2,4],spaceM:.7},
  {id:'staffage-railway-worker',role:'staff',count:[1,1],spaceM:.7},
  {id:'staffage-woman-basket',role:'street',count:[2,3],spaceM:.6},
  {id:'staffage-cow',role:'pasture',count:[3,6],spaceM:1.9},
  {id:'staffage-sheep',role:'pasture',count:[5,9],spaceM:1.1},
  {id:'staffage-horse',role:'pasture',count:[1,3],spaceM:1.9},
  {id:'norway-rowing-boat',role:'mooring',count:[2,3],spaceM:3.2,waterlineM:.35},
  {id:'staffage-conductor',role:'staff',count:[1,1],spaceM:.7},
  {id:'staffage-school-child',role:'street',count:[1,2],spaceM:.5},
  {id:'staffage-dog',role:'street',count:[1,1],spaceM:.6},
  {id:'staffage-hay-cart',role:'pasture',count:[1,1],spaceM:2.6},
  {id:'norway-steam-launch',role:'mooring',count:[1,1],spaceM:6,waterlineM:.85},
  {id:'staffage-rancher',role:'street',count:[1,2],spaceM:.7},
  {id:'staffage-longhorn',role:'pasture',count:[3,5],spaceM:2.1},
  {id:'rhine-passenger-steamer',role:'mooring',count:[1,1],spaceM:18,waterlineM:1.2},
  {id:'tyne-steam-tug',role:'mooring',count:[1,1],spaceM:10,waterlineM:1.3}
];

/** FjordRenderer draws water this far above the terrain's water level. */
const WATER_SURFACE_M=.15;
const STATION_MEADOW_M=70;

export interface StaffagePlacement {readonly id:string;readonly x:number;readonly y:number;readonly z:number;readonly rotationY:number;readonly scale:number}
export interface StaffageWorld {
  readonly terrain:GridTerrain;
  readonly state:Readonly<Pick<GameState,'world'|'towns'|'stations'|'railway'>>;
  readonly paths:Readonly<Pick<SettlementAccess,'paths'|'forecourts'>>;
  readonly plots:readonly GroundPlot[];
  /** Everything animals avoid, including roads. */
  readonly blocked:BlockedGround;
  /** Tracks, houses and platforms, without roads. */
  readonly solid:BlockedGround;
}

/** The figures look along −z. Returns the rotation that points them along (x, z). */
const facing=(x:number,z:number)=>Math.atan2(-x,-z);
const seedOf=(text:string,seed:number)=>{let h=seed^0x5bd1e995;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),0x01000193);return h>>>0;};
const generator=(seed:number)=>()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};

export function placeStaffage(world:StaffageWorld,catalogue:readonly StaffageEntry[]=staffageCatalogue):StaffagePlacement[] {
  const {terrain,state,paths,plots,blocked,solid}=world,result:StaffagePlacement[]=[],taken=new BlockedGround();
  const inside=(x:number,z:number)=>x>4&&z>4&&x<terrain.widthM-4&&z<terrain.depthM-4;
  const amount=(entry:StaffageEntry,random:()=>number)=>entry.count[0]+Math.floor(random()*(entry.count[1]-entry.count[0]+1));
  const put=(entry:StaffageEntry,x:number,y:number,z:number,rotationY:number,scale=1)=>{result.push({id:entry.id,x,y,z,rotationY,scale});taken.add(x,z,x,z,entry.spaceM);};
  const slope=(x:number,z:number)=>{const plane=terrain.planeAt(x,z);return Math.hypot(plane.dx,plane.dz);};
  const above=(x:number,z:number)=>{const sample=terrain.sample(x,z);return sample.elevationM-(sample.waterLevelM??-1e6);};
  const of=(role:StaffageRole)=>catalogue.filter(entry=>entry.role===role);

  for(const site of stationGrounds(state)){
    const random=generator(seedOf(site.id,state.world.seed)),cos=Math.cos(site.yaw),sin=Math.sin(site.yaw),court=paths.forecourts.find(item=>item.stationId===site.id&&item.valid);
    // Local +x leads from the track over the platform. x = 1.75 is the edge, benches start at 6.
    const stand=(entry:StaffageEntry,alongM:number,acrossM:number,turn:number)=>{
      const x=site.x+cos*acrossM+sin*alongM,z=site.z-sin*acrossM+cos*alongM;
      if(taken.clearance(x,z)<entry.spaceM)return false;put(entry,x,site.y+.572,z,facing(-cos,sin)+turn,.97+random()*.06);return true;
    };
    for(const entry of [...of('staff'),...of('platform')]){
      const wanted=amount(entry,random);let placed=0;
      // Now and then somebody has just left the building on the street side.
      if(entry.role==='platform'&&court&&random()<.7){const row=court.rows[Math.min(court.rows.length-1,6)]!,mix=.3+random()*.4,x=row[0].x+(row[1].x-row[0].x)*mix,z=row[0].z+(row[1].z-row[0].z)*mix;put(entry,x,row[0].y+(row[1].y-row[0].y)*mix,z,facing(cos,-sin)+(random()-.5)*.8);placed++;}
      for(let attempt=0;placed<wanted&&attempt<20;attempt++)if(stand(entry,(random()-.5)*(site.lengthM-5),entry.role==='staff'?2.8+random()*.5:3.1+random()*1.3,(random()-.5)*1.5))placed++;
    }
  }

  const stations=stationGrounds(state);
  for(const town of state.towns){
    const random=generator(seedOf(town.id,state.world.seed^0x2f6e2b1)),centre=town.position;
    const streets=paths.paths.filter(path=>path.townId===town.id&&path.kind==='street').flatMap(path=>path.points.slice(1).map((b,i)=>({a:path.points[i]!,b,width:path.width}))).filter(part=>Math.hypot(part.b.x-part.a.x,part.b.z-part.a.z)>6);
    for(const entry of of('street'))for(let placed=0,attempt=0,wanted=amount(entry,random);streets.length>0&&placed<wanted&&attempt<24;attempt++){
      const {a,b,width}=streets[Math.floor(random()*streets.length)]!,length=Math.hypot(b.x-a.x,b.z-a.z),t=.15+random()*.7,side=random()<.5?-1:1,back=random()<.5?-1:1,dx=(b.x-a.x)/length,dz=(b.z-a.z)/length,x=a.x+(b.x-a.x)*t-dz*side*width*.32,z=a.z+(b.z-a.z)*t+dx*side*width*.32;
      if(!inside(x,z)||solid.clearance(x,z)<1||taken.clearance(x,z)<4)continue;
      put(entry,x,terrain.sample(x,z).elevationM+.16,z,facing(dx*back,dz*back)+(random()-.5)*.3,.97+random()*.06);placed++;
    }

    const near=plots.filter(plot=>Math.hypot(plot.x-centre.x,plot.z-centre.z)<420);
    for(const entry of of('pasture'))for(let attempt=0;near.length>0&&attempt<60;attempt++){
      // A meadow one or two house plots away from a real building.
      const farm=near[Math.floor(random()*near.length)]!,angle=random()*Math.PI*2,distance=24+random()*52,cx=farm.x+Math.cos(angle)*distance,cz=farm.z+Math.sin(angle)*distance,members=amount(entry,random),radius=entry.spaceM*1.5*Math.sqrt(members)+1.5;
      if(!inside(cx-radius,cz-radius)||!inside(cx+radius,cz+radius)||blocked.clearance(cx,cz)<radius+1||taken.clearance(cx,cz)<radius+3||stations.some(site=>Math.hypot(site.x-cx,site.z-cz)<STATION_MEADOW_M))continue;
      if([[0,0],[1,0],[-1,0],[0,1],[0,-1]].some(([sx,sz])=>{const x=cx+sx!*radius,z=cz+sz!*radius,sample=terrain.sample(x,z);return slope(x,z)>.2||above(x,z)<3||sample.rock>.35||sample.forest>.6;}))continue;
      const heading=random()*Math.PI*2;
      for(let i=0;i<members;i++){
        const turn=i*2.399963+heading,r=radius*Math.sqrt((i+.35)/members),x=cx+Math.cos(turn)*r+(random()-.5)*.8,z=cz+Math.sin(turn)*r+(random()-.5)*.8;
        if(blocked.clearance(x,z)<entry.spaceM||taken.clearance(x,z)<entry.spaceM*.55)continue;
        put(entry,x,terrain.sample(x,z).elevationM,z,heading+(random()-.5)*2.6,.9+random()*.14);
      }
      break;
    }

    const banks=[...of('mooring'),...of('shore')];if(!banks.length||terrain.waterLevelM===null&&above(centre.x,centre.z)>1e5)continue;
    const landings=shoreNear(terrain,centre);
    for(const entry of banks)for(let placed=0,index=0,wanted=amount(entry,random);placed<wanted&&index<landings.length;index++){
      const {x:sx,z:sz,outX,outZ,steep}=landings[index]!,
        // Below a cliff nobody moors; there the boat is out fishing a little further off.
        offM=entry.role==='mooring'?entry.spaceM+(steep>1.1?9+random()*22:1.5+random()*4):-1.5,x=sx+outX*offM,z=sz+outZ*offM;
      if(!inside(x,z)||taken.clearance(x,z)<entry.spaceM+9||solid.clearance(x,z)<entry.spaceM+2)continue;
      if(entry.role==='shore'){if(above(x,z)<.2||slope(x,z)>.6)continue;put(entry,x,terrain.sample(x,z).elevationM,z,random()*Math.PI*2);placed++;continue;}
      if(Array.from({length:8},(_,i)=>above(x+Math.cos(i*Math.PI/4)*entry.spaceM,z+Math.sin(i*Math.PI/4)*entry.spaceM)).some(height=>height>-.35))continue;
      // Moored boats lie roughly along the bank, with their bow a little out.
      put(entry,x,terrain.sample(x,z).waterLevelM!+WATER_SURFACE_M-(entry.waterlineM??0),z,facing(-outZ,outX)+(random()-.5)*.9,.95+random()*.1);placed++;
    }
  }
  return result;
}

interface Landing {x:number;z:number;outX:number;outZ:number;steep:number;distanceM:number}
/** Shoreline points around a settlement, nearest first, gentle banks before cliffs. */
function shoreNear(terrain:GridTerrain,centre:{x:number;z:number}):Landing[] {
  const found:Landing[]=[],wet=(x:number,z:number)=>{const sample=terrain.sample(x,z);return sample.waterLevelM!==null&&sample.elevationM<sample.waterLevelM;};
  for(let i=0;i<96;i++){
    const angle=i/96*Math.PI*2,dx=Math.cos(angle),dz=Math.sin(angle);
    for(let r=20;r<=900;r+=10){
      const x=centre.x+dx*r,z=centre.z+dz*r;if(x<8||z<8||x>terrain.widthM-8||z>terrain.depthM-8)break;if(!wet(x,z))continue;
      let low=r-10,high=r;for(let step=0;step<8;step++){const middle=(low+high)/2;if(wet(centre.x+dx*middle,centre.z+dz*middle))high=middle;else low=middle;}
      const sx=centre.x+dx*low,sz=centre.z+dz*low,plane=terrain.planeAt(sx,sz),steep=Math.hypot(plane.dx,plane.dz);
      if(steep>.02&&steep<3.5)found.push({x:sx,z:sz,outX:-plane.dx/steep,outZ:-plane.dz/steep,steep,distanceM:r+steep*90});
      break;
    }
  }
  return found.sort((a,b)=>a.distanceM-b.distanceM);
}
