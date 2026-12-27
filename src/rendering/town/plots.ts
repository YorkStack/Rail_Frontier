/** Fixed building plots of every town. Pure and deterministic: derived data, never saved.
 *
 * WHAT IS STABLE
 *   A town's plan (`townPlotPlan`) depends on world seed, towns and industries only. Railway
 *   and stations never influence it, and it is generated from the terrain as it was before
 *   any earthworks. Building ids follow the building's ordinal, not the number of accepted
 *   plots, so a new track moves only the buildings it actually overlaps (`resolveTownPlots`).
 *   The simulation numbers buildings (`ordinal`) and knows no positions. Ordinals below
 *   `startingBuildings` stand on the plots of day one. Higher ordinals take the growth plots
 *   in order of distance to the town's first station, so a town grows toward its station.
 *   About a third of the reserve plots are spares, spread through the town: a building whose
 *   plot is lost to a track or has no path moves to the nearest free spare.
 *
 * FIELDS ADDED TO THE ROAD-PLANNER INPUT (for the roads programmer)
 *   Every plot handed to `generateSettlementAccess` and stored in `group.userData.roadPlots`
 *   still has the fields it always had: id, assetId, townId, x, y, z, rotationY, scale,
 *   footprintRadiusM (and `composition`). New optional fields, present on town buildings only
 *   (fixtures such as carts, hedges and industry sheds have none):
 *     plotId            `plot:<townId>:<slot>`, the piece of land. Stable for the whole game.
 *     slot              index into the town plan. Slots below the starting count are the
 *                       houses of day one, in their old order; the rest are reserve plots.
 *     ordinal           number of the building in its town (the simulation's ordinal).
 *     generation        0 = first building on this ordinal, +1 per replacement.
 *     era               'steam' | 'transition' | 'motor' | 'modern' (settlementEra of the year built).
 *     role              'house' | 'shop'.
 *     frontage          unit vector {x,z} from the plot centre toward its door side.
 *     footprint         'small' (10 x 8 m class) | 'large' (14 x 10 m class).
 *     relocated         true when the building stands on a spare plot instead of its own.
 *     underConstruction true for a site (only in `TownLayout.accessPlots`, see layout.ts).
 *   Nothing was renamed or removed. `townPlotPlan(terrain,state).towns[n].slots` lists every
 *   plot of a town including the free ones, if streets should be laid out ahead of the houses.
 */
import type {GameState} from '../../domain/model.js';
import type {GridTerrain} from '../../world/terrain.js';
import {EngineeredTerrain} from '../../world/engineered-terrain.js';
import {SeededRandom} from '../../world/random.js';
import {compileGraph} from '../../rail/graph.js';
import {currentYear} from '../../simulation/calendar.js';
import {settlementEra} from '../../world/settlement-era.js';
import {townPlan as growthRules} from '../../content/town-growth.js';
import {baselineAvailable,buildingAsset,largeModel,type AssetAvailable,type BuildingEra,type BuildingRole,type TownRegion} from './catalogue.js';
import type {TownSiteView,TownView} from './town-state.js';

export type FootprintClass='small'|'large';
export const houseFinishes=Object.freeze(['red-white','red-dark','ochre-white','ochre-cream','charcoal-white','charcoal-dark','white-red','white-dark'] as const);
/** No town building stands closer to a track centre line than this (design 4.1, rule 2). */
export const TRACK_CLEARANCE_M=30;
/** Free ground kept between two footprints. */
export const PLOT_GAP_M=3;

export interface PlanSlot {
  readonly slot:number;readonly townId:string;readonly x:number;readonly z:number;readonly rotationY:number;readonly scale:number;
  readonly footprintRadiusM:number;readonly footprint:FootprintClass;readonly composition:string;
  /** Building of day one, or null for a reserve plot. */
  readonly initialAssetId:string|null;
  /** Id the building had before plots were fixed; kept so saves and specs see the same names. */
  readonly initialId:string|null;
  /** Reserve plot kept free for buildings that lose their own. */
  readonly spare:boolean;
  /** Far enough from every neighbour for a building of the 18 x 10 m class, also when a reserve neighbour carries one too. */
  readonly roomy:boolean;
}
export interface PlanFixture {
  readonly id:string;readonly assetId:string;readonly townId:string|null;readonly composition:string;
  readonly x:number;readonly z:number;readonly rotationY:number;readonly scale:number;readonly footprintRadiusM:number;
  /** Distance to a track centre line below which the fixture is left out; null = never. */
  readonly railClearanceM:number|null;
  /** Absolute height for things afloat; null = on the ground. */
  readonly y:number|null;
  /** Carts become trucks in 1930. */
  readonly motorAssetId?:string;
  /** A hedge belongs to the house on this slot and goes when the house does. */
  readonly anchor?:{readonly townId:string;readonly slot:number};
}
export interface PlanTown {
  readonly townId:string;readonly index:number;readonly composition:string;readonly centre:{readonly x:number;readonly z:number};
  readonly initialCount:number;readonly cap:number;readonly slots:readonly PlanSlot[];
}
export interface TownPlotPlan {
  readonly region:TownRegion;readonly towns:readonly PlanTown[];readonly fixtures:readonly PlanFixture[];
  /** Day-one order of all records, so that an untouched world lists them as it always did. */
  readonly order:readonly ({readonly town:number;readonly slot:number}|{readonly fixture:number})[];
}

/** Superset of the old BuildingPlacement, ArizonaBuildingPlacement and RegionalPlot. */
export interface TownPlot {
  id:string;assetId:string;townId:string|null;composition:string;x:number;y:number;z:number;rotationY:number;scale:number;footprintRadiusM:number;
  plotId?:string;slot?:number;ordinal?:number;generation?:number;era?:BuildingEra;role?:BuildingRole;frontage?:{x:number;z:number};footprint?:FootprintClass;relocated?:boolean;underConstruction?:boolean;
}

export const townRegion=(state:Pick<GameState,'world'>):TownRegion=>state.world.biomeId==='southwest'?'arizona':state.world.biomeId==='rhine'?'rhine':state.world.biomeId==='tyne'?'tyne':'norway';
/** Plots per town as a multiple of the building cap (design 3.6). */
const SLOT_FACTOR=1.6;
const hash=(text:string,seed:number):number=>{let h=(seed^0x9e3779b9)>>>0;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),0x01000193)>>>0;return h>>>0;};
const baseOf=(terrain:GridTerrain):GridTerrain=>terrain instanceof EngineeredTerrain?terrain.base:terrain;
const inside=(terrain:GridTerrain,x:number,z:number,margin:number)=>x>=margin&&z>=margin&&x<=terrain.widthM-margin&&z<=terrain.depthM-margin;
const slopeAt=(terrain:GridTerrain,x:number,z:number)=>{const plane=terrain.planeAt(x,z);return Math.hypot(plane.dx,plane.dz);};
interface Disc {x:number;z:number;footprintRadiusM:number}
const overlaps=(x:number,z:number,radius:number,records:readonly Disc[])=>records.some(item=>Math.hypot(x-item.x,z-item.z)<radius+item.footprintRadiusM+PLOT_GAP_M);
type Draft=Omit<PlanSlot,'spare'|'roomy'>;
/** Disc that holds an 18 x 10 m building. */
export const LARGE_RADIUS_M=10.5;
/** Marks spares evenly through the reserve, keeping enough growth plots to reach the cap. */
function withSpares(slots:readonly Draft[],initialCount:number,cap:number):PlanSlot[] {
  const reserve=slots.length-initialCount,spares=Math.max(0,reserve-Math.max(0,cap-initialCount));
  return slots.map((slot,index)=>{const i=index-initialCount,roomy=slot.footprint==='large'||slots.every((other,at)=>other===slot||Math.hypot(other.x-slot.x,other.z-slot.z)>=LARGE_RADIUS_M+(at<initialCount?other.footprintRadiusM:Math.max(LARGE_RADIUS_M,other.footprintRadiusM))+PLOT_GAP_M);return {...slot,roomy,spare:i>=0&&reserve>0&&Math.floor((i+1)*spares/reserve)>Math.floor(i*spares/reserve)};});
}

type NorwayComposition='harbour-row'|'farm-courts'|'mountain-terraces';
const farmCourts=[[-82,-65],[94,18],[-8,108]] as const;
/** Further yards a farming village grows into, around the three it starts with. */
const farmCourtReserve=[[-176,52],[58,-158],[152,146],[-150,176],[206,-92],[-64,-214],[252,58],[38,252],[-262,-66]] as const;
function norwayLattice(composition:NorwayComposition|undefined,attempt:number):{dx:number;dz:number;rotation:number} {
  if(composition==='harbour-row'){const row=Math.floor(attempt/7)%4,column=attempt%7-3;return {dx:column*29,dz:78+row*38,rotation:Math.PI/2};}
  if(composition==='farm-courts'){const court=attempt%3,slot=Math.floor(attempt/3)%8,angle=slot/8*Math.PI*2+court*.28,radius=34+(slot%2)*18;return {dx:Math.cos(angle)*radius+farmCourts[court]![0],dz:Math.sin(angle)*radius+farmCourts[court]![1],rotation:-angle+Math.PI/2};}
  const row=Math.floor(attempt/7)%4,column=attempt%7-3;return {dx:column*27+(row%2)*13,dz:-112+row*42,rotation:0};
}
/** Reserve positions: gaps in the old rows first, then longer rows, then new rows and yards. */
function norwayReserve(composition:NorwayComposition|undefined,usedAttempts:number):{dx:number;dz:number;rotation:number}[] {
  const out:{dx:number;dz:number;rotation:number}[]=[];
  // Plots around the middle of the town, where a station usually goes: the station district. Doors face the middle.
  for(const [radius,count,turn] of [[56,7,.2],[88,11,.55]] as const)for(let i=0;i<count;i++){const angle=i/count*Math.PI*2+turn;out.push({dx:Math.cos(angle)*radius,dz:Math.sin(angle)*radius,rotation:Math.atan2(Math.cos(angle),Math.sin(angle))});}
  if(composition==='farm-courts'){
    for(let attempt=usedAttempts;attempt<24;attempt++)out.push(norwayLattice(composition,attempt));
    for(const [index,centre] of farmCourtReserve.entries())for(let slot=0;slot<8;slot++){const angle=slot/8*Math.PI*2+index*.41+.2,radius=34+(slot%2)*18;out.push({dx:Math.cos(angle)*radius+centre[0],dz:Math.sin(angle)*radius+centre[1],rotation:-angle+Math.PI/2});}
    return out;
  }
  for(let attempt=usedAttempts;attempt<28;attempt++)out.push(norwayLattice(composition,attempt));
  const harbour=composition==='harbour-row',cells:{row:number;column:number;order:number}[]=[];
  for(let row=harbour?0:-2;row<=(harbour?8:7);row++)for(let column=-7;column<=7;column++){
    if(row>=0&&row<4&&Math.abs(column)<=3)continue;
    cells.push({row,column,order:Math.max(0,Math.abs(column)-3)+Math.max(0,row-3,-row)*1.6+(Math.abs(column)+Math.abs(row-1.5))*.01});
  }
  cells.sort((a,b)=>a.order-b.order||a.row-b.row||a.column-b.column);
  for(const {row,column} of cells)out.push(harbour?{dx:column*29,dz:78+row*38,rotation:Math.PI/2}:{dx:column*27+(((row%2)+2)%2)*13,dz:-112+row*42,rotation:0});
  return out;
}

type PlanState=Pick<GameState,'world'|'towns'|'industries'>;
function norwayPlan(terrain:GridTerrain,state:PlanState,housesPerTown:number,cap:number):TownPlotPlan {
  const random=new SeededRandom((state.world.seed^0x6a11a9e)>>>0),records:Draft[]=[],towns:PlanTown[]=[],order:TownPlotPlan['order'][number][]=[];
  const compositions:NorwayComposition[]=['harbour-row','farm-courts','mountain-terraces'],usedAttempts:number[]=[],perTown:Draft[][]=[];
  const fits=(x:number,z:number,radius:number,others:readonly Disc[])=>{if(!inside(terrain,x,z,15))return false;const sample=terrain.sample(x,z);return !(sample.elevationM<=2||slopeAt(terrain,x,z)>.24||state.industries.some(item=>Math.hypot(x-item.position.x,z-item.position.z)<48)||overlaps(x,z,radius,others));};
  // The houses of day one, exactly as they have always been placed on a map without railway.
  for(let townIndex=0;townIndex<state.towns.length;townIndex++){
    const town=state.towns[townIndex]!,composition=compositions[townIndex],finishOrder=townIndex===0?[0,2,6,4,1,3,7,5]:townIndex===1?[0,4,2,1,6,5,3,7]:[4,0,6,2,5,1,7,3],slots:Draft[]=[];let accepted=0,attempt=0;
    for(;accepted<housesPerTown&&attempt<housesPerTown*30;attempt++){
      const jitterA=(random.next()-.5)*12,jitterB=(random.next()-.5)*12,lattice=norwayLattice(composition,attempt),x=town.position.x+lattice.dx+jitterA,z=town.position.z+lattice.dz+jitterB,radius=7.5;
      if(!fits(x,z,radius,records))continue;
      const finish=houseFinishes[finishOrder[accepted%finishOrder.length]!]!,slot:Draft={slot:accepted,townId:town.id,x,z,rotationY:lattice.rotation,scale:.82+random.next()*.24,footprintRadiusM:radius,footprint:'small',composition:composition as string,initialAssetId:`norway-house-${finish}`,initialId:`building:${town.id}:${accepted}`};
      records.push(slot);slots.push(slot);order.push({town:townIndex,slot:accepted});accepted++;
    }
    if(accepted<housesPerTown)throw new Error(`Could place only ${accepted}/${housesPerTown} buildings at ${town.name}`);
    usedAttempts.push(attempt);perTown.push(slots);
  }
  const fixtures:PlanFixture[]=[];
  // Stand-ins of the industries. Their models left the pack when the works module got its own (docs/art/realism/WORKS.md);
  // the records stay, because the order of the plan is part of every saved town and the works keep off their ground.
  for(const industry of state.industries){const sawmill=industry.definitionId==='sawmill',assets=sawmill?['norway-sawmill','norway-timber-yard','norway-boathouse']:['norway-barn','norway-stabbur','norway-timber-yard'];for(let index=0;index<assets.length;index++){const angle=(sawmill ? .35 : 1.25)+index*2.1,radius=index===0?0:30+index*13;order.push({fixture:fixtures.length});fixtures.push({id:`building:${industry.id}:${index}`,assetId:assets[index]!,townId:null,composition:'industry',x:industry.position.x+Math.cos(angle)*radius,z:industry.position.z+Math.sin(angle)*radius,rotationY:angle,scale:1,footprintRadiusM:index===0?12:9,railClearanceM:null,y:null});}}
  // Reserve plots come from their own random stream per town, so they can never disturb the above.
  for(let townIndex=0;townIndex<state.towns.length;townIndex++){
    const town=state.towns[townIndex]!,composition=compositions[townIndex],slots=perTown[townIndex]!,own=new SeededRandom(hash(`reserve:${town.id}`,state.world.seed)),target=Math.max(slots.length,Math.ceil(cap*SLOT_FACTOR));
    for(const lattice of norwayReserve(composition,usedAttempts[townIndex]!)){
      if(slots.length>=target)break;
      const x=town.position.x+lattice.dx+(own.next()-.5)*11,z=town.position.z+lattice.dz+(own.next()-.5)*11,scale=.82+own.next()*.24,turn=(own.next()-.5)*.24,radius=7.5;
      if(!fits(x,z,radius,records)||overlaps(x,z,radius+2,fixtures))continue;
      const slot:Draft={slot:slots.length,townId:town.id,x,z,rotationY:lattice.rotation+turn,scale,footprintRadiusM:radius,footprint:'small',composition:composition as string,initialAssetId:null,initialId:null};records.push(slot);slots.push(slot);
    }
    towns.push({townId:town.id,index:townIndex,composition:composition as string,centre:{x:town.position.x,z:town.position.z},initialCount:housesPerTown,cap:Math.max(cap,housesPerTown),slots:withSpares(slots,housesPerTown,cap)});
  }
  return {region:'norway',towns,fixtures,order};
}

function regionalPlan(terrain:GridTerrain,state:PlanState,region:'rhine'|'tyne',initial:number,cap:number):TownPlotPlan {
  const all:Disc[]=[],fixtures:PlanFixture[]=[],order:TownPlotPlan['order'][number][]=[],perTown:Draft[][]=[],lastAttempt:number[]=[],radius=region==='tyne'?10:8,footprint:FootprintClass=region==='tyne'?'large':'small';
  const fits=(x:number,z:number,r:number)=>{if(!inside(terrain,x,z,25))return false;const s=terrain.sample(x,z);return !(s.elevationM<(s.waterLevelM??-999)+1.5||slopeAt(terrain,x,z)>.20||all.some(a=>Math.hypot(x-a.x,z-a.z)<r+a.footprintRadiusM+PLOT_GAP_M));};
  const fixture=(asset:string,x:number,z:number,townId:string|null,rotationY=0,r=12,extra:Partial<PlanFixture>={})=>{if(!fits(x,z,r))return false;order.push({fixture:fixtures.length});const item:PlanFixture={id:`regional:${region}:${all.length}`,assetId:`${region}-${asset}`,townId,composition:'regional',x,z,rotationY,scale:1,footprintRadiusM:r,railClearanceM:r+16,y:null,...extra};fixtures.push(item);all.push(item);return true;};
  const spiral=(town:GameState['towns'][number],attempt:number)=>{const ring=Math.floor(attempt/30),angle=attempt*2.399963+Number(town.id.split(':')[1]),r=44+ring*13+(attempt%5)*4,x=town.position.x+Math.cos(angle)*r,z=town.position.z+Math.sin(angle)*r*.72;return {ring,x,z,rotationY:Math.atan2(town.position.x-x,town.position.z-z)};};
  for(const [townIndex,town] of state.towns.entries()){
    const styles=region==='rhine'?['half-timber','stone-house','shop','brick-house','villa','terrace','barn']:['terrace','brick-house','shop','terrace','stone-house','barn'],slots:Draft[]=[];let attempt=0;
    // Search outward from the real settlement coordinate. Narrow river towns can
    // occupy only one bank, while flatter English towns naturally spread wider.
    for(;slots.length<initial&&attempt<1500;attempt++){
      const {ring,x,z,rotationY}=spiral(town,attempt);if(!fits(x,z,radius))continue;
      const slot:Draft={slot:slots.length,townId:town.id,x,z,rotationY,scale:1,footprintRadiusM:radius,footprint,composition:'regional',initialAssetId:`${region}-${styles[(slots.length+ring)%styles.length]!}`,initialId:`regional:${region}:${all.length}`};
      order.push({town:townIndex,slot:slots.length});slots.push(slot);all.push(slot);
    }
    perTown.push(slots);lastAttempt.push(attempt);
    fixture('church',town.position.x-210,town.position.z+60,town.id,0,18);
    for(let i=0;i<4;i++)fixture('cart',town.position.x-110+i*65,town.position.z+12,null,Math.PI/2,3,{motorAssetId:`${region}-truck`});
    fixture('water-tower',town.position.x+210,town.position.z+80,null,0,6);
  }
  for(const industry of state.industries){
    const {x,z}=industry.position,kind=industry.definitionId.includes('mine')?'mine':industry.definitionId.includes('port')||industry.definitionId.includes('terminal')?'warehouse':'factory';
    fixture(kind,x,z,null,0,22);fixture('crates',x+32,z+8,null,0,4);
    if(kind==='warehouse'){
      fixture('crane',x+40,z+30,null,0,12);
      for(let a=0;a<48;a++){const angle=a*2.4,r=100+Math.floor(a/12)*75,bx=x+Math.cos(angle)*r,bz=z+Math.sin(angle)*r;if(bx<20||bz<20||bx>terrain.widthM-20||bz>terrain.depthM-20)continue;const water=terrain.sample(bx,bz).waterLevelM;if(water===null||[[0,0],[-4,-13],[4,13]].some(([dx,dz])=>terrain.sample(bx+dx!,bz+dz!).elevationM>water-1.5))continue;order.push({fixture:fixtures.length});const barge:PlanFixture={id:`barge:${industry.id}`,assetId:`${region}-barge`,townId:null,composition:'regional',x:bx,z:bz,rotationY:0,scale:1,footprintRadiusM:14,railClearanceM:null,y:water-1.3};fixtures.push(barge);all.push(barge);break;}
    }
  }
  const last=state.towns[1];if(last)for(let r=380;r<=1000;r+=80)if(fixture(region==='rhine'?'castle':'lighthouse',last.position.x+r,last.position.z+100,null,0,20))break;
  // Every third town building of day one has a hedge beside it (the church counts, as before).
  const hedged:({slot:Draft}|{fixture:PlanFixture})[]=[];for(const entry of order){if('town' in entry)hedged.push({slot:perTown[entry.town]![entry.slot]!});else if(fixtures[entry.fixture]!.townId)hedged.push({fixture:fixtures[entry.fixture]!});}
  for(const [index,item] of hedged.entries()){if(index%3)continue;const house='slot' in item?item.slot:item.fixture;fixture('hedge',house.x+13,house.z+16,null,house.rotationY,2,'slot' in item?{anchor:{townId:item.slot.townId,slot:item.slot.slot}}:{});}
  // Reserve plots continue each town's outward search, after everything of day one is placed.
  const towns:PlanTown[]=[];
  for(const [townIndex,town] of state.towns.entries()){
    const slots=perTown[townIndex]!,target=Math.max(initial,Math.ceil(cap*SLOT_FACTOR)),styles=region==='rhine'?['brick-house','terrace','brick-house','terrace','brick-house','shop']:['terrace','brick-house','terrace','shop'];
    for(let attempt=lastAttempt[townIndex]!;slots.length<target&&attempt<5200;attempt++){
      const {x,z,rotationY}=spiral(town,attempt);if(!fits(x,z,radius+1))continue;
      // A cramped town found fewer houses than the simulation counts from day one; the next plots make up the number.
      const slot:Draft={slot:slots.length,townId:town.id,x,z,rotationY,scale:1,footprintRadiusM:radius,footprint,composition:'regional',initialAssetId:slots.length<initial?`${region}-${styles[slots.length%styles.length]!}`:null,initialId:null};slots.push(slot);all.push(slot);
    }
    const initialCount=Math.min(initial,slots.length);
    towns.push({townId:town.id,index:townIndex,composition:'regional',centre:{x:town.position.x,z:town.position.z},initialCount,cap:Math.max(cap,initialCount),slots:withSpares(slots,initialCount,cap)});
  }
  return {region,towns,fixtures,order};
}

export const arizonaBuildingAssets=Object.freeze([
  'arizona-timber-house-gable','arizona-timber-house-hipped','arizona-adobe-house','arizona-brick-house',
  'arizona-shop-false-front','arizona-shop-awning','arizona-depot','arizona-water-tower',
  'arizona-freight-shed','arizona-mine-headframe'
] as const);
const arizonaTownAssets=[
  ['arizona-depot','arizona-freight-shed','arizona-water-tower','arizona-timber-house-gable','arizona-timber-house-hipped','arizona-adobe-house'],
  ['arizona-shop-false-front','arizona-shop-awning','arizona-brick-house','arizona-adobe-house','arizona-timber-house-hipped','arizona-timber-house-gable'],
  ['arizona-mine-headframe','arizona-freight-shed','arizona-shop-false-front','arizona-timber-house-gable','arizona-adobe-house','arizona-brick-house']
] as const satisfies ReadonlyArray<ReadonlyArray<(typeof arizonaBuildingAssets)[number]>>;
const arizonaCompositions=['rail-outpost','commercial-grid','mining-town'] as const;

function arizonaPlan(terrain:GridTerrain,state:PlanState,cap:number):TownPlotPlan {
  const random=new SeededRandom((state.world.seed^0xa21d1900)>>>0),towns:PlanTown[]=[],order:TownPlotPlan['order'][number][]=[],fixtures:PlanFixture[]=[],perTown:Draft[][]=[];
  // Deterministic visual plots arranged around a main street and four cross streets.
  for(let townIndex=0;townIndex<state.towns.length;townIndex++){
    const town=state.towns[townIndex]!,composition=arizonaCompositions[townIndex] as string,assets=arizonaTownAssets[townIndex]!,slots:Draft[]=[];
    for(let index=0;index<60;index++){
      const row=Math.floor(index/12),column=index%12,rowX=[-176,-108,-54,54,108][row]!,zOffset=(column-5.5)*47+(random.next()-.5)*7,xOffset=rowX+(random.next()-.5)*6;
      let assetId:string=assets[(index+row*2+townIndex)%assets.length]!;
      if(index===0)assetId=townIndex===0?'arizona-depot':townIndex===2?'arizona-mine-headframe':'arizona-shop-false-front';
      else if(index===1)assetId=townIndex===0?'arizona-water-tower':townIndex===2?'arizona-freight-shed':'arizona-shop-awning';
      const facingMain=row<3?(rowX<0?Math.PI/2:-Math.PI/2):(rowX<0?-Math.PI/2:Math.PI/2),rotationY=facingMain+(random.next()-.5)*.035,scale=.88+random.next()*.18;
      slots.push({slot:index,townId:town.id,x:town.position.x+xOffset,z:town.position.z+zOffset,rotationY,scale,footprintRadiusM:assetId==='arizona-mine-headframe'?13:assetId==='arizona-depot'?12:8,footprint:'small',composition,initialAssetId:assetId,initialId:`building:${town.id}:${index}`});order.push({town:townIndex,slot:index});
    }
    perTown.push(slots);
  }
  // Spare plots: two more rows on the far side of the surveyed grid and one behind the first.
  for(let townIndex=0;townIndex<state.towns.length;townIndex++){
    const town=state.towns[townIndex]!,slots=perTown[townIndex]!,own=new SeededRandom(hash(`reserve:${town.id}`,state.world.seed)),everything:Disc[]=perTown.flat(),target=Math.ceil(Math.max(cap,60)*SLOT_FACTOR);
    for(const rowX of [176,-244,244])for(let column=0;column<12&&slots.length<target;column++){
      const x=town.position.x+rowX+(own.next()-.5)*6,z=town.position.z+(column-5.5)*47+(own.next()-.5)*7,rotationY=(rowX<0?Math.PI/2:-Math.PI/2)+(own.next()-.5)*.035,scale=.88+own.next()*.18;
      if(!inside(terrain,x,z,25)||slopeAt(terrain,x,z)>.2||overlaps(x,z,8,everything))continue;
      const slot:Draft={slot:slots.length,townId:town.id,x,z,rotationY,scale,footprintRadiusM:8,footprint:'small',composition:arizonaCompositions[townIndex] as string,initialAssetId:null,initialId:null};slots.push(slot);everything.push(slot);
    }
    towns.push({townId:town.id,index:townIndex,composition:arizonaCompositions[townIndex] as string,centre:{x:town.position.x,z:town.position.z},initialCount:60,cap:Math.max(cap,60),slots:withSpares(slots,60,cap)});
  }
  // Windpump and ranch fence beside each town (they were never town buildings).
  let count=0;const placed:Disc[]=[];
  const add=(asset:string,x:number,z:number,r:number)=>{if(!inside(terrain,x,z,25))return;const s=terrain.sample(x,z);if(s.elevationM<(s.waterLevelM??-999)+1.5||slopeAt(terrain,x,z)>.20||overlaps(x,z,r,placed))return;const item:PlanFixture={id:`regional:arizona:${count++}`,assetId:`arizona-${asset}`,townId:null,composition:'regional',x,z,rotationY:0,scale:1,footprintRadiusM:r,railClearanceM:r+16,y:null};order.push({fixture:fixtures.length});fixtures.push(item);placed.push(item);};
  for(const town of state.towns){add('windpump',town.position.x+225,town.position.z-180,9);for(let i=0;i<6;i++)add('ranch-fence',town.position.x+245,town.position.z-200+i*8,2);}
  return {region:'arizona',towns,fixtures,order};
}

const plans=new WeakMap<GridTerrain,Map<string,TownPlotPlan>>();
/** The fixed plots of the current world. Cached per terrain; cheap to call repeatedly. */
export function townPlotPlan(terrain:GridTerrain,state:PlanState,norwayHousesPerTown?:number):TownPlotPlan {
  const base=baseOf(terrain),region=townRegion(state),rules=growthRules(state.world.biomeId),houses=norwayHousesPerTown??(region==='norway'?rules.startingBuildings:15);
  const key=JSON.stringify([region,state.world.seed,houses,state.towns.map(t=>[t.id,t.position.x,t.position.z]),state.industries.map(i=>[i.id,i.definitionId,i.position.x,i.position.z])]);
  let cache=plans.get(base);if(!cache){cache=new Map();plans.set(base,cache);}
  let plan=cache.get(key);
  if(!plan){plan=region==='norway'?norwayPlan(base,state,houses,rules.buildingCap):region==='arizona'?arizonaPlan(base,state,rules.buildingCap):regionalPlan(base,state,region,rules.startingBuildings,rules.buildingCap);cache.set(key,plan);}
  return plan;
}

/** Where rails and stations are. Built once per railway change. */
export interface RailMask {
  /** True when a track centre line passes within `clearanceM` of the point. */
  nearTrack(x:number,z:number,clearanceM:number):boolean;
  nearStation(x:number,z:number,clearanceM:number):boolean;
  readonly lines:readonly (readonly {x:number;z:number}[])[];
}
const segmentDistance=(x:number,z:number,ax:number,az:number,bx:number,bz:number)=>{const dx=bx-ax,dz=bz-az,length=dx*dx+dz*dz,t=length===0?0:Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/length));return Math.hypot(x-(ax+dx*t),z-(az+dz*t));};
export function railMask(state:Pick<GameState,'railway'|'stations'>):RailMask {
  const CELL=120,buckets=new Map<string,number[]>(),segments:number[]=[],lines:{x:number;z:number}[][]=[];
  for(const geometry of compileGraph(structuredClone(state.railway) as GameState['railway']).values()){
    const line=geometry.samples.map(sample=>({x:sample.position.x,z:sample.position.z}));lines.push(line);
    for(let i=1;i<line.length;i++){const a=line[i-1]!,b=line[i]!,index=segments.length/4;segments.push(a.x,a.z,b.x,b.z);for(let cx=Math.floor(Math.min(a.x,b.x)/CELL);cx<=Math.floor(Math.max(a.x,b.x)/CELL);cx++)for(let cz=Math.floor(Math.min(a.z,b.z)/CELL);cz<=Math.floor(Math.max(a.z,b.z)/CELL);cz++){const key=cx+':'+cz,list=buckets.get(key);if(list)list.push(index);else buckets.set(key,[index]);}}
  }
  const stations=state.stations.map(station=>state.railway.nodes.find(node=>node.id===station.nodeId)?.position).filter((p):p is NonNullable<typeof p>=>p!==undefined);
  return {
    lines,
    nearTrack(x,z,clearanceM){const reach=Math.ceil(clearanceM/CELL),cx=Math.floor(x/CELL),cz=Math.floor(z/CELL);for(let dz=-reach;dz<=reach;dz++)for(let dx=-reach;dx<=reach;dx++)for(const index of buckets.get(`${cx+dx}:${cz+dz}`)??[]){const o=index*4;if(segmentDistance(x,z,segments[o]!,segments[o+1]!,segments[o+2]!,segments[o+3]!)<clearanceM)return true;}return false;},
    nearStation(x,z,clearanceM){return stations.some(p=>Math.hypot(x-p.x,z-p.z)<clearanceM);}
  };
}

export type ResolveState=Pick<GameState,'world'|'towns'|'industries'|'railway'|'stations'|'tick'|'startingYear'>&Partial<Pick<GameState,'daysPerYear'>>;
export interface ResolveOptions {readonly views?:readonly TownView[];readonly mask?:RailMask;readonly available?:AssetAvailable;readonly norwayHousesPerTown?:number}
export interface BuildingRef {readonly ordinal:number;readonly generation:number;readonly year:number}
/** One building or site of a town, with the plot its ordinal owns. */
export interface TownEntry extends BuildingRef {
  /** Set while the building is being built or replaced; generation and year are then the new building's. */
  readonly site:TownSiteView|null;
  readonly home:PlanSlot|null;
}
export interface ResolvedTown {
  readonly town:PlanTown;readonly view:TownView|null;
  /** The town's first station, toward which it grows; null before one exists. */
  readonly anchor:{readonly x:number;readonly z:number}|null;
  /** Buildings and sites by ordinal. They are placed in this order and each placement
   * depends only on the entries before it, so a new building never moves an older one. */
  readonly entries:TownEntry[];
  /** Slots in use, and slots that cannot be used (track, or found to have no path). */
  readonly taken:Set<number>;readonly blocked:Set<number>;
}
export interface ResolvedPlots {readonly plan:TownPlotPlan;readonly towns:ResolvedTown[];readonly fixtures:TownPlot[];readonly mask:RailMask;readonly year:number;readonly seed:number;readonly available:AssetAvailable}

const classicNorwayHouse=/^norway-house-(red|ochre|charcoal|white)-/;
export const plotKey=(townId:string,slot:number)=>`plot:${townId}:${slot}`;
export const buildingId=(town:PlanTown,ordinal:number)=>ordinal<town.initialCount&&town.slots[ordinal]?.initialId?town.slots[ordinal]!.initialId!:`building:${town.townId}:${ordinal}`;
/** Every sixth new building is a shop (design 3.7); day-one shops are the shop models. */
export const isShopOrdinal=(town:PlanTown,ordinal:number)=>ordinal<town.initialCount?/shop/.test(town.slots[ordinal]?.initialAssetId??''):ordinal%6===5;

/** The town's first station: lowest id among the stations built for it. */
export function townAnchor(state:Pick<GameState,'stations'|'railway'>,townId:string):{x:number;z:number}|null {
  const station=state.stations.filter(item=>item.townId===townId).sort((a,b)=>Number(a.id.split(':')[1])-Number(b.id.split(':')[1]))[0],node=station?state.railway.nodes.find(item=>item.id===station.nodeId):undefined;
  return node?{x:node.position.x,z:node.position.z}:null;
}
/** Plots for ordinals from the starting count upward: nearest the station first. */
export function growthSlots(town:PlanTown,anchor:{x:number;z:number}|null):PlanSlot[] {
  const toward=anchor??town.centre;
  return town.slots.filter(slot=>slot.slot>=town.initialCount&&!slot.spare).sort((a,b)=>Math.hypot(a.x-toward.x,a.z-toward.z)-Math.hypot(b.x-toward.x,b.z-toward.z)||a.slot-b.slot);
}

/** The record of one building on one plot. `y` comes from the terrain as it is now. */
export function plotRecord(terrain:GridTerrain,plan:TownPlotPlan,town:PlanTown,slot:PlanSlot,building:BuildingRef,seed:number,available:AssetAvailable,flags:{relocated?:boolean;underConstruction?:boolean}={}):TownPlot {
  const initial=building.ordinal<town.initialCount&&building.generation===0,era:BuildingEra=initial?'steam':settlementEra(building.year),role:BuildingRole=isShopOrdinal(town,building.ordinal)?'shop':'house';
  const own=town.slots[building.ordinal],assetId=initial&&own?.initialAssetId?own.initialAssetId:buildingAsset(plan.region,era,role,hash(`${town.townId}:${building.ordinal}:${building.generation}`,seed),available,town.index,slot.roomy&&!(own===slot&&building.ordinal<town.initialCount&&!largeModel(own.initialAssetId??'')));
  // A day-one house keeps its size when a track moves it; the plot gives position and facing.
  const big=!initial&&largeModel(assetId),scale=initial&&own?own.scale:big?1:slot.scale,radius=initial&&own?own.footprintRadiusM:big&&slot.footprint!=='large'?Math.max(LARGE_RADIUS_M,slot.footprintRadiusM):slot.footprintRadiusM,doorSide=plan.region==='norway'?-1:1;
  // Norway's 1900 houses have their door on local -z and its plots are turned for that; every later model has it on +z.
  const rotationY=plan.region==='norway'&&!classicNorwayHouse.test(assetId)?slot.rotationY+Math.PI:slot.rotationY;
  return {id:buildingId(town,building.ordinal),assetId,townId:town.townId,composition:slot.composition,x:slot.x,y:terrain.sample(slot.x,slot.z).elevationM,z:slot.z,rotationY,scale,footprintRadiusM:radius,
    plotId:plotKey(town.townId,slot.slot),slot:slot.slot,ordinal:building.ordinal,generation:building.generation,era,role,frontage:{x:Math.sin(slot.rotationY)*doorSide,z:Math.cos(slot.rotationY)*doorSide},footprint:big?'large':slot.footprint,...(flags.relocated?{relocated:true}:{}),...(flags.underConstruction?{underConstruction:true}:{})};
}

/** Lists every building and site with the plot its ordinal owns, and the fixtures that stand.
 * Nothing is placed yet: `placeEntry` does that, one entry after the other. */
export function resolveTownPlots(terrain:GridTerrain,state:ResolveState,options:ResolveOptions={}):ResolvedPlots {
  const plan=townPlotPlan(terrain,state,options.norwayHousesPerTown),mask=options.mask??railMask(state),available=options.available??baselineAvailable,year=currentYear(state),towns:ResolvedTown[]=[],seed=state.world.seed,lost=new Set<string>();
  for(const town of plan.towns){
    const view=options.views?.find(item=>item.townId===town.townId)??null,anchor=townAnchor(state,town.townId),growth=growthSlots(town,anchor),blocked=new Set<number>(),entries:TownEntry[]=[];
    for(const slot of town.slots)if(mask.nearTrack(slot.x,slot.z,TRACK_CLEARANCE_M)){blocked.add(slot.slot);lost.add(plotKey(town.townId,slot.slot));}
    const home=(ordinal:number)=>(ordinal<town.initialCount?town.slots[ordinal]:growth[ordinal-town.initialCount])??null;
    const buildings:BuildingRef[]=view?[...view.buildings]:Array.from({length:town.initialCount},(_,ordinal)=>({ordinal,generation:0,year:state.startingYear}));
    const replacing=new Map((view?.sites??[]).filter(site=>site.replaces).map(site=>[site.ordinal,site]));
    for(const building of buildings){const site=replacing.get(building.ordinal)??null;entries.push(site?{ordinal:building.ordinal,generation:building.generation+1,year:site.year,site,home:home(building.ordinal)}:{ordinal:building.ordinal,generation:building.generation,year:building.year,site:null,home:home(building.ordinal)});}
    for(const site of view?.sites??[])if(!site.replaces)entries.push({ordinal:site.ordinal,generation:0,year:site.year,site,home:home(site.ordinal)});
    entries.sort((a,b)=>a.ordinal-b.ordinal);
    towns.push({town,view,anchor,entries,taken:new Set(),blocked});
  }
  const fixtures:TownPlot[]=[];
  for(const fixture of plan.fixtures){
    if(fixture.railClearanceM!==null&&(mask.nearTrack(fixture.x,fixture.z,fixture.railClearanceM)||mask.nearStation(fixture.x,fixture.z,fixture.railClearanceM+40)))continue;
    if(fixture.anchor&&lost.has(plotKey(fixture.anchor.townId,fixture.anchor.slot)))continue;
    fixtures.push({id:fixture.id,assetId:fixture.motorAssetId&&year>=1930?fixture.motorAssetId:fixture.assetId,townId:fixture.townId,composition:fixture.composition,x:fixture.x,y:fixture.y??terrain.sample(fixture.x,fixture.z).elevationM,z:fixture.z,rotationY:fixture.rotationY,scale:fixture.scale,footprintRadiusM:fixture.footprintRadiusM});
  }
  return {plan,towns,fixtures,mask,year,seed,available};
}

/** Free reserve plots for an entry that cannot use its own, best first. A day-one house
 * stays near where it stood; a newer building goes as near the station as is left. Plots
 * for which `cut` is true (no way to the town without crossing a track) come last. */
export function relocationSlots(resolved:ResolvedTown,entry:TownEntry,cut:(slot:PlanSlot)=>boolean=()=>false,limit=18):PlanSlot[] {
  const {town,taken,blocked}=resolved,from=entry.ordinal<town.initialCount&&entry.home?entry.home:resolved.anchor??town.centre;
  return town.slots.filter(slot=>slot.slot>=town.initialCount&&!taken.has(slot.slot)&&!blocked.has(slot.slot)).map(slot=>({slot,cut:cut(slot)?1:0,distance:Math.hypot(slot.x-from.x,slot.z-from.z)})).sort((a,b)=>a.cut-b.cut||a.distance-b.distance||a.slot.slot-b.slot.slot).slice(0,limit).map(item=>item.slot);
}
/** Places one entry: on its own plot if `accept` takes it there, else on the first
 * relocation plot `accept` takes. Call for every entry of a town in order. Returns the
 * plot record, or null if no plot is left. `accept` is where layout.ts checks the path. */
export function placeEntry(terrain:GridTerrain,resolved:ResolvedPlots,town:ResolvedTown,entry:TownEntry,accept:(plot:TownPlot,slot:PlanSlot,relocated:boolean)=>boolean=()=>true,cut?:(slot:PlanSlot)=>boolean,tries=10):TownPlot|null {
  const {home}=entry;
  if(home&&!town.blocked.has(home.slot)&&!town.taken.has(home.slot)){
    const plot=entryRecord(terrain,resolved,town,entry,home,false);if(accept(plot,home,false)){town.taken.add(home.slot);return plot;}
    town.blocked.add(home.slot);
  }
  let left=tries;
  for(const slot of relocationSlots(town,entry,cut)){
    // A plot behind a track is the last resort, and not worth more than one look.
    if(cut?.(slot)&&left<tries)break;
    const plot=entryRecord(terrain,resolved,town,entry,slot,true);if(accept(plot,slot,true)){town.taken.add(slot.slot);return plot;}
    if(--left<=0)break;
  }
  return null;
}
export const entryRecord=(terrain:GridTerrain,resolved:ResolvedPlots,town:ResolvedTown,entry:TownEntry,slot:PlanSlot,relocated:boolean):TownPlot=>plotRecord(terrain,resolved.plan,town.town,slot,entry,resolved.seed,resolved.available,{...(relocated?{relocated:true}:{}),...(entry.site?{underConstruction:true}:{})});

/** Finished buildings in day-one order with the fixtures in between as they always were,
 * then the buildings built since. Without door data nothing checks paths here; layout.ts does. */
export function listPlots(terrain:GridTerrain,resolved:ResolvedPlots):TownPlot[] {
  const {plan,towns}=resolved,fixtureById=new Map(resolved.fixtures.map(item=>[item.id,item])),out:TownPlot[]=[],listed=new Set<string>();
  const placed=towns.map(town=>{const byOrdinal=new Map<number,TownPlot>();for(const entry of town.entries){const plot=placeEntry(terrain,resolved,town,entry);if(plot&&!entry.site)byOrdinal.set(entry.ordinal,plot);}return byOrdinal;});
  for(const entry of plan.order){
    if('town' in entry){const plot=placed[entry.town]!.get(entry.slot);if(plot&&!plot.relocated){out.push(plot);listed.add(plot.id);}}
    else{const fixture=fixtureById.get(plan.fixtures[entry.fixture]!.id);if(fixture)out.push(fixture);}
  }
  for(const town of placed)for(const plot of town.values())if(!listed.has(plot.id))out.push(plot);
  return out;
}

/** Puts another model on a plot record, with the turn and size that model needs there. For
 * layout.ts, when the chosen model's doorway does not fit and an older one has to stand in. */
export function swapModel(plan:TownPlotPlan,slot:PlanSlot,plot:TownPlot,assetId:string,like?:TownPlot):void {
  plot.assetId=assetId;plot.rotationY=plan.region==='norway'&&!classicNorwayHouse.test(assetId)?slot.rotationY+Math.PI:slot.rotationY;
  if(like){plot.scale=like.scale;plot.footprintRadiusM=like.footprintRadiusM;if(like.footprint)plot.footprint=like.footprint;}
  else{const big=largeModel(assetId);plot.scale=big?1:slot.scale;plot.footprintRadiusM=big&&slot.footprint!=='large'?Math.max(LARGE_RADIUS_M,slot.footprintRadiusM):slot.footprintRadiusM;plot.footprint=big?'large':slot.footprint;}
}
