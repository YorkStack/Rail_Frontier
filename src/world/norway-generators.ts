import type {WorldDefinition} from '../domain/model.js';
import type {WorldGenerator} from './generator.js';
import type {Heightfield} from './terrain.js';
import {generateNorwayV2World,norwayV2Elevation,norwayV2WorldProfile} from './norway-v2.js';
import {generateNorwayV3World,norwayV3Elevation,norwayV3FjordAtZ,norwayV3Watercourse,norwayV3WorldProfile} from './norway-v3.js';
import {norwayV2FjordAtZ,norwayV2Landforms,norwayV2ValleyX} from './norway-landforms.js';

/** A generated heightfield is immutable and fully determined by its world definition. Keeping the last few saves about
 * 0.4 s every time a company is started or loaded in the same region (the menu scene has generated it already). */
const generated=new Map<string,Heightfield>();
function generatedOnce(definition:WorldDefinition,generate:(definition:WorldDefinition)=>Heightfield):Heightfield {
  const key=[definition.generatorVersion,definition.biomeId,definition.seed,definition.widthM,definition.depthM,definition.cellM].join(':'),known=generated.get(key);if(known)return known;
  const terrain=generate(definition);if(generated.size>=3)generated.delete(generated.keys().next().value!);generated.set(key,terrain);return terrain;
}

const validate=(definition:WorldDefinition,profile:typeof norwayV2WorldProfile|typeof norwayV3WorldProfile)=>{
  if(definition.generatorVersion!==profile.generatorVersion||definition.biomeId!==profile.biomeId)throw new Error('Unsupported world generator');
  if(definition.widthM!==profile.widthM||definition.depthM!==profile.depthM||definition.cellM!==profile.cellM)throw new Error('World definition does not match its biome profile');
};

export const norwayV2WorldGenerator:WorldGenerator=Object.freeze({
  id:'norway-fjord-v2',biomeId:'fjord',version:2,
  landforms:Object.freeze({anchors:Object.freeze(Object.fromEntries(norwayV2Landforms.valley.slice(0,3).map((point,index)=>[`settlement-${index+1}`,Object.freeze({x:point.x,z:point.z})]))),corridorX:norwayV2ValleyX,waterCrossSection:(z:number)=>{const section=norwayV2FjordAtZ(z);return {westBankX:section.centerX-section.halfWidthM,eastBankX:section.centerX+section.halfWidthM};},waterfall:Object.freeze({z:norwayV2Landforms.waterfall.z,bank:'east' as const,offsetFromBankM:norwayV2Landforms.waterfall.offsetFromEastShoreM})}),
  validate(definition:WorldDefinition){validate(definition,norwayV2WorldProfile);},elevation:norwayV2Elevation,
  generate(definition:WorldDefinition){validate(definition,norwayV2WorldProfile);return generatedOnce(definition,generateNorwayV2World);}
});

export const norwayV3WorldGenerator:WorldGenerator=Object.freeze({
  id:'norway-fjord-v3',biomeId:'fjord',version:3,
  landforms:Object.freeze({anchors:Object.freeze({...Object.fromEntries(norwayV2Landforms.valley.slice(0,3).map((point,index)=>[`settlement-${index+1}`,Object.freeze({x:point.x,z:point.z})])),waterfall:norwayV3Watercourse.cameraAnchor}),corridorX:norwayV2ValleyX,waterCrossSection:(z:number)=>{const section=norwayV3FjordAtZ(z);return {westBankX:section.centerX-section.halfWidthM,eastBankX:section.centerX+section.halfWidthM};},waterfall:Object.freeze({z:norwayV3Watercourse.lip.z,bank:'east' as const,offsetFromBankM:850}),watercourse:norwayV3Watercourse}),
  validate(definition:WorldDefinition){validate(definition,norwayV3WorldProfile);},elevation:norwayV3Elevation,
  generate(definition:WorldDefinition){validate(definition,norwayV3WorldProfile);return generatedOnce(definition,generateNorwayV3World);}
});

const generators:ReadonlyMap<number,WorldGenerator>=new Map([[2,norwayV2WorldGenerator],[3,norwayV3WorldGenerator]]);
export function norwayWorldGeneratorFor(definition:WorldDefinition):WorldGenerator {
  const generator=generators.get(definition.generatorVersion);if(!generator)throw new Error('Unsupported Norway world generator');generator.validate(definition);return generator;
}
