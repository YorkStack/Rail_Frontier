import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {loadGlbGeometry} from '../../tests/glb-geometry.js';
import {planWorks,type WorksAnchors} from '../../src/rendering/works/works-placement.js';
import {worksModels} from '../../src/rendering/works/works-catalogue.js';
import {campaignContentRegistry} from '../../src/content/registry.js';
import {europeCampaigns} from '../../src/content/europe.js';
import {norway,createInitialState} from '../../src/content/norway.js';
import {addRegionalIndustries} from '../../src/content/industries.js';
import {createNorwayPreviewState} from '../../src/content/norway-preview.js';
import {generateRegionalPlots} from '../../src/rendering/regional-placement.js';
import {generateNorwaySettlements} from '../../src/rendering/settlement-placement.js';
import {isLegacyIndustryPlot} from '../../src/rendering/works/works-placement.js';
import {currentYear} from '../../src/simulation/calendar.js';
const anchors=new Map<string,WorksAnchors>();
for(const id of worksModels()){const {scene}=await loadGlbGeometry(`assets/runtime/models/works/${id}_lod0.glb`);scene.updateMatrixWorld(true);const a:Record<string,[number,number,number]>={};scene.traverse(o=>{if(!(o instanceof THREE.Mesh)&&o.children.length===0&&o.name){const p=o.getWorldPosition(new THREE.Vector3());a[o.name]=[p.x,p.y,p.z];}});anchors.set(id,a);}
for(const [region,campaign] of [['norway',norway],['rhine',europeCampaigns.rhine],['tyne',europeCampaigns.tyne]] as const){
  const pack=new Set((JSON.parse(readFileSync(`assets/runtime/packs/${region}.json`,'utf8')) as {assets:{id:string}[]}).assets.map(a=>a.id));
  const content=campaignContentRegistry.resolve({campaignId:campaign.id,campaignVersion:campaign.version,world:campaign.world}),terrain=content.worldGenerator.generate(campaign.world);
  const state=region==='norway'?createNorwayPreviewState(terrain,campaign):addRegionalIndustries(createInitialState(campaign),terrain);
  const plots=region==='norway'?generateNorwaySettlements(terrain,state):generateRegionalPlots(terrain,state),obstacles=plots.filter(p=>!isLegacyIndustryPlot(p,state)).map(p=>({x:p.x,z:p.z,radiusM:p.footprintRadiusM*p.scale}));
  const t=performance.now(),plan=planWorks({terrain,state,region,year:currentYear(state),level:()=>1,anchors:m=>pack.has(m)?anchors.get(m):undefined,obstacles});
  console.log('==',region,'ms',Math.round(performance.now()-t),'drawn',plan.drawn.length,'of',state.industries.map(i=>i.definitionId).join(','),'skipped',plan.skipped);
  for(const y of plan.yards){const ind=state.industries.find(i=>i.id===y.siteId)!;console.log('  yard',ind.definitionId,'shift',Math.hypot(y.x-ind.position.x,y.z-ind.position.z).toFixed(0),'drop',y.dropM.toFixed(1),'yaw',y.yaw.toFixed(2));}
  for(const i of plan.instances.filter(i=>i.role==='main'||i.waterside))console.log('  ',i.model,i.siteId,i.x.toFixed(0),i.y.toFixed(1),i.z.toFixed(0),'dist',(()=>{const ind=state.industries.find(n=>n.id===i.siteId);return ind?Math.hypot(i.x-ind.position.x,i.z-ind.position.z).toFixed(0):'-';})());
  console.log('  instances',plan.instances.length,'footprints',plan.footprints.length);
}
