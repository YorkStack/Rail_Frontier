/** Where the works stand. Pure and deterministic: derived from terrain, railway and the
 * catalogue, never saved. A land group stands on natural ground near the industry, on its own
 * foundation skirt, turned toward the railway and clear of it; a shore group goes to the nearest
 * bank with its front in the water. Nothing is levelled: see works-siting.ts for how a building
 * is seated and brook.ts for the water of a water mill. */
import type {CargoKind,GameState,Industry} from '../../domain/model.js';
import type {GridTerrain} from '../../world/terrain.js';
import {compileGraph} from '../../rail/graph.js';
import {TRACK_CLEARANCE_M} from '../realism/blocked-ground.js';
import {variantHalf,worksMoorings,worksSiteFor,worksVariant,type WorksFill,type WorksGroup,type WorksRegion,type WorksVariant} from './works-catalogue.js';
import {BROOK_LIFT_M,BROOK_LIMITS,CULVERT_ABOVE_M,TAILRACE_WATER_M,deriveHeadwater,deriveTailwater,millRaceJoint,type Brook,type BrookWorld} from './brook.js';
import {benchSeat,type WorksBenchOperation} from '../../world/works-ground.js';
import {FLOOR_BURY_M,SITE_HEADINGS,SITE_RADIUS_M,SITE_SLACK_M,SITE_WIDE_RADIUS_M,SKIRT_REACH_M,angleBetween,facing,fitFootprint,siteCandidates,turned,type SiteFit} from '../../world/works-siting.js';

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
  /** Scenery away from the buildings; the renderer leaves it out where a village road runs. */
  readonly loose:boolean;
}
/** The ground a building of a site stands on: its footprint on natural terrain. Nothing is
 * levelled here. The renderer lays a worn patch over it that follows the terrain, and towns,
 * roads and trees keep off it. */
export interface WorksGround {
  readonly siteId:string;readonly model:string;readonly x:number;readonly y:number;readonly z:number;readonly yaw:number;readonly halfX:number;readonly halfZ:number;
  /** Highest minus lowest ground under the footprint. */
  readonly reliefM:number;
  /** Metres the highest ground stands above the floor; 0 where the model's tolerance holds. */
  readonly buriedM:number;
  /** Where the relief is more than the skirt takes, the floor follows the uphill ground and a masonry plinth carries the
   * building on the valley side: its height above the lowest ground, 0 without one. */
  readonly plinthM:number;
  /** Relief and slope are within what the model takes on its skirt. */
  readonly withinTolerance:boolean;
  /** Distance from the position the simulation gives the industry. */
  readonly offsetM:number;
  /** Radians between the rail side and the direction of the nearest track (or the town while there is none). */
  readonly railTurn:number;
}
/** A timber trestle that carries a track from the land up to a staith. Scenery: no track runs on it yet. */
export interface WorksApproach {readonly siteId:string;readonly widthM:number;readonly points:readonly {readonly x:number;readonly y:number;readonly z:number;/** Height of the deck above the ground or the water bed. */readonly aboveM:number}[]}
/** The approach falls at 1 in 25 and is at most this long. */
export const APPROACH_FALL=.04,APPROACH_MAX_M=240,APPROACH_STEP_M=6;
/** A circle of ground that grass, animals and village paths must leave free. */
export interface WorksFootprint {readonly x:number;readonly y:number;readonly z:number;readonly yaw:number;readonly radiusM:number}
export interface WorksPlan {
  readonly instances:readonly WorksInstance[];readonly grounds:readonly WorksGround[];readonly footprints:readonly WorksFootprint[];
  /** Brooks of the water mills, spring to mill and mill to pond or open water. */
  readonly brooks:readonly Brook[];
  /** Approach trestles of staiths: the top of the deck from the staith inland, down to the ground. */
  readonly approaches:readonly WorksApproach[];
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
  /** True when an empty of a model lies on a floor or platform of that model, so what stands there
   * stands on the building and not on the ground. Without it an empty above floor level counts as on the building. */
  readonly supported?:(model:string,anchor:string)=>boolean;
  /** Benches graded for works when the world was made (terrain operations of kind `works-bench`). A site with a bench
   * stands on it; a world without them, as every save from before they existed, is sited as before. */
  readonly benches?:readonly WorksBenchOperation[];
  /** Works with a private siding: where the works stood when its loading track was laid (saved with the loading
   * point). The building stays there, beside its own track, whatever is built later. */
  readonly pinned?:ReadonlyMap<string,{readonly x:number;readonly z:number;readonly yaw:number}>;
  /** Houses and other buildings that already stand: a site keeps clear of them. */
  readonly obstacles?:readonly {readonly x:number;readonly z:number;readonly radiusM:number}[];
}

interface Point {x:number;z:number}
interface Piece {readonly model:string;readonly lx:number;readonly lz:number;readonly halfX:number;readonly halfZ:number;readonly slope:number;readonly fromZ?:number|undefined}
interface Seat {x:number;z:number;yaw:number;y:number;fit:SiteFit;cost:number;offsetM:number;railTurn:number}
const SHORE_REACH_M=360,COAST_REACH_M=4500,SITE_TRACK_MARGIN_M=TRACK_CLEARANCE_M+1.4,STATION_MARGIN_M=34,BROOK_TRACK_MARGIN_M=TRACK_CLEARANCE_M+1.5,STREAM_TRIES=80,ANNEX_REACH_M=90,PLINTH_BURY_M=.5;
/** Footprint of the mill race in its own coordinates: centre z and half sizes. */
const RACE_RECT={z:-1.85,halfX:6.2,halfZ:9.85};

export function planWorks(world:WorksWorld):WorksPlan {
  const {terrain,state,region,year}=world,instances:WorksInstance[]=[],grounds:WorksGround[]=[],footprints:WorksFootprint[]=[],brooks:Brook[]=[],approaches:WorksApproach[]=[],drawn:string[]=[],skipped:string[]=[];
  const inside=(x:number,z:number,margin=6)=>x>=margin&&z>=margin&&x<=terrain.widthM-margin&&z<=terrain.depthM-margin;
  const ground=(x:number,z:number)=>terrain.sample(x,z).elevationM;
  // A river has its own level at every point, so the water is always asked for locally.
  const waterAt=(x:number,z:number)=>terrain.sample(x,z).waterLevelM,depth=(x:number,z:number)=>{if(!inside(x,z))return -1;const sample=terrain.sample(x,z);return sample.waterLevelM===null?-1:sample.waterLevelM-sample.elevationM;};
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
  const taken:{x:number;z:number;radiusM:number}[]=[...(world.obstacles??[])];
  const free=(x:number,z:number,radiusM:number)=>taken.every(item=>Math.hypot(item.x-x,item.z-z)>=item.radiusM+radiusM);
  /** True when nothing that stands already reaches into the turned rectangle. */
  const rectFree=(cx:number,cz:number,yaw:number,halfX:number,halfZ:number)=>taken.every(item=>{const local=turned(-yaw,item.x-cx,item.z-cz);return Math.abs(local.x)>=halfX+item.radiusM||Math.abs(local.z)>=halfZ+item.radiusM;});
  const coverRect=(x:number,y:number,z:number,yaw:number,halfX:number,halfZ:number)=>{
    // Squares of the short side along the long one: together they cover the rectangle.
    const long=Math.max(halfX,halfZ),short=Math.min(halfX,halfZ),count=Math.max(1,Math.ceil(long/short)),alongX=halfX>=halfZ;
    for(let index=0;index<count;index++){const offset=count===1?0:-long+short+(2*(long-short))*index/(count-1),local=turned(yaw,alongX?offset:0,alongX?0:offset);footprints.push({x:x+local.x,y,z:z+local.z,yaw,radiusM:short*1.12});taken.push({x:x+local.x,z:z+local.z,radiusM:short*1.12});}
  };
  /** Ground of the brooks: props keep off it, and it enters the footprints. */
  const wet:{x:number;z:number;radiusM:number}[]=[];
  const addProps=(group:WorksGroup,siteId:string,origin:{x:number;y:number;z:number;yaw:number},mainModel:string,waterside:boolean,scenery:boolean,pieces:readonly {x:number;z:number;yaw:number;halfX:number;halfZ:number}[]=[],plinth:{halfX:number;halfZ:number}|null=null)=>{
    const anchors=world.anchors(mainModel)??{};
    for(const prop of group.props){
      const propAnchors=world.anchors(prop.model);if(!propAnchors||prop.only&&prop.only!==mainModel)continue;
      const anchor=prop.anchor?anchors[prop.anchor]:undefined;if(prop.anchor&&!anchor)continue;
      const local=turned(origin.yaw,(anchor?.[0]??0)+(prop.at?.[0]??0),(anchor?.[2]??0)+(prop.at?.[1]??0)),x=origin.x+local.x,z=origin.z+local.z;if(!inside(x,z))continue;
      // On the building where the empty lies on a floor, a deck or a quay; on the natural ground everywhere else.
      // On a plinth everything within its top stands at floor height.
      const lx=(anchor?.[0]??0)+(prop.at?.[0]??0),lz=(anchor?.[2]??0)+(prop.at?.[1]??0),onPlinth=plinth!==null&&Math.abs(lx)<plinth.halfX+.6&&Math.abs(lz)<plinth.halfZ+.6;
      const onModel=onPlinth||anchor!==undefined&&(waterside||(world.supported?world.supported(mainModel,prop.anchor!):anchor[1]>.2));
      let y=onModel?origin.y+(anchor?.[1]??0):ground(x,z);
      if(prop.afloat){
        // A hull needs water under its whole length, not only under its middle.
        const line=propAnchors.waterline?.[1]??0,yaw=origin.yaw+(prop.yaw??0),bow=turned(yaw,0,-9),water=waterAt(x,z);
        if(water===null||Math.min(depth(x,z),depth(x+bow.x,z+bow.z),depth(x-bow.x,z-bow.z))<.45||nearTrack(x,z,14))continue;y=water+WATER_SURFACE_M-line;
      } else if(!onModel){
        // A pile or a man on open ground: not in water, not in a brook, not on the formation, not inside another building of the site.
        if(depth(x,z)>-.3||nearTrack(x,z,SITE_TRACK_MARGIN_M+(prop.figure?0:2))||wet.some(item=>Math.hypot(item.x-x,item.z-z)<item.radiusM+(prop.figure?.6:3)))continue;
        if(pieces.some(piece=>{const inner=turned(-piece.yaw,x-piece.x,z-piece.z);return Math.abs(inner.x)<piece.halfX&&Math.abs(inner.z)<piece.halfZ;}))continue;
        if(prop.loose&&!free(x,z,2))continue;
      }
      instances.push({model:prop.model,x,y,z,yaw:origin.yaw+(prop.yaw??0),siteId,role:prop.figure?'figure':'prop',fill:prop.fill??'full',tint:prop.tint??null,waterside:waterside||Boolean(prop.afloat),scenery,loose:Boolean(prop.loose)});
    }
  };

  const brookWorld:BrookWorld={ground,depth,inside:(x,z)=>inside(x,z,12),blocked:(x,z)=>nearTrack(x,z,BROOK_TRACK_MARGIN_M)!==null||stations.some(point=>Math.hypot(point.x-x,point.z-z)<STATION_MARGIN_M)||!free(x,z,1.5)};
  const cornersInside=(cx:number,cz:number,yaw:number,halfX:number,halfZ:number)=>[[-1,-1],[1,-1],[-1,1],[1,1]].every(([i,j])=>{const local=turned(yaw,i!*halfX,j!*halfZ);return inside(cx+local.x,cz+local.z,12);});

  /** Seats one building: every heading at the spots whose ground can take it at all, and, where no spot
   * is within tolerance, at the dozen flattest ones, so a site is always drawn. `extra` may veto a seat
   * or add to its cost and fix the floor height (the water mill does). */
  const seatPiece=(piece:Piece,spots:readonly {x:number;z:number;distanceM:number}[],wantedAt:(x:number,z:number)=>number,headings:readonly number[],extra?:(x:number,z:number,yaw:number,fit:SiteFit)=>{cost:number;y:number}|null):Seat[]=>{
    const seats:Seat[]=[],inner=Math.min(piece.halfX,piece.halfZ),limit=SKIRT_REACH_M+SITE_SLACK_M,later:{spot:{x:number;z:number;distanceM:number};bound:number;order:number}[]=[];
    const evaluate=(spot:{x:number;z:number;distanceM:number})=>{
      const wanted=wantedAt(spot.x,spot.z);
      for(const turn of headings){
        const yaw=Math.atan2(Math.sin(wanted+turn),Math.cos(wanted+turn));if(!cornersInside(spot.x,spot.z,yaw,piece.halfX+3,piece.halfZ+3))continue;
        const fit=fitFootprint(ground,{x:spot.x,z:spot.z,yaw,halfX:piece.halfX+1,halfZ:piece.halfZ+1,fromZ:piece.fromZ},piece.slope);
        if(fit.low<(waterAt(spot.x,spot.z)??-1e6)+.8||!rectFree(spot.x,spot.z,yaw,piece.halfX+2,piece.halfZ+2)||railInRect(spot.x,spot.z,yaw,piece.halfX,piece.halfZ,SITE_TRACK_MARGIN_M))continue;
        // 80 m of distance, a turn of 55 degrees away from the railway and 2 m of relief weigh the same. Ground beyond
        // the model's tolerance weighs far more, so it is taken only where nothing else exists. A rail side that
        // looks uphill costs extra: that is the side people look at.
        const railTurn=angleBetween(yaw,wanted),more=extra?extra(spot.x,spot.z,yaw,fit):{cost:0,y:fit.y};if(!more)continue;
        // Beyond the skirt's reach the floor keeps to the uphill ground, half a metre into it, and the valley side gets a plinth.
        seats.push({x:spot.x,z:spot.z,yaw,y:fit.ok?more.y:fit.top-PLINTH_BURY_M,fit,cost:spot.distanceM*.012+railTurn+(fit.top-fit.low)*.5+(fit.ok?0:40+fit.excessM*12)+Math.max(0,-fit.slopeZ)*piece.halfZ*.6+more.cost,offsetM:spot.distanceM,railTurn});
      }
    };
    spots.forEach((spot,order)=>{
      if(!inside(spot.x,spot.z,12+inner))return;
      // The circle inside the footprint lies under it at every heading: its relief is the least any heading can have.
      let low=ground(spot.x,spot.z),top=low;for(let index=0;index<8;index++){const height=ground(spot.x+Math.cos(index*Math.PI/4)*inner,spot.z+Math.sin(index*Math.PI/4)*inner);low=Math.min(low,height);top=Math.max(top,height);}
      if(top-low<=limit)evaluate(spot);else later.push({spot,bound:top-low,order});
    });
    if(!seats.some(seat=>seat.fit.ok)){let tried=0;for(const item of later.sort((x,y)=>x.bound-y.bound||x.order-y.order)){if(tried>=12&&seats.length)break;evaluate(item.spot);tried++;}}
    // Cheapest first; the order of the candidates settles equal costs.
    return seats.map((seat,order)=>({seat,order})).sort((x,y)=>x.seat.cost-y.seat.cost||x.order-y.order).map(item=>item.seat);
  };
  const HEADINGS=Array.from({length:SITE_HEADINGS},(_,turn)=>turn*Math.PI*2/SITE_HEADINGS);

  /** Seats one variant of a land group, or returns false when it finds no ground (or, for a water mill, no water). */
  const placeLand=(group:WorksGroup,industry:Readonly<Industry>,variant:WorksVariant,benches:readonly WorksBenchOperation[]=[]):boolean=>{
    const {x:ix,z:iz}=industry.position,[halfX,halfZ]=variantHalf(group,variant),model=variant.model,millAnchors=world.anchors(model)??{};
    const raceAnchors=variant.stream?world.anchors(variant.stream.race):undefined;if(variant.stream&&!raceAnchors)return false;
    const piece:Piece={model,lx:0,lz:0,halfX,halfZ,slope:group.slope??.08,fromZ:group.fromZ};
    const town=[...state.towns].sort((a,b)=>Math.hypot(a.position.x-ix,a.position.z-iz)-Math.hypot(b.position.x-ix,b.position.z-iz))[0];
    // The rail side looks to the nearest track, or to the town while there is none.
    const wantedAt=(x:number,z:number)=>{const rail=nearTrack(x,z,320);return rail&&Math.hypot(rail.x-x,rail.z-z)>1?facing(rail.x-x,rail.z-z):town?facing(town.position.x-x,town.position.z-z):0;};
    const water=!variant.stream?undefined:(x:number,z:number,yaw:number,fit:SiteFit):{cost:number;y:number}|null=>{
      // The floor height is given by the water: the brook should arrive at the culvert of the race on the ground.
      const joint=millRaceJoint({x,y:0,z,yaw},millAnchors,raceAnchors!);if(!joint||!fit.ok||!inside(joint.culvert.x,joint.culvert.z,12))return null;
      const arrives=ground(joint.culvert.x,joint.culvert.z)+BROOK_LIFT_M-joint.culvert.y,low=fit.top-.3,high=fit.low+SKIRT_REACH_M;if(low>high)return null;
      // Where the ground behind is too low for that, the last metres run in a launder; the less of it the better.
      const y=Math.max(low,Math.min(high,arrives)),level=arrives-y;if(level<-BROOK_LIMITS.maxLaunderHeightM||level>CULVERT_ABOVE_M)return null;
      // The race: its banks reach the ground, the pond is not buried, the flume clears the ground below it, and the hill lies behind.
      const centre=turned(yaw,joint.raceLocal[0],joint.raceLocal[2]+RACE_RECT.z),raceX=x+centre.x,raceZ=z+centre.z,race=fitFootprint(ground,{x:raceX,z:raceZ,yaw,halfX:RACE_RECT.halfX,halfZ:RACE_RECT.halfZ},1);
      const flume=turned(yaw,joint.raceLocal[0],joint.raceLocal[2]+5),behind=turned(yaw,joint.raceLocal[0],joint.raceLocal[2]-26),out=ground(joint.outlet.x,joint.outlet.z);
      if(race.low<y-SKIRT_REACH_M||race.top>y+4.4||ground(x+flume.x,z+flume.z)>y+2.5||!inside(x+behind.x,z+behind.z,12)||ground(x+behind.x,z+behind.z)<ground(joint.culvert.x,joint.culvert.z)+.5)return null;
      // The tailrace hands its water down to the ground in front, never up.
      if(out>y+TAILRACE_WATER_M-BROOK_LIFT_M||out<y-1.3)return null;
      if(!rectFree(raceX,raceZ,yaw,RACE_RECT.halfX+1,RACE_RECT.halfZ+1)||railInRect(raceX,raceZ,yaw,RACE_RECT.halfX,RACE_RECT.halfZ,SITE_TRACK_MARGIN_M))return null;
      return {cost:Math.abs(level)*2.5,y};
    };
    // Near the industry first. Only a site that cannot stand on its skirt anywhere there looks further out.
    let ranked=seatPiece(piece,siteCandidates(ix,iz,SITE_RADIUS_M),wantedAt,HEADINGS,water);
    if(!variant.stream&&!ranked[0]?.fit.ok){const wide=seatPiece(piece,siteCandidates(ix,iz,SITE_WIDE_RADIUS_M).filter(spot=>spot.distanceM>SITE_RADIUS_M),wantedAt,HEADINGS);if(wide[0]&&(!ranked[0]||wide[0].cost<ranked[0].cost))ranked=wide;}
    let best:Seat|null=null,brook:Brook|null=null,race:{x:number;y:number;z:number;yaw:number}|null=null;
    // On a bench the building stands where the bench was made for it, at its level.
    const pin=variant.stream?undefined:world.pinned?.get(industry.id);
    const onBench=(item:Piece,part:number):Seat|null=>{
      const bench=benches.find(operation=>operation.part===part);if(!bench)return null;const at=benchSeat(bench);
      // The loading track of the works' own siding runs along the bench by design.
      if(!pin&&railInRect(at.x,at.z,at.yaw,item.halfX,item.halfZ,SITE_TRACK_MARGIN_M))return null;
      const fit=fitFootprint(ground,{x:at.x,z:at.z,yaw:at.yaw,halfX:item.halfX+1,halfZ:item.halfZ+1,fromZ:item.fromZ},item.slope);
      return {x:at.x,z:at.z,yaw:at.yaw,y:at.y,fit:{...fit,ok:true},cost:0,offsetM:Math.hypot(at.x-ix,at.z-iz),railTurn:angleBetween(at.yaw,wantedAt(at.x,at.z))};
    };
    const graded=variant.stream?null:onBench(piece,0);
    // Beside its siding the works stands where it stood when the track was laid.
    const pinnedSeat=():Seat|null=>{
      if(!pin)return null;const fit=fitFootprint(ground,{x:pin.x,z:pin.z,yaw:pin.yaw,halfX:piece.halfX+1,halfZ:piece.halfZ+1,fromZ:piece.fromZ},piece.slope);
      return {x:pin.x,z:pin.z,yaw:pin.yaw,y:fit.ok?fit.y:fit.top-PLINTH_BURY_M,fit,cost:0,offsetM:Math.hypot(pin.x-ix,pin.z-iz),railTurn:0};
    };
    if(graded)best=graded;else if(pin)best=pinnedSeat();else if(!variant.stream)best=ranked[0]??null;
    else for(const seat of ranked.slice(0,STREAM_TRIES)){
      const joint=millRaceJoint({x:seat.x,y:seat.y,z:seat.z,yaw:seat.yaw},millAnchors,raceAnchors!)!,head=deriveHeadwater(brookWorld,joint.culvert);if(!head)continue;
      const forward=turned(seat.yaw,0,1),tail=deriveTailwater(brookWorld,joint.outlet,forward);if(!tail||tail.end==='pond'&&!tail.pond)continue;
      best=seat;race=joint.race;brook={siteId:industry.id,head,tail:tail.points,end:tail.end,pond:tail.pond};break;
    }
    if(!best)return false;
    const origin={x:best.x,y:best.y,z:best.z,yaw:best.yaw},rects:{x:number;z:number;yaw:number;halfX:number;halfZ:number}[]=[];
    const stand=(item:Piece,seat:Seat)=>{
      grounds.push({siteId:industry.id,model:item.model,x:seat.x,y:seat.y,z:seat.z,yaw:seat.yaw,halfX:item.halfX,halfZ:item.halfZ,reliefM:seat.fit.top-seat.fit.low,buriedM:Math.max(0,seat.fit.top-seat.y-FLOOR_BURY_M),plinthM:seat.fit.ok?0:seat.y-seat.fit.low,withinTolerance:seat.fit.ok,offsetM:Math.hypot(seat.x-ix,seat.z-iz),railTurn:seat.railTurn});
      coverRect(seat.x,seat.y,seat.z,seat.yaw,item.halfX,item.halfZ);rects.push({x:seat.x,z:seat.z,yaw:seat.yaw,halfX:item.halfX,halfZ:item.halfZ});
      instances.push({model:item.model,x:seat.x,y:seat.y,z:seat.z,yaw:seat.yaw,siteId:industry.id,role:'main',fill:item===piece?group.mainFill??'full':'full',tint:null,waterside:false,scenery:false,loose:false});
    };
    stand(piece,best);
    if(race&&brook){
      const centre=turned(race.yaw,0,RACE_RECT.z);rects.push({x:race.x+centre.x,z:race.z+centre.z,yaw:race.yaw,halfX:RACE_RECT.halfX,halfZ:RACE_RECT.halfZ});
      instances.push({model:variant.stream!.race,...race,siteId:industry.id,role:'main',fill:'full',tint:null,waterside:false,scenery:false,loose:false});
      coverRect(race.x+centre.x,race.y,race.z+centre.z,race.yaw,RACE_RECT.halfX,RACE_RECT.halfZ);brooks.push(brook);
      // Every other point of the course keeps trees, grass and paths off the water.
      const course=[...brook.head,...brook.tail];course.forEach((point,index)=>{if(index%2===0){wet.push({x:point.x,z:point.z,radiusM:3});footprints.push({x:point.x,y:point.y,z:point.z,yaw:0,radiusM:3});taken.push({x:point.x,z:point.z,radiusM:3});}});
      if(brook.pond){wet.push({x:brook.pond.x,z:brook.pond.z,radiusM:brook.pond.radiusM+1});footprints.push({x:brook.pond.x,y:brook.pond.y,z:brook.pond.z,yaw:0,radiusM:brook.pond.radiusM+1.5});taken.push({x:brook.pond.x,z:brook.pond.z,radiusM:brook.pond.radiusM+1.5});}
    }
    // A second building stands beside the first with its front in line where the ground allows; on a slope it
    // takes the nearest ground of its own, parallel to the first, and so the site steps down the hill.
    for(const annex of group.annexes??[]){
      if(!world.anchors(annex.model))continue;
      const item:Piece={model:annex.model,lx:0,lz:0,halfX:annex.halfM[0],halfZ:annex.halfM[1],slope:annex.slope},beside=turned(best.yaw,annex.at[0],annex.at[1]),bx=best.x+beside.x,bz=best.z+beside.z;
      const seat=(graded?onBench(item,1+(group.annexes??[]).indexOf(annex)):null)??seatPiece(item,siteCandidates(bx,bz,ANNEX_REACH_M,10),()=>best!.yaw,[0])[0];
      if(seat)stand(item,{...seat,railTurn:best.railTurn});else skipped.push(`${industry.id}:${annex.model}`);
    }
    addProps(group,industry.id,origin,model,false,false,rects.slice(1),best.fit.ok?null:{halfX,halfZ});return true;
  };

  /** Banks of open water around a point, nearest first: the waterline and the unit vector out to
   * the water. A pond that a ship could not turn in is passed over: the height model leaves
   * such puddles in flat country, and a quay on one looks absurd. */
  const banks=(centre:Point,reachM:number,stepM=10,rays=48):{x:number;z:number;outX:number;outZ:number;distanceM:number}[]=>{
    const found:{x:number;z:number;outX:number;outZ:number;distanceM:number}[]=[],wet=(x:number,z:number)=>depth(x,z)>.25;
    const open=(x:number,z:number,outX:number,outZ:number)=>[40,80,130].every(r=>depth(x+outX*r,z+outZ*r)>.5)&&[-55,55].every(side=>depth(x+outX*45-outZ*side,z+outZ*45+outX*side)>.3);
    for(let index=0;index<rays;index++){
      const dx=Math.cos(index/rays*Math.PI*2),dz=Math.sin(index/rays*Math.PI*2);let wasWet=wet(centre.x,centre.z);
      for(let r=stepM;r<=reachM;r+=stepM){
        const x=centre.x+dx*r,z=centre.z+dz*r;if(!inside(x,z))break;const now=wet(x,z);if(!now||wasWet){wasWet=now;continue;}wasWet=true;
        let low=r-stepM,high=r;for(let step=0;step<8;step++){const middle=(low+high)/2;if(wet(centre.x+dx*middle,centre.z+dz*middle))high=middle;else low=middle;}
        const sx=centre.x+dx*high,sz=centre.z+dz*high,plane=terrain.planeAt(sx,sz),steep=Math.hypot(plane.dx,plane.dz);
        // Downhill is out; on a flat bed the search direction has to do.
        const bank=steep>.015?{x:sx,z:sz,outX:-plane.dx/steep,outZ:-plane.dz/steep,distanceM:high}:{x:sx,z:sz,outX:dx,outZ:dz,distanceM:high};
        if(open(bank.x,bank.z,bank.outX,bank.outZ)){found.push(bank);break;}
      }
    }
    return found.sort((a,b)=>a.distanceM-b.distanceM);
  };
  const placeShore=(group:WorksGroup,industry:Readonly<Industry>,model:string):boolean=>{
    const anchors=world.anchors(model),{axis,outM}=group.water!,[halfX,halfZ]=group.halfM;if(!anchors)return false;
    const waterline=anchors.waterline?.[1]??0,deck=anchors.rail_side?.[1]??waterline+2;
    let best:{x:number;y:number;z:number;yaw:number;deckY:number;cost:number}|null=null;
    // The harbour of an inland site lies where the water is: first the bank beside the industry, then the nearest coast.
    let shores=banks(industry.position,SHORE_REACH_M);if(!shores.length)shores=banks(industry.position,COAST_REACH_M,20,64);
    for(const bank of shores)for(const further of [0,4,8,12,17]){
      const water=waterAt(bank.x,bank.z);if(water===null)continue;
      const y=water+WATER_SURFACE_M-waterline,deckY=y+deck,x=bank.x+bank.outX*(outM+further),z=bank.z+bank.outZ*(outM+further),yaw=axis==='-z'?facing(-bank.outX,-bank.outZ):Math.atan2(-bank.outZ,bank.outX);
      // Five points along the water edge must be wet, five along the land edge must lie below the deck.
      let dry=0,buried=0,gap=0,ok=true;
      for(let i=-2;i<=2&&ok;i++){
        const along=i/2*.9,wetSide=axis==='-z'?turned(yaw,along*halfX,-halfZ):turned(yaw,halfX,along*halfZ),landSide=axis==='-z'?turned(yaw,along*halfX,halfZ):turned(yaw,-halfX,along*halfZ);
        if(!inside(x+wetSide.x,z+wetSide.z,12)||!inside(x+landSide.x,z+landSide.z,12)){ok=false;break;}
        dry+=Math.max(0,.3-depth(x+wetSide.x,z+wetSide.z));buried+=Math.max(0,ground(x+landSide.x,z+landSide.z)-(deckY-.15));gap+=Math.max(0,deckY-1-ground(x+landSide.x,z+landSide.z))/5;
      }
      if(!ok||!rectFree(x,z,yaw,halfX,halfZ)||railInRect(x,z,yaw,halfX,halfZ,SITE_TRACK_MARGIN_M))continue;
      // On a shelving beach the quay reaches further out, until a ship floats at its berth.
      const berth=anchors.berth_1?turned(yaw,anchors.berth_1[0],anchors.berth_1[2]):null,shallow=berth?Math.max(0,1.2-depth(x+berth.x,z+berth.z)):0;
      // The land side should meet the deck: a track or a cart reaches a quay at its own height, not up a ladder.
      const cost=(bank.distanceM-shores[0]!.distanceM)*.03+dry*4+buried*4+shallow*5+further*.15+gap*(axis==='+x'?3:.8);if(cost<60&&(!best||cost<best.cost-1e-9))best={x,y,z,yaw,deckY,cost};
    }
    if(!best)return false;
    const origin={x:best.x,y:best.y,z:best.z,yaw:best.yaw};coverRect(best.x,best.deckY,best.z,best.yaw,halfX,halfZ);
    instances.push({model,...origin,siteId:industry.id,role:'main',fill:group.mainFill??'full',tint:null,waterside:true,scenery:false,loose:false});
    if(group.approach&&anchors.rail_side){
      // Inland from the rail side, level for one step and then down at 1 in 25, until the deck meets the ground.
      const start=turned(best.yaw,anchors.rail_side[0],anchors.rail_side[2]),inland=axis==='+x'?turned(best.yaw,-1,0):turned(best.yaw,0,1),points:WorksApproach['points'][number][]=[];
      for(let along=0;along<=APPROACH_MAX_M;along+=APPROACH_STEP_M){
        const x=best.x+start.x+inland.x*along,z=best.z+start.z+inland.z*along;if(!inside(x,z,12)||along>0&&(nearTrack(x,z,SITE_TRACK_MARGIN_M)||!free(x,z,3)))break;
        const y=best.deckY-Math.max(0,along-APPROACH_STEP_M)*APPROACH_FALL,aboveM=y-ground(x,z);points.push({x,y,z,aboveM});if(aboveM<=.3)break;
      }
      if(points.length>1){approaches.push({siteId:industry.id,widthM:4.2,points});for(const point of points){footprints.push({x:point.x,y:point.y,z:point.z,yaw:0,radiusM:4});taken.push({x:point.x,z:point.z,radiusM:4});}}
    }
    addProps(group,industry.id,origin,model,true,false);return true;
  };

  for(const industry of state.industries){
    const site=worksSiteFor(industry.definitionId,region,year);if(!site)continue;
    const level=world.level(industry),variants=site.groups.map(group=>worksVariant(group.main,year,level));
    // A site whose first model is missing from the pack keeps its older stand-in building.
    if(!world.anchors(variants[0]!.model))continue;
    let any=false;
    site.groups.forEach((group,index)=>{
      const variant=variants[index]!;if(!world.anchors(variant.model))return;
      if(group.ground==='shore'){if(placeShore(group,industry,variant.model))any=true;else skipped.push(`${industry.id}:${variant.model}`);return;}
      // A water mill without water becomes the mill that needs none, whatever the level.
      const dry=variant.stream?group.main.find(item=>!item.stream&&world.anchors(item.model)):undefined;
      if(placeLand(group,industry,variant,(world.benches??[]).filter(operation=>operation.industryId===industry.id))||dry&&placeLand(group,industry,dry))any=true;else skipped.push(`${industry.id}:${variant.model}`);
    });
    if(any)drawn.push(industry.id);
  }

  for(const mooring of worksMoorings){
    const town=state.towns[mooring.townIndex];if(mooring.region!==region||!town)continue;
    const landings=banks(town.position,900);let used=0;
    for(const [index,boat] of mooring.boats.entries()){
      const line=world.anchors(boat.model)?.waterline?.[1];if(line===undefined)continue;
      for(;used<landings.length;used++){
        const bank=landings[used]!,x=bank.x+bank.outX*boat.offshoreM,z=bank.z+bank.outZ*boat.offshoreM,yaw=facing(-bank.outZ,bank.outX)+(index%2?.35:-.3),bow=turned(yaw,0,-boat.offshoreM*.2);
        if(!inside(x+bow.x,z+bow.z,12)||!inside(x-bow.x,z-bow.z,12))continue;const water=waterAt(x,z);
        if(water===null||Math.min(depth(x,z),depth(x+bow.x,z+bow.z),depth(x-bow.x,z-bow.z))<1.2||!free(x,z,boat.offshoreM*.3)||nearTrack(x,z,30))continue;
        instances.push({model:boat.model,x,y:water+WATER_SURFACE_M-line,z,yaw,siteId:`mooring:${town.id}`,role:'prop',fill:'full',tint:null,waterside:true,scenery:true,loose:false});taken.push({x,z,radiusM:boat.offshoreM*.3});used+=3;break;
      }
    }
  }
  return {instances,grounds,footprints,brooks,approaches,drawn,skipped};
}

/** The buildings the older placement puts on an industry. Where the catalogue draws the
 * industry they are left out; a barge afloat nearby stays. */
export function isLegacyIndustryPlot(plot:{id:string;assetId:string;x:number;z:number;townId:string|null;composition?:string},state:Readonly<Pick<GameState,'industries'>>,drawn:readonly string[]=state.industries.map(industry=>industry.id)):boolean {
  if(plot.townId!==null||plot.id.startsWith('barge:'))return false;
  if(plot.composition==='industry')return drawn.some(id=>plot.id.startsWith(`building:${id}:`));
  if(!/-(mine|factory|warehouse|crates|crane)$/.test(plot.assetId))return false;
  return state.industries.some(industry=>drawn.includes(industry.id)&&Math.hypot(plot.x-industry.position.x,plot.z-industry.position.z)<60);
}

/** True on the ground of a works building, a quay or a brook, widened by `marginM`: trees and bushes stay out. */
export function coveredByWorks(plan:Pick<WorksPlan,'footprints'>,x:number,z:number,marginM=0):boolean {
  return plan.footprints.some(item=>Math.hypot(item.x-x,item.z-z)<item.radiusM+marginM);
}
