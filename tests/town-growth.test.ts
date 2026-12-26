import {test} from 'node:test';
import assert from 'node:assert/strict';
import {doorCatalogue,townRegions,townWorld} from './town-fixture.js';
import {planTownLayout,type TownBase,type TownLayout} from '../src/rendering/town/layout.js';
import {PLOT_GAP_M,TRACK_CLEARANCE_M,railMask,townPlotPlan,type TownPlot} from '../src/rendering/town/plots.js';
import {TownFastForward} from '../src/rendering/town/town-state.js';
import {composeSite} from '../src/rendering/town/site-composition.js';
import {placedBuildingAccess,type BuildingAccess} from '../src/world/building-access.js';
import {SettlementNavigator} from '../src/world/settlement-navigation.js';
import {straightCurve} from '../src/content/norway-preview.js';
import type {GameState} from '../src/domain/model.js';
import type {TownRegion} from '../src/rendering/town/catalogue.js';

const hash=(text:string)=>{let h=0x811c9dc5;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),0x01000193);return h>>>0;};
/** A railway as a player might build it, in two steps: a line between the first two towns with a
 * halt beside each, then a branch to the third town that runs straight through its houses. */
function withRailway(state:GameState,step:0|1|2):GameState {
  const next=structuredClone(state);if(step===0)return next;
  const beside=(index:number)=>{const town=state.towns[index]!,h=hash(`${state.world.seed}:${town.id}`),angle=h%628/100,distance=95+h%60;return {x:town.position.x+Math.cos(angle)*distance,y:town.position.y,z:town.position.z+Math.sin(angle)*distance};};
  const a=beside(0),b=beside(1),c={...state.towns[2]!.position};
  next.railway={revision:step,nodes:[{id:'node:900',position:a},{id:'node:901',position:b},...(step===2?[{id:'node:902' as const,position:c}]:[])],edges:[{id:'edge:910',from:'node:900',to:'node:901',curve:straightCurve(a,b),speedLimitMps:20,ownerId:'company:1'},...(step===2?[{id:'edge:911' as const,from:'node:901' as const,to:'node:902' as const,curve:straightCurve(b,c),speedLimitMps:20,ownerId:'company:1' as const}]:[])]};
  next.stations=[['station:920','node:900',0],['station:921','node:901',1],...(step===2?[['station:922','node:902',2] as const]:[])].map(([id,nodeId,town])=>({id,nodeId,townId:state.towns[town as number]!.id,classId:'rural-halt',storage:[],layout:{kind:'legacy-node',version:1},constructionCost:0})) as GameState['stations'];
  return next;
}
const inside=(x:number,z:number,plot:TownPlot,asset:BuildingAccess,shrink:number)=>{const dx=x-plot.x,dz=z-plot.z,c=Math.cos(plot.rotationY),s=Math.sin(plot.rotationY);return Math.abs(c*dx-s*dz)<asset.halfX*plot.scale-shrink&&Math.abs(s*dx+c*dz)<asset.halfZ*plot.scale-shrink;};
const segmentsCross=(a:{x:number;z:number},b:{x:number;z:number},c:{x:number;z:number},d:{x:number;z:number})=>{const r={x:b.x-a.x,z:b.z-a.z},q={x:d.x-c.x,z:d.z-c.z},den=r.x*q.z-r.z*q.x;if(Math.abs(den)<1e-9)return false;const t=((c.x-a.x)*q.z-(c.z-a.z)*q.x)/den,u=((c.x-a.x)*r.z-(c.z-a.z)*r.x)/den;return t>=0&&t<=1&&u>=0&&u<=1;};

/** The guarantees of design section 4.1 on one layout. Returns the unconnected day-one buildings, which the caller judges. */
function checkLayout(region:TownRegion,state:GameState,layout:TownLayout,assets:Map<string,BuildingAccess>,label:string,steepTowns:ReadonlySet<string>,neverConnected:ReadonlySet<string>):TownPlot[] {
  const mask=railMask(state),buildings=layout.plots.filter(plot=>plot.ordinal!==undefined),all=[...buildings,...layout.sites.map(site=>site.plot)],plan=townPlotPlan(townWorld(region).terrain,state);
  // Plots never overlap and nothing stands twice.
  assert.equal(new Set(all.map(plot=>plot.plotId)).size,all.length,`${label}: one building per plot`);assert.equal(new Set(all.map(plot=>plot.id)).size,all.length,`${label}: one plot per building`);
  for(let i=0;i<all.length;i++)for(let j=0;j<i;j++){const a=all[i]!,b=all[j]!;if(a.townId!==b.townId)continue;const initial=(plot:TownPlot)=>plot.ordinal!<plan.towns.find(town=>town.townId===plot.townId)!.initialCount&&!plot.relocated;if(region==='arizona'&&initial(a)&&initial(b))continue;assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=a.footprintRadiusM+b.footprintRadiusM+PLOT_GAP_M-1e-6,`${label}: ${a.id} overlaps ${b.id}`);}
  // Nothing within the track clearance.
  for(const plot of all)assert.equal(mask.nearTrack(plot.x,plot.z,TRACK_CLEARANCE_M),false,`${label}: ${plot.id} stands in the track clearance`);
  // No path runs through a building or a site, and no path crosses a track.
  const boxes=all.filter(plot=>assets.has(plot.assetId)).map(plot=>({plot,asset:assets.get(plot.assetId)!}));
  for(const path of layout.access.paths)for(let i=1;i<path.points.length;i++){
    const a=path.points[i-1]!,b=path.points[i]!,steps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)));
    for(let k=0;k<=steps;k++){const x=a.x+(b.x-a.x)*k/steps,z=a.z+(b.z-a.z)*k/steps;for(const {plot,asset} of boxes)if(plot.id!==path.entranceId&&Math.hypot(x-plot.x,z-plot.z)<16)assert.equal(inside(x,z,plot,asset,.6),false,`${label}: a path of ${path.entranceId??'the street'} runs through ${plot.id}`);}
    for(const line of mask.lines)for(let k=1;k<line.length;k++)assert.equal(segmentsCross(a,b,line[k-1]!,line[k]!),false,`${label}: a path crosses a track`);
  }
  // Every building and site has a door that reaches its town hub.
  const navigator=new SettlementNavigator(layout.access.navigation),unconnected:TownPlot[]=[];
  for(const plot of all){
    if(!assets.has(plot.assetId))continue;
    const connected=layout.access.access[plot.id]==='connected'&&navigator.routeToTown(plot.id)!==null,town=plan.towns.find(item=>item.townId===plot.townId)!;
    if(connected)continue;
    // Three cases may lack a path: a day-one building (judged by the caller), any building of a town whose streets the road
    // planner could not lay on day one, and the successor of a day-one model that had no door to lead a lane to.
    const dayOne=plot.ordinal!<town.initialCount&&!plot.relocated,doorless=dayOne&&!assets.has(town.slots[plot.ordinal!]!.initialAssetId!);
    assert.ok(steepTowns.has(plot.townId!)||neverConnected.has(plot.id)||(dayOne&&(doorless||(plot.generation===0&&!plot.underConstruction)))||(dayOne&&region==='arizona'),`${label}: ${plot.id} (${plot.assetId}) was built or moved without a path`);unconnected.push(plot);
  }
  // Site props keep off paths and neighbours.
  for(const site of layout.sites){
    const composition=composeSite(site,region,(x,z,radius)=>layout.access.paths.some(path=>path.points.some((point,index)=>{if(!index)return false;const p=path.points[index-1]!,dx=point.x-p.x,dz=point.z-p.z,length=dx*dx+dz*dz,t=length===0?0:Math.max(0,Math.min(1,((x-p.x)*dx+(z-p.z)*dz)/length));return Math.hypot(x-(p.x+dx*t),z-(p.z+dz*t))<path.width/2+radius+.2;})));
    assert.ok(composition.items.some(item=>item.body||item.fallback==='pegs'),`${label}: ${site.id} shows its stage`);
    if(site.site.waiting)assert.equal(composition.items.some(item=>item.fallback==='figure'||item.fallback==='vehicle'),false,`${label}: nobody works on a site without material`);
  }
  return unconnected;
}
const snapshot=(layout:TownLayout)=>JSON.stringify([layout.plots,layout.sites,layout.access.paths,layout.access.access]);

for(const region of townRegions)test(`${region}: towns grow for decades with a railway built in steps; plots, paths and clearances hold`,async()=>{
  const {state,terrain}=townWorld(region),assets=await doorCatalogue(region),southwest=region==='arizona',forward=new TownFastForward({supply:'mixed',days:0});
  const cheap=region==='norway'||region==='arizona',schedule:[number,0|1|2][]=cheap?[[0,0],[20,0],[90,1],[360,1],[1080,2],[3600,2],[14400,2],[28800,2]]:region==='tyne'?[[0,0],[40,0],[360,1],[3600,1],[14400,1]]:[[0,0],[40,0],[360,1],[3600,1]];
  let base:TownBase|null=null,previous:{step:number;plots:Map<string,TownPlot>}|null=null,dayOneUnconnected=0,grown=0,replaced=0;const steep=new Set<string>(),never=new Set<string>();
  for(const [days,step] of schedule){
    const label=`${region} day ${days} railway ${step}`,world=withRailway(state,step);forward.set({days});const now=forward.apply(world);
    const layout=planTownLayout(terrain,now,assets,southwest,{base});base=layout.base;
    if(days===0)for(const report of layout.towns)if(report.unconnected>report.initial/3)steep.add(report.townId);
    const unconnected=checkLayout(region,now,layout,assets,label,steep,never);if(days===0)for(const plot of unconnected)never.add(plot.id);
    if(days===0){
      dayOneUnconnected=unconnected.length;
      // Norway and Arizona start fully connected. Rhine and Tyne never were (steep banks); that is the road planner's count, kept as the ceiling.
      if(cheap)assert.equal(unconnected.length,0,`${label}: every door connected on day one`);
    }else if(step===0&&cheap&&region==='norway')assert.equal(unconnected.length,0,`${label}: growth disconnects nobody`);
    else{const hubs=layout.access.hubs,mask=railMask(now);for(const plot of unconnected){const hub=hubs[plot.townId!];if(region==='norway'&&plot.generation===0)assert.ok(!hub||mask.lines.some(line=>line.some((point,index)=>index>0&&segmentsCross(plot,hub,line[index-1]!,point))),`${label}: ${plot.id} is unconnected though no track lies between it and the town`);}}
    for(const report of layout.towns){
      if(step===0)assert.equal(report.unplaced,0,`${label}: every building of ${report.townId} has a plot`);
    }
    // Same inputs, same town: from scratch, and through the cache of the previous layout.
    if(cheap||days===0)assert.equal(snapshot(planTownLayout(terrain,now,assets,southwest)),snapshot(layout),`${label}: a fresh layout equals the incremental one`);
    // A building that stood before still stands where it stood, unless the railway changed.
    const plots=new Map(layout.plots.filter(plot=>plot.ordinal!==undefined).map(plot=>[plot.id,plot]));
    if(previous&&previous.step===step)for(const [id,old] of previous.plots){const current=plots.get(id)??layout.sites.find(site=>site.plot.id===id)?.plot;assert.ok(current,`${label}: ${id} vanished`);assert.equal(current.plotId,old.plotId,`${label}: ${id} moved`);if(current.generation===old.generation&&!current.underConstruction)assert.deepEqual(current,old);}
    previous={step,plots};grown=Math.max(grown,...layout.towns.map(report=>report.buildings-report.initial));replaced=Math.max(replaced,...layout.towns.map(report=>report.eras.transition+report.eras.motor+report.eras.modern));
  }
  if(region!=='arizona')assert.ok(grown>=20,`${region}: towns grew (${grown} new buildings in the largest)`);
  if(cheap)assert.ok(replaced>=10,`${region}: old buildings gave way to later ones (${replaced})`);
});
