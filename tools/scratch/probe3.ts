import {campaignContentRegistry} from '../../src/content/registry.js';
import {europeCampaigns} from '../../src/content/europe.js';
import {createInitialState} from '../../src/content/norway.js';
import {addRegionalIndustries} from '../../src/content/industries.js';
for(const region of ['rhine','tyne'] as const){
const campaign=europeCampaigns[region];
const content=campaignContentRegistry.resolve({campaignId:campaign.id,campaignVersion:campaign.version,world:campaign.world}),terrain=content.worldGenerator.generate(campaign.world);
const state=addRegionalIndustries(createInitialState(campaign),terrain);
const depth=(x:number,z:number)=>{if(x<10||z<10||x>terrain.widthM-10||z>terrain.depthM-10)return -1;const s=terrain.sample(x,z);return s.waterLevelM===null?-1:s.waterLevelM-s.elevationM;};
const open=(x:number,z:number,dx:number,dz:number)=>[40,90,150,220].every(r=>depth(x+dx*r,z+dz*r)>.5)&&[-60,60].every(l=>depth(x+dx*60-dz*l,z+dz*60+dx*l)>.3);
console.log(region,state.towns.map(t=>t.name+' '+(t.position.x|0)+','+(t.position.z|0)).join(' | '));
for(const ind of state.industries){
  const {x,z}=ind.position;let any=Infinity,big=Infinity;
  for(let a=0;a<72;a++){const dx=Math.cos(a/72*6.283),dz=Math.sin(a/72*6.283);for(let r=10;r<=3000;r+=10){if(depth(x+dx*r,z+dz*r)>.25){any=Math.min(any,r);if(open(x+dx*r,z+dz*r,dx,dz)){big=Math.min(big,r);break;}/* skip this puddle */while(r<=3000&&depth(x+dx*r,z+dz*r)>.25)r+=10;}}}
  console.log('  ',ind.definitionId,x|0,z|0,'any water',any,'open water',big);
}}
