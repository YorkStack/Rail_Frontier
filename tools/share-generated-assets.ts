/**
 * Let several campaign packs use one generated model without copying its files.
 * Packs load separately, so ids only have to be unique inside one pack; an entry may point at a
 * model in another region's folder. Run after importing or re-importing a source asset:
 *   npx tsx tools/share-generated-assets.ts
 */
import {existsSync,readFileSync,rmSync,writeFileSync} from 'node:fs';

interface Entry {id:string;kind:string;requiredNodes:string[];maxDimensionsM:number[];lods:{path:string;maxTriangles:number;maxBytes:number}[]}
interface Pack {assets:Entry[]}
const people=['staffage-traveller','staffage-railway-worker','staffage-woman-basket','staffage-conductor','staffage-school-child','staffage-cow','staffage-sheep','staffage-horse','staffage-dog','staffage-hay-cart','norway-rowing-boat'];
/** Building sites, demolition and site workers look the same in every region. */
const sites=['site-small-foundation','site-small-frame','site-small-frame-modern','site-small-roofing','site-large-foundation','site-large-frame','site-large-frame-modern','site-large-roofing','site-derrick-1900','site-tower-crane-1960','site-scaffold-module','site-hoarding-fence','site-brick-pile','site-timber-stack','site-sand-heap','site-cement-mixer','site-handcart-1900','site-lorry-1960','site-rubble-small','site-rubble-large','staffage-builder-1900','staffage-builder-1960','staffage-surveyor'];
/** target pack → target id → [source pack, source id] */
const shared:Record<string,Record<string,readonly [string,string]>>={
  rhine:{'rhine-birch':['norway','norway-birch'],'rhine-pine':['norway','norway-pine'],'rhine-willow':['norway','norway-alder'],'rhine-rock':['norway','norway-boulder-a'],...Object.fromEntries([...people,...sites].map(id=>[id,['norway',id] as const]))},
  tyne:{'tyne-birch':['norway','norway-birch'],'tyne-pine':['norway','norway-pine'],'tyne-willow':['norway','norway-alder'],'tyne-rock':['norway','norway-boulder-b'],'tyne-beech':['rhine','rhine-beech'],'tyne-hedge':['rhine','rhine-hedge'],...Object.fromEntries([...people,...sites].map(id=>[id,['norway',id] as const]))},
  arizona:Object.fromEntries(['staffage-traveller','staffage-railway-worker','staffage-horse',...sites].map(id=>[id,['norway',id] as const]))
};
const file=(region:string)=>`assets/runtime/packs/${region}.json`,packs=new Map<string,Pack>();
for(const region of ['norway','rhine','tyne','arizona'])packs.set(region,JSON.parse(readFileSync(file(region),'utf8')) as Pack);
const orphans=new Set<string>();
for(const [region,entries] of Object.entries(shared)){
  const pack=packs.get(region)!;
  for(const [id,[from,sourceId]] of Object.entries(entries)){
    const source=packs.get(from)!.assets.find(asset=>asset.id===sourceId);if(!source)throw new Error(`Missing shared source ${from}/${sourceId}`);
    const current=pack.assets.find(asset=>asset.id===id),next:Entry={id,kind:current?.kind??source.kind,requiredNodes:source.requiredNodes,maxDimensionsM:source.maxDimensionsM,lods:source.lods};
    if(current){for(const lod of current.lods)orphans.add(lod.path);Object.assign(current,next);}else pack.assets.push(next);
  }
  writeFileSync(file(region),JSON.stringify(pack,null,2)+'\n');
}
const used=new Set([...packs.values()].flatMap(pack=>pack.assets.flatMap(asset=>asset.lods.map(lod=>lod.path))));
for(const path of orphans)if(!used.has(path)&&existsSync(`assets/runtime${path}`)){rmSync(`assets/runtime${path}`);console.log('removed',path);}
