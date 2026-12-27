/** Which model stands for which industry, with its yard, stock piles, cranes and people.
 * Pure data: no Three.js, never saved. A site is drawn only for an industry that exists in
 * the simulation today; everything else is registered below and waits for its simulation. */
import type {CargoKind} from '../../domain/model.js';

export type WorksRegion='norway'|'rhine'|'tyne';
/** What a `reveal` pile follows: always full, the whole store of the industry, or one cargo in it. */
export type WorksFill='full'|'total'|CargoKind;

export interface WorksVariant {
  readonly model:string;
  /** First game year this variant is built in. */
  readonly fromYear?:number;
  /** Lowest industry level that uses it. The simulation has no levels yet, so today this is always 1. */
  readonly minLevel?:number;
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
  /** Stands on the natural ground outside the levelled yard. */
  readonly onTerrain?:boolean;
  /** People and horses: static, shown to 420 m only. */
  readonly figure?:boolean;
}
export interface WorksGroup {
  /** `land`: on a levelled yard at the industry. `shore`: at the nearest bank, half in the water. */
  readonly ground:'land'|'shore';
  readonly main:readonly WorksVariant[];
  readonly mainFill?:WorksFill;
  /** Half size of the main model's footprint in metres (x, z), from ASSET_PIPELINE.md. */
  readonly halfM:readonly [number,number];
  /** land: half size of the levelled yard, which also holds the props. */
  readonly yardM?:readonly [number,number];
  /** shore: the local axis that points out to the water, and how far beyond the waterline the origin lies. */
  readonly water?:{readonly axis:'-z'|'+x';readonly outM:number};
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

export const worksSites:readonly WorksSite[]=[
  {definitionId:'forest',regions:['norway'],groups:[{ground:'land',main:[{model:'norway-forestry-1900-1'}],halfM:[10.4,7.3],yardM:[17.5,16],props:[
    {model:'shared-forestry-log-pile',at:[-10,12.5],fill:'timber'},{model:'shared-forestry-log-pile',at:[-1,12.8],yaw:.08,fill:'timber'},
    {model:'shared-forestry-stumps',at:[-27,-9],onTerrain:true},{model:'shared-forestry-stumps',at:[25,-13],yaw:1.9,onTerrain:true},{model:'shared-forestry-stumps',at:[4,-27],yaw:.7,onTerrain:true},
    {model:'shared-forestry-feller-1900',at:[-24,-5],yaw:2.4,onTerrain:true,figure:true},{model:'shared-forestry-feller-1900',at:[22,-9],yaw:-1.1,onTerrain:true,figure:true},
    {model:'shared-forestry-horse-team-1900',at:[9,13],yaw:Math.PI/2,figure:true},worker('worker_1'),worker('worker_2','shared-forestry-feller-1900')]}]},
  {definitionId:'sawmill',regions:['norway'],groups:[{ground:'land',main:[{model:'norway-sawmill-1900-1'},{model:'norway-sawmill-1900-2',minLevel:2}],halfM:[20.9,14],yardM:[25,21.5],props:[
    {model:'shared-lumber-stack',at:[-18.5,17],fill:'lumber'},{model:'shared-lumber-stack',at:[-11.5,17.2],fill:'lumber'},{model:'shared-lumber-stack',at:[-4.5,17],yaw:.05,fill:'lumber'},
    {model:'shared-forestry-log-pile',at:[12,17.4],yaw:-.04,fill:'timber'},
    worker('worker_1'),worker('worker_2','shared-yard-porter')]}]},
  {definitionId:'brickworks',regions:['rhine','tyne'],groups:[{ground:'land',main:[{model:'shared-brickworks-1900-1'}],mainFill:'materials',halfM:[25.7,17.2],yardM:[29,26],props:[worker('worker_1'),worker('worker_2','shared-yard-porter')]}]},
  {definitionId:'iron-mine',regions:['rhine'],groups:[{ground:'land',main:[{model:'rhine-mine-1900-1'}],halfM:[13.7,16.4],yardM:[28,26],props:[bulk([-21,5],'ore'),bulk([-21,-9],'ore'),worker('worker_1'),worker('worker_2')]}]},
  {definitionId:'coal-mine',regions:['tyne'],groups:[{ground:'land',main:[{model:'tyne-colliery-1900-1'}],halfM:[24.1,25.1],yardM:[37,33],props:[bulk([-30.5,10],'coal'),bulk([-30.5,-5],'coal'),worker('worker_1'),worker('worker_2','shared-yard-porter')]}]},
  {definitionId:'steelworks',regions:['rhine','tyne'],groups:[{ground:'land',main:[{model:'shared-steelworks-1900-1'}],halfM:[55.5,29.3],yardM:[57.5,31],props:[{...bulk([-64,13],'coal'),onTerrain:true},{...bulk([-64,-2],'ore'),onTerrain:true},{...bulk([-64,-17],'ore'),onTerrain:true},worker('worker_1'),worker('worker_2')]}]},
  // The Rhine coal wharf lands coal from barges: a quay at the bank, the stock yard at the halt.
  {definitionId:'coal-terminal',regions:['rhine'],groups:[
    {ground:'land',main:[{model:'shared-goods-shed-1900-1'}],halfM:[10.3,4.7],yardM:[22,18],props:[bulk([-13,-11.5],'coal',0),bulk([0,-11.5],'coal',0),bulk([13,-11.5],'coal',0),{model:'shared-yard-crane-1900',at:[15.5,2]},worker('worker_1','shared-yard-porter')]},
    quay([])]},
  {definitionId:'freight-port',regions:['rhine'],groups:[
    {ground:'land',main:[{model:'shared-goods-shed-1900-1'}],halfM:[10.3,4.7],yardM:[22,13],props:[{model:'shared-yard-crane-1900',at:[15.5,2]},worker('worker_1','shared-yard-porter')]},
    quay([{model:'shared-harbour-crane-1900',anchor:'crane_2'}])]},
  {definitionId:'freight-port',regions:['tyne'],groups:[
    {ground:'land',main:[{model:'shared-goods-shed-1900-1'}],halfM:[10.3,4.7],yardM:[22,13],props:[{model:'shared-yard-crane-1900',at:[15.5,2]},worker('worker_1','shared-yard-porter')]},
    quay([{model:'shared-harbour-crane-1900',anchor:'crane_2'},{model:'shared-ship-coaster-1900',anchor:'berth_1',at:[0,-2],yaw:Math.PI/2,afloat:true},
      {model:'shared-fishing-boat-1900',at:[-74,-26],yaw:.5,afloat:true},{model:'shared-fishing-boat-1900',at:[79,-33],yaw:-2.2,afloat:true}]),
    {ground:'shore',main:[{model:'tyne-staith-1900-1'}],halfM:[30,8.4],water:{axis:'+x',outM:19},props:[worker('worker_1'),worker('worker_2','shared-yard-porter')]}]},
  // Registered for the day the simulation has the industry; nothing creates a cement works yet.
  {definitionId:'cement-works',regions:['rhine','tyne'],fromYear:1930,groups:[{ground:'land',main:[{model:'shared-cement-1930-1'}],halfM:[37.8,17.4],yardM:[44,27],props:[worker('worker_1')]}]},
  {definitionId:'quarry',regions:['rhine'],groups:[{ground:'land',main:[{model:'rhine-quarry-1900-1'}],halfM:[28.7,17.6],yardM:[34,26],props:[worker('worker_1'),worker('worker_2')]}]},
  {definitionId:'cooperative',regions:['rhine'],groups:[{ground:'land',main:[{model:'rhine-cooperative-1900-1'}],halfM:[9.8,8.7],yardM:[16,16],props:[worker('worker_1')]}]}
];

export const worksMoorings:readonly WorksMooring[]=[
  {region:'norway',townIndex:0,boats:[{model:'shared-fishing-boat-1900',offshoreM:46},{model:'shared-fishing-boat-1900',offshoreM:62},{model:'shared-ship-coaster-1900',offshoreM:105}]}
];

/** Works models that are in the packs but not drawn by this module, and why. */
export const worksRegisteredOnly:Readonly<Record<string,string>>={
  'norway-cooperative-1900-1':'dairy cooperative: industry not simulated yet','shared-cooperative-1900-1':'cooperative: industry not simulated yet',
  'shared-farmstead-1900-1':'farm: industry not simulated yet','shared-farm-sheaves':'farm fields: industry not simulated yet','shared-farm-plough-team-1900':'farm fields: industry not simulated yet',
  'shared-workshop-1900-1':'workshop: industry not simulated yet','norway-fishing-harbour-1900-1':'fishing harbour: no simulation, no site in the content','tyne-fish-quay-1900-1':'fish quay: no simulation, no site in the content',
  'shared-fish-crates':'fish quay stock: industry not simulated yet','norway-goods-shed-1900-1':'goods yard of a grown station: station growth is not built yet',
  'shared-yard-ramp-1900':'goods yard of a grown station: station growth is not built yet',
  'shared-buffer-stop':'placed by the network programmer','shared-signal-semaphore-1900':'placed by the network programmer','shared-signal-light-1960':'placed by the network programmer','shared-switch-stand-1900':'placed by the network programmer'
};

const cargoTints:Partial<Record<CargoKind,string>>={coal:'#34322f',ore:'#8d5a44',materials:'#a8624a',timber:'#8a6a48',lumber:'#c9a56b',steel:'#70777c'};
/** sRGB colour a neutral grey pile is multiplied with. */
export const cargoTint=(cargo:CargoKind):string=>cargoTints[cargo]??'#8a8a86';

export function worksSiteFor(definitionId:string,region:WorksRegion|null,year:number):WorksSite|undefined {
  if(region===null)return undefined;
  return worksSites.find(site=>site.definitionId===definitionId&&site.regions.includes(region)&&year>=(site.fromYear??-Infinity));
}
/** The latest variant the year and level allow; the first one is the fallback. */
export function worksVariant(variants:readonly WorksVariant[],year:number,level:number):WorksVariant {
  let chosen=variants[0]!;for(const variant of variants)if(year>=(variant.fromYear??-Infinity)&&level>=(variant.minLevel??1))chosen=variant;return chosen;
}
/** Every model id the catalogue can place, for asset checks. */
export function worksModels():string[] {
  const ids=new Set<string>();for(const site of worksSites)for(const group of site.groups){for(const variant of group.main)ids.add(variant.model);for(const prop of group.props)ids.add(prop.model);}
  for(const mooring of worksMoorings)for(const boat of mooring.boats)ids.add(boat.model);return [...ids].sort();
}
