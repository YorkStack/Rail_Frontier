/** Asset ids for town buildings, construction sites and their props, with fallbacks.
 * Pure data: no Three.js. Models are referenced by id only; while an id is missing from the
 * asset pack the next candidate is used, so a pack can grow without a code change. The last
 * candidate of every building list is a model that every pack has had since before growth. */
import type {settlementEra} from '../../world/settlement-era.js';

export type TownRegion='norway'|'rhine'|'tyne'|'arizona';
export type BuildingEra=ReturnType<typeof settlementEra>;
export type BuildingRole='house'|'shop';
export type AssetAvailable=(id:string)=>boolean;
export const buildingEras:readonly BuildingEra[]=['steam','transition','motor','modern'];
/** Year in the art name of each era (design 3.7). */
export const eraArtYear:Readonly<Record<BuildingEra,1900|1930|1960|1990>>={steam:1900,transition:1930,motor:1960,modern:1990};

const norwayFinishes=['red-white','ochre-white','white-red','charcoal-white','red-dark','ochre-cream','white-dark','charcoal-dark'];
/** Houses of 1900, by region. Also the last fallback. */
export const classicHouses:Readonly<Record<TownRegion,readonly string[]>>={
  norway:norwayFinishes.map(finish=>`norway-house-${finish}`),
  rhine:['rhine-half-timber','rhine-stone-house','rhine-brick-house','rhine-villa','rhine-terrace'],
  tyne:['tyne-terrace','tyne-brick-house','tyne-stone-house','tyne-terrace'],
  arizona:['arizona-timber-house-gable','arizona-timber-house-hipped','arizona-adobe-house','arizona-brick-house']
};
/** Plainer picks among the 1900 models, so a replaced house reads as newer where an era model is missing. */
const laterHouses:Readonly<Record<TownRegion,readonly string[]>>={
  norway:['norway-house-white-dark','norway-house-charcoal-dark','norway-house-ochre-cream','norway-house-white-red'],
  rhine:['rhine-brick-house','rhine-villa','rhine-terrace'],
  tyne:['tyne-brick-house','tyne-terrace'],
  arizona:['arizona-brick-house','arizona-adobe-house']
};
const classicShops:Readonly<Record<TownRegion,readonly string[]>>={
  norway:['norway-shop-1900'],rhine:['rhine-shop'],tyne:['tyne-shop'],arizona:['arizona-shop-false-front','arizona-shop-awning']
};
/** Models every pack has had all along; the answer when nobody can say what is loaded (Node, workers). */
const baseline=new Set([...Object.values(classicHouses).flat(),...Object.values(laterHouses).flat(),'rhine-shop','tyne-shop','arizona-shop-false-front','arizona-shop-awning']);
export const baselineAvailable:AssetAvailable=id=>baseline.has(id);

/** Candidates for a building, best first. `variant` picks the letter and the fallback. */
export function buildingCandidates(region:TownRegion,era:BuildingEra,role:BuildingRole,variant:number,townIndex=0):string[] {
  const year=eraArtYear[era],out:string[]=[],classic=classicHouses[region],later=laterHouses[region],pick=<T>(list:readonly T[],offset=0)=>list[(variant+offset)%list.length]!;
  if(role==='shop'){
    if(era!=='steam')out.push(`${region}-shop-${year}`);
    // An older shop is still a shop; only then a house stands in.
    for(const earlier of [1960,1930] as const)if(earlier<year)out.push(`${region}-shop-${earlier}`);
    out.push(...classicShops[region]);
  }
  if(era!=='steam'){
    const letters=['a','b'];out.push(`${region}-house-${year}-${pick(letters)}`,`${region}-house-${year}-${pick(letters,1)}`);
    for(const earlier of [1960,1930] as const)if(earlier<year)out.push(`${region}-house-${earlier}-${pick(letters)}`,`${region}-house-${earlier}-a`);
    out.push(pick(later),later[0]!);
  }
  // Norway's three towns each lean toward their own colours, as on day one.
  out.push(pick(classic,townIndex*3),classic[0]!);
  return [...new Set(out)];
}
/** Models of the 18 x 10 m class. They only go on large plots (Tyne's terraces): on a 9 x 12 m
 * plot they would reach into the neighbours. */
export const largeModel=(id:string):boolean=>id!=='rhine-shop-1960'&&(/-shop-(1930|1960|1990)$/.test(id)||id==='norway-house-1960-b'||/-terrace$/.test(id));
export function buildingAsset(region:TownRegion,era:BuildingEra,role:BuildingRole,variant:number,available:AssetAvailable,townIndex=0,largePlot=false):string {
  const candidates=buildingCandidates(region,era,role,variant,townIndex).filter(id=>largePlot||!largeModel(id));
  return candidates.find(available)??candidates.at(-1)!;
}

export type SiteStage='staked'|'rubble'|'foundation'|'frame'|'roofing';
export type SiteProp='derrick'|'tower-crane'|'scaffold'|'brick-pile'|'timber-stack'|'sand-heap'|'mixer'|'hoarding'|'handcart'|'lorry';
/** Stage models, best first. A missing id falls back to geometry made in code (sites.ts). The staked plot has no model. */
export function siteStageAssets(stage:SiteStage,large:boolean,era:BuildingEra):string[] {
  const size=large?'large':'small';
  if(stage==='staked')return [];
  if(stage==='rubble')return [`site-rubble-${size}`,'site-rubble-small'];
  if(stage==='frame'&&(era==='motor'||era==='modern'))return [`site-${size}-frame-modern`,`site-${size}-frame`,'site-small-frame'];
  return [`site-${size}-${stage}`,`site-small-${stage}`];
}
export const sitePropAsset:Readonly<Record<SiteProp,string>>={
  derrick:'site-derrick-1900','tower-crane':'site-tower-crane-1960',scaffold:'site-scaffold-module','brick-pile':'site-brick-pile','timber-stack':'site-timber-stack',
  'sand-heap':'site-sand-heap',mixer:'site-cement-mixer',hoarding:'site-hoarding-fence',handcart:'site-handcart-1900',lorry:'site-lorry-1960'
};
/** Workers, best first; the last entries are figures every pack has. */
export function siteWorkerAssets(era:BuildingEra):string[] {
  return era==='steam'||era==='transition'?['staffage-builder-1900','staffage-railway-worker','staffage-traveller']:['staffage-builder-1960','staffage-builder-1900','staffage-railway-worker','staffage-traveller'];
}
export const surveyorAssets=['staffage-surveyor','staffage-railway-worker','staffage-traveller'];
/** Every id this module asks for first; the probe reports which of them the pack has. */
export function referencedAssetIds(region:TownRegion):string[] {
  const ids=new Set<string>();
  for(const era of buildingEras)for(const role of ['house','shop'] as const)for(let variant=0;variant<2;variant++)for(const id of buildingCandidates(region,era,role,variant).slice(0,role==='shop'?1:2))ids.add(id);
  for(const era of buildingEras)for(const large of [false,true])for(const stage of ['rubble','foundation','frame','roofing'] as const)ids.add(siteStageAssets(stage,large,era)[0]!);
  for(const id of Object.values(sitePropAsset))ids.add(id);
  ids.add('staffage-builder-1900');ids.add('staffage-builder-1960');ids.add('staffage-surveyor');
  return [...ids];
}
