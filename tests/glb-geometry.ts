import {readFileSync} from 'node:fs';
import {GLTFLoader,type GLTF} from 'three/addons/loaders/GLTFLoader.js';

/**
 * Parse a runtime GLB for geometry and attachment nodes only. Node has no image decoder, so the
 * embedded textures of generated assets are dropped before parsing; nodes and meshes are untouched.
 */
export async function loadGlbGeometry(path:string):Promise<GLTF> {
  const bytes=readFileSync(path),jsonLength=bytes.readUInt32LE(12),doc=JSON.parse(bytes.subarray(20,20+jsonLength).toString('utf8'));
  delete doc.images;delete doc.textures;delete doc.samplers;delete doc.extensionsUsed;delete doc.extensionsRequired;
  for(const material of doc.materials??[]){delete material.normalTexture;delete material.occlusionTexture;delete material.emissiveTexture;if(material.pbrMetallicRoughness){delete material.pbrMetallicRoughness.baseColorTexture;delete material.pbrMetallicRoughness.metallicRoughnessTexture;}}
  const text=JSON.stringify(doc),json=Buffer.from(text+' '.repeat((4-Buffer.byteLength(text)%4)%4)),rest=bytes.subarray(20+jsonLength),head=Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67,0);head.writeUInt32LE(2,4);head.writeUInt32LE(20+json.length+rest.length,8);head.writeUInt32LE(json.length,12);head.writeUInt32LE(0x4e4f534a,16);
  return new GLTFLoader().parseAsync(new Uint8Array(Buffer.concat([head,json,rest])).buffer,'');
}
