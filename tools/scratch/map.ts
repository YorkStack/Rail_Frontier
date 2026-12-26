import {campaignContentRegistry} from '../../src/content/registry.js';
import {europeCampaigns} from '../../src/content/europe.js';
import {createInitialState} from '../../src/content/norway.js';
import {addRegionalIndustries} from '../../src/content/industries.js';
const region=process.argv[2] as 'rhine'|'tyne',step=Number(process.argv[3]??400);
const campaign=europeCampaigns[region];
const content=campaignContentRegistry.resolve({campaignId:campaign.id,campaignVersion:campaign.version,world:campaign.world}),terrain=content.worldGenerator.generate(campaign.world);
const state=addRegionalIndustries(createInitialState(campaign),terrain);
const [x0,z0,x1,z1]=(process.argv[4]??`0,0,${terrain.widthM},${terrain.depthM}`).split(',').map(Number);
for(let z=z0!;z<z1!;z+=step){let row='';for(let x=x0!;x<x1!;x+=step){let wet=0,n=0;for(let j=0;j<4;j++)for(let i=0;i<4;i++){const px=Math.min(terrain.widthM-1,x+i*step/4),pz=Math.min(terrain.depthM-1,z+j*step/4),s=terrain.sample(px,pz);n++;if(s.waterLevelM!==null&&s.elevationM<s.waterLevelM-.25)wet++;}
 const t=state.towns.find(t=>t.position.x>=x&&t.position.x<x+step&&t.position.z>=z&&t.position.z<z+step),ind=state.industries.find(t=>t.position.x>=x&&t.position.x<x+step&&t.position.z>=z&&t.position.z<z+step);
 row+=t?'T':ind?ind.definitionId[0]!.toUpperCase():wet===0?'.':wet<8?'~':'#';}console.log(row);}
