import {campaignContentRegistry} from '../../src/content/registry.js';
import {europeCampaigns} from '../../src/content/europe.js';
import {createInitialState} from '../../src/content/norway.js';
import {addRegionalIndustries} from '../../src/content/industries.js';
for(const region of ['rhine','tyne'] as const){
const campaign=europeCampaigns[region];
const content=campaignContentRegistry.resolve({campaignId:campaign.id,campaignVersion:campaign.version,world:campaign.world}),terrain=content.worldGenerator.generate(campaign.world);
const state=addRegionalIndustries(createInitialState(campaign),terrain);
console.log(region,'water',terrain.waterLevelM,'cell',terrain.cellM);
for(const ind of state.industries){
  const {x,z}=ind.position;let nearest=Infinity,dir=0;
  for(let a=0;a<64;a++)for(let r=10;r<=400;r+=10){const px=x+Math.cos(a/64*6.283)*r,pz=z+Math.sin(a/64*6.283)*r;if(terrain.sample(px,pz).elevationM<terrain.waterLevelM!-.25){if(r<nearest){nearest=r;dir=a;}break;}}
  const p=terrain.planeAt(x,z);
  // flattest 140x76 and 62x56 rect within R
  const best=(hx:number,hz:number,R:number)=>{let b=Infinity,bd=0;for(let r=0;r<=R;r+=16)for(let k=0;k<(r?12:1);k++){const cx=x+Math.cos(k*Math.PI/6)*r,cz=z+Math.sin(k*Math.PI/6)*r;for(let t=0;t<8;t++){const yaw=t*Math.PI/8;let lo=Infinity,hi=-Infinity;for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){const lx=i/2*hx,lz=j/2*hz,h=terrain.sample(cx+lx*Math.cos(yaw)+lz*Math.sin(yaw),cz-lx*Math.sin(yaw)+lz*Math.cos(yaw)).elevationM;lo=Math.min(lo,h);hi=Math.max(hi,h);}if(lo>terrain.waterLevelM!+.8&&hi-lo<b){b=hi-lo;bd=r;}}}return b.toFixed(1)+'@'+bd;};
  console.log(' ',ind.definitionId,'y',ind.position.y.toFixed(1),'slope',Math.hypot(p.dx,p.dz).toFixed(3),'water at',nearest,'| big yard best drop r80',best(69,37,80),'r160',best(69,37,160),'r240',best(69,37,240),'| mid yard r80',best(31,28,80),'r160',best(31,28,160));
}}
