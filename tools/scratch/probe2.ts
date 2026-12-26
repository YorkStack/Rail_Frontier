import {campaignContentRegistry} from '../../src/content/registry.js';
import {europeCampaigns} from '../../src/content/europe.js';
import {createInitialState} from '../../src/content/norway.js';
import {addRegionalIndustries} from '../../src/content/industries.js';
const campaign=europeCampaigns.rhine;
const content=campaignContentRegistry.resolve({campaignId:campaign.id,campaignVersion:campaign.version,world:campaign.world}),terrain=content.worldGenerator.generate(campaign.world);
const state=addRegionalIndustries(createInitialState(campaign),terrain);
console.log(state.towns.map(t=>[t.name,t.position.x|0,t.position.y|0,t.position.z|0].join(' ')).join(' | '));
for(const ind of state.industries){const {x,z}=ind.position;const s=terrain.sample(x,z);
 const ring=Array.from({length:16},(_,n)=>{const a=n*Math.PI/8,w=terrain.sample(x+Math.cos(a)*200,z+Math.sin(a)*200);return (w.elevationM-(w.waterLevelM??-999)).toFixed(0);});
 console.log(ind.definitionId,x|0,z|0,'elev',s.elevationM.toFixed(1),'wl',s.waterLevelM,'ring200 above water:',ring.join(','));}
