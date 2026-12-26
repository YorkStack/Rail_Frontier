/** Worlds and door data for the town-plot tests. */
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadGlbGeometry} from './glb-geometry.js';
import {readBuildingAccess,type BuildingAccess} from '../src/rendering/building-access.js';
import {createNorwayGameState,addRegionalIndustries} from '../src/content/industries.js';
import {createInitialState} from '../src/content/norway.js';
import {europeCampaigns} from '../src/content/europe.js';
import {arizonaV2} from '../src/content/arizona.js';
import {campaignContentRegistry} from '../src/content/registry.js';
import type {GameState} from '../src/domain/model.js';
import type {GridTerrain} from '../src/world/terrain.js';
import type {TownRegion} from '../src/rendering/town/catalogue.js';

export const townRegions:readonly TownRegion[]=['norway','rhine','tyne','arizona'];
export function townWorld(region:TownRegion):{state:GameState;terrain:GridTerrain} {
  const state=region==='norway'?createNorwayGameState():createInitialState(region==='arizona'?arizonaV2:europeCampaigns[region]),terrain=campaignContentRegistry.resolve(state).worldGenerator.generate(state.world);
  if(region==='rhine'||region==='tyne')addRegionalIndustries(state,terrain);
  return {state,terrain};
}
const cache=new Map<TownRegion,Promise<Map<string,BuildingAccess>>>();
/** Doors and footprints of every building model in the region's pack, as the renderer reads them. */
export function doorCatalogue(region:TownRegion):Promise<Map<string,BuildingAccess>> {
  let entry=cache.get(region);
  if(!entry){entry=(async()=>{
    const pack=JSON.parse(readFileSync(`assets/runtime/packs/${region}.json`,'utf8')) as {assets:{id:string;kind:string;lods:{path:string}[]}[]},out=new Map<string,BuildingAccess>();
    for(const asset of pack.assets){if(asset.kind!=='building')continue;const access=readBuildingAccess((await loadGlbGeometry(`assets/runtime${asset.lods[0]!.path}`)).scene);if(access)out.set(asset.id,access);}
    return out;
  })();cache.set(region,entry);}
  return entry;
}
/** The fields every plot had before plots were fixed, as a digest. */
export const legacyDigest=(plots:readonly {id:string;assetId:string;townId:string|null;x:number;y:number;z:number;rotationY:number;scale:number;footprintRadiusM:number}[]):string=>createHash('sha256').update(JSON.stringify(plots.map(p=>[p.id,p.assetId,p.townId,p.x,p.y,p.z,p.rotationY,p.scale,p.footprintRadiusM]))).digest('hex').slice(0,16);
