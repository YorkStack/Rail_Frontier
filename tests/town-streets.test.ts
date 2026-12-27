import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {townWorld,doorCatalogue,townRegions} from './town-fixture.js';
import {junctions,longestStraight} from './street-measures.js';
import {planTownBase} from '../src/rendering/town/layout.js';
import type {TownRegion} from '../src/rendering/town/catalogue.js';
import {pathValidator,STREET_CLEAR_M,type PathObstacle,type SettlementPath} from '../src/world/settlement-paths.js';
import {placedBuildingAccess} from '../src/world/building-access.js';
import {generateSettlementAccess,townPlanMemoryStats} from '../src/world/settlement-access.js';
import {straightCurve} from '../src/content/norway-preview.js';
import {SettlementNavigator} from '../src/world/settlement-navigation.js';
import {roadDetail,roadEra,roadEraKey,roadEras,roadLook,troddenLanes,type RoadRegion} from '../src/world/road-look.js';
import {createVillageRoads,dressVillageRoads,dressedTowns} from '../src/rendering/settlement-roads.js';
import {furnitureGeometry,placeFurniture,FURNITURE_LIMITS} from '../src/rendering/town/roads-furniture.js';
import {collectBlockedGround} from '../src/rendering/realism/blocked-ground.js';
import {createNorwayPreviewState} from '../src/content/norway-preview.js';
import {norwayV3} from '../src/content/norway.js';
import {EngineeredTerrain} from '../src/world/engineered-terrain.js';
import {compileGraph} from '../src/rail/graph.js';
import type {GameState} from '../src/domain/model.js';
import type {GridTerrain} from '../src/world/terrain.js';

async function town(region:TownRegion,preview=false){
 let {state,terrain}=townWorld(region) as {state:GameState;terrain:GridTerrain};if(preview){state=createNorwayPreviewState(terrain,norwayV3);terrain=new EngineeredTerrain(terrain,state.operations.terrain);}
 const assets=await doorCatalogue(region),base=planTownBase(terrain,state,assets,region==='arizona');return {state,terrain,assets,...base};
}
const worlds=new Map<string,ReturnType<typeof town>>(),world=(region:TownRegion,preview=false)=>{const key=region+preview;let entry=worlds.get(key);if(!entry){entry=town(region,preview);worlds.set(key,entry);}return entry;};
const isStreet=(path:SettlementPath)=>path.role!=='footpath';

test('every street and path keeps its full width clear of houses, rails, water and steep ground',async()=>{
 for(const [region,preview] of [['norway',false],['norway',true],['rhine',false],['tyne',false],['arizona',false]] as const){
  const {state,terrain,plots,assets,access}=await world(region,preview),obstacles:PathObstacle[]=plots.map(plot=>{const asset=assets.get(plot.assetId);return asset?placedBuildingAccess(plot,asset).obstacle:{id:plot.id,x:plot.x,z:plot.z,halfX:plot.footprintRadiusM,halfZ:plot.footprintRadiusM,rotationY:plot.rotationY};});
  const rails=[...compileGraph(structuredClone(state.railway)).values()].map(g=>g.samples.map(s=>({x:s.position.x,z:s.position.z}))),valid=pathValidator(terrain,obstacles,rails);
  for(const path of [...access.paths,...access.islands??[]]){
   assert.ok(path.id&&path.role);assert.equal(path.widths?.length??path.points.length,path.points.length);
   // The last step to a door may touch the house it belongs to.
   const own=path.id!.endsWith(':step')?path.id!.replace(/^.*?:(?:door|station):|:step$/g,''):undefined;if(own&&state.stations.some(s=>s.id===own))continue;
   for(let i=1;i<path.points.length;i++){const width=path.widths?Math.min(path.widths[i-1]!,path.widths[i]!):path.width;assert.ok(width<=path.width);if(isStreet(path)&&path.kind==='street')assert.ok(width>=STREET_CLEAR_M);assert.ok(valid(path.points[i-1]!,path.points[i]!,width,own),`${region} ${path.id} at ${i}`);}
  }
  for(const square of access.squares??[]){assert.ok(square.corners.length>=5&&square.corners.length<=6);for(const corner of square.corners)assert.ok(valid.point(corner,0));}
 }
});

test('old towns have bending streets that fork at varied angles; the Arizona survey stays a grid',async()=>{
 for(const region of ['norway','rhine','tyne'] as const){
  const {state,access}=await world(region),angles:number[]=[];
  for(const place of state.towns){
   const streets=access.paths.filter(path=>path.townId===place.id&&isStreet(path));assert.ok(streets.some(path=>path.role==='main'),place.name);
   // Terraces on the Tyne may run straight for up to 90 m, old streets elsewhere for 60 m.
   for(const street of streets)assert.ok(longestStraight(street.points)<=(region==='tyne'?90:60),`${street.id} runs straight for ${longestStraight(street.points)} m`);
   const met=junctions(streets);angles.push(...met.map(j=>j.angleDeg));
   for(const a of met)for(const b of met)if(a!==b&&Math.hypot(a.x-b.x,a.z-b.z)<60)assert.ok(a.angleDeg<87||b.angleDeg<87,`${place.name}: neighbouring junctions are both square`);
  }
  assert.ok(angles.length>=3,region);const sorted=[...angles].sort((a,b)=>a-b);assert.ok(sorted[Math.floor(sorted.length/2)]!<84,`${region} median angle`);assert.ok(sorted.at(-1)!-sorted[0]!>10,`${region} angles vary`);
 }
 const {state,access}=await world('arizona'),names=access.paths.filter(path=>path.townId===state.towns[0]!.id&&isStreet(path)),grid=names.filter(path=>/:(main|second|east|cross:\d)$/.test(path.id!)),wagon=names.find(path=>path.id!.endsWith(':wagon'))!;
 assert.equal(grid.length,7);for(const street of grid)assert.ok(longestStraight(street.points)>200);
 const [a,b]=[wagon.points[0]!,wagon.points.at(-1)!],heading=Math.abs(Math.atan2(b.x-a.x,b.z-a.z)*180/Math.PI)%90;assert.ok(heading>15&&heading<75,'the wagon road crosses the grid at a slant');
 const cross=grid.filter(path=>path.id!.includes('cross')).map(path=>path.points[0]!.z).sort((p,q)=>p-q),blocks=cross.slice(1).map((z,i)=>Math.round(z-cross[i]!));assert.ok(new Set(blocks).size>1,'blocks differ in size');
});

test('streets are the same in every rebuild and a later house changes only its own path',async()=>{
 for(const region of ['norway','tyne'] as const){
  const {state,terrain,plots,assets,access}=await world(region),again=generateSettlementAccess(terrain,state,plots,assets,false,{fresh:true});assert.deepEqual(again.paths,access.paths);assert.deepEqual(again.squares,access.squares);
  // A new house on free ground near the centre, as a town planner would choose it.
  const townId=state.towns[0]!.id,hub=access.hubs[townId]!,model=plots.find(plot=>plot.townId===townId&&assets.has(plot.assetId))!,free=(x:number,z:number)=>plots.every(p=>Math.hypot(p.x-x,p.z-z)>p.footprintRadiusM+16)&&access.paths.every(path=>path.points.every((b,i)=>{const a=path.points[Math.max(0,i-1)]!;return [0,.25,.5,.75,1].every(t=>Math.hypot(a.x+(b.x-a.x)*t-x,a.z+(b.z-a.z)*t-z)>17);}));
  let spot:{x:number;z:number}|undefined;for(let r=24;r<170&&!spot;r+=6)for(let a=0;a<24&&!spot;a++){const x=hub.x+Math.cos(a/24*Math.PI*2)*r,z=hub.z+Math.sin(a/24*Math.PI*2)*r;if(free(x,z))spot={x,z};}
  assert.ok(spot);const site={...model,id:'site:new',x:spot.x,z:spot.z,underConstruction:true},after=generateSettlementAccess(terrain,state,[...plots,site],assets),known=new Map(after.paths.map(path=>[path.id,path]));
  for(const path of access.paths)if(!path.id!.endsWith(':cut'))assert.deepEqual(known.get(path.id),path);
  const added=after.paths.filter(path=>path.entranceId===site.id);assert.equal(after.access[site.id],'connected');assert.ok(added.length&&added.every(path=>path.site));
 }
});

test('a railway through a village keeps the station side connected and claims no access beyond it',async()=>{
 const {state,access}=await world('norway',true),navigator=new SettlementNavigator(access.navigation);
 for(const station of state.stations)assert.equal(access.access[station.id],'connected',station.id);
 assert.ok(access.islands?.length,'Granli is cut in two');const drawn=new Set(access.navigation.nodes.map(n=>`${n.x.toFixed(3)}:${n.z.toFixed(3)}`));
 for(const path of access.islands!)assert.ok(!drawn.has(`${path.points[0]!.x.toFixed(3)}:${path.points[0]!.z.toFixed(3)}`)||path.points.length<2);
 for(const [id,status] of Object.entries(access.access))assert.equal(navigator.routeToTown(id)!==null,status==='connected',id);
});

test('each era has its own surface for every kind of road and the main street changes first',()=>{
 for(const region of ['norway','rhine','tyne','arizona'] as RoadRegion[])for(const role of ['main','lane','footpath'] as const){
  const looks=roadEras.map(era=>{const {surface,foot,pavementM,pavement,marking,age}=roadLook(role,era,region);return role==='footpath'?foot:[surface,pavementM>0,pavement,marking,surface==='asphalt'?age:0].join();});
  assert.equal(new Set(looks).size,4,`${region} ${role}: ${looks.join(' | ')}`);
 }
 assert.equal(roadLook('main','steam','rhine').surface,'setts');assert.equal(roadLook('main','steam','arizona').surface,'earth');assert.equal(roadLook('lane','steam','norway').surface,'earth');assert.equal(roadLook('main','steam','norway').pavementM,0);assert.ok(roadLook('main','motor','norway').pavementM>1);
 for(const era of roadEras)assert.ok(['earth','gravel'].includes(roadLook('main',era,'norway',true).surface),'farm lanes are never paved');
 assert.equal(roadLook('footpath','modern','rhine',false,true).foot,'earth','access to a building site is mud in every era');
 const lanes=Array.from({length:40},(_,i)=>`town:1:lane:${i}`),at=(year:number)=>lanes.filter(id=>roadEra(id,{year})==='motor').length;
 assert.equal(roadEra('town:1:main',{year:1948}),'motor');assert.equal(at(1948),0);assert.ok(at(1955)>0&&at(1955)<40);assert.equal(at(1960),40);
 for(const [year,era] of [[1900,'steam'],[1930,'interwar'],[1960,'motor'],[1990,'modern']] as const)for(const id of [...lanes,'town:1:main','town:1:door:x'])assert.equal(roadEra(id,{year}),era);
 assert.equal(roadEra('town:1:main',{year:1900,roadEras:{'town:1:main':'modern'}}),'modern');assert.equal(roadEra('town:1:door:x:step',{year:1900,roadEras:{'town:1:door:x':'motor'}}),'motor');
 // The renderer rebuilds only when this key changes: a few times per change of era, never in between.
 for(let year=1880;year<2010;year++)for(const id of lanes)if(roadEra(id,{year})!==roadEra(id,{year:year+1}))assert.ok(year>1910);
 assert.equal(new Set(Array.from({length:131},(_,i)=>roadEraKey(1880+i))).size,16);assert.equal(roadEraKey(1930),roadEraKey(1945));
});

test('one draped mesh per town redraws only when a road changes its era',async()=>{
 const {state,terrain,access}=await world('norway'),group=createVillageRoads(terrain,access.paths.map(path=>({points:path.points,width:path.width,surface:'dirt' as const})),false,{year:1900}),meshes=()=>group.children as THREE.Mesh[];
 assert.equal(meshes().length,3);assert.deepEqual(new Set(meshes().map(m=>m.userData.townId)),new Set(state.towns.map(t=>t.id)));assert.equal(meshes().filter(m=>m.name==='village-road-cobbles').length,2);
 let triangles=0;for(const mesh of meshes()){triangles+=mesh.geometry.index!.count/3;const p=mesh.geometry.getAttribute('position');for(let i=0;i<p.count;i+=97)assert.ok(Math.abs(p.getY(i)-terrain.sample(p.getX(i),p.getZ(i)).elevationM-.16)<1e-3);for(const name of ['rdField','rdRoad','rdSurface','rdFoot','rdTrim'])assert.ok(mesh.geometry.getAttribute(name).array.every(Number.isFinite),name);}
 assert.ok(triangles<60000,`${triangles} triangles for three towns`);
 const first=meshes()[0];assert.equal(dressVillageRoads(group,{year:1907}),false);assert.equal(meshes()[0],first);
 assert.equal(dressVillageRoads(group,{year:1990}),true);assert.equal(meshes().filter(m=>m.name==='village-road-asphalt').length,2);assert.equal(meshes().filter(m=>m.name==='village-road-gravel').length,1,'Granli stays unpaved');
 assert.ok(access.paths.every(path=>roadDetail(path.points)?.id));
});

test('lamps and fences stand beside streets, clear of walls, carriageways and tracks',async()=>{
 for(const region of townRegions){
  const {state,terrain,plots,access}=await world(region),group=createVillageRoads(terrain,access.paths.map(path=>({points:path.points,width:path.width,surface:'dirt' as const})),region==='arizona',{year:1960}),blocked=collectBlockedGround(state,access,plots);
  for(const place of dressedTowns(group)){
   const houses=plots.filter(p=>p.townId===place.townId).map(p=>({x:p.x,z:p.z,radiusM:p.footprintRadiusM*p.scale})),items=placeFurniture(place.roads,houses,place.region,(x,z)=>blocked.clearance(x,z));
   assert.deepEqual(items,placeFurniture(place.roads,houses,place.region,(x,z)=>blocked.clearance(x,z)));assert.ok(items.lamps.length>0&&items.lamps.length<=FURNITURE_LIMITS.lamps&&items.fences.length<=FURNITURE_LIMITS.fences);
   for(const lamp of items.lamps){assert.ok(houses.every(h=>Math.hypot(h.x-lamp.x,h.z-lamp.z)>=h.radiusM*.8));assert.ok(blocked.clearance(lamp.x,lamp.z)>-2,'at most on the pavement, never in the carriageway');}
   for(const run of items.fences)for(let t=0;t<=1;t+=.25)assert.ok(blocked.clearance(run.a.x+(run.b.x-run.a.x)*t,run.a.z+(run.b.z-run.a.z)*t)>0);
   const {body,heads}=furnitureGeometry(terrain,items);assert.ok(heads&&body);assert.ok(body!.getAttribute('position').count/3<30000);
  }
 }
});

test('a garden path that neighbours join becomes a lane, a lonely one stays a path',()=>{
 const door=(id:string,points:[number,number][]):SettlementPath=>({points:points.map(([x,z])=>({x,z})),width:2.2,kind:'door',townId:'town:1',entranceId:id}),first=door('a',[[0,0],[60,0]]),paths=[first,door('b',[[20,20],[20,0]]),door('c',[[40,20],[45,0]]),door('d',[[70,20],[70,-10]])];
 assert.deepEqual([...troddenLanes(paths)],[first]);assert.equal(troddenLanes(paths.slice(0,2)).size,0);
});

test('a kept street plan equals a fresh one; a railway past one town replans that town only',async()=>{
 const plain=(access:ReturnType<typeof generateSettlementAccess>)=>({paths:access.paths,access:access.access,hubs:access.hubs,squares:access.squares,islands:access.islands,forecourts:access.forecourts,crossings:access.crossingCandidates});
 for(const region of ['rhine','tyne'] as const){
  const {state,terrain:base,plots,assets}=await world(region),terrain=new EngineeredTerrain(base,state.operations.terrain),towns=state.towns.length;
  const plan=(game:GameState,fresh=false)=>generateSettlementAccess(terrain,game,plots,assets,false,fresh?{fresh:true}:{}),count=()=>{const stats=townPlanMemoryStats(terrain)!;return [stats.hits,stats.misses];};
  // First call plans every town, the second reuses every plan, and both equal a plan made without the memory.
  const first=plan(state);assert.deepEqual(count(),[0,towns]);const second=plan(state);assert.deepEqual(count(),[towns,towns]);
  const fresh=plan(state,true);assert.deepEqual(plain(first),plain(fresh));assert.deepEqual(plain(second),plain(fresh));
  for(const path of second.paths)assert.ok(first.paths.some(known=>known.points===path.points),'a kept plan hands out the same point arrays, which keep the road meshes');
  // A line straight through the first town: its streets change, the other towns keep theirs.
  const hub=first.hubs[state.towns[0]!.id]!,height=terrain.sample(hub.x,hub.z).elevationM,a={x:hub.x-420,y:height,z:hub.z+35},b={x:hub.x+420,y:height,z:hub.z+35};
  const cut=structuredClone(state) as GameState;cut.railway={revision:1,nodes:[{id:'node:901',position:a},{id:'node:902',position:b}],edges:[{id:'edge:903',from:'node:901',to:'node:902',curve:straightCurve(a,b),speedLimitMps:20,ownerId:'company:1'}]} as GameState['railway'];
  const before=count(),through=plan(cut),after=count();assert.deepEqual([after[0]!-before[0]!,after[1]!-before[1]!],[towns-1,1],`${region}: one town replanned`);
  assert.deepEqual(plain(through),plain(plan(cut,true)));
  const firstTown=state.towns[0]!.id,streets=(access:typeof first,id:string)=>JSON.stringify(access.paths.filter(path=>path.townId===id));
  assert.notEqual(streets(through,firstTown),streets(first,firstTown),'the cut town has other streets');for(const town of state.towns.slice(1))assert.equal(streets(through,town.id),streets(first,town.id));
  // A line far from every town changes nothing and replans nothing.
  const corner={x:40,y:terrain.sample(40,40).elevationM,z:40},along={x:340,y:terrain.sample(340,40).elevationM,z:40},away=structuredClone(state) as GameState;
  assert.ok(state.towns.every(town=>Math.hypot(town.position.x-190,town.position.z-40)>3000));
  away.railway={revision:1,nodes:[{id:'node:901',position:corner},{id:'node:902',position:along}],edges:[{id:'edge:903',from:'node:901',to:'node:902',curve:straightCurve(corner,along),speedLimitMps:20,ownerId:'company:1'}]} as GameState['railway'];
  const mid=count(),far=plan(away),end=count();assert.deepEqual([end[0]!-mid[0]!,end[1]!-mid[1]!],[towns,0]);assert.deepEqual(plain(far).paths,plain(first).paths);assert.deepEqual(plain(far),plain(plan(away,true)));
  // An earthwork inside a town's reach replans that town even if no rail or house moved.
  const pad=structuredClone(state) as GameState,second2=first.hubs[state.towns[1]!.id]!;
  pad.operations.terrain={...pad.operations.terrain,revision:pad.operations.terrain.revision+1,operations:[...pad.operations.terrain.operations,{id:'terrain:test',kind:'station-pad',version:1,sequence:99,stationId:'station:999',center:{x:second2.x+300,y:terrain.sample(second2.x+300,second2.z).elevationM,z:second2.z},orientationRad:0,lengthM:120,widthM:30,targetElevationM:terrain.sample(second2.x+300,second2.z).elevationM,bounds:{minX:second2.x+240,minZ:second2.z-60,maxX:second2.x+360,maxZ:second2.z+60}}]} as GameState['operations']['terrain'];
  const pre=count();plan(pad);const post=count();assert.deepEqual([post[0]!-pre[0]!,post[1]!-pre[1]!],[towns-1,1],`${region}: the town beside the earthwork was replanned`);
 }
});

test('towns that stand close together are planned together every time, as before',async()=>{
 const {state,terrain:base,plots,assets}=await world('norway'),terrain=new EngineeredTerrain(base,state.operations.terrain);
 const first=generateSettlementAccess(terrain,state,plots,assets),second=generateSettlementAccess(terrain,state,plots,assets),stats=townPlanMemoryStats(terrain)!;
 assert.deepEqual(second.paths,first.paths);
 // Either the Norwegian towns are far enough apart to be kept one by one (then the second call reused all), or nothing is kept.
 assert.ok((stats.hits===0&&stats.misses===0)||(stats.hits===state.towns.length&&stats.misses===state.towns.length),JSON.stringify(stats));
 assert.deepEqual(generateSettlementAccess(terrain,state,plots,assets,false,{fresh:true}).paths,first.paths);
});
