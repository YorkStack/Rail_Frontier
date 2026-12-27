import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { z } from 'zod';
import {createHash} from 'node:crypto';

const tuple=z.tuple([z.number().finite(),z.number().finite(),z.number().finite()]);
const gltfSchema=z.object({asset:z.object({version:z.literal('2.0')}),nodes:z.array(z.object({name:z.string().optional(),translation:tuple.optional(),rotation:z.array(z.number().finite()).length(4).optional(),scale:tuple.optional(),mesh:z.number().int().optional()})),meshes:z.array(z.object({primitives:z.array(z.object({attributes:z.object({POSITION:z.number().int(),NORMAL:z.number().int(),TEXCOORD_0:z.number().int().optional()}),indices:z.number().int()}))})),accessors:z.array(z.object({count:z.number().int(),min:z.array(z.number().finite()).optional(),max:z.array(z.number().finite()).optional()})),materials:z.array(z.unknown())});
const packSchema=z.object({version:z.literal(1),campaignId:z.string(),generator:z.object({blender:z.string(),script:z.string(),sceneryScript:z.string().optional(),architectureScript:z.string().optional()}).passthrough(),textures:z.array(z.object({id:z.string(),path:z.string(),role:z.enum(['baseColor','normal','roughness']),colorSpace:z.enum(['srgb','linear'])})).optional(),materialBindings:z.array(z.object({materialPrefix:z.string(),map:z.string(),normalMap:z.string(),roughnessMap:z.string(),repeat:z.tuple([z.number().positive(),z.number().positive()])})).optional(),assets:z.array(z.object({id:z.string(),kind:z.enum(['vehicle','station','building','vegetation','rock','infrastructure']),requiredNodes:z.array(z.string()),maxDimensionsM:tuple,lods:z.array(z.object({path:z.string(),maxTriangles:z.number().int().positive(),maxBytes:z.number().int().positive()})).length(2)}))});

interface Inspection {file:string;bytes:number;triangles:number;materials:number;hasUvs:boolean;embeddedTextureBytes:number;embeddedImageHashes:string[];bounds:{min:number[];max:number[]};dimensions:number[];nodes:Map<string,number[]>}
function pngSize(data:Buffer):[number,number] {assert.deepEqual([...data.subarray(0,8)],[137,80,78,71,13,10,26,10]);return [data.readUInt32BE(16),data.readUInt32BE(20)];}
/** Lossy (VP8), lossless (VP8L) and extended (VP8X) WebP headers. */
function webpSize(data:Buffer):[number,number] {
  assert.equal(data.toString('latin1',0,4),'RIFF');assert.equal(data.toString('latin1',8,12),'WEBP');const kind=data.toString('latin1',12,16);
  if(kind==='VP8 ')return [data.readUInt16LE(26)&0x3fff,data.readUInt16LE(28)&0x3fff];
  if(kind==='VP8L'){const bits=data.readUInt32LE(21);return [(bits&0x3fff)+1,(bits>>>14&0x3fff)+1];}
  assert.equal(kind,'VP8X');return [data.readUIntLE(24,3)+1,data.readUIntLE(27,3)+1];
}
function inspect(file:string):Inspection {
  const bytes=readFileSync(file);assert.equal(bytes.readUInt32LE(0),0x46546c67);assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.length);assert.equal(bytes.readUInt32LE(16),0x4e4f534a);
  const raw=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString('utf8')),doc=gltfSchema.parse(raw),bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]},nodes=new Map<string,number[]>();let triangles=0,hasUvs=true;
  let embeddedTextureBytes=0;const embeddedImageHashes:string[]=[];
  const binaryStart=20+bytes.readUInt32LE(12)+8;
  for(const image of raw.images??[]) {
    // PNG stays allowed for cutout foliage; opaque textures ship as WebP through EXT_texture_webp.
    assert.ok(['image/png','image/webp'].includes(image.mimeType),`${file}: embedded image must be PNG or WebP`);
    const view=raw.bufferViews[image.bufferView];assert.equal(view.buffer,0);
    const data=bytes.subarray(binaryStart+(view.byteOffset??0),binaryStart+(view.byteOffset??0)+view.byteLength),[width,height]=image.mimeType==='image/png'?pngSize(data):webpSize(data);
    embeddedTextureBytes+=Math.ceil(width*height*4*4/3);
    embeddedImageHashes.push(createHash('sha256').update(data).digest('hex'));
  }
  if((raw.images??[]).some((image:{mimeType:string})=>image.mimeType==='image/webp'))assert.ok(raw.extensionsRequired?.includes('EXT_texture_webp'),`${file}: WebP images must declare EXT_texture_webp`);
  for(const node of doc.nodes) {
    if(node.name)nodes.set(node.name,[...(node.translation??[0,0,0])]);
    if(node.mesh===undefined)continue;
    assert.ok(node.rotation===undefined||node.rotation.every((value,index)=>Math.abs(value-(index===3?1:0))<1e-5),`${file}: unapplied rotation on ${node.name}`);
    assert.ok(node.scale===undefined||node.scale.every(value=>Math.abs(value-1)<1e-5),`${file}: unapplied scale on ${node.name}`);
    for(const primitive of doc.meshes[node.mesh]!.primitives) {
      const positions=doc.accessors[primitive.attributes.POSITION]!;assert.ok(positions.min&&positions.max);assert.equal(doc.accessors[primitive.attributes.NORMAL]!.count,positions.count);
      triangles+=doc.accessors[primitive.indices]!.count/3;hasUvs&&=primitive.attributes.TEXCOORD_0!==undefined;
      for(let axis=0;axis<3;axis++){bounds.min[axis]=Math.min(bounds.min[axis]!,positions.min[axis]!+(node.translation?.[axis]??0));bounds.max[axis]=Math.max(bounds.max[axis]!,positions.max[axis]!+(node.translation?.[axis]??0));}
    }
  }
  return {file,bytes:bytes.length,triangles,materials:doc.materials.length,hasUvs,embeddedTextureBytes,embeddedImageHashes,bounds,dimensions:bounds.max.map((max,index)=>max-bounds.min[index]!),nodes};
}

/** Street vehicles are counted and checked on their own; every pack carries the same set. */
const works=<T extends {lods:{path:string}[]}>(assets:T[])=>assets.filter(asset=>!asset.lods[0]!.path.startsWith('/models/street/'));
/** Works stand on sloping ground: their walls and posts may reach 2.6 m below the floor. */
const groundLimit=(path:string)=>/\/(works|yard)\//.test(path)?-2.6:-.02;
const close=(actual:number,expected:number)=>assert.ok(Math.abs(actual-expected)<1e-5,`${actual} differs from ${expected}`);
const probeResults:Omit<Inspection,'nodes'>[]=[];
for(const lod of [0,1]) {
  const result=inspect(`assets/runtime/models/core/wagon_probe_lod${lod}.glb`),forward=result.nodes.get('forward_probe'),up=result.nodes.get('up_probe');assert.ok(forward&&up);
  close(forward[0]!,0);close(forward[1]!,0);close(forward[2]!,-6);close(up[1]!,2);close(result.dimensions[0]!,2.8);assert.ok(result.triangles<2000&&result.bytes<100000&&result.materials<=4);
  const {nodes:_,...report}=result;probeResults.push(report);
}
assert.ok(probeResults[1]!.triangles<probeResults[0]!.triangles);

const pack=packSchema.parse(JSON.parse(readFileSync('assets/runtime/packs/norway.json','utf8'))),packResults=[];
assert.equal(pack.campaignId,'norwegian-fjords');
assert.equal(new Set(pack.assets.map(asset=>asset.id)).size,pack.assets.length);assert.equal(works(pack.assets).length,112);assert.equal(pack.assets.filter(asset=>asset.kind==='vehicle').length,7);assert.equal(pack.assets.filter(asset=>asset.kind==='vegetation').length,7);assert.equal(pack.assets.filter(asset=>asset.kind==='rock').length,5);assert.equal(pack.assets.filter(asset=>asset.kind==='building').length,38);
const textureIds=new Set<string>();let decodedTextureBytes=0;for(const texture of pack.textures??[]){assert.equal(textureIds.has(texture.id),false);textureIds.add(texture.id);assert.equal(texture.role==='baseColor'?texture.colorSpace:'linear',texture.colorSpace);const bytes=readFileSync(`assets/runtime${texture.path}`);assert.deepEqual([...bytes.subarray(0,8)],[137,80,78,71,13,10,26,10]);decodedTextureBytes+=Math.ceil(bytes.readUInt32BE(16)*bytes.readUInt32BE(20)*4*4/3);}
assert.equal(textureIds.size,3);for(const binding of pack.materialBindings??[])for(const id of [binding.map,binding.normalMap,binding.roughnessMap])assert.ok(textureIds.has(id),`Unknown texture binding ${id}`);
assert.ok(decodedTextureBytes<=128*1024*1024,`Decoded pack textures exceed 128 MiB: ${decodedTextureBytes}`);
for(const asset of pack.assets) {
  const inspected=asset.lods.map(lod=>{
    const file=`assets/runtime${lod.path}`,result=inspect(file);assert.ok(result.bytes<=lod.maxBytes,`${asset.id} exceeds byte budget`);assert.ok(result.triangles<=lod.maxTriangles,`${asset.id} exceeds triangle budget`);assert.ok(result.materials<=8,`${asset.id} exceeds material budget`);
    for(let axis=0;axis<3;axis++)assert.ok(result.dimensions[axis]!<=asset.maxDimensionsM[axis]!+.01,`${asset.id} exceeds dimension ${axis}`);
    for(const name of asset.requiredNodes)assert.ok(result.nodes.has(name),`${asset.id} is missing ${name}`);
    assert.ok(result.bounds.min[1]!>=groundLimit(lod.path),`${asset.id} extends below its ground pivot`);if(asset.requiredNodes.includes('footprint_nw'))assert.ok(result.hasUvs,`${asset.id} is missing texture coordinates`);return result;
  });
  assert.ok(inspected[1]!.triangles<inspected[0]!.triangles,`${asset.id} LOD1 must simplify LOD0`);
  for(const name of asset.requiredNodes)assert.deepEqual(inspected[1]!.nodes.get(name),inspected[0]!.nodes.get(name),`${asset.id} attachment ${name} differs across LODs`);
  if(asset.kind==='vehicle') {
    const front=inspected[0]!.nodes.get('coupler_front')!,rear=inspected[0]!.nodes.get('coupler_rear')!,forward=inspected[0]!.nodes.get('forward_probe')!,up=inspected[0]!.nodes.get('up_probe')!;
    assert.ok(front[2]!<0&&rear[2]!>0&&forward[2]!<front[2]!);close(up[1]!,2);assert.ok(inspected.every(item=>item.hasUvs),`${asset.id} is missing vehicle texture coordinates`);
    // Generated stock is one textured body plus separate glass and lamps; the authored El 1 and Di 4 keep their part lists.
    const detailNodes=asset.id==='nord-2-6-0'?['RF_Loco_Body','RF_Loco_Window','RF_Loco_Lamp']:asset.id==='nord-el-1'?['RF_El1_FrontWindow','RF_El1_CabDoor','RF_El1_Louvre','RF_El1_SidePipe','RF_El1_PantographArm','RF_El1_ContactBar','RF_El1_RunningRod']:asset.id==='nord-di-3b'?['RF_Vehicle_Body','RF_Di3_Headlamp']:asset.id==='nord-di-4'?['RF_Di4_AngularCab','RF_Di4_FrontWindow','RF_Di4_CabDoor','RF_Di4_RadiatorGrille','RF_Di4_RoofFan','RF_Di4_Plow']:asset.id==='nord-el-18'?['RF_Vehicle_Body','RF_El18_Headlamp','RF_El18_PantographArm','RF_El18_ContactBar']:asset.id==='fjord-passenger-coach'?['RF_Coach_Body','RF_Coach_Window']:['RF_Freight_Body'];
    for(const name of detailNodes)assert.ok(inspected[0]!.nodes.has(name),`${asset.id} LOD0 is missing ${name}`);
    if(asset.id==='nord-2-6-0')assert.ok(inspected[0]!.nodes.get('RF_Loco_Lamp')![2]!<-4,`${asset.id} headlamp must sit at the forward end`);
    if(asset.id==='nord-el-1'||asset.id==='nord-el-18')for(const item of inspected)assert.ok(Math.abs(item.bounds.max[1]!-6.87)<.1,`${asset.id} contact bars must reach the 6.82 m wire height in both LODs`);
  }
  if(asset.requiredNodes.includes('roof_ridge')) {
    for(const item of inspected) {
      const ridge=item.nodes.get('roof_ridge')!,left=item.nodes.get('roof_eave_left')!,right=item.nodes.get('roof_eave_right')!;
      assert.ok(ridge[1]!>left[1]!+.5&&ridge[1]!>right[1]!+.5,`${asset.id} roof ridge must be above both eaves`);
      assert.ok(left[0]!<ridge[0]!&&ridge[0]!<right[0]!,`${asset.id} roof ridge must lie between the eaves`);
    }
  }
  if(asset.kind==='station'){assert.deepEqual(inspected[0]!.embeddedImageHashes,inspected[1]!.embeddedImageHashes,`${asset.id}: shared LOD textures must match`);decodedTextureBytes+=inspected[0]!.embeddedTextureBytes;}else decodedTextureBytes+=inspected.reduce((sum,lod)=>sum+lod.embeddedTextureBytes,0);
  packResults.push({id:asset.id,kind:asset.kind,lods:inspected.map(({nodes:_,...result})=>result)});
}

const arizonaPack=packSchema.parse(JSON.parse(readFileSync('assets/runtime/packs/arizona.json','utf8'))),arizonaResults=[];
assert.equal(arizonaPack.campaignId,'arizona-terrain-study');assert.equal(works(arizonaPack.assets).length,61);assert.equal(arizonaPack.assets.filter(asset=>asset.kind==='building').length,24);assert.equal(arizonaPack.assets.filter(asset=>asset.kind==='station').length,3);assert.equal(new Set(arizonaPack.assets.map(asset=>asset.id)).size,arizonaPack.assets.length);
const arizonaTextureIds=new Set<string>();let arizonaDecodedTextureBytes=0;
for(const texture of arizonaPack.textures??[]){assert.equal(arizonaTextureIds.has(texture.id),false);arizonaTextureIds.add(texture.id);assert.equal(texture.role==='baseColor'?texture.colorSpace:'linear',texture.colorSpace);const bytes=readFileSync(`assets/runtime${texture.path}`);assert.deepEqual([...bytes.subarray(0,8)],[137,80,78,71,13,10,26,10]);arizonaDecodedTextureBytes+=Math.ceil(bytes.readUInt32BE(16)*bytes.readUInt32BE(20)*4*4/3);}
assert.equal(arizonaTextureIds.size,3);assert.ok(arizonaDecodedTextureBytes<=32*1024*1024);
for(const binding of arizonaPack.materialBindings??[])for(const id of [binding.map,binding.normalMap,binding.roughnessMap])assert.ok(arizonaTextureIds.has(id),`Unknown Arizona texture binding ${id}`);
const arizonaDetails:Readonly<Record<string,readonly string[]>>={
  'arizona-timber-house-gable':['RF_AZ_Gable_Body','RF_AZ_Gable_Window','RF_AZ_Gable_Door'],
  'arizona-timber-house-hipped':['RF_AZ_Hip_Body','RF_AZ_Hip_Window','RF_AZ_Hip_Door'],
  'arizona-adobe-house':['RF_AZ_Adobe_Body','RF_AZ_Adobe_Door'],
  'arizona-brick-house':['RF_AZ_Brick_Body','RF_AZ_Brick_Window','RF_AZ_Brick_Door'],
  'arizona-shop-false-front':['RF_AZ_Shop_FalseFront','RF_AZ_Shop_Window','RF_AZ_Shop_Door'],
  'arizona-shop-awning':['RF_AZ_Awning_Canopy','RF_AZ_Awning_Window','RF_AZ_Awning_Door'],
  'arizona-depot':['RF_AZ_Depot_Body','RF_AZ_Depot_Door'],
  'arizona-water-tower':['RF_AZ_Tower_Body'],
  'arizona-freight-shed':['RF_AZ_Freight_Body','RF_AZ_Freight_Door'],
  'arizona-mine-headframe':['RF_AZ_Mine_Body']
};
for(const asset of arizonaPack.assets){
  const inspected=asset.lods.map(lod=>{const file=`assets/runtime${lod.path}`,result=inspect(file);assert.ok(result.bytes<=lod.maxBytes,`${asset.id} exceeds byte budget`);assert.ok(result.triangles<=lod.maxTriangles,`${asset.id} exceeds triangle budget`);assert.ok(result.materials<=10,`${asset.id} exceeds material budget`);for(let axis=0;axis<3;axis++)assert.ok(result.dimensions[axis]!<=asset.maxDimensionsM[axis]!+.01,`${asset.id} exceeds dimension ${axis}`);for(const name of asset.requiredNodes)assert.ok(result.nodes.has(name),`${asset.id} is missing ${name}`);assert.ok(result.bounds.min[1]!>=groundLimit(lod.path),`${asset.id} extends below its ground pivot`);assert.ok(result.hasUvs,`${asset.id} is missing texture coordinates`);return result;});
  assert.ok(inspected[1]!.triangles<inspected[0]!.triangles,`${asset.id} LOD1 must simplify LOD0`);for(const name of asset.requiredNodes)assert.deepEqual(inspected[1]!.nodes.get(name),inspected[0]!.nodes.get(name),`${asset.id} attachment ${name} differs across LODs`);for(const name of arizonaDetails[asset.id]??[])assert.ok(inspected[0]!.nodes.has(name),`${asset.id} LOD0 is missing ${name}`);
  if(asset.requiredNodes.includes('roof_ridge'))for(const item of inspected){const ridge=item.nodes.get('roof_ridge')!,left=item.nodes.get('roof_eave_left')!,right=item.nodes.get('roof_eave_right')!;assert.ok(ridge[1]!>left[1]!+.5&&ridge[1]!>right[1]!+.5,`${asset.id} roof ridge must be above both eaves`);assert.ok(left[0]!<ridge[0]!&&ridge[0]!<right[0]!,`${asset.id} roof ridge must lie between the eaves`);}
  if(asset.kind==='station'){assert.deepEqual(inspected[0]!.embeddedImageHashes,inspected[1]!.embeddedImageHashes,`${asset.id}: shared LOD textures must match`);arizonaDecodedTextureBytes+=inspected[0]!.embeddedTextureBytes;}else arizonaDecodedTextureBytes+=inspected.reduce((sum,lod)=>sum+lod.embeddedTextureBytes,0);
  arizonaResults.push({id:asset.id,kind:asset.kind,lods:inspected.map(({nodes:_,...result})=>result)});
}
// Generated assets embed their own facades; budgets and measured values are recorded in ASSET_PIPELINE.md.
assert.ok(decodedTextureBytes<=128*1024*1024,"Norway external + embedded textures exceed 128 MiB");
assert.ok(arizonaDecodedTextureBytes<=40*1024*1024,"Arizona external + embedded textures exceed 40 MiB");
const europeResults=[];
for(const region of ['rhine','tyne']){
 const regional=packSchema.parse(JSON.parse(readFileSync(`assets/runtime/packs/${region}.json`,'utf8'))),ids=new Set(regional.assets.map(a=>a.id));assert.equal(ids.size,regional.assets.length);assert.equal(works(regional.assets).length,region==='rhine'?114:118);assert.equal(regional.assets.filter(a=>a.kind==='vehicle').length,12);
 const textures=new Set<string>();let textureBytes=0,embeddedBytes=0;
 for(const t of regional.textures??[]){assert.ok(!textures.has(t.id));textures.add(t.id);const png=readFileSync(`assets/runtime${t.path}`);assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);textureBytes+=Math.ceil(png.readUInt32BE(16)*png.readUInt32BE(20)*4*4/3);}
 assert.ok(textureBytes<16*1024*1024);for(const binding of regional.materialBindings??[])for(const id of [binding.map,binding.normalMap,binding.roughnessMap])assert.ok(textures.has(id));
 for(const asset of regional.assets){const results=asset.lods.map(l=>{const r=inspect(`assets/runtime${l.path}`);embeddedBytes+=r.embeddedTextureBytes;assert.ok(r.bytes<=l.maxBytes,asset.id+' bytes');assert.ok(r.triangles<=l.maxTriangles,asset.id+' triangles');assert.ok(r.materials<=12,asset.id+' materials');assert.ok(r.hasUvs,asset.id+' UV');assert.ok(r.bounds.min[1]!>=Math.min(-.08,groundLimit(l.path)),asset.id+' ground pivot '+r.bounds.min[1]);for(let i=0;i<3;i++)assert.ok(r.dimensions[i]!<=asset.maxDimensionsM[i]!,asset.id+' size');for(const name of asset.requiredNodes)assert.ok(r.nodes.has(name),asset.id+' '+name);return r;});
 assert.ok(results[1]!.triangles<results[0]!.triangles,asset.id+' LOD');for(const name of asset.requiredNodes)assert.deepEqual(results[0]!.nodes.get(name),results[1]!.nodes.get(name),asset.id+' attachment');
 if(asset.kind==='vehicle'){assert.ok(results[0]!.nodes.get('coupler_front')![2]!<0);assert.ok(results[0]!.nodes.get('coupler_rear')![2]!>0);}
 if(asset.kind==='station'){const n=results[0]!.nodes;assert.ok(n.get('roof_ridge')![1]!>n.get('roof_eave_left')![1]!+.5);}
 }
 assert.ok(textureBytes+embeddedBytes<=128*1024*1024,`${region} external + embedded textures exceed 128 MiB`);
 europeResults.push({campaignId:regional.campaignId,assets:regional.assets.length,decodedTextureBytes:textureBytes+embeddedBytes});
}
// Works, yard and harbour models: one material each, so an industry stays one instanced draw call, and small textures.
for(const region of ['norway','rhine','tyne','arizona'])for(const asset of packSchema.parse(JSON.parse(readFileSync(`assets/runtime/packs/${region}.json`,'utf8'))).assets)for(const lod of asset.lods)if(/\/(works|yard)\//.test(lod.path)){const model=inspect(`assets/runtime${lod.path}`);assert.equal(model.materials,1,`${asset.id} needs exactly one material`);assert.ok(model.embeddedTextureBytes<=Math.ceil(384*384*4*4/3),`${asset.id} texture exceeds 384 px`);}
// Building sites and era buildings share two plot classes; cranes must keep a clean slewing axis for shader animation.
for(const region of ['norway','rhine','tyne','arizona']){
 const assets=packSchema.parse(JSON.parse(readFileSync(`assets/runtime/packs/${region}.json`,'utf8'))).assets;
 for(const asset of assets.filter(item=>/^site-(small|large)-|-(house|shop)-(1930|1960|1990)/.test(item.id)))for(const lod of asset.lods){
  const {nodes,dimensions}=inspect(`assets/runtime${lod.path}`),nw=nodes.get('footprint_nw')!,se=nodes.get('footprint_se')!,door=nodes.get('entrance')!,large=se[0]!-nw[0]!>15;
  assert.ok(door[2]!>0&&Math.abs(door[2]!-nw[2]!)<1e-5,`${asset.id} entrance must lie on the +Z street side`);
  assert.ok(dimensions[0]!<=(large?20:13.1)&&dimensions[2]!<=(large?12.2:13.1),`${asset.id} leaves its plot class`);
  if(!asset.id.startsWith('site-'))assert.ok(JSON.stringify(readFileSync(`assets/runtime${lod.path}`).toString('latin1')).includes('RF_Glass'),`${asset.id} needs separate RF_Glass panes`);
 }
 for(const id of ['site-derrick-1900','site-tower-crane-1960'])for(const lod of assets.find(item=>item.id===id)!.lods){const {nodes}=inspect(`assets/runtime${lod.path}`),jib=nodes.get('jib')!,hook=nodes.get('hook')!;assert.deepEqual([jib[0],jib[2]],[0,0],`${id} jib must turn about the mast axis`);assert.ok(hook[1]!<0&&hook[2]!>0,`${id} hook hangs below the jib`);}
}
// Street traffic: the same models in every pack, front -Z like every vehicle, small textures, wheels that carry their radius.
const streetIds=packSchema.parse(JSON.parse(readFileSync('assets/runtime/packs/norway.json','utf8'))).assets.filter(asset=>asset.lods[0]!.path.startsWith('/models/street/')).map(asset=>asset.id).sort();
for(const region of ['norway','rhine','tyne','arizona']){
 const street=packSchema.parse(JSON.parse(readFileSync(`assets/runtime/packs/${region}.json`,'utf8'))).assets.filter(asset=>asset.lods[0]!.path.startsWith('/models/street/'));
 assert.deepEqual(street.map(asset=>asset.id).sort(),streetIds,`${region} lacks street models`);
 for(const asset of street)for(const [level,lod] of asset.lods.entries()){
  const model=inspect(`assets/runtime${lod.path}`),large=/bus|tram-(horse|electric|1930|1960|1990)/.test(asset.id);
  assert.deepEqual(model.nodes.get('ground_origin'),[0,0,0]);assert.ok(model.materials<=3,`${asset.id} has more than body, glass and lamp`);assert.ok(model.embeddedTextureBytes<=Math.ceil(256*128*4*4/3),`${asset.id} texture exceeds 256 x 128 px`);
  assert.ok(model.triangles<=(level?large?400:260:large?2200:1400),`${asset.id} LOD${level} has ${model.triangles} triangles`);
  // The coach lamps hang beside the box, behind the horse and so behind the middle of the team.
  const probe=model.nodes.get('forward_probe');if(probe){assert.ok(probe[2]!<0,`${asset.id} must face -Z`);const lamp=model.nodes.get('headlamp_l');if(lamp)assert.ok(lamp[0]!<0&&(lamp[2]!<0||asset.id==='street-carriage-1900'),`${asset.id} headlamps belong to the front`);}
 }
}
console.log(JSON.stringify({formatValidated:true,engineImportValidated:false,regionalPacks:europeResults,probe:probeResults,packs:[{campaignId:pack.campaignId,generator:pack.generator,decodedTextureBytes,assets:packResults},{campaignId:arizonaPack.campaignId,generator:arizonaPack.generator,decodedTextureBytes:arizonaDecodedTextureBytes,assets:arizonaResults}]},null,2));
