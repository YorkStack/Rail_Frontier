/** Where the works stand. Pure and deterministic: derived from terrain, railway and the
 * catalogue, never saved. A land group gets a levelled yard near the industry, turned toward
 * the railway and clear of it; a shore group goes to the nearest bank with its front in the water. */
import type {CargoKind,GameState,Industry} from '../../domain/model.js';
import type {GridTerrain} from '../../world/terrain.js';
import {compileGraph} from '../../rail/graph.js';
import {TRACK_CLEARANCE_M} from '../realism/blocked-ground.js';
import {worksMoorings,worksSiteFor,worksVariant,type WorksFill,type WorksGroup,type WorksProp,type WorksRegion} from './works-catalogue.js';

/** FjordRenderer draws water this far above the terrain's water level. */
export const WATER_SURFACE_M=.15;
/** Empties of a model in its own space, metres. */
export type WorksAnchors=Readonly<Record<string,readonly [number,number,number]>>;
export interface WorksInstance {
  readonly model:string;readonly x:number;readonly y:number;readonly z:number;readonly yaw:number;
  /** Id of the industry, or of the mooring for scenery. */
  readonly siteId:string;
  readonly role:'main'|'prop'|'figure';
  readonly fill:WorksFill;readonly tint:CargoKind|null;
  /** Mirrored in the water: quays, cranes, ships. */
  readonly waterside:boolean;
  /** Scenery without an industry behind it keeps moving whatever happens. */
  readonly scenery:boolean;
  /** Stands on natural ground outside a yard. */
  readonly onTerrain:boolean;
}
export interface WorksYard {readonly siteId:string;readonly x:number;readonly y:number;readonly z:number;readonly yaw:number;readonly halfX:number;readonly halfZ:number;/** Height of the yard above the lowest ground under it. */readonly dropM:number}
/** A circle of ground that grass, animals and village paths must leave free. */
export interface WorksFootprint {readonly x:number;readonly y:number;readonly z:number;readonly yaw:number;readonly radiusM:number}
export interface WorksPlan {
  readonly instances:readonly WorksInstance[];readonly yards:readonly WorksYard[];readonly footprints:readonly WorksFootprint[];
  /** Industries the catalogue draws; their older stand-in buildings are left out. */
  readonly drawn:readonly string[];
  /** Groups that found no ground (track in the way, no bank within reach). */
  readonly skipped:readonly string[];
}
export interface WorksWorld {
  readonly terrain:GridTerrain;
  readonly state:Readonly<Pick<GameState,'industries'|'towns'|'railway'|'stations'>>;
  readonly region:WorksRegion|null;readonly year:number;
  readonly level:(industry:Readonly<Industry>)=>number;
  /** Empties of a loaded model; undefined while the model is not in the pack. */
  readonly anchors:(model:string)=>WorksAnchors|undefined;
}

interface Point {x:number;z:number}
const SEARCH_RINGS_M=[0,16,32,48,64,80],YARD_TRACK_MARGIN_M=TRACK_CLEARANCE_M+1.4,STATION_MARGIN_M=34;

/** Local (x, z) of a model turned by `yaw` about the vertical, as Three.js does it. */
const turned=(yaw:number,x:number,z:number):Point=>({x:x*Math.cos(yaw)+z*Math.sin(yaw),z:-x*Math.sin(yaw)+z*Math.cos(yaw)});
/** Yaw that points local +z along (dx, dz). */
const facing=(dx:number,dz:number)=>Math.atan2(dx,dz);
const angleBetween=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));

export function planWorks(world:WorksWorld):WorksPlan {
  const {terrain,state,region,year}=world,instances:WorksInstance[]=[],yards:WorksYard[]=[],footprints:WorksFootprint[]=[],drawn:string[]=[],skipped:string[]=[];
  const inside=(x:number,z:number,margin=6)=>x>=margin&&z>=margin&&x<=terrain.widthM-margin&&z<=terrain.depthM-margin;
  const ground=(x:number,z:number)=>terrain.sample(x,z).elevationM,water=terrain.waterLevelM;
  // Track samples in 100 m buckets, as the building placement keeps them.
  const buckets=new Map<string,Point[]>();
  for(const track of compileGraph(structuredClone(state.railway) as GameState['railway']).values())for(const sample of track.samples){const point={x:sample.position.x,z:sample.position.z},key=`${Math.floor(point.x/100)}:${Math.floor(point.z/100)}`,items=buckets.get(key);if(items)items.push(point);else buckets.set(key,[point]);}
  const stations=state.stations.flatMap(station=>{const node=state.railway.nodes.find(item=>item.id===station.nodeId);return node?[{x:node.position.x,z:node.position.z}]:[];});
  const nearTrack=(x:number,z:number,reachM:number):Point|null=>{
    let best:Point|null=null,distance=reachM;const span=Math.ceil(reachM/100);
    for(let dz=-span;dz<=span;dz++)for(let dx=-span;dx<=span;dx++)for(const point of buckets.get(`${Math.floor(x/100)+dx}:${Math.floor(z/100)+dz}`)??[]){const d=Math.hypot(point.x-x,point.z-z);if(d<distance){distance=d;best=point;}}
    return best;
  };
  /** True when track or a station lies inside the turned rectangle, widened by `marginM`. */
  const railInRect=(cx:number,cz:number,yaw:number,halfX:number,halfZ:number,marginM:number):boolean=>{
    const reach=Math.hypot(halfX,halfZ)+marginM,span=Math.ceil(reach/100),inRect=(point:Point,extra:number)=>{const local=turned(-yaw,point.x-cx,point.z-cz);return Math.abs(local.x)<halfX+extra&&Math.abs(local.z)<halfZ+extra;};
    for(let dz=-span;dz<=span;dz++)for(let dx=-span;dx<=span;dx++)for(const point of buckets.get(`${Math.floor(cx/100)+dx}:${Math.floor(cz/100)+dz}`)??[])if(inRect(point,marginM))return true;
    return stations.some(point=>inRect(point,STATION_MARGIN_M));
  };
  const taken:{x:number;z:number;radiusM:number}[]=[];
  const free=(x:number,z:number,radiusM:number)=>taken.every(item=>Math.hypot(item.x-x,item.z-z)>=item.radiusM+radiusM);
  const coverRect=(x:number,y:number,z:number,yaw:number,halfX:number,halfZ:number)=>{
    // Squares of the short side along the long one: together they cover the rectangle.
    const long=Math.max(halfX,halfZ),short=Math.min(halfX,halfZ),count=Math.max(1,Math.ceil(long/short)),alongX=halfX>=halfZ;
    for(let index=0;index<count;index++){const offset=count===1?0:-long+short+(2*(long-short))*index/(count-1),local=turned(yaw,alongX?offset:0,alongX?0:offset);footprints.push({x:x+local.x,y,z:z+local.z,yaw,radiusM:short*1.12});}
    taken.push({x,z,radiusM:Math.hypot(halfX,halfZ)});
  };
  const addProps=(group:WorksGroup,siteId:string,origin:{x:number;y:number;z:number;yaw:number},mainModel:string,waterside:boolean,scenery:boolean)=>{
    const anchors=world.anchors(mainModel)??{};
    for(const prop of group.props){
      const propAnchors=world.anchors(prop.model);if(!propAnchors)continue;
      const anchor=prop.anchor?anchors[prop.anchor]:undefined;if(prop.anchor&&!anchor)continue;
      const local=turned(origin.yaw,(anchor?.[0]??0)+(prop.at?.[0]??0),(anchor?.[2]??0)+(prop.at?.[1]??0)),x=origin.x+local.x,z=origin.z+local.z;if(!inside(x,z))continue;
      let y=origin.y+(anchor?.[1]??0);
      if(prop.afloat){
        // A hull needs water under its whole length, not only under its middle.
        const line=propAnchors.waterline?.[1]??0,yaw=origin.yaw+(prop.yaw??0),bow=turned(yaw,0,-9),depth=(px:number,pz:number)=>inside(px,pz)?(water??-1e6)-ground(px,pz):-1;
        if(water===null||Math.min(depth(x,z),depth(x+bow.x,z+bow.z),depth(x-bow.x,z-bow.z))<.7||nearTrack(x,z,14))continue;y=water+WATER_SURFACE_M-line;
      } else if(prop.onTerrain){
        if(nearTrack(x,z,YARD_TRACK_MARGIN_M+2)||ground(x,z)<(water??-1e6)+.6||!free(x,z,2))continue;y=ground(x,z);
      }
      instances.push({model:prop.model,x,y,z,yaw:origin.yaw+(prop.yaw??0),siteId,role:prop.figure?'figure':'prop',fill:prop.fill??'full',tint:prop.tint??null,waterside:waterside||Boolean(prop.afloat),scenery,onTerrain:Boolean(prop.onTerrain)});
    }
  };

  const placeLand=(group:WorksGroup,industry:Readonly<Industry>,model:string):boolean=>{
    const {x:ix,z:iz}=industry.position,[halfX,halfZ]=group.yardM??group.halfM,rail=nearTrack(ix,iz,320);
    const town=[...state.towns].sort((a,b)=>Math.hypot(a.position.x-ix,a.position.z-iz)-Math.hypot(b.position.x-ix,b.position.z-iz))[0];
    const wanted=rail?facing(rail.x-ix,rail.z-iz):town?facing(town.position.x-ix,town.position.z-iz):0;
    let best:{x:number;z:number;yaw:number;top:number;low:number;cost:number}|null=null;
    for(const ring of SEARCH_RINGS_M)for(let step=0;step<(ring===0?1:8);step++){
      const cx=ix+Math.cos(step*Math.PI/4)*ring,cz=iz+Math.sin(step*Math.PI/4)*ring;
      for(let turn=0;turn<8;turn++){
        const yaw=wanted+turn*Math.PI/4;let top=-Infinity,low=Infinity,ok=true;
        for(let j=-2;j<=2&&ok;j++)for(let i=-2;i<=2;i++){const local=turned(yaw,i/2*(halfX+3),j/2*(halfZ+3)),x=cx+local.x,z=cz+local.z;if(!inside(x,z,12)){ok=false;break;}const height=ground(x,z);top=Math.max(top,height);low=Math.min(low,height);}
        if(!ok||low<(water??-1e6)+.8||!free(cx,cz,Math.hypot(halfX,halfZ))||railInRect(cx,cz,yaw,halfX,halfZ,YARD_TRACK_MARGIN_M))continue;
        // A metre of fill weighs as much as 17 m of distance or a turn of 50 degrees away from the railway.
        const cost=(top-low)+ring*.06+angleBetween(yaw,wanted)*1.15;if(!best||cost<best.cost-1e-9)best={x:cx,z:cz,yaw,top,low,cost};
      }
    }
    if(!best)return false;
    const y=best.top+.12,origin={x:best.x,y,z:best.z,yaw:best.yaw};
    yards.push({siteId:industry.id,...origin,halfX,halfZ,dropM:y-best.low});coverRect(best.x,y,best.z,best.yaw,halfX,halfZ);
    instances.push({model,...origin,siteId:industry.id,role:'main',fill:group.mainFill??'full',tint:null,waterside:false,scenery:false,onTerrain:false});
    addProps(group,industry.id,origin,model,false,false);return true;
  };

  /** Banks around a point, nearest first: the waterline and the unit vector out to the water. */
  const banks=(centre:Point,reachM:number):{x:number;z:number;outX:number;outZ:number;distanceM:number}[]=>{
    if(water===null)return [];
    const found:{x:number;z:number;outX:number;outZ:number;distanceM:number}[]=[],wet=(x:number,z:number)=>inside(x,z)&&ground(x,z)<water-.25;
    for(let index=0;index<48;index++){
      const dx=Math.cos(index/48*Math.PI*2),dz=Math.sin(index/48*Math.PI*2);
      for(let r=20;r<=reachM;r+=10){
        const x=centre.x+dx*r,z=centre.z+dz*r;if(!inside(x,z))break;if(!wet(x,z))continue;
        let low=r-10,high=r;for(let step=0;step<7;step++){const middle=(low+high)/2;if(wet(centre.x+dx*middle,centre.z+dz*middle))high=middle;else low=middle;}
        const sx=centre.x+dx*high,sz=centre.z+dz*high,plane=terrain.planeAt(sx,sz),steep=Math.hypot(plane.dx,plane.dz);
        // Downhill is out; on a flat bed the search direction has to do.
        found.push(steep>.015?{x:sx,z:sz,outX:-plane.dx/steep,outZ:-plane.dz/steep,distanceM:high}:{x:sx,z:sz,outX:dx,outZ:dz,distanceM:high});break;
      }
    }
    return found.sort((a,b)=>a.distanceM-b.distanceM);
  };
  const placeShore=(group:WorksGroup,industry:Readonly<Industry>,model:string):boolean=>{
    const anchors=world.anchors(model),{axis,outM}=group.water!,[halfX,halfZ]=group.halfM;if(!anchors||water===null)return false;
    const waterline=anchors.waterline?.[1]??0,deck=anchors.rail_side?.[1]??waterline+2,y=water+WATER_SURFACE_M-waterline,deckY=y+deck;
    let best:{x:number;z:number;yaw:number;cost:number}|null=null;
    for(const bank of banks(industry.position,360)){
      const x=bank.x+bank.outX*outM,z=bank.z+bank.outZ*outM,yaw=axis==='-z'?facing(-bank.outX,-bank.outZ):Math.atan2(-bank.outZ,bank.outX);
      // Five points along the water edge must be wet, five along the land edge must lie below the deck.
      let dry=0,buried=0,ok=true;
      for(let i=-2;i<=2&&ok;i++){
        const along=i/2*.9,wetSide=axis==='-z'?turned(yaw,along*halfX,-halfZ):turned(yaw,halfX,along*halfZ),landSide=axis==='-z'?turned(yaw,along*halfX,halfZ):turned(yaw,-halfX,along*halfZ);
        if(!inside(x+wetSide.x,z+wetSide.z,12)||!inside(x+landSide.x,z+landSide.z,12)){ok=false;break;}
        dry+=Math.max(0,ground(x+wetSide.x,z+wetSide.z)-(water-.3));buried+=Math.max(0,ground(x+landSide.x,z+landSide.z)-(deckY-.15));
      }
      if(!ok||!free(x,z,Math.hypot(halfX,halfZ))||railInRect(x,z,yaw,halfX,halfZ,YARD_TRACK_MARGIN_M))continue;
      const cost=bank.distanceM*.03+dry*4+buried*4;if(cost<60&&(!best||cost<best.cost-1e-9))best={x,z,yaw,cost};
    }
    if(!best)return false;
    const origin={x:best.x,y,z:best.z,yaw:best.yaw};coverRect(best.x,deckY,best.z,best.yaw,halfX,halfZ);
    instances.push({model,...origin,siteId:industry.id,role:'main',fill:group.mainFill??'full',tint:null,waterside:true,scenery:false,onTerrain:false});
    addProps(group,industry.id,origin,model,true,false);return true;
  };

  for(const industry of state.industries){
    const site=worksSiteFor(industry.definitionId,region,year);if(!site)continue;
    const level=world.level(industry),models=site.groups.map(group=>worksVariant(group.main,year,level).model);
    // A site whose first model is missing from the pack keeps its older stand-in building.
    if(!world.anchors(models[0]!))continue;
    let any=false;
    site.groups.forEach((group,index)=>{const model=models[index]!;if(!world.anchors(model))return;if(group.ground==='land'?placeLand(group,industry,model):placeShore(group,industry,model))any=true;else skipped.push(`${industry.id}:${model}`);});
    if(any)drawn.push(industry.id);
  }

  for(const mooring of worksMoorings){
    const town=state.towns[mooring.townIndex];if(mooring.region!==region||!town||water===null)continue;
    const landings=banks(town.position,900);let used=0;
    for(const [index,boat] of mooring.boats.entries()){
      const line=world.anchors(boat.model)?.waterline?.[1];if(line===undefined)continue;
      for(;used<landings.length;used++){
        const bank=landings[used]!,x=bank.x+bank.outX*boat.offshoreM,z=bank.z+bank.outZ*boat.offshoreM,yaw=facing(-bank.outZ,bank.outX)+(index%2?.35:-.3),bow=turned(yaw,0,-boat.offshoreM*.2);
        if(!inside(x+bow.x,z+bow.z,12)||!inside(x-bow.x,z-bow.z,12))continue;
        if(Math.min(water-ground(x,z),water-ground(x+bow.x,z+bow.z),water-ground(x-bow.x,z-bow.z))<1.2||!free(x,z,boat.offshoreM*.3)||nearTrack(x,z,30))continue;
        instances.push({model:boat.model,x,y:water+WATER_SURFACE_M-line,z,yaw,siteId:`mooring:${town.id}`,role:'prop',fill:'full',tint:null,waterside:true,scenery:true,onTerrain:false});taken.push({x,z,radiusM:boat.offshoreM*.3});used+=3;break;
      }
    }
  }
  return {instances,yards,footprints,drawn,skipped};
}

/** The buildings the older placement puts on an industry. Where the catalogue draws the
 * industry they are left out; a barge afloat nearby stays. */
export function isLegacyIndustryPlot(plot:{id:string;assetId:string;x:number;z:number;townId:string|null;composition?:string},state:Readonly<Pick<GameState,'industries'>>,drawn:readonly string[]):boolean {
  if(plot.townId!==null||plot.id.startsWith('barge:'))return false;
  if(plot.composition==='industry')return drawn.some(id=>plot.id.startsWith(`building:${id}:`));
  if(!/-(mine|factory|warehouse|crates|crane)$/.test(plot.assetId))return false;
  return state.industries.some(industry=>drawn.includes(industry.id)&&Math.hypot(plot.x-industry.position.x,plot.z-industry.position.z)<60);
}
