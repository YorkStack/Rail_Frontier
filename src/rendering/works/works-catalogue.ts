/** Which model stands for which industry, with its yard, stock piles, cranes and people.
 * Pure data: no Three.js, never saved. A site is drawn only for an industry that exists in
 * the simulation today; everything else is registered below and waits for its simulation. */
import type {CargoKind} from '../../domain/model.js';
import {ROLLING_MILL_AT} from '../../world/works-ground.js';

export type WorksRegion='norway'|'rhine'|'tyne';
/** What a `reveal` pile follows: always full, the whole store of the industry, or one cargo in it. */
export type WorksFill='full'|'total'|CargoKind;

export interface WorksVariant {
  readonly model:string;
  /** First game year this variant is built in. */
  readonly fromYear?:number;
  /** Lowest industry level that uses it. The simulation has no levels yet, so today this is always 1. */
  readonly minLevel?:number;
  /** Half size of this variant's footprint where it differs from the group's. */
  readonly halfM?:readonly [number,number];
  /** A water mill: it is built only where a brook can be led to it, together with this race model.
   * Without water the next variant of the group that needs none is built instead, whatever the level. */
  readonly stream?:{readonly race:string};
}
export interface WorksProp {
  readonly model:string;
  /** Metres from the origin of the group's main model: x to its right, z toward its rail side. */
  readonly at?:readonly [number,number];
  /** Name of an empty of the main model (`worker_1`, `crane_1`, `berth_1`); `at` is then added to it. */
  readonly anchor?:string;
  /** Radians, added to the yaw of the group. */
  readonly yaw?:number;
  readonly fill?:WorksFill;
  /** Colours a neutral pile like this cargo. */
  readonly tint?:CargoKind;
  /** Floats with its `waterline` empty at the water surface; left out where the water is too shallow. */
  readonly afloat?:boolean;
  /** Scenery away from the buildings (stumps, fellers): left out where a road, a house or a track is. */
  readonly loose?:boolean;
  /** People and horses: static, shown to 420 m only. */
  readonly figure?:boolean;
  /** Placed only beside this main model, where the variants of a group differ in shape. */
  readonly only?:string;
}
/** A second building of a site with its own footing: it is seated on its own ground, so a site
 * on a slope steps down instead of standing on one bank. */
export interface WorksAnnex {
  readonly model:string;
  /** Metres from the origin of the main model, as for a prop. */
  readonly at:readonly [number,number];
  readonly halfM:readonly [number,number];
  readonly slope:number;
}
export interface WorksGroup {
  /** `land`: on natural ground near the industry, on its own foundation skirt. `shore`: at the nearest bank, half in the water. */
  readonly ground:'land'|'shore';
  readonly main:readonly WorksVariant[];
  readonly mainFill?:WorksFill;
  /** Half size of the main model's footprint in metres (x, z), from WORKS_ART_AUDIT.md. */
  readonly halfM:readonly [number,number];
  /** land: the steepest fall toward the rail side the model takes without a levelled yard, as a fraction;
   * across it takes half. From the siting table of the audit. Default 0.08. */
  readonly slope?:number;
  /** land: local z from which the ground counts. Behind it a mine or quarry is cut into rising ground. */
  readonly fromZ?:number;
  readonly annexes?:readonly WorksAnnex[];
  /** shore: the local axis that points out to the water, and how far beyond the waterline the origin lies. */
  readonly water?:{readonly axis:'-z'|'+x';readonly outM:number};
  /** shore: a railway reaches the deck at `rail_side`. Where the land lies below it, a timber approach trestle
   * runs inland from there and falls at 1 in 25 until it meets the ground. */
  readonly approach?:boolean;
  readonly props:readonly WorksProp[];
}
export interface WorksSite {
  readonly definitionId:string;
  readonly regions:readonly WorksRegion[];
  /** First game year the site is drawn in (cement works: 1930). */
  readonly fromYear?:number;
  readonly groups:readonly WorksGroup[];
}
/** Boats that lie off a town without any industry behind them. Scenery only. */
export interface WorksMooring {readonly region:WorksRegion;readonly townIndex:number;readonly boats:readonly {readonly model:string;readonly offshoreM:number}[]}

const worker=(anchor:string,model='shared-works-labourer'):WorksProp=>({model,anchor,figure:true});
const quay=(props:readonly WorksProp[]):WorksGroup=>({ground:'shore',main:[{model:'shared-harbour-quay-1900-1'}],mainFill:'total',halfM:[60,12.7],water:{axis:'-z',outM:-7},props:[
  {model:'shared-harbour-crane-1900',anchor:'crane_1'},worker('worker_1','shared-yard-porter'),worker('worker_2'),worker('worker_3','shared-yard-porter'),...props]});
const bulk=(at:readonly [number,number],cargo:CargoKind,yaw=Math.PI/2):WorksProp=>({model:'shared-stockpile-bulk',at,yaw,fill:cargo,tint:cargo});

const shed=(props:readonly WorksProp[]):WorksGroup=>({ground:'land',main:[{model:'shared-goods-shed-1900-1'}],halfM:[11.2,5.1],slope:.05,props:[...props,{model:'shared-yard-crane-1900',at:[16,2]},worker('worker_1','shared-yard-porter')]});

export const worksSites:readonly WorksSite[]=[
  {definitionId:'forest',regions:['norway'],groups:[{ground:'land',main:[{model:'norway-forestry-1900-1'}],halfM:[9,7.4],slope:.1,props:[
    {model:'shared-forestry-log-pile',at:[-10,12.5],fill:'timber'},{model:'shared-forestry-log-pile',at:[-1,12.8],yaw:.08,fill:'timber'},
    {model:'shared-forestry-stumps',at:[-27,-9],loose:true},{model:'shared-forestry-stumps',at:[25,-13],yaw:1.9,loose:true},{model:'shared-forestry-stumps',at:[4,-27],yaw:.7,loose:true},
    {model:'shared-forestry-feller-1900',at:[-24,-5],yaw:2.4,loose:true,figure:true},{model:'shared-forestry-feller-1900',at:[22,-9],yaw:-1.1,loose:true,figure:true},
    // The team is 7.1 m long and stands along the front, clear of the piles.
    {model:'shared-forestry-horse-team-1900',at:[11.5,13.5],yaw:Math.PI/2,figure:true},worker('worker_1'),worker('worker_2','shared-forestry-feller-1900')]}]},
  // The water mill needs a brook; where none can be led to it the steam mill is built.
  {definitionId:'sawmill',regions:['norway'],groups:[{ground:'land',main:[{model:'norway-sawmill-1900-1',halfM:[14.5,13.2],stream:{race:'norway-mill-race-1900'}},{model:'norway-sawmill-1900-2',minLevel:2}],halfM:[24,14],slope:.08,props:[
    {model:'shared-lumber-stack',at:[-15,17],fill:'lumber'},{model:'shared-lumber-stack',at:[-8,17.2],fill:'lumber'},{model:'shared-lumber-stack',at:[-1,17],yaw:.05,fill:'lumber'},
    // The logs lie at the end the saw bay opens to, clear of the tailrace that leaves at x 8.75.
    {model:'shared-forestry-log-pile',at:[-21.5,-3],yaw:Math.PI/2,fill:'timber',only:'norway-sawmill-1900-1'},{model:'shared-forestry-log-pile',at:[-28,3],yaw:Math.PI/2,fill:'timber',only:'norway-sawmill-1900-2'},
    worker('worker_1'),worker('worker_2','shared-yard-porter')]}]},
  {definitionId:'brickworks',regions:['rhine','tyne'],groups:[{ground:'land',main:[{model:'shared-brickworks-1900-1'}],mainFill:'materials',halfM:[24,17.5],slope:.04,props:[worker('worker_1'),worker('worker_2','shared-yard-porter')]}]},
  {definitionId:'iron-mine',regions:['rhine'],groups:[{ground:'land',main:[{model:'rhine-mine-1900-1'}],halfM:[14.8,17.5],slope:.03,fromZ:0,props:[bulk([-22,10],'ore'),bulk([22,10],'ore'),worker('worker_1'),worker('worker_2')]}]},
  {definitionId:'coal-mine',regions:['tyne'],groups:[{ground:'land',main:[{model:'tyne-colliery-1900-1'}],halfM:[24,26],slope:.04,props:[bulk([-31,10],'coal'),bulk([-31,-5],'coal'),worker('worker_1'),worker('worker_2','shared-yard-porter')]}]},
  // Furnace and rolling mill stand side by side with their fronts in line, each on its own ground.
  {definitionId:'steelworks',regions:['rhine','tyne'],groups:[{ground:'land',main:[{model:'shared-steelworks-1900-1'}],halfM:[31,23],slope:.03,annexes:[{model:'shared-steel-rolling-mill-1900',at:ROLLING_MILL_AT,halfM:[31,14.5],slope:.05}],
    props:[bulk([35.5,14],'coal'),bulk([35.5,-1],'ore'),bulk([35.5,-16],'ore'),worker('worker_1'),worker('worker_2')]}]},
  // The Rhine coal wharf lands coal from barges: a quay at the bank, the stock yard at the halt.
  {definitionId:'coal-terminal',regions:['rhine'],groups:[shed([bulk([-13,-11.5],'coal',0),bulk([0,-11.5],'coal',0),bulk([13,-11.5],'coal',0)]),quay([])]},
  {definitionId:'freight-port',regions:['rhine'],groups:[shed([]),quay([{model:'shared-harbour-crane-1900',anchor:'crane_2'}])]},
  {definitionId:'freight-port',regions:['tyne'],groups:[shed([]),
    quay([{model:'shared-harbour-crane-1900',anchor:'crane_2'},{model:'shared-ship-coaster-1900',anchor:'berth_1',at:[0,-2],yaw:Math.PI/2,afloat:true},
      {model:'shared-fishing-boat-1900',at:[-74,-26],yaw:.5,afloat:true},{model:'shared-fishing-boat-1900',at:[79,-33],yaw:-2.2,afloat:true}]),
    {ground:'shore',main:[{model:'tyne-staith-1900-1'}],halfM:[30,8.4],water:{axis:'+x',outM:19},approach:true,props:[worker('worker_1'),worker('worker_2','shared-yard-porter')]}]},
  // Registered for the day the simulation has the industry; nothing creates a cement works yet.
  {definitionId:'cement-works',regions:['rhine','tyne'],fromYear:1930,groups:[{ground:'land',main:[{model:'shared-cement-1930-1'}],halfM:[41,16],slope:.03,props:[worker('worker_1')]}]},
  {definitionId:'quarry',regions:['rhine'],groups:[{ground:'land',main:[{model:'rhine-quarry-1900-1'}],halfM:[28,20],slope:.03,fromZ:-4,props:[worker('worker_1'),worker('worker_2')]}]},
  {definitionId:'cooperative',regions:['rhine'],groups:[{ground:'land',main:[{model:'rhine-cooperative-1900-1'}],halfM:[11,7.9],slope:.08,props:[worker('worker_1')]}]}
];

export const worksMoorings:readonly WorksMooring[]=[
  {region:'norway',townIndex:0,boats:[{model:'shared-fishing-boat-1900',offshoreM:46},{model:'shared-fishing-boat-1900',offshoreM:62},{model:'shared-ship-coaster-1900',offshoreM:105}]}
];

/** Stand-in buildings of the older placement whose models left the packs when the works models replaced them.
 * The town plan still lists them at their industries, because its order is part of every saved town; nothing draws them.
 * `tyne-mine` stays in its pack for the Tyne iron mine, and the warehouses, crates and cranes for the oil terminals. */
export const retiredStandIns:ReadonlySet<string>=new Set(['norway-sawmill','norway-timber-yard','norway-boathouse','norway-barn','norway-stabbur','rhine-mine','rhine-factory','tyne-factory']);

/** Works models that are in the packs but not drawn by this module, and why. */
export const worksRegisteredOnly:Readonly<Record<string,string>>={
  'norway-cooperative-1900-1':'dairy cooperative: industry not simulated yet','shared-cooperative-1900-1':'cooperative: industry not simulated yet',
  'shared-farmstead-1900-1':'farm: industry not simulated yet','shared-farm-sheaves':'farm fields: industry not simulated yet','shared-farm-plough-team-1900':'farm fields: industry not simulated yet',
  'shared-workshop-1900-1':'workshop: industry not simulated yet','norway-fishing-harbour-1900-1':'fishing harbour: no simulation, no site in the content','tyne-fish-quay-1900-1':'fish quay: no simulation, no site in the content',
  'shared-fish-crates':'fish quay stock: industry not simulated yet','norway-goods-shed-1900-1':'goods yard of a grown station: station growth is not built yet',
  'shared-yard-ramp-1900':'goods yard of a grown station: station growth is not built yet',
  'shared-engine-shed-1900':'railway works of a station: drawn by rendering/events/event-layer.ts',
  'shared-buffer-stop':'placed by the network programmer','shared-signal-semaphore-1900':'placed by the network programmer','shared-signal-light-1960':'placed by the network programmer','shared-switch-stand-1900':'placed by the network programmer'
};

const cargoTints:Partial<Record<CargoKind,string>>={coal:'#34322f',ore:'#8d5a44',materials:'#a8624a',timber:'#8a6a48',lumber:'#c9a56b',steel:'#70777c'};
/** sRGB colour a neutral grey pile is multiplied with. */
export const cargoTint=(cargo:CargoKind):string=>cargoTints[cargo]??'#8a8a86';

export function worksSiteFor(definitionId:string,region:WorksRegion|null,year:number):WorksSite|undefined {
  if(region===null)return undefined;
  return worksSites.find(site=>site.definitionId===definitionId&&site.regions.includes(region)&&year>=(site.fromYear??-Infinity));
}
/** Footprint of a variant of a group. */
export const variantHalf=(group:WorksGroup,variant:WorksVariant):readonly [number,number]=>variant.halfM??group.halfM;
/** The latest variant the year and level allow; the first one is the fallback. */
export function worksVariant(variants:readonly WorksVariant[],year:number,level:number):WorksVariant {
  let chosen=variants[0]!;for(const variant of variants)if(year>=(variant.fromYear??-Infinity)&&level>=(variant.minLevel??1))chosen=variant;return chosen;
}
/** Engine and wagons of the works railways (works-railway.ts places them). */
export const worksRailwayModels:readonly string[]=['shared-works-shunter-1900','shared-works-ladle-car','shared-works-ingot-car','shared-works-tub-wagon'];
/** Every model id the catalogue can place, for asset checks. */
export function worksModels():string[] {
  const ids=new Set<string>();for(const site of worksSites)for(const group of site.groups){for(const variant of group.main){ids.add(variant.model);if(variant.stream)ids.add(variant.stream.race);}for(const annex of group.annexes??[])ids.add(annex.model);for(const prop of group.props)ids.add(prop.model);}
  for(const mooring of worksMoorings)for(const boat of mooring.boats)ids.add(boat.model);for(const id of worksRailwayModels)ids.add(id);return [...ids].sort();
}
