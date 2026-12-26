import type {GameState} from '../domain/model.js';
import type {GridTerrain} from '../world/terrain.js';
import {SeededRandom} from '../world/random.js';
import {compileGraph} from '../rail/graph.js';
import {listPlots,resolveTownPlots,settlePending} from './town/plots.js';
import {readTownViews} from './town/town-state.js';
import type {SceneryPlacement} from './scenery-placement.js';
import type {AccessPlot} from '../world/settlement-access.js';
export type RegionalPlot=AccessPlot&{y:number};
const regionOf=(state:Pick<GameState,'world'>)=>state.world.biomeId==='southwest'?'arizona':state.world.biomeId;
function clearOfRails(state:Readonly<GameState>):(x:number,z:number,r:number)=>boolean {
 const buckets=new Map<string,{x:number;z:number}[]>();for(const geometry of compileGraph(structuredClone(state.railway)).values())for(const s of geometry.samples){const p=s.position,k=`${Math.floor(p.x/100)}:${Math.floor(p.z/100)}`,items=buckets.get(k)??[];items.push(p);buckets.set(k,items);}
 return(x,z,r)=>{const cx=Math.floor(x/100),cz=Math.floor(z/100);for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)for(const p of buckets.get(`${cx+dx}:${cz+dz}`)??[])if(Math.hypot(x-p.x,z-p.z)<r)return false;return !state.stations.some(s=>{const n=state.railway.nodes.find(n=>n.id===s.nodeId);return n&&Math.hypot(x-n.position.x,z-n.position.z)<r+40;});};
}
/** Town buildings on their fixed plots plus churches, carts, industry yards and hedges
 * (town/plots.ts). In Arizona only the windpump and ranch fence: its town buildings come
 * from generateArizonaSettlements. Ids no longer shift when a track removes a neighbour. */
export function generateRegionalPlots(terrain:GridTerrain,state:Readonly<GameState>):RegionalPlot[] {
 const resolved=resolveTownPlots(terrain,state,{views:readTownViews(state)});
 if(regionOf(state)==='arizona')return resolved.fixtures as RegionalPlot[];
 return [...listPlots(resolved),...settlePending(terrain,resolved,state.world.seed)] as RegionalPlot[];
}
export function generateRegionalScenery(terrain:GridTerrain,state:Readonly<GameState>,count=26000):SceneryPlacement[] {
 const region=regionOf(state),arizona=region==='arizona',random=new SeededRandom(state.world.seed^0x751abc),clear=clearOfRails(state),out:SceneryPlacement[]=[],nuclei=Array.from({length:700},()=>({x:random.next()*terrain.widthM,z:random.next()*terrain.depthM}));
 for(const town of state.towns)for(let i=0;i<35;i++){const a=i*2.4,r=360+i*16;nuclei.push({x:town.position.x+Math.cos(a)*r,z:town.position.z+Math.sin(a)*r});}
 for(let i=0;i<count*12&&out.length<count;i++){
  const nucleus=nuclei[Math.floor(random.next()*nuclei.length)]!,cluster=random.next()<.8,angle=random.next()*Math.PI*2,r=Math.sqrt(random.next())*190;
  const x=cluster?nucleus.x+Math.cos(angle)*r:random.next()*terrain.widthM,z=cluster?nucleus.z+Math.sin(angle)*r:random.next()*terrain.depthM;
  if(x<10||z<10||x>terrain.widthM-10||z>terrain.depthM-10)continue;
  const s=terrain.sample(x,z),p=terrain.planeAt(x,z),slope=Math.hypot(p.dx,p.dz),roll=random.next();
  if(s.elevationM<(s.waterLevelM??-999)+2||slope>.8||!clear(x,z,17)||state.towns.some(t=>Math.hypot(x-t.position.x,z-t.position.z)<315)||state.industries.some(t=>Math.hypot(x-t.position.x,z-t.position.z)<65))continue;
  let asset:string,category:SceneryPlacement['category'];
  if(arizona){const wash=s.forest>.28;asset=s.elevationM>650?(roll<.4?'juniper':roll<.7?'sage':'grass'):wash?(roll<.35?'mesquite':roll<.7?'creosote':'grass'):roll<.12?'saguaro':roll<.35?'prickly-pear':roll<.55?'yucca':roll<.83?'creosote':'sage';category=['juniper','mesquite','saguaro'].includes(asset)?'tree':'understorey';}
  else if(slope>.36&&roll<.4){asset='rock';category='rock';}
  else if(roll<s.forest*.8){asset=region==='rhine'?(slope>.2?'pine':roll<.16?'oak':'beech'):(roll<.12?'oak':'birch');category='tree';}
  else {asset=region==='rhine'?(slope>.12?'vine':roll<.7?'hedge':'grass'):(slope>.12?'gorse':roll<.7?'hedge':'grass');category='understorey';}
  out.push({id:`${region}-plant:${out.length}`,assetId:`${region}-${asset}`,category,x,y:s.elevationM,z,rotationY:random.next()*Math.PI*2,scale:.65+random.next()*.65});
 }
 return out;
}
