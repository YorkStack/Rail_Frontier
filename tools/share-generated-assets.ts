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
/** Works, yard and harbour models: [source pack, ids]; each region lists what its chains need (NETWORK_AND_INDUSTRY_DESIGN.md, C.4, E and H). */
const track=['shared-signal-semaphore-1900','shared-signal-light-1960','shared-switch-stand-1900','shared-buffer-stop'];
/** The works railway: authored by tools/blender/generate_works_railway.py into the Norway pack. */
const worksRailway=['shared-works-shunter-1900','shared-works-ladle-car','shared-works-ingot-car','shared-works-tub-wagon'];
const yard=[...track,...worksRailway,'shared-yard-ramp-1900','shared-yard-crane-1900','shared-yard-porter','shared-lumber-stack','shared-farm-plough-team-1900','shared-farm-sheaves','shared-stockpile-bulk','shared-works-labourer','shared-harbour-crane-1900','shared-harbour-quay-1900-1'];
const from=(pack:string,ids:readonly string[])=>Object.fromEntries(ids.map(id=>[id,[pack,id] as const]));
/** target pack → target id → [source pack, source id] */
const shared:Record<string,Record<string,readonly [string,string]>>={
  norway:from('rhine',['shared-workshop-1900-1','shared-farmstead-1900-1']),
  rhine:{...from('norway',yard),'rhine-birch':['norway','norway-birch'],'rhine-pine':['norway','norway-pine'],'rhine-willow':['norway','norway-alder'],'rhine-rock':['norway','norway-boulder-a'],...Object.fromEntries([...people,...sites].map(id=>[id,['norway',id] as const]))},
  tyne:{...from('norway',[...yard,'shared-ship-coaster-1900','shared-fishing-boat-1900','shared-fish-crates']),...from('rhine',['shared-goods-shed-1900-1','shared-cooperative-1900-1','shared-brickworks-1900-1','shared-steelworks-1900-1','shared-cement-1930-1','shared-workshop-1900-1','shared-farmstead-1900-1','shared-steel-rolling-mill-1900']),'tyne-birch':['norway','norway-birch'],'tyne-pine':['norway','norway-pine'],'tyne-willow':['norway','norway-alder'],'tyne-rock':['norway','norway-boulder-b'],'tyne-beech':['rhine','rhine-beech'],'tyne-hedge':['rhine','rhine-hedge'],...Object.fromEntries([...people,...sites].map(id=>[id,['norway',id] as const]))},
  arizona:{...from('norway',track),...Object.fromEntries(['staffage-traveller','staffage-railway-worker','staffage-horse',...sites].map(id=>[id,['norway',id] as const]))}
};
const file=(region:string)=>`assets/runtime/packs/${region}.json`,packs=new Map<string,Pack>();
for(const region of ['norway','rhine','tyne','arizona'])packs.set(region,JSON.parse(readFileSync(file(region),'utf8')) as Pack);
/** Street traffic (tools/blender/generate_street_vehicles.py) is the same in every region. */
const street=packs.get('norway')!.assets.filter(asset=>asset.lods[0]!.path.startsWith('/models/street/')).map(asset=>asset.id);
for(const region of ['rhine','tyne','arizona'])Object.assign(shared[region]!,from('norway',street));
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
